// The chat app: the flow between the tablet and Claude, and the window with
// the link's status, a copy of the tablet's screen, and the same buttons. The
// tablet is the real interface: write in the box or on the last reply, or
// anywhere in the full view, tap Send, and the reply comes back onto its screen
// (docs/chat.md).

import { createEffect, createMemo, createSignal, onSettled, Show, untrack } from "solid-js"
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
import { inRect, union, type Rect } from "remlink/rect"
import type { Chunk } from "remlink/strokes"
import { BoxInk, ChatPage, MarkedReply } from "./ChatPage"
import { createClaude, hasClaude, toBase64, type Claude, type ContentBlock, type ContextUsage } from "./claude.ts"
import { formatTokens } from "./format.ts"
import { freeImages, imageUrls, loadImages } from "./images.ts"
import { BOX, lastFilledPage, lastPage, MARKS, pageRows, PARTS, RESPONSE, rowsHeight, scrollTarget, STANDARD_END, TARGETS, type ButtonId, type PageView } from "./layout.ts"
import { erased, inBox, inkEnd, markArea, marksOf, type Mark } from "./marks.ts"
import type * as PictureWorker from "./picture-worker.ts"
import { SYSTEM_PROMPT } from "./prompt.ts"
import { replyLayout, statusArea, writable, type Reply } from "./reply-layout.ts"

const pictures = isolate<typeof PictureWorker>("picture-worker")

/** What the tablet says while Claude uses a tool. */
const TOOL_LABELS: Record<string, string> = { WebSearch: "Searching the web…", WebFetch: "Reading a web page…" }

/** One message to Claude, and the size of its images. */
type Message = { content: ContentBlock[]; bytes: number }

