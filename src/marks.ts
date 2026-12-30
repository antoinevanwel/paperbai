// The pen's ink on Claude's reply, in the reply's own pixels: x of the screen,
// and y from the top of the reply. So a mark stays with its text when the reply
// is paged, and when the view changes. Pure.
//
// The eraser takes ink away, and never the reply under it: a white line, as in
// the box, would cover the text. So its strokes cut the pen's lines.

import { grow, inRect, union, type Rect } from "remlink/rect"
import { inkBox, type Chunk } from "remlink/strokes"
import { BOX, MARKS, type PageView } from "./layout.ts"

/** A line on the reply, in the reply's pixels. */
export type Mark = Chunk

/** A part of a line segment: 0 is its start, 1 its end. */
type Span = [from: number, to: number]

/** What of `chunk` is in the part `on` of the screen, as ink on the reply. `top` is what to add to y of the screen. */
export function marksOf(chunk: Chunk, on: Rect, top: number): Mark[] {
  // The eraser also works from just outside, with its edge.
  let area = chunk.eraser ? grow(on, chunk.width / 2) : on
  return cut(chunk.points, (x0, y0, x1, y1) => {
    let span = meet(between(x0, x1, area.x, area.x + area.w), between(y0, y1, area.y, area.y + area.h))
    return span ? [span] : []
  }).map(points => ({ ...chunk, points: points.map((v, i) => (i % 2 ? v + top : v)) }))
}

/** What the tablet shows when ink is made, or looked at again. */
export type InkPage = {
  /** The reply on the page. It is only compared: ink belongs to the reply that it was made on. */
  reply: object
  view: PageView
  /** Whether the pen can write on the page, next to the box. */
  writable: boolean
  /** What to add to y of the screen to get y on the reply. */
  top: number
}

export type InkSorter = {
  /**
   * Remembers where it put each chunk, so call it with all the chunks each time
   * that they or the page change. A chunk stays at its place on its reply when the
   * reply is paged, and it is gone when another reply comes.
   */
  sort(chunks: Chunk[], page: InkPage): { marks: Mark[]; box: Chunk[] }
  /**
   * Whether `sort` would put the chunk in `box` on the page that it got last. The
   * chunk can be one that it did not get then, or never got: a stroke that undo
   * took away, or the stroke in progress. As in `box`, the chunk was made with the
   * box, but its ink can be on the reply.
   */
  isBox(chunk: Chunk): boolean
}

/** The full view has no box: its ink goes to the page. While Claude thinks it stays, and goes to the reply that comes. */
let takesBox = ({ view, writable }: InkPage) => view === "full" && writable

/** Tells the ink on the reply from the ink in the box. */
export function createInkSorter(): InkSorter {
  /** `box`: the chunk was made with the box, and can have ink in it. */
  let places = new WeakMap<Chunk, { reply: object; marks: Mark[]; box: boolean }>()
  let last: InkPage | null = null

  function sort(chunks: Chunk[], page: InkPage) {
    last = page
    let { reply, view, writable, top } = page
    let marks: Mark[] = []
    let box: Chunk[] = []
    for (let chunk of chunks) {
      let place = places.get(chunk)
      if (!place) {
        place = { reply, marks: writable ? marksOf(chunk, MARKS[view], top) : [], box: view === "standard" }
        places.set(chunk, place)
      }
      // To the page, at the same place on the screen.
      if (place.box && takesBox(page)) {
        place.marks = [...(place.reply === reply ? place.marks : []), ...marksOf(chunk, BOX, top)]
        place.reply = reply
        place.box = false
      }
      if (place.reply === reply) marks.push(...place.marks)
      if (place.box) box.push(chunk)
    }
    return { marks, box }
  }

  function isBox(chunk: Chunk) {
    if (!last || takesBox(last)) return false
    return places.get(chunk)?.box ?? last.view === "standard"
  }

  return { sort, isBox }
}

/** The pen's lines that are left after the eraser's, in drawing order. */
export function erased(marks: Mark[]): Mark[] {
  let out: Mark[] = []
  for (let mark of marks) {
    if (mark.eraser) out = out.flatMap(line => erase(line, mark))
    else out.push(mark)
  }
  return out
}

/** The area that a mark's ink can cover, in the reply's pixels. */
export function markArea(mark: Mark): Rect {
  let area: Rect | null = null
  for (let i = 0; i < mark.points.length; i += 2) area = union(area, inkBox(mark.points[i], mark.points[i + 1]))
  return area!
}

/** The end of the lowest ink, in the reply's pixels, or 0 without ink. */
export function inkEnd(marks: Mark[]): number {
  let end = 0
  for (let { points, width } of marks) for (let i = 1; i < points.length; i += 2) end = Math.max(end, points[i] + width / 2)
  return end
}

