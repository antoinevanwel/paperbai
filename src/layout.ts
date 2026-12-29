// The chat screen's geometry, in the tablet's portrait pixels (what the pen
// reports and what goes to the tablet). Pure, shared by the page and the input.

import { union, type Rect } from "remlink/rect"
import type { Target } from "remlink/targets"
import { PAGE_H, PAGE_W } from "./page.ts"

/** The bar with the buttons, at the top: the hand that writes is below it. The line under it is part of it. */
export const BAR_H = 128
export const BAR_LINE = 4

/** The standard view has the box, the full view has only the page to write on. */
export type PageView = "standard" | "full"

export type ButtonId = "exit" | "newChat" | "scrollUp" | "scrollDown" | "undo" | "redo" | "clear" | "view" | "send"

/** The bar, left to right, in groups. Exit is far from Send. The gauge is a display, not a button. */
const GROUPS = [["exit"], ["newChat", "gauge"], ["scrollUp", "scrollDown"], ["undo", "redo", "clear"], ["view", "send"]] as const

const EDGE = 40
const SLOT = 112

function barSlots(): Record<ButtonId | "gauge", Rect> {
  let gap = (PAGE_W - 2 * EDGE - GROUPS.flat().length * SLOT) / (GROUPS.length - 1)
  let slots: Partial<Record<ButtonId | "gauge", Rect>> = {}
  let x = EDGE
  for (let group of GROUPS) {
    for (let id of group) {
      slots[id] = { x, y: (BAR_H - BAR_LINE - SLOT) / 2, w: SLOT, h: SLOT }
      x += SLOT
    }
    x += gap
  }
  return slots as Record<ButtonId | "gauge", Rect>
}

export const { gauge: GAUGE, ...BUTTONS } = barSlots()

/** What can be tapped, in both views. */
export const TARGETS: Target<ButtonId>[] = (Object.keys(BUTTONS) as ButtonId[]).map(id => ({ id, rect: BUTTONS[id] }))

const BOX_TOP = 1200
/** The rounded box to write in, in the standard view. */
export const BOX = { x: EDGE, y: BOX_TOP, w: PAGE_W - 2 * EDGE, h: PAGE_H - BOX_TOP - EDGE, radius: 48 }

/** Where the reply is in each view. Only the height differs, so its lines and the ink on them stay the same. */
const MARGIN = 72
const REPLY_TOP = BAR_H + 24
export const RESPONSE = {
  standard: { x: MARGIN, y: REPLY_TOP, w: PAGE_W - 2 * MARGIN, h: BOX.y - 60 - REPLY_TOP },
  full: { x: MARGIN, y: REPLY_TOP, w: PAGE_W - 2 * MARGIN, h: PAGE_H - EDGE - REPLY_TOP },
} satisfies Record<PageView, Rect>

/** Where the pen can write on the reply: nearly the full width. */
const MARKS_EDGE = 16
export const MARKS = {
  standard: { x: MARKS_EDGE, y: BAR_H, w: PAGE_W - 2 * MARKS_EDGE, h: BOX.y - 20 - BAR_H },
  full: { x: MARKS_EDGE, y: BAR_H, w: PAGE_W - 2 * MARKS_EDGE, h: PAGE_H - MARKS_EDGE - BAR_H },
} satisfies Record<PageView, Rect>

/**
 * The reply as a column of rows, top to bottom: each text line is a row, and
 * so is each drawing or picture (with its margins), which is a `figure`.
 */
export type Row = { h: number; figure?: boolean }

/** The row after the last one that is whole on a page starting at `first` (always at least one row). */
export function pageEnd(rows: Row[], first: number, height: number): number {
  let end = first
  let sum = 0
  while (end < rows.length && (end === first || sum + rows[end].h <= height)) sum += rows[end++].h
  return end
}

/**
 * How much of a page starting at `first` shows the reply. A figure that does
 * not fit is cut off at the end of the page, and the next page starts with it.
 * A text line is never cut.
 */