let sameList = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((v, i) => v === b[i])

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
  let [view, setViewSignal] = createSignal<PageView>("standard")

  let input = createTabletInput({
    link,
    width: PAGE_W,
    height: PAGE_H,
    targets: () => TARGETS[view()],
    inkArea: () => [...(writable(reply(), view()) ? [MARKS[view()]] : []), ...(view() === "standard" ? [BOX] : [])],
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
  /** A page of the reply with its marks: the other image for Claude. It is as high as the view that it is of. */
  let [pageImage, setPageImage] = createSignal<{ row: number; view: PageView }>({ row: 0, view: "standard" })
  let replyImage = createPageCapture(() => ({ width: MARKS[pageImage().view].w, height: MARKS[pageImage().view].h }))

  /** The height of the reply above a row. */
  let topOf = (row: number) => rowsHeight(replyLayout(untrack(reply)).rows, 0, row)
  /** From y on the screen to y on the reply, when the page starts at `row`. */
  let shift = (row: number, on: PageView) => topOf(row) - RESPONSE[on].y
  /**
   * What each chunk is on the reply it was made on: it stays there when the
   * reply is paged. `box`: it was made with the box, and can have ink in it.
   */
  let made = new WeakMap<Chunk, { reply: Reply; marks: Mark[]; box: boolean }>()
  let ink = createMemo(() => {
    let now = reply()
    let shown = view()
    let canMark = writable(now, shown)
    let row = untrack(scroll)
    let marks: Mark[] = []
    let box: Chunk[] = []
    for (let chunk of input.finished()) {
      let on = made.get(chunk)
      if (!on) {
        on = { reply: now, marks: canMark ? marksOf(chunk, MARKS[shown], row, shift(row, shown)) : [], box: shown === "standard" }
        made.set(chunk, on)
      }
      // The full view has no box: its ink goes to the page, at the same place on
      // the screen. While Claude thinks it stays, and goes to the reply that comes.
      if (on.box && shown === "full" && canMark) {
        on.marks = [...(on.reply === now ? on.marks : []), ...marksOf(chunk, BOX, row, shift(row, shown))]
        on.reply = now
        on.box = false
      }
      if (on.reply === now) marks.push(...on.marks)
      if (on.box) box.push(chunk)
    }
    return { marks, box }
  })
  // Ink in the box changes nothing on the reply, and the other way around.
  let strokes = createMemo(() => ink().marks, { equals: sameList })
  let boxInk = createMemo(() => ink().box, { equals: sameList })
  let marks = createMemo(() => erased(strokes()))
  let lowest = createMemo(() => inkEnd(marks()))

  /** What the scroll buttons go through. */
  let rows = createMemo(() => pageRows(replyLayout(reply()).rows, view(), lowest(), scroll()))
  let canScroll = (dir: -1 | 1) => scrollTarget(scroll(), dir, rows(), RESPONSE[view()].h) !== scroll()

  // The tablet's own eraser leaves white: the reply under it comes back.
  let lastErased = createMemo(() => strokes().findLast(mark => mark.eraser))
  createEffect(
    lastErased,
    mark => {
      if (!mark) return
      let area = markArea(mark)
      mirror.requestPush({ ...area, y: area.y - untrack(() => shift(scroll(), view())) })
    },
    { defer: true },
  )

  // And the status line, when the eraser went over it in the box.
  let boxErased = createMemo(() => boxInk().findLast(chunk => chunk.eraser))
  createEffect(
    boxErased,
    chunk => {
      if (chunk) mirror.requestPush(untrack(() => statusArea(reply(), view())))
    },
    { defer: true },
  )

  // Undo and redo turn gray or black with the first stroke, too: the tablet
  // draws the stroke, but not the icons.
  let history = createMemo(() => `${input.canUndo()} ${input.canRedo()}`)
  createEffect(history, () => mirror.requestPush(PARTS[untrack(view)].history), { defer: true })
  let scrolls = createMemo(() => `${canScroll(-1)} ${canScroll(1)}`)
  createEffect(scrolls, () => mirror.requestPush(PARTS[untrack(view)].scroll), { defer: true })

  /** Whether this reply was paged or changed view: ink can then be at another place than where it was made. */
  let moved = false
  let pushReply = () => mirror.requestPush(PARTS[view()].reply)

  let asking = false
  /** Counts the conversations, so that a reply to an old one is dropped. */
  let chatId = 0
  /** The last message, until Claude answers it: its ink is gone, so an empty box sends it again. */
  let unanswered: Message | null = null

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
    moved = false
    // The old reply's pictures go once the page has stopped drawing them (the write lands on the next flush).
    if (old !== next) setTimeout(() => freeImages(old), 0)
    pushReply()
    mirror.requestPush(union(statusArea(old, view()), statusArea(next, view())))
  }

  function press(id: ButtonId) {
    if (id === "send") send()
    else if (id === "clear") view() === "standard" ? clearBox() : clear()
    else if (id === "undo") pushInk(input.undo())
    else if (id === "redo") pushInk(input.redo())
    else if (id === "newChat") newChat()
    else if (id === "scrollUp") scrollBy(-1)
    else if (id === "scrollDown") scrollBy(1)
    else if (id === "view") setView(view() === "standard" ? "full" : "standard")
    else if (id === "exit") link.disconnect() // the tablet's own UI comes back
  }

  /** Scrolls the reply by half a page. */
  function scrollBy(dir: -1 | 1) {
    let next = scrollTarget(scroll(), dir, rows(), RESPONSE[view()].h)
    if (next === scroll()) return
    setScroll(next)
    moved = true
    pushReply()
  }

  /** Shows the reply from the same row in the other view, or from an earlier one if that would leave the page partly empty. */
  function setView(next: PageView) {
    setViewSignal(next)
    let { rows } = replyLayout(reply())
    let last = lastPage(pageRows(rows, "standard", lowest(), 0), RESPONSE.standard.h)
    // Ink from the box comes onto the page where the box was: the reply does not move under it.
    if (next === "full") last = boxWritten() ? scroll() : lastFilledPage(rows, lowest())
    if (scroll() > last) setScroll(last)
    moved = true
    mirror.requestPush("all")
  }

  /** Pushes ink that changed. */
  function pushInk(area: Rect | null) {
    mirror.requestPush(area)
    if (area && moved) pushReply()
  }

  /** Removes all ink, in the box and on the reply, and drops a message that failed. */
  function clear() {
    unanswered = null
    pushInk(input.clear())
  }

  /** Removes the ink in the box, and drops a message that failed. The ink on the reply stays. */
  function clearBox() {
    unanswered = null
    // The input goes by where a stroke started on the screen. Ink from the full
    // view can have started where the box is, and it is on the page now: then
    // only the strokes of the box are named, by their starts.
    let started = input.finished().filter(chunk => inRect(BOX, chunk.points[0], chunk.points[1]))
    let box = new Set(boxInk())
    let own = started.filter(chunk => box.has(chunk))
    pushInk(input.clear(own.length === started.length ? BOX : own.map(({ points: [x, y] }) => ({ x, y, w: 1, h: 1 }))))
  }

  let boxWritten = () => boxInk().some(inBox)

  /** The pages of the reply that have marks, and the box if there is ink in it. */
  async function takeMessage(): Promise<Message> {
    let content: ContentBlock[] = []
    let bytes = 0
    let add = async (image: typeof boxImage) => {
      let png = encodeImage(await image.capture())
      bytes += png.length
      content.push({ type: "image", source: { type: "base64", media_type: "image/png", data: toBase64(png) } })
    }
    let rows = [...new Set(marks().map(mark => mark.row))].sort((a, b) => a - b)
    let box = boxWritten()
    if (rows.length && reply().kind === "text") content.push({ type: "text", text: "Your last reply, with my writing on it:" })
    for (let row of rows) {
      // In the full view, the reply below the standard page is part of what the user sees.
      let below = marks().some(mark => mark.row === row && inkEnd([mark]) - topOf(row) > STANDARD_END + mark.width)
      setPageImage({ row, view: below ? "full" : view() })
      await add(replyImage)
    }
    if (box) {
      if (rows.length) content.push({ type: "text", text: "My message:" })
      await add(boxImage)
    }
    return { content, bytes }
  }

  /** Forgets the conversation (Claude starts fresh on the next send) and empties the screen. */
  function newChat() {
    chatId++
    asking = false
    claude.newChat()
    show({ kind: "empty" })
    setContext(null)
    mirror.requestPush(PARTS[view()].gauge)
    clear()
  }

  async function send() {
    if (asking) return
    let written = marks().length > 0 || boxWritten()
    if (!written && !unanswered) return flash("Nothing written yet")
    asking = true
    let id = chatId
    let current = () => id === chatId
    try {
      let message = written || !unanswered ? await takeMessage() : unanswered
      if (!current()) return
      if (written) clear()
      unanswered = message
      show({ kind: "thinking" })
      let t0 = performance.now()
      let answer = await claude.ask(message.content, tool => {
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
      mirror.requestPush(PARTS[view()].gauge)
      let seconds = ((performance.now() - t0) / 1000).toFixed(1)
      let tokens = answer.context ? `, context ${formatTokens(answer.context.used)} of ${formatTokens(answer.context.window)} tokens` : ""
      flash(`Reply in ${seconds} s (${Math.round(message.bytes / 1024)} KB image${tokens})`)
    } catch (e) {
      if (current()) show({ kind: "error", text: errorText(e) })
    } finally {
      if (current()) asking = false
    }
  }

  let page = (inWindow: boolean) => (
    <ChatPage
      view={view()}
      reply={reply()}
      marks={marks()}
      chunks={boxInk()}
      live={inWindow ? input.live() : null}
      hover={inWindow ? input.hover() : null}
      canUndo={input.canUndo()}
      canRedo={input.canRedo()}
      canScrollUp={canScroll(-1)}
      canScrollDown={canScroll(1)}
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
        <BoxInk chunks={boxInk()} />
      </boxImage.Capture>
      <replyImage.Capture>
        <view position="absolute" left={-MARKS[pageImage().view].x} top={-MARKS[pageImage().view].y} width={PAGE_W} height={PAGE_H}>
          <d-rect color="#ffffff" />
          <MarkedReply view={pageImage().view} reply={reply()} row={pageImage().row} marks={marks()} />
        </view>
      </replyImage.Capture>

      <Show when={!tablet.setup()} fallback={setupPanel()}>
        <View layout={{ flex: 1, padding: 16, gap: 12 }}>
          <View layout={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <LinkBar tablet={tablet} />
            {tool("Undo", "undo", () => !input.canUndo())}
            {tool("Redo", "redo", () => !input.canRedo())}
            {tool("New chat", "newChat")}
            {tool("Clear", "clear")}
            {tool("Up", "scrollUp", () => !canScroll(-1))}
            {tool("Down", "scrollDown", () => !canScroll(1))}
            <Button variant="secondary" onPress={() => press("view")}>
              {view() === "standard" ? "Full screen" : "Show the box"}
            </Button>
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
