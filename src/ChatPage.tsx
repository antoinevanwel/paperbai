// The chat screen as the tablet shows it: Claude's reply on top, and the
// rounded input box below it with the icon buttons. The reply is prose,
// drawings (inline SVG from Claude) and pictures, measured in reply-layout.ts.
// A LAYOUT component (the reply is laid-out <text> that wraps), in the tablet's
// portrait pixels: place it in the mirror's Capture, or under a laid-out view
// with designSize={[PAGE_W, PAGE_H]}, which scales it into any box.

import { createMemo, For, Show } from "solid-js"
import { grow, type Rect } from "remlink/rect"
import { Strokes } from "remlink/solidrt"
import type { Chunk, Hover } from "remlink/strokes"
import { PAGE_H, PAGE_W } from "./page"
import type { ContextUsage } from "./claude.ts"
import { formatTokens } from "./format.ts"
import { BOX, BUTTONS, GAUGE, pageEnd, RESPONSE, rowsHeight } from "./layout.ts"
import { CAPTION_FONT, CAPTION_GAP, FONT, replyLayout, type Block, type Reply } from "./reply-layout.ts"

const INK = "#000000"
const DIMMED = "#b4b4b4"

export type ChatPageProps = {
  reply: Reply
  chunks: Chunk[]
  /** The stroke being drawn and the pen's position: for a window only, the tablet shows its own. */
  live?: Chunk | null
  hover?: Hover | null
  canUndo: boolean
  canRedo: boolean
  context: ContextUsage | null
  /** The reply's first shown row (paged by the scroll buttons). */
  scroll: number
}

