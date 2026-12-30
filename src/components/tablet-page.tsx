// The chat screen as the tablet shows it: Claude's reply with the marks that the
// pen made on it, the action bar with the icon buttons, and the chat box below
// it. The full view has no chat box: the action bar is at the top, and the reply
// below it. The status line is below the action bar in both. The reply is prose,
// drawings (inline SVG from Claude) and pictures, measured in reply-layout.ts.
// A LAYOUT component (the reply is laid-out <text> that wraps), in the tablet's
// portrait pixels: place it in the mirror's Capture, or under a laid-out view
// with designSize={[PAGE_W, PAGE_H]}, which scales it into any box.

import { createMemo, For, Show } from "solid-js"
import type { Rect } from "remlink/rect"
import { Strokes } from "remlink/solidrt"
import type { Chunk, Hover } from "remlink/strokes"
import { PAGE_H, PAGE_W } from "@/page.ts"
import type { ContextUsage } from "@/claude.ts"
import { ACTION_BAR, ACTION_BAR_LINE, BOX, BUTTONS, DIVIDERS, GAUGE, MARKS, RESPONSE, rowsHeight, shownHeight, STATUS, type PageView } from "@/layout.ts"
import type { Mark } from "@/marks.ts"
import type { Strip } from "@/strips.ts"
import { CAPTION_FONT, CAPTION_GAP, FONT, replyLayout, statusFont, statusLine, writable, type Block, type Reply } from "@/reply-layout.ts"

const INK = "#000000"
const DIMMED = "#b4b4b4"
const HINT = "#8a8a8a"

export type TabletPageProps = {
  view: PageView
  reply: Reply
  /** The ink on the reply. */
  marks: Mark[]
  /** The ink that was made with the box: the page shows what is in the box. */
  chunks: Chunk[]
  /** The stroke being drawn and the pen's position: for a window only, the tablet shows its own. */
  live?: Chunk | null
  hover?: Hover | null
  /** The buttons that can do nothing are gray. */
  canNewChat: boolean
  canUndo: boolean
  canRedo: boolean
  canClear: boolean
  canScrollUp: boolean
  canScrollDown: boolean
  context: ContextUsage | null
  /** The reply's first shown row (paged by the scroll buttons). */
  scroll: number
}

export function TabletPage(props: TabletPageProps) {
  let marking = () => writable(props.reply, props.view)
  let boxed = () => props.view === "standard"
  let bar = () => ACTION_BAR[props.view]
  let buttons = () => BUTTONS[props.view]
  // It belongs to the first page of the full view: a page below it has only ink.
  let status = () => (boxed() || props.scroll === 0 ? statusLine(props.reply) : null)
  return (
    <>
      <d-rect x={0} y={0} w={PAGE_W} h={PAGE_H} color="#ffffff" />

      <MarkedReply
        view={props.view}
        reply={props.reply}
        row={props.scroll}
        marks={props.marks}
        live={marking() ? props.live : null}
        hover={marking() ? props.hover : null}
      />

      {/* The ink, kept to where the tablet draws it. The full view can have some too, while Claude thinks. */}
      <view position="absolute" left={BOX.x} top={BOX.y} width={BOX.w} height={BOX.h} overflow="hidden">
        <d-view x={-BOX.x} y={-BOX.y}>
          <Strokes chunks={props.chunks} live={boxed() ? props.live : null} hover={boxed() ? props.hover : null} />
        </d-view>
      </view>

      <Show when={status()}>
        {text => (
          <view
            position="absolute"
            left={STATUS[props.view].x}
            top={STATUS[props.view].y}
            width={STATUS[props.view].w}
            height={STATUS[props.view].h}
            overflow="hidden"
          >
            <text {...statusFont(props.reply)} color={props.reply.kind === "error" ? INK : HINT}>
              {text()}
            </text>
          </view>
        )}
      </Show>

      {/* The line above the action bar is there only with the reply above it. */}
      <Show when={boxed()}>
        <d-rect x={0} y={bar().y} w={PAGE_W} h={ACTION_BAR_LINE} color={INK} />
      </Show>
      <d-rect x={0} y={bar().y + bar().h - ACTION_BAR_LINE} w={PAGE_W} h={ACTION_BAR_LINE} color={INK} />
      <For each={DIVIDERS[props.view]}>{line => <d-rect {...line} color={DIMMED} />}</For>
      <ExitIcon rect={buttons().exit} />
      <NewChatIcon rect={buttons().newChat} color={props.canNewChat ? INK : DIMMED} />
      <ContextGauge rect={GAUGE[props.view]} context={props.context} />
      <UndoIcon rect={buttons().undo} mirrored={false} color={props.canUndo ? INK : DIMMED} />
      <UndoIcon rect={buttons().redo} mirrored={true} color={props.canRedo ? INK : DIMMED} />
      <ClearIcon rect={buttons().clear} color={props.canClear ? INK : DIMMED} />
      <ChevronIcon rect={buttons().scrollUp} up={true} color={props.canScrollUp ? INK : DIMMED} />
      <ChevronIcon rect={buttons().scrollDown} up={false} color={props.canScrollDown ? INK : DIMMED} />
      <ViewIcon rect={buttons().view} full={!boxed()} />
      <SendIcon rect={buttons().send} />
    </>
  )
}

