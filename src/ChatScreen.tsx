// The chat app: the flow between the tablet and Claude, and the window with
// the link's status, a copy of the tablet's screen, and the same buttons. The
// tablet is the real interface: write in the box, tap Send, and the reply comes
// back onto its screen (docs/chat.md).

import { createEffect, createMemo, createSignal, onSettled, Show } from "solid-js"
import { Button, SafeArea, Text, View } from "@solidrt/components"
import { encodeImage } from "flux:image"
import { isolate } from "flux:isolate"
import { createPageCapture, createTabletInput, createTabletMirror, type Spawn } from "remlink/solidrt"
import { LinkBar } from "./components/LinkBar"
import { createNotice, errorText } from "./notice"
import { PAGE_H, PAGE_W } from "./page"
import { SetupPanel } from "./SetupPanel"
import { createTablet } from "./tablet"
import { PAGE_EDGE } from "./theme"
import { BoxInk, ChatPage } from "./ChatPage"
import { createClaude, hasClaude, toBase64, type Claude, type ContextUsage } from "./claude.ts"
import { formatTokens } from "./format.ts"
import { freeImages, imageUrls, loadImages } from "./images.ts"
import { BOX, pageEnd, PARTS, RESPONSE, scrollTarget, targets, type ButtonId } from "./layout.ts"
import type * as PictureWorker from "./picture-worker.ts"
import { SYSTEM_PROMPT } from "./prompt.ts"
import { replyLayout, type Reply } from "./reply-layout.ts"

const pictures = isolate<typeof PictureWorker>("picture-worker")

/** What the tablet says while Claude uses a tool. */
const TOOL_LABELS: Record<string, string> = { WebSearch: "Searching the web…", WebFetch: "Reading a web page…" }

