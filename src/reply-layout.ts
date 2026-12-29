// The reply measured for the page: its blocks (prose, drawings, pictures) with their
// heights, and the rows the scroll buttons page by. Text is broken with
// breakLines, the <text> breaker itself, so the rows match what the page draws.

import { breakLines, parseSvg, prepareText, type SvgDocument } from "@solidrt/core"
import type { TextureId } from "@solidrt/core/gpu"
import { RESPONSE, type Row, type PageView } from "./layout.ts"
import { splitReply, svgLabels, type SvgLabel } from "./reply-format.ts"

export type Reply =
  | { kind: "empty" }
  | { kind: "thinking"; label?: string }
  /** `images`: the reply's web pictures by URL, loaded before it is shown (images.ts). */
  | { kind: "text"; text: string; images?: Record<string, ReplyImage> }
  | { kind: "error"; text: string }

/** A web picture as loaded: a texture (already shrunk to fit), an SVG document, or why it failed (a sentence, shown on the page). */
export type ReplyImage =
  | { kind: "bitmap"; texture: TextureId; width: number; height: number }
  | { kind: "svg"; src: string }
  | { kind: "error"; message: string }

/** The page is measured one time for both views: a drawing must have the same size in both, or the ink on it moves. */
const { w: REPLY_W, h: REPLY_H } = RESPONSE.standard

/**
 * Whether the pen can write on what the page shows. In the standard view it can
 * be only a reply. In the full view there is no box, so it is also the empty
 * page and an error. While Claude thinks it is nothing: the reply replaces it.
 */
export function writable(reply: Reply, view: PageView): boolean {
  return reply.kind === "text" || (view === "full" && reply.kind !== "thinking")
}

export const FONT = { fontFamily: "serif", fontSize: 32, lineHeight: 1.35 } as const

/** Space above and below a drawing. */
const FIGURE_GAP = 24
/**
 * A drawing or picture is scaled to the reply's width, but never taller than
 * this: well under a page, so it shares the page with the text around it.
 */
export const FIGURE_MAX_H = Math.round(REPLY_H * 0.65)
/** A picture is never shown bigger than twice its pixels, so a small thumbnail does not turn to mush. */
const PICTURE_MAX_SCALE = 2
/** The caption under a picture (its alt text). */
export const CAPTION_FONT = { fontFamily: "sans", fontSize: 22, lineHeight: 1.3, fontStyle: "italic" } as const
export const CAPTION_GAP = 12

/** A drawing's label, with the top of its line box worked out from where SVG puts `y`. */
export type PlacedLabel = SvgLabel & { top: number }

export type Block =
  /** `gap`: blank space above, included in `height`. */
  | { kind: "text"; text: string; placeholder: boolean; gap: number; height: number }
  | { kind: "svg"; doc: SvgDocument; labels: PlacedLabel[]; w: number; h: number; height: number }
  | { kind: "picture"; texture: TextureId; caption: string; w: number; h: number; height: number }

export type ReplyLayout = { blocks: Block[]; rows: Row[] }

let cached: { reply: Reply; layout: ReplyLayout } | null = null

/** The reply's blocks and rows. The last one is kept, since the page and the scroll buttons ask for the same reply. */
export function replyLayout(reply: Reply): ReplyLayout {
  if (cached?.reply !== reply) cached = { reply, layout: measure(reply) }
  return cached.layout
}

function measure(reply: Reply): ReplyLayout {
  let blocks: Block[] = []
  let rows: Row[] = []
  let addText = (text: string, placeholder: boolean) => {
    // Two text blocks in a row (a note for a missing picture, then prose) are a blank line apart, like paragraphs.
    let gap = blocks.at(-1)?.kind === "text" ? FONT.fontSize * FONT.lineHeight : 0
    if (gap) rows.push({ h: gap })
    let lines = breakLines(prepareText(text, { ...FONT, fontStyle: placeholder ? "italic" : "normal" }), REPLY_W)
    for (let i = 0; i < lines.length; i++) rows.push({ h: (i + 1 < lines.length ? lines.y[i + 1] : lines.totalHeight) - lines.y[i] })
    blocks.push({ kind: "text", text, placeholder, gap, height: gap + lines.totalHeight })
  }

  if (reply.kind === "thinking") addText(reply.label ?? "Thinking…", true)
  else if (reply.kind === "empty") addText("Write your message, then tap send.", true)
  else if (reply.kind === "error") addText(`Something went wrong: ${reply.text}`, false)
  else {
    for (let seg of splitReply(reply.text)) {
      if (seg.kind === "text") {
        addText(seg.text, false)
        continue
      }
      let loaded: ReplyImage | undefined = seg.kind === "image" ? reply.images?.[seg.url] : undefined
      if (seg.kind === "image" && loaded?.kind !== "svg") {
        if (loaded?.kind !== "bitmap") {
          // Not among the loaded ones: images.ts loads only the first few of a reply.
          let reason = loaded?.message ?? "There are too many images in this reply."
          let name = seg.alt.replace(/[.\s]+$/, "")
          addText(name ? `(Image not shown: ${name}. ${reason})` : `(Image not shown. ${reason})`, true)
          continue
        }
        let caption = seg.alt
        let captionH = caption ? breakLines(prepareText(caption, CAPTION_FONT), REPLY_W).totalHeight + CAPTION_GAP : 0
        let scale = Math.min(PICTURE_MAX_SCALE, REPLY_W / loaded.width, (FIGURE_MAX_H - captionH) / loaded.height)
        let w = loaded.width * scale
        let h = loaded.height * scale
        let height = h + captionH + 2 * FIGURE_GAP
        blocks.push({ kind: "picture", texture: loaded.texture, caption, w, h, height })
        rows.push({ h: height, figure: true })
        continue
      }
      let src = seg.kind === "svg" ? seg.src : (loaded as { src: string }).src
      let doc: SvgDocument
      try {
        doc = parseSvg(src, { color: "#000000" })
        if (!(doc.width > 0 && doc.height > 0)) throw new Error("the drawing has no size")
      } catch (e) {
        console.warn(`[chat] drawing not shown: ${e instanceof Error ? e.message : e}`)
        addText("(There was a drawing here that could not be shown.)", true)
        continue
      }
      let scale = Math.min(REPLY_W / doc.width, FIGURE_MAX_H / doc.height)
      let w = doc.width * scale
      let h = doc.height * scale
      let height = h + 2 * FIGURE_GAP
      blocks.push({ kind: "svg", doc, labels: svgLabels(src).map(placeLabel), w, h, height })
      rows.push({ h: height, figure: true })
    }
  }
  return { blocks, rows }
}

/** Where a label's line starts, in the drawing's units: SVG's `y` is the baseline unless dominant-baseline says otherwise. */
function placeLabel(label: SvgLabel): PlacedLabel {
  let font = { fontFamily: label.fontFamily, fontSize: label.fontSize, fontWeight: label.fontWeight, fontStyle: label.fontStyle }
  let lines = breakLines(prepareText(label.text, font), Infinity)
  // The baseline sits `ascent` below the line's top; `height` is ascent plus descent.
  let ascent = lines.length ? lines.ascent[0] : label.fontSize * 0.8
  let height = lines.length ? lines.height[0] : label.fontSize
  let top = label.baseline === "hanging" ? label.y : label.baseline === "middle" ? label.y - height / 2 : label.y - ascent
  return { ...label, top }
}