type MarkedReplyProps = {
  view: PageView
  reply: Reply
  /** The first row shown. */
  row: number
  marks: Mark[]
  live?: Chunk | null
  hover?: Hover | null
}

/** A page of the reply with the marks on it, where the screen has it. A LAYOUT component. */
function MarkedReply(props: MarkedReplyProps) {
  let layout = createMemo(() => replyLayout(props.reply))
  let area = () => RESPONSE[props.view]
  let marks = () => MARKS[props.view]
  let top = () => rowsHeight(layout().rows, 0, props.row)
  return (
    <>
      {/* Clipped to whole text lines. A drawing or picture can be cut off at the end of the page. */}
      <view
        position="absolute"
        left={area().x}
        top={area().y}
        width={area().w}
        height={shownHeight(layout().rows, props.row, area().h)}
        overflow="hidden"
      >
        <view y={-top()} width={area().w} flexShrink={0} flexDirection="column">
          <For each={layout().blocks}>{block => replyBlock(block)}</For>
        </view>
      </view>

      {/* The ink, kept to where the tablet draws it. */}
      <view position="absolute" left={marks().x} top={marks().y} width={marks().w} height={marks().h} overflow="hidden">
        <d-view x={-marks().x} y={-marks().y}>
          <d-view y={area().y - top()}>
            <Strokes chunks={props.marks} />
          </d-view>
          <Strokes chunks={[]} live={props.live} hover={props.hover} />
        </d-view>
      </view>
    </>
  )
}

/** A strip of the reply with the marks on it, on white: the image Claude reads. A LAYOUT component. */
export function ReplyStrip(props: { strip: Strip; reply: Reply; marks: Mark[] }) {
  return (
    <view position="absolute" left={0} top={0} width={PAGE_W} height={props.strip.height} overflow="hidden">
      <d-rect color="#ffffff" />
      {/* The reply is at the same place, and as wide, in both views. */}
      <view position="absolute" left={RESPONSE.standard.x} top={0} y={-props.strip.top} width={RESPONSE.standard.w} flexDirection="column">
        <For each={replyLayout(props.reply).blocks}>{block => replyBlock(block)}</For>
      </view>
      <d-view y={-props.strip.top}>
        <Strokes chunks={props.marks} />
      </d-view>
    </view>
  )
}

/**
 * One block of the reply: a paragraph run, or a drawing or picture centered in its row.
 * Its height is the measured one, so the rows line up. A block never changes
 * (a new reply is new blocks), so this is a plain function over the value.
 */
function replyBlock(b: Block) {
  if (b.kind === "text") {
    return (
      <view height={b.height} paddingTop={b.gap} flexShrink={0}>
        <text
          fontFamily={FONT.fontFamily}
          fontSize={FONT.fontSize}
          lineHeight={FONT.lineHeight}
          fontStyle={b.note ? "italic" : "normal"}
          color={b.note ? HINT : INK}
        >
          {b.text}
        </text>
      </view>
    )
  }
  if (b.kind === "picture") {
    return (
      <view height={b.height} flexShrink={0} alignItems="center" justifyContent="center" gap={CAPTION_GAP}>
        <texture src={b.texture} width={b.w} height={b.h} />
        <Show when={b.caption}>
          <text
            fontFamily={CAPTION_FONT.fontFamily}
            fontSize={CAPTION_FONT.fontSize}
            lineHeight={CAPTION_FONT.lineHeight}
            fontStyle={CAPTION_FONT.fontStyle}
            color="#555555"
            textAlign="center"
          >
            {b.caption}
          </text>
        </Show>
      </view>
    )
  }
  return (
    <view height={b.height} flexShrink={0} alignItems="center" justifyContent="center">
      <view width={b.w} height={b.h} designSize={[b.doc.width, b.doc.height]} repaintBoundary={true}>
        <For each={b.doc.draws}>{draw => <d-path {...draw} />}</For>
        <For each={b.labels}>
          {label => (
            <d-text
              anchorX={label.anchor}
              x={label.x}
              y={label.top}
              fontFamily={label.fontFamily}
              fontSize={label.fontSize}
              fontWeight={label.fontWeight}
              fontStyle={label.fontStyle}
              color={label.color}
            >
              {label.text}
            </d-text>
          )}
        </For>
      </view>
    </view>
  )
}

