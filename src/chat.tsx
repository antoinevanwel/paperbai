// The chat: the flow between the tablet and Claude. It lives in the app's root
// layout, so the conversation and the ink stay when the window shows another
// page. The tablet is the real interface: write in the box or on the last
// reply, or anywhere in the full view, tap Send, and the reply comes back onto
// its screen.

import { createEffect, createMemo, createSignal, onSettled, untrack } from "solid-js"
import { encodeImage } from "flux:image"
import { createPageCapture, createTabletInput, createTabletMirror, type TabletLink } from "remlink/solidrt"
import { errorText } from "./notice.ts"
import { PAGE_H, PAGE_W } from "./page.ts"
import { inRect, union, type Rect } from "remlink/rect"
import type { Chunk } from "remlink/strokes"
import { BoxInk, ReplyStrip, TabletPage } from "./components/tablet-page"
import { toBase64, type Claude, type ContentBlock, type ContextUsage, type Readiness } from "./claude.ts"
import { freeImages, imageUrls, loadImages } from "./images.ts"
import { BOX, BUTTONS, lastPage, MARKS, pageRows, PARTS, RESPONSE, rowsHeight, scrollTarget, TARGETS, type ButtonId, type PageView } from "./layout.ts"
import { createInkSorter, erased, inkEnd, markArea } from "./marks.ts"
import { otherPicturesRequest } from "./prompt.ts"
import { otherPictures, replacePictures, splitTranscript } from "./reply-format.ts"
import { replyLayout, statusArea, writable, type Reply, type ReplyImage } from "./reply-layout.ts"
import { boxStrip, inkStrips, type Strip } from "./strips.ts"

/** What the tablet says while Claude uses a tool. */
const TOOL_LABELS: Record<string, string> = { WebSearch: "Searching the web…", WebFetch: "Reading a web page…" }

/** One message to Claude, and the size of its images. */
type Message = { content: ContentBlock[]; bytes: number }

let sameList = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((v, i) => v === b[i])

export type Chat = ReturnType<typeof createChat>

/**
 * Call it in a component body, and mount its `Captures`. `flash` shows a line
 * of text in the window. `onPictures` gets the addresses of the pictures that
 * the chat is about to load. The chat disposes `claude`.
 */