export function ChatPage(props: ChatPageProps) {
  let layout = createMemo(() => replyLayout(props.reply))
  /** The first row shown, clamped in case the reply changed under the scroll. */
  let first = () => Math.min(props.scroll, Math.max(0, layout().rows.length - 1))
  let end = () => pageEnd(layout().rows, first(), RESPONSE.h)
  let scrolls = () => pageEnd(layout().rows, 0, RESPONSE.h) < layout().rows.length
  let sendFace = grow(BUTTONS.send, 1)
  return (
    <>
      <d-rect x={0} y={0} w={PAGE_W} h={PAGE_H} color="#ffffff" />

      {/* Clipped to whole rows (text lines, drawings), so paging never shows half of one. */}
      <view
        position="absolute"
        left={RESPONSE.x}
        top={RESPONSE.y}
        width={RESPONSE.w}
        height={rowsHeight(layout().rows, first(), end())}
        overflow="hidden"
      >
        <view y={-rowsHeight(layout().rows, 0, first())} width={RESPONSE.w} flexShrink={0} flexDirection="column">
          <For each={layout().blocks}>{block => replyBlock(block)}</For>
        </view>
      </view>

      <Show when={scrolls()}>
        <ChevronIcon rect={BUTTONS.scrollUp} up={true} color={first() > 0 ? INK : DIMMED} />
        <ChevronIcon rect={BUTTONS.scrollDown} up={false} color={end() < layout().rows.length ? INK : DIMMED} />
      </Show>

      {/* The ink, kept to where the tablet draws it: in the box, and not on Send. */}
      <view position="absolute" left={BOX.x} top={BOX.y} width={BOX.w} height={BOX.h} overflow="hidden">
        <d-view x={-BOX.x} y={-BOX.y}>
          <Strokes chunks={props.chunks} live={props.live} hover={props.hover} />
          <d-rect x={sendFace.x} y={sendFace.y} w={sendFace.w} h={sendFace.h} color="#ffffff" />
        </d-view>
      </view>
      <d-rect x={BOX.x} y={BOX.y} w={BOX.w} h={BOX.h} radius={BOX.radius} drawStyle="stroke" strokeWidth={4} color={INK} />

      <SendIcon rect={BUTTONS.send} />
      <UndoIcon rect={BUTTONS.undo} mirrored={false} color={props.canUndo ? INK : DIMMED} />
      <UndoIcon rect={BUTTONS.redo} mirrored={true} color={props.canRedo ? INK : DIMMED} />
      <ClearIcon rect={BUTTONS.clear} />
      <NewChatIcon rect={BUTTONS.newChat} />
      <ExitIcon rect={BUTTONS.exit} />
      <ContextGauge rect={GAUGE} context={props.context} />
    </>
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
          fontStyle={b.placeholder ? "italic" : "normal"}
          color={b.placeholder ? "#8a8a8a" : INK}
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

/** The box's ink alone on white, the box's size: the image Claude reads. DETACHED only. */
export function BoxInk(props: { chunks: Chunk[] }) {
  return (
    <>
      <d-rect x={0} y={0} w={BOX.w} h={BOX.h} color="#ffffff" />
      <d-view x={-BOX.x} y={-BOX.y}>
        <Strokes chunks={props.chunks} />
      </d-view>
    </>
  )
}

/** A trash can, centered in the button. */
function ClearIcon(props: { rect: Rect }) {
  let d = () => {
    let cx = props.rect.x + props.rect.w / 2
    let cy = props.rect.y + props.rect.h / 2
    return [
      `M ${cx - 34} ${cy - 24} L ${cx + 34} ${cy - 24}`, // lid
      `M ${cx - 12} ${cy - 24} L ${cx - 12} ${cy - 36} L ${cx + 12} ${cy - 36} L ${cx + 12} ${cy - 24}`, // handle
      `M ${cx - 25} ${cy - 24} L ${cx - 21} ${cy + 36} L ${cx + 21} ${cy + 36} L ${cx + 25} ${cy - 24}`, // body
      `M ${cx - 8} ${cy - 10} L ${cx - 7} ${cy + 22} M ${cx + 8} ${cy - 10} L ${cx + 7} ${cy + 22}`, // ribs
    ].join(" ")
  }
  return <d-path d={d()} drawStyle="stroke" strokeWidth={7} strokeCap="round" strokeJoin="round" color="#000000" />
}

/** A U-turn arrow pointing left (undo), or right when mirrored (redo). */
function UndoIcon(props: { rect: Rect; mirrored: boolean; color: string }) {
  let d = () => {
    let cx = props.rect.x + props.rect.w / 2
    let cy = props.rect.y + props.rect.h / 2 - 8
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

/** A speech bubble with a plus: start a new conversation. */
function NewChatIcon(props: { rect: Rect }) {
  let c = () => ({ x: props.rect.x + props.rect.w / 2, y: props.rect.y + props.rect.h / 2 - 6 })
  let tail = () => `M ${c().x - 22} ${c().y + 26} L ${c().x - 30} ${c().y + 44} L ${c().x - 4} ${c().y + 26}`
  let plus = () => `M ${c().x} ${c().y - 16} L ${c().x} ${c().y + 10} M ${c().x - 13} ${c().y - 3} L ${c().x + 13} ${c().y - 3}`
  return (
    <>
      <d-rect x={c().x - 40} y={c().y - 34} w={80} h={60} radius={18} drawStyle="stroke" strokeWidth={7} color={INK} />
      <d-path d={tail()} drawStyle="stroke" strokeWidth={7} strokeCap="round" strokeJoin="round" color={INK} />
      <d-path d={plus()} drawStyle="stroke" strokeWidth={7} strokeCap="round" color={INK} />
    </>
  )
}

/** A ring filled by the share of the context window in use, with the token count inside. */
function ContextGauge(props: { rect: Rect; context: ContextUsage | null }) {
  const R = 46
  let cx = () => props.rect.x + props.rect.w / 2
  let cy = () => props.rect.y + props.rect.h / 2
  let share = () => {
    let c = props.context
    return c ? Math.min(1, c.used / c.window) : 0
  }
  let arc = () => {
    let f = share()
    if (f <= 0) return ""
    if (f >= 0.9999) return `M ${cx()} ${cy() - R} A ${R} ${R} 0 1 1 ${cx() - 0.01} ${cy() - R}`
    let a = 2 * Math.PI * Math.max(f, 0.02)
    let ex = cx() + R * Math.sin(a)
    let ey = cy() - R * Math.cos(a)
    return `M ${cx()} ${cy() - R} A ${R} ${R} 0 ${a > Math.PI ? 1 : 0} 1 ${ex} ${ey}`
  }
  return (
    <>
      <d-oval x={cx() - R} y={cy() - R} w={2 * R} h={2 * R} drawStyle="stroke" strokeWidth={8} color="#d0d0d0" />
      <Show when={arc()}>{d => <d-path d={d()} drawStyle="stroke" strokeWidth={8} strokeCap="round" color={INK} />}</Show>
      <d-text anchorX="middle" x={cx()} y={cy() - 16} fontFamily="sans" fontSize={26} fontWeight={600} color={INK}>
        {formatTokens(props.context?.used ?? 0)}
      </d-text>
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
