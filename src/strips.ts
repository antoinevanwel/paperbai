// What Claude sees of a marked reply. The reply is one tall sheet, however it is
// paged on the tablet, and Claude gets the strips of it that have ink: the full
// width, with some lines above and below the ink. Pure.

import { MARKS, RESPONSE, rowsHeight, type Row } from "./layout.ts"
import type { Mark } from "./marks.ts"

/** A part of the reply over the full width of the screen, in the reply's pixels: whole numbers. */
export type Strip = { top: number; height: number }

/** What a strip shows of the reply above and below the ink: about two lines of text. Ink that is closer together than twice this is in one strip. */
export const CONTEXT = 86
/** The white around ink where there is no reply to show. */
export const PADDING = 24
/** The top of the sheet: the pen can write a little above the first line. */
const SHEET_TOP = MARKS.standard.y - RESPONSE.standard.y
/** A higher image would be made smaller for Claude, and hard to read. A full page of writing fits. */
export const MAX_HEIGHT = MARKS.full.h + 2 * PADDING

type Span = { top: number; bottom: number }

/** The strips with ink, from top to bottom. They do not overlap, and do not cut a line of text or a figure. */
export function inkStrips(marks: Mark[], rows: Row[]): Strip[] {
  let edges = [0]
  for (let row of rows) edges.push(edges.at(-1)! + row.h)
  let end = rowsHeight(rows, 0, rows.length)
  let ink = marks.map(inkSpan).sort((a, b) => a.top - b.top)

  let strips: { top: number; bottom: number; ink: Span }[] = []
  for (let span of ink) {
    let top = span.top - CONTEXT
    let bottom = span.bottom + CONTEXT
    // To whole rows, where there are rows.
    if (top > 0 && top < end) top = edges.findLast(y => y <= top)!
    if (bottom > 0 && bottom < end) bottom = edges.find(y => y >= bottom)!
    let last = strips.at(-1)
    if (last && top <= last.bottom) {
      last.bottom = Math.max(last.bottom, bottom)
      last.ink.bottom = Math.max(last.ink.bottom, span.bottom)
    } else strips.push({ top, bottom, ink: { ...span } })
  }

  return strips.flatMap(strip => {
    // Below the reply there is nothing to show around the ink.
    let top = Math.max(SHEET_TOP, strip.top >= end ? strip.ink.top - PADDING : strip.top)
    let bottom = Math.min(strip.bottom, Math.max(end, strip.ink.bottom + PADDING))
    return split({ top, bottom }, ink, edges)
      .filter(part => ink.some(span => span.top < part.bottom && span.bottom > part.top))
      .map(part => ({ top: Math.floor(part.top), height: Math.ceil(part.bottom) - Math.floor(part.top) }))
  })
}

/** Cuts what is too high for one image: between two rows, and between the ink if possible. */
function split({ top, bottom }: Span, ink: Span[], edges: number[]): Span[] {
  let cuts = [...edges]
  for (let y = edges.at(-1)! + 8; y < bottom; y += 8) cuts.push(y)
  let out: Span[] = []
  while (bottom - top > MAX_HEIGHT) {
    // A figure is lower than half an image, so there is always a cut.
    let near = cuts.filter(y => y > top + MAX_HEIGHT / 2 && y <= top + MAX_HEIGHT)
    let cut = near.findLast(y => !ink.some(span => span.top < y && span.bottom > y)) ?? near.at(-1)!
    out.push({ top, bottom: cut })
    top = cut
  }
  return [...out, { top, bottom }]
}

function inkSpan({ points, width }: Mark): Span {
  let top = Infinity
  let bottom = -Infinity
  for (let i = 1; i < points.length; i += 2) {
    top = Math.min(top, points[i])
    bottom = Math.max(bottom, points[i])
  }
  return { top: top - width / 2, bottom: bottom + width / 2 }
}