export function shownHeight(rows: Row[], first: number, height: number): number {
  let end = pageEnd(rows, first, height)
  return rows[end]?.figure ? height : rowsHeight(rows, first, end)
}

/** The first row of a page that ends at `end`, as far back as fits (at least one row). */
function pageStartBefore(rows: Row[], end: number, height: number): number {
  let f = end
  let sum = 0
  while (f > 0 && (f === end || sum + rows[f - 1].h <= height)) sum += rows[--f].h
  return f
}

/**
 * The first row shown after paging the reply up (dir -1) or down (+1). The
 * next page starts with the first row that is not whole on this one: a line that
 * is not shown yet, or a figure that is cut off here. So no page starts with a
 * part of a figure, and no line is on two pages. The last page can be partly
 * empty.
 */
export function scrollTarget(first: number, dir: -1 | 1, rows: Row[], height: number): number {
  if (dir < 0) return pageStartBefore(rows, first, height)
  let end = pageEnd(rows, first, height)
  return end < rows.length ? end : first
}

/** An empty row below the reply, about a line high. */
const BLANK: Row = { h: 43 }

/** The height of rows `from` to `to` (exclusive). Below the last row, the page is blank. */
export function rowsHeight(rows: Row[], from: number, to: number): number {
  let sum = 0
  for (let i = from; i < to; i++) sum += (rows[i] ?? BLANK).h
  return sum
}

/** The first row of the last page. */
export function lastPage(rows: Row[], height: number): number {
  return pageStartBefore(rows, rows.length, height)
}

/** The reply's rows, and blank ones below it as far as the ink goes. */
function filledRows(reply: Row[], inkEnd: number): Row[] {
  let rows = [...reply]
  for (let sum = rowsHeight(rows, 0, rows.length); RESPONSE.full.y + sum < inkEnd; sum += BLANK.h) rows.push(BLANK)
  return rows
}

/** The first row of the last page of the full view that the reply, or the ink on it, fills. */
export function lastFilledPage(reply: Row[], inkEnd: number): number {
  return lastPage(filledRows(reply, inkEnd), RESPONSE.full.h)
}

/**
 * The rows that the scroll buttons page by: those of the reply, and blank ones
 * below it. In the full view, there is always a blank page to write on below
 * the last text or ink. In the standard view, there are blank rows only to
 * reach ink that was made in the full view.
 *
 * `inkEnd` is the lowest ink on the reply, in the reply's pixels (marks.ts), or
 * 0. `first` is the first row shown, which must be one of the rows.
 */
export function pageRows(reply: Row[], view: PageView, inkEnd: number, first: number): Row[] {
  let rows: Row[]
  let height = RESPONSE[view].h
  if (view === "full") {
    rows = filledRows(reply, inkEnd)
    // With one line or less, the page is as good as blank already.
    let blank = rows.length > 1 ? height : height - rowsHeight(rows, 0, rows.length)
    for (; blank >= BLANK.h; blank -= BLANK.h) rows.push(BLANK)
  } else {
    rows = [...reply]
    let shown = () => rowsHeight(rows, 0, lastPage(rows, height)) + MARKS.standard.y + MARKS.standard.h
    while (shown() < inkEnd) rows.push(BLANK)
  }
  while (rows.length <= first) rows.push(BLANK)
  return rows
}

/** The parts of the screen that change together, for the mirror's requestPush. The ink gives its own areas. */
export const PARTS = {
  /** The reply: all between the bar and the box with its outline, or all below the bar. */
  reply: {
    standard: { x: 0, y: BAR_H, w: PAGE_W, h: BOX.y - 8 - BAR_H },
    full: { x: 0, y: BAR_H, w: PAGE_W, h: PAGE_H - BAR_H },
  },
  history: union(BUTTONS.undo, BUTTONS.redo)!,
  scroll: union(BUTTONS.scrollUp, BUTTONS.scrollDown)!,
  gauge: GAUGE,
} satisfies Record<string, Rect | Record<PageView, Rect>>