export function createChat({ link, claude, flash, onPictures }: {
  link: TabletLink
  claude: Claude
  flash: (text: string) => void
  onPictures: (urls: string[]) => void
}) {
  let [reply, setReplySignal] = createSignal<Reply>({ kind: "empty" })
  /** The reply's first shown row; every new reply starts at the top. */
  let [scroll, setScroll] = createSignal(0)
  let [context, setContext] = createSignal<ContextUsage | null>(null)
  /** The model of the last answer: Claude Code names it only with a message. */
  let [model, setModel] = createSignal<string | null>(null)
  let [readiness, setReadiness] = createSignal<Readiness | "checking">("checking")
  let [view, setViewSignal] = createSignal<PageView>("standard")
  /** The last message, until Claude answers it: its ink is gone, so an empty box sends it again. */
  let [unanswered, setUnanswered] = createSignal<Message | null>(null)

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
  /** The box's ink alone: the image for Claude. Without ink nothing captures it. */
  let boxImage = createPageCapture(() => ({ width: BOX.w, height: boxPart().height }))
  /** A strip of the reply with its marks: the other image for Claude. */
  let [strip, setStrip] = createSignal<Strip>({ top: 0, height: 1 })
  let replyImage = createPageCapture(() => ({ width: PAGE_W, height: strip().height }))

  /** From y on the screen to y on the reply, when the page starts at `row`. */
  let shift = (row: number, on: PageView) => rowsHeight(replyLayout(untrack(reply)).rows, 0, row) - RESPONSE[on].y
  let sorter = createInkSorter()
  let ink = createMemo(() =>
    sorter.sort(input.finished(), {
      reply: reply(),
      view: view(),
      writable: writable(reply(), view()),
      top: shift(untrack(scroll), view()),
    }),
  )
  // Ink in the box changes nothing on the reply, and the other way around.
  let strokes = createMemo(() => ink().marks, { equals: sameList })
  let boxInk = createMemo(() => ink().box, { equals: sameList })
  let marks = createMemo(() => erased(strokes()))
  /** The part of the box with ink, or null. */
  let writtenBox = createMemo(() => boxStrip(boxInk()))
  let boxPart = () => writtenBox() ?? { top: 0, height: 1 }
  let lowest = createMemo(() => inkEnd(marks()))

  /** What the scroll buttons go through. */
  let rows = createMemo(() => pageRows(replyLayout(reply()).rows, view(), lowest(), scroll()))
  let canScroll = (dir: -1 | 1) => scrollTarget(scroll(), dir, rows(), RESPONSE[view()].h) !== scroll()

  /** Whether there is a conversation to leave. */
  let canNewChat = createMemo(() => reply().kind !== "empty")
  /** Whether clear has something to remove: ink that shows, or a message that failed. In the standard view, the ink on the reply stays. */
  let canClear = createMemo(() => {
    let failed = reply().kind === "error" && unanswered() !== null
    return failed || writtenBox() !== null || (view() === "full" && marks().length > 0)
  })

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

  // The buttons turn gray or black with the first stroke, too: the tablet draws
  // the stroke, but not the icons.
  let history = createMemo(() => `${input.canUndo()} ${input.canRedo()}`)
  createEffect(history, () => mirror.requestPush(PARTS[untrack(view)].history), { defer: true })
  let scrolls = createMemo(() => `${canScroll(-1)} ${canScroll(1)}`)
  createEffect(scrolls, () => mirror.requestPush(PARTS[untrack(view)].scroll), { defer: true })
  createEffect(canClear, () => mirror.requestPush(BUTTONS[untrack(view)].clear), { defer: true })
  createEffect(canNewChat, () => mirror.requestPush(BUTTONS[untrack(view)].newChat), { defer: true })

  /** Whether this reply was paged or changed view: ink can then be at another place than where it was made. */
  let moved = false
  let pushReply = () => mirror.requestPush(PARTS[view()].reply)

  let asking = false
  /** Counts the conversations, so that a reply to an old one is dropped. */
  let chatId = 0

  onSettled(() => {
    void checkClaude()
    return () => claude.dispose()
  })

  async function checkClaude() {
    setReadiness("checking")
    setReadiness(await claude.check())
  }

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
    // These two are gray.
    if ((id === "clear" && !canClear()) || (id === "newChat" && !canNewChat())) return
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
    let last = lastPage(pageRows(replyLayout(reply()).rows, next, lowest(), 0), RESPONSE[next].h)
    // Ink from the box comes onto the page where the box was: the reply does not move under it.
    let stays = next === "full" && boxWritten()
    if (scroll() > last && !stays) setScroll(last)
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
    setUnanswered(null)
    pushInk(input.clear())
  }

  /** Removes the ink in the box, and drops a message that failed. The ink on the reply stays. */
  function clearBox() {
    setUnanswered(null)
    // The strokes that started in the box, also those that undo took away: redo
    // must not bring them back. Ink from the full view can have started where the
    // box is, but it is on the page now.
    pushInk(input.clear(([first]) => sorter.isBox(first) && inRect(BOX, first.points[0], first.points[1])))
  }

  let boxWritten = () => writtenBox() !== null

  /** The strips of the reply that have marks, and the box if there is ink in it. */
  async function takeMessage(): Promise<Message> {
    let content: ContentBlock[] = []
    let bytes = 0
    let add = async (image: typeof boxImage) => {
      let png = encodeImage(await image.capture())
      bytes += png.length
      content.push({ type: "image", source: { type: "base64", media_type: "image/png", data: toBase64(png) } })
    }
    let strips = inkStrips(marks(), replyLayout(reply()).rows)
    let box = boxWritten()
    if (strips.length && reply().kind === "text") content.push({ type: "text", text: "From your last reply, with my writing on it:" })
    for (let next of strips) {
      setStrip(next)
      await add(replyImage)
    }
    if (box) {
      if (strips.length) content.push({ type: "text", text: "My message:" })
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

  let loadPictures = (urls: string[]) => {
    show({ kind: "thinking", label: urls.length === 1 ? "Fetching an image…" : "Fetching images…" })
    onPictures(urls)
    return loadImages(urls)
  }

  /**
   * Asks Claude one time for other pictures in place of those that did not load.
   * Null when that gives nothing: the reply is then shown with the reasons.
   */
  async function askOtherPictures(text: string, images: Record<string, ReplyImage>, onTool: (name: string) => void) {
    let failed = Object.entries(images).flatMap(([url, image]) => (image.kind === "error" ? [{ url, reason: image.message }] : []))
    if (!failed.length) return null
    show({ kind: "thinking", label: failed.length === 1 ? "Looking for another image…" : "Looking for other images…" })
    try {
      let answer = await claude.ask([{ type: "text", text: otherPicturesRequest(failed) }], onTool)
      let found = otherPictures(answer.text)
      let others = new Map(
        failed.flatMap(({ url }, i) => {
          let other = found.get(i + 1)
          return other && !(other.url in images) ? [[url, other] as const] : []
        }),
      )
      return { answer, text: replacePictures(text, others) }
    } catch (e) {
      console.warn(`[chat] no other images: ${errorText(e)}`)
      return null
    }
  }

  async function send() {
    if (asking) return
    let written = marks().length > 0 || boxWritten()
    let again = written ? null : unanswered()
    if (!written && !again) return flash("Nothing written yet")
    asking = true
    let id = chatId
    let current = () => id === chatId
    try {
      let message = again ?? (await takeMessage())
      if (!current()) return
      if (written) clear()
      setUnanswered(message)
      show({ kind: "thinking" })
      let t0 = performance.now()
      let onTool = (tool: string) => {
        let label = TOOL_LABELS[tool]
        let r = reply()
        if (current() && label && !(r.kind === "thinking" && r.label === label)) show({ kind: "thinking", label })
      }
      let answer = await claude.ask(message.content, onTool)
      if (!current()) return
      setUnanswered(null)
      let { transcript, text } = splitTranscript(answer.text)
      // Not on the tablet: the log is where to compare it with what was written.
      console.log(transcript === null ? "[chat] the reply has no transcription" : `[chat] transcription: ${transcript}`)
      let urls = imageUrls(text)
      let images: Record<string, ReplyImage> | undefined
      if (urls.length) {
        images = await loadPictures(urls)
        if (!current()) return freeImages({ kind: "text", text, images })
        let other = await askOtherPictures(text, images, onTool)
        if (!current()) return freeImages({ kind: "text", text, images })
        if (other) {
          answer = other.answer
          text = other.text
          let loaded = images
          let next = imageUrls(text).filter(url => !(url in loaded))
          if (next.length) images = { ...loaded, ...(await loadPictures(next)) }
          if (!current()) return freeImages({ kind: "text", text, images })
        }
      }
      show({ kind: "text", text, images })
      setContext(answer.context)
      setModel(answer.model)
      setReadiness("ready")
      mirror.requestPush(PARTS[view()].gauge)
      let seconds = ((performance.now() - t0) / 1000).toFixed(1)
      flash(`Reply in ${seconds} s (${Math.round(message.bytes / 1024)} KB image)`)
    } catch (e) {
      if (!current()) return
      show({ kind: "error", text: errorText(e) })
      void checkClaude() // the login can be the reason
    } finally {
      if (current()) asking = false
    }
  }

  /** The tablet's screen. In the window it also shows what the tablet draws itself: the stroke in progress, and the pen. */
  function Page(props: { inWindow?: boolean }) {
    return (
      <TabletPage
        view={view()}
        reply={reply()}
        marks={marks()}
        chunks={boxInk()}
        live={props.inWindow ? input.live() : null}
        hover={props.inWindow ? input.hover() : null}
        canNewChat={canNewChat()}
        canUndo={input.canUndo()}
        canRedo={input.canRedo()}
        canClear={canClear()}
        canScrollUp={canScroll(-1)}
        canScrollDown={canScroll(1)}
        context={context()}
        scroll={scroll()}
      />
    )
  }

  /** What the tablet and Claude get as images. It must stay mounted, and it shows nothing in the window. */
  function Captures() {
    return (
      <>
        <mirror.Capture>
          <Page />
        </mirror.Capture>
        <boxImage.Capture>
          <BoxInk strip={boxPart()} chunks={boxInk()} />
        </boxImage.Capture>
        <replyImage.Capture>
          <ReplyStrip strip={strip()} reply={reply()} marks={marks()} />
        </replyImage.Capture>
      </>
    )
  }

  return {
    Page,
    Captures,
    context,
    model,
    /** Whether Claude can answer, as the last check or answer showed. */
    readiness,
    checkClaude,
    /** What Claude does now, as a line of text, or null. */
    activity: () => {
      let r = reply()
      return r.kind === "thinking" ? (r.label ?? "Thinking…") : null
    },
    /** Whether the last message got an error. */
    failed: () => reply().kind === "error",
  }
}