/** Whether there is ink of this chunk in the chat box. */
export function inBox(chunk: Chunk): boolean {
  return chunk.points.some((x, i) => i % 2 === 0 && inRect(BOX, x, chunk.points[i + 1]))
}

function erase(line: Mark, eraser: Mark): Mark[] {
  let a = markArea(line)
  let b = markArea(eraser)
  if (a.x >= b.x + b.w || b.x >= a.x + a.w || a.y >= b.y + b.h || b.y >= a.y + a.h) return [line]
  // The round end of what is left just touches the eraser's edge.
  let reach = (eraser.width + line.width) / 2
  let e = eraser.points
  return cut(line.points, (x0, y0, x1, y1) => {
    let gone: Span[] = []
    for (let i = 0; i + 3 < e.length; i += 2) {
      let span = near(x0, y0, x1, y1, e[i], e[i + 1], e[i + 2], e[i + 3], reach)
      if (span) gone.push(span)
    }
    gone.sort((p, q) => p[0] - q[0])
    let left: Span[] = []
    let from = 0
    for (let [start, end] of gone) {
      if (start > from) left.push([from, start])
      from = Math.max(from, end)
    }
    if (from < 1) left.push([from, 1])
    return left
  }).map(points => ({ ...line, points }))
}

/** The pieces of a line that `keep` leaves, given each of its segments. */
function cut(points: number[], keep: (x0: number, y0: number, x1: number, y1: number) => Span[]): number[][] {
  let out: number[][] = []
  /** The piece that reaches the end of the segment before. */
  let open: number[] | null = null
  for (let i = 0; i + 3 < points.length; i += 2) {
    let [x0, y0, x1, y1] = points.slice(i, i + 4)
    let at = (t: number) => (t === 1 ? [x1, y1] : [x0 + t * (x1 - x0), y0 + t * (y1 - y0)])
    let before: number[] | null = open
    open = null
    for (let [from, to] of keep(x0, y0, x1, y1)) {
      if (to <= from) continue
      let piece: number[]
      if (before && from === 0) {
        piece = before
        piece.push(...at(to))
      } else {
        piece = [...at(from), ...at(to)]
        out.push(piece)
      }
      if (to === 1) open = piece
    }
  }
  return out
}

/** Where a value that goes from `v0` to `v1` is from `low` to `high`. */
function between(v0: number, v1: number, low: number, high: number): Span | null {
  if (v0 === v1) return v0 >= low && v0 <= high ? [0, 1] : null
  let a = (low - v0) / (v1 - v0)
  let b = (high - v0) / (v1 - v0)
  return meet([Math.min(a, b), Math.max(a, b)], [0, 1])
}

function meet(a: Span | null, b: Span | null): Span | null {
  if (!a || !b) return null
  let from = Math.max(a[0], b[0])
  let to = Math.min(a[1], b[1])
  return from <= to ? [from, to] : null
}

/** Where the segment 0-1 is within `reach` of the segment a-b: one span, as that area is convex. */
function near(x0: number, y0: number, x1: number, y1: number, ax: number, ay: number, bx: number, by: number, reach: number): Span | null {
  let spans = [inCircle(x0 - ax, y0 - ay, x1 - ax, y1 - ay, reach), inCircle(x0 - bx, y0 - by, x1 - bx, y1 - by, reach)]
  let length = Math.hypot(bx - ax, by - ay)
  if (length > 0) {
    let ux = (bx - ax) / length
    let uy = (by - ay) / length
    let along = (x: number, y: number) => (x - ax) * ux + (y - ay) * uy
    let across = (x: number, y: number) => (y - ay) * ux - (x - ax) * uy
    spans.push(meet(between(along(x0, y0), along(x1, y1), 0, length), between(across(x0, y0), across(x1, y1), -reach, reach)))
  }
  let found = spans.filter(s => s !== null)
  return found.length ? [Math.min(...found.map(s => s[0])), Math.max(...found.map(s => s[1]))] : null
}

/** Where a segment is in the circle of radius `r` around 0,0. */
function inCircle(x0: number, y0: number, x1: number, y1: number, r: number): Span | null {
  let dx = x1 - x0
  let dy = y1 - y0
  let a = dx * dx + dy * dy
  let c = x0 * x0 + y0 * y0 - r * r
  if (a === 0) return c <= 0 ? [0, 1] : null
  let b = x0 * dx + y0 * dy
  let d = b * b - a * c
  if (d < 0) return null
  let root = Math.sqrt(d)
  return meet([(-b - root) / a, (-b + root) / a], [0, 1])
}