/** The box's ink alone on white, over the height of the strip: the image Claude reads. DETACHED only. */
export function BoxInk(props: { strip: Strip; chunks: Chunk[] }) {
  return (
    <>
      <d-rect x={0} y={0} w={BOX.w} h={props.strip.height} color="#ffffff" />
      <d-view x={-BOX.x} y={-BOX.y - props.strip.top}>
        <Strokes chunks={props.chunks} />
      </d-view>
    </>
  )
}

/** An eraser on a line: remove all ink. */
function ClearIcon(props: { rect: Rect; color: string }) {
  let d = () => {
    // Drawn on a 24-unit grid centered on the button, at 3 px a unit.
    let p = (x: number, y: number) => `${props.rect.x + props.rect.w / 2 + (x - 12) * 3} ${props.rect.y + props.rect.h / 2 + (y - 12) * 3}`
    return [
      `M ${p(7, 21)} L ${p(2.7, 16.7)} Q ${p(1, 15)} ${p(2.7, 13.3)} L ${p(12.3, 3.7)} Q ${p(14, 2)} ${p(15.7, 3.7)}`, // the end that erases, and up
      `L ${p(21.3, 9.3)} Q ${p(23, 11)} ${p(21.3, 12.7)} L ${p(13, 21)}`, // the other end, and down
      `M ${p(7.5, 8.5)} L ${p(16.5, 17.5)} M ${p(7, 21)} L ${p(22, 21)}`, // the sleeve's edge, and the line
    ].join(" ")
  }
  return <d-path d={d()} drawStyle="stroke" strokeWidth={7} strokeCap="round" strokeJoin="round" color={props.color} />
}

/** Four corners: pointing out to the full view, and in to go back. */
function ViewIcon(props: { rect: Rect; full: boolean }) {
  let d = () => {
    let cx = props.rect.x + props.rect.w / 2
    let cy = props.rect.y + props.rect.h / 2
    // The bend of each corner, and where its two lines end.
    let [bend, end] = props.full ? [12, 32] : [32, 12]
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]]
      .map(([x, y]) => `M ${cx + x * end} ${cy + y * bend} L ${cx + x * bend} ${cy + y * bend} L ${cx + x * bend} ${cy + y * end}`)
      .join(" ")
  }
  return <d-path d={d()} drawStyle="stroke" strokeWidth={7} strokeCap="round" strokeJoin="round" color={INK} />
}

/** A U-turn arrow pointing left (undo), or right when mirrored (redo). */
function UndoIcon(props: { rect: Rect; mirrored: boolean; color: string }) {
  let d = () => {
    let cx = props.rect.x + props.rect.w / 2
    let cy = props.rect.y + props.rect.h / 2 - 1
    let k = props.mirrored ? -1 : 1
    let x = (dx: number) => cx + k * dx
    let sweep = props.mirrored ? 0 : 1
    return [
      `M ${x(-34)} ${cy - 14} L ${x(8)} ${cy - 14} A 24 24 0 0 ${sweep} ${x(8)} ${cy + 34} L ${x(-14)} ${cy + 34}`,
      `M ${x(-16)} ${cy - 32} L ${x(-34)} ${cy - 14} L ${x(-16)} ${cy + 4}`,
    ].join(" ")
  }
  return <d-path d={d()} drawStyle="stroke" strokeWidth={7} strokeCap="round" strokeJoin="round" color={props.color} />
}