/** `spawn` and `claude` replace the tablet and Claude in tests. */
export function ChatScreen(props: { spawn?: Spawn; claude?: Claude }) {
  let tablet = createTablet({ spawn: props.spawn })
  let { link } = tablet
  let claude = props.claude ?? createClaude({ systemPrompt: SYSTEM_PROMPT, tools: ["WebSearch", "WebFetch"] })
  let [reply, setReplySignal] = createSignal<Reply>({ kind: "empty" })
  /** The reply's first shown row; every new reply starts at the top. */
  let [scroll, setScroll] = createSignal(0)
  let [context, setContext] = createSignal<ContextUsage | null>(null)
  let { notice, flash } = createNotice(4000)
  let scrolls = createMemo(() => {
    let { rows } = replyLayout(reply())
    return pageEnd(rows, 0, RESPONSE.h) < rows.length
  })

  let input = createTabletInput({
    link,
    width: PAGE_W,
    height: PAGE_H,
    targets: () => targets(scrolls()),
    inkArea: [BOX],
    onTap: press,
  })
  let mirror = createTabletMirror({
    link,
    width: PAGE_W,
    height: PAGE_H,
    ink: input, // a push keeps clear of the stroke in progress
    onError(e) {
      console.error(`[tablet] push failed: ${e.message}`)
      flash(`The tablet does not show the last change: ${e.message}`)
    },
  })
  /** The box's ink alone: the image for Claude. */
  let boxImage = createPageCapture({ width: BOX.w, height: BOX.h })

  // Undo and redo turn gray or black with the first stroke, too: the tablet
  // draws the stroke, but not the icons.
  let history = createMemo(() => `${input.canUndo()} ${input.canRedo()}`)
  createEffect(history, () => mirror.requestPush(PARTS.history), { defer: true })

  let asking = false
  /** Counts the conversations, so that a reply to an old one is dropped. */
  let chatId = 0
  /** The last message, until Claude answers it: its ink is gone, so an empty box sends it again. */
  let unanswered: Uint8Array | null = null

  onSettled(() => {
    tablet.start()
    return () => {
      claude.dispose()
      pictures.terminate()
    }
  })

  function show(next: Reply) {
    let old = reply()
    setReplySignal(next)
    setScroll(0)
    // The old reply's pictures go once the page has stopped drawing them (the write lands on the next flush).
    if (old !== next) setTimeout(() => freeImages(old), 0)
    mirror.requestPush(PARTS.reply)
  }

  function press(id: ButtonId) {
    if (id === "send") send()
    else if (id === "clear") clear()
    else if (id === "undo") mirror.requestPush(input.undo())
    else if (id === "redo") mirror.requestPush(input.redo())
    else if (id === "newChat") newChat()
    else if (id === "scrollUp") scrollBy(-1)
    else if (id === "scrollDown") scrollBy(1)
    else if (id === "exit") link.disconnect() // the tablet's own UI comes back
  }

  /** Pages the reply by a screen, keeping one line of context. */
  function scrollBy(dir: -1 | 1) {
    let next = scrollTarget(scroll(), dir, replyLayout(reply()).rows, RESPONSE.h)
    if (next === scroll()) return
    setScroll(next)
    mirror.requestPush(PARTS.reply)
  }

  /** Empties the box, and drops a message that failed. */
  function clear() {
    unanswered = null
    mirror.requestPush(input.clear())
  }

  /** Forgets the conversation (Claude starts fresh on the next send) and empties the screen. */
  function newChat() {
    chatId++
    asking = false
    claude.newChat()
    show({ kind: "empty" })
    setContext(null)
    mirror.requestPush(PARTS.gauge)
    clear()
  }

  async function send() {
    if (asking) return
    let written = input.finished().length > 0
    if (!written && !unanswered) return flash("Nothing written yet")
    asking = true
    let id = chatId
    let current = () => id === chatId
    try {
      let png = written || !unanswered ? encodeImage(await boxImage.capture()) : unanswered
      if (!current()) return
      if (written) clear()
      unanswered = png
      show({ kind: "thinking" })
      let t0 = performance.now()
      let answer = await claude.ask([{ type: "image", source: { type: "base64", media_type: "image/png", data: toBase64(png) } }], tool => {
        let label = TOOL_LABELS[tool]
        let r = reply()
        if (current() && label && !(r.kind === "thinking" && r.label === label)) show({ kind: "thinking", label })
      })
      if (!current()) return
      unanswered = null
      let text = answer.text.trim()
      let urls = imageUrls(text)
      let images = undefined
      if (urls.length) {
        show({ kind: "thinking", label: urls.length === 1 ? "Fetching an image…" : "Fetching images…" })
        images = await loadImages(urls, pictures)
        if (!current()) return freeImages({ kind: "text", text, images })
      }
      show({ kind: "text", text, images })
      setContext(answer.context)
      mirror.requestPush(PARTS.gauge)
      let seconds = ((performance.now() - t0) / 1000).toFixed(1)
      let tokens = answer.context ? `, context ${formatTokens(answer.context.used)} of ${formatTokens(answer.context.window)} tokens` : ""
      flash(`Reply in ${seconds} s (${Math.round(png.length / 1024)} KB image${tokens})`)
    } catch (e) {
      if (current()) show({ kind: "error", text: errorText(e) })
    } finally {
      if (current()) asking = false
    }
  }

  let page = (inWindow: boolean) => (
    <ChatPage
      reply={reply()}
      chunks={input.finished()}
      live={inWindow ? input.live() : null}
      hover={inWindow ? input.hover() : null}
      canUndo={input.canUndo()}
      canRedo={input.canRedo()}
      context={context()}
      scroll={scroll()}
    />
  )
  let setupPanel = () => (
    <SetupPanel
      onSetUp={async (password, useWifi, onStep) => flash(await tablet.setUp(password, useWifi, onStep), 15_000)}
      again={tablet.setup() === "again" ? { cancel: tablet.start, useAddress: tablet.useAddress } : undefined}
      hasClaude={hasClaude()}
    />
  )
  let tool = (label: string, id: ButtonId, disabled = () => false) => (
    <Button variant="secondary" onPress={() => press(id)} disabled={disabled()}>
      {label}
    </Button>
  )

  return (
    <SafeArea>
      <mirror.Capture>{page(false)}</mirror.Capture>
      <boxImage.Capture>
        <BoxInk chunks={input.finished()} />
      </boxImage.Capture>

      <Show when={!tablet.setup()} fallback={setupPanel()}>
        <View layout={{ flex: 1, padding: 16, gap: 12 }}>
          <View layout={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <LinkBar tablet={tablet} />
            {tool("Undo", "undo", () => !input.canUndo())}
            {tool("Redo", "redo", () => !input.canRedo())}
            {tool("New chat", "newChat")}
            {tool("Clear", "clear")}
            {tool("Up", "scrollUp", () => !scrolls())}
            {tool("Down", "scrollDown", () => !scrolls())}
            {tool("Send", "send", () => reply().kind === "thinking")}
          </View>

          <view flex={1} minHeight={0} designSize={[PAGE_W, PAGE_H]} label="page">
            <d-rect x={-1} y={-1} w={PAGE_W + 2} h={PAGE_H + 2} color={PAGE_EDGE} />
            {page(true)}
          </view>

          <Text color="textMuted">{notice() ?? " "}</Text>
        </View>
      </Show>
    </SafeArea>
  )
}