/** An arrow leaving an open box: exit back to the tablet's own UI. */
function ExitIcon(props: { rect: Rect }) {
  let d = () => {
    let cx = props.rect.x + props.rect.w / 2
    let cy = props.rect.y + props.rect.h / 2
    return [
      `M ${cx + 4} ${cy - 32} L ${cx - 32} ${cy - 32} L ${cx - 32} ${cy + 32} L ${cx + 4} ${cy + 32}`, // the open box
      `M ${cx - 10} ${cy} L ${cx + 34} ${cy} M ${cx + 18} ${cy - 16} L ${cx + 34} ${cy} L ${cx + 18} ${cy + 16}`, // the arrow
    ].join(" ")
  }
  return <d-path d={d()} drawStyle="stroke" strokeWidth={7} strokeCap="round" strokeJoin="round" color={INK} />
}

/** A page with a folded corner and a plus: start a new conversation. */
function NewChatIcon(props: { rect: Rect; color: string }) {
  let d = () => {
    let p = (x: number, y: number) => `${props.rect.x + props.rect.w / 2 + x} ${props.rect.y + props.rect.h / 2 + y}`
    return [
      `M ${p(8, -32)} L ${p(-18, -32)} Q ${p(-26, -32)} ${p(-26, -24)} L ${p(-26, 24)} Q ${p(-26, 32)} ${p(-18, 32)}`, // top and left
      `L ${p(18, 32)} Q ${p(26, 32)} ${p(26, 24)} L ${p(26, -14)} Z`, // bottom, right, and the cut corner
      `M ${p(8, -32)} L ${p(8, -14)} L ${p(26, -14)}`, // the fold
      `M ${p(0, -5)} L ${p(0, 21)} M ${p(-13, 8)} L ${p(13, 8)}`, // the plus
    ].join(" ")
  }
  return <d-path d={d()} drawStyle="stroke" strokeWidth={7} strokeCap="round" strokeJoin="round" color={props.color} />
}

/** A ring filled by the share of the context window in use: empty before the first reply. */
function ContextGauge(props: { rect: Rect; context: ContextUsage | null }) {
  const R = 32
  let cx = () => props.rect.x + props.rect.w / 2
  let cy = () => props.rect.y + props.rect.h / 2
  let arc = (context: ContextUsage) => {
    // At least a dot, and never the full turn, which an arc cannot draw.
    let a = 2 * Math.PI * Math.min(0.9999, Math.max(0.02, context.used / context.window))
    return `M ${cx()} ${cy() - R} A ${R} ${R} 0 ${a > Math.PI ? 1 : 0} 1 ${cx() + R * Math.sin(a)} ${cy() - R * Math.cos(a)}`
  }
  return (
    <>
      <d-oval x={cx() - R} y={cy() - R} w={2 * R} h={2 * R} drawStyle="stroke" strokeWidth={3} color={DIMMED} />
      <Show when={props.context}>
        {context => <d-path d={arc(context())} drawStyle="stroke" strokeWidth={7} strokeCap="round" color={INK} />}
      </Show>
    </>
  )
}

/** A paper plane, the usual "send" mark: an outlined dart with its fold line. */
function SendIcon(props: { rect: Rect }) {
  let d = () => {
    // Drawn on a 24-unit grid centered on the button, at 3 px a unit.
    let p = (x: number, y: number) => `${props.rect.x + props.rect.w / 2 + (x - 12) * 3} ${props.rect.y + props.rect.h / 2 + (y - 12) * 3}`
    return `M ${p(22, 2)} L ${p(15, 22)} L ${p(11, 13)} L ${p(2, 9)} Z M ${p(22, 2)} L ${p(11, 13)}`
  }
  return <d-path d={d()} drawStyle="stroke" strokeWidth={7} strokeCap="round" strokeJoin="round" color={INK} />
}

/** A chevron pointing up or down: page the reply. */
function ChevronIcon(props: { rect: Rect; up: boolean; color: string }) {
  let d = () => {
    let cx = props.rect.x + props.rect.w / 2
    let cy = props.rect.y + props.rect.h / 2
    let k = props.up ? 1 : -1
    return `M ${cx - 30} ${cy + k * 15} L ${cx} ${cy - k * 15} L ${cx + 30} ${cy + k * 15}`
  }
  return <d-path d={d()} drawStyle="stroke" strokeWidth={7} strokeCap="round" strokeJoin="round" color={props.color} />
}
