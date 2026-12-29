// The chat screen's geometry, in the tablet's portrait pixels (what the pen
// reports and what goes to the tablet). Pure, shared by the page and the input.

import { union, type Rect } from "remlink/rect"
import type { Target } from "remlink/targets"
import { PAGE_H, PAGE_W } from "./page.ts"

/** The standard view has the chat box, the full view has only the page to write on. */
export type PageView = "standard" | "full"

/** The action bar, with the buttons: right above the chat box, or at the top without one. Its lines are part of it. */
const ACTION_BAR_H = 128
export const ACTION_BAR_LINE = 4
export const ACTION_BAR = {
  standard: { x: 0, y: 1072, w: PAGE_W, h: ACTION_BAR_H },
  full: { x: 0, y: 0, w: PAGE_W, h: ACTION_BAR_H },
} satisfies Record<PageView, Rect>

export type ButtonId = "exit" | "newChat" | "scrollUp" | "scrollDown" | "undo" | "redo" | "clear" | "view" | "send"

/** The action bar, left to right, in groups. Exit is far from Send. The gauge is a display, not a button. */
const GROUPS = [["exit"], ["newChat", "gauge"], ["scrollUp", "scrollDown"], ["undo", "redo", "clear"], ["view", "send"]] as const

const EDGE = 40
const SLOT = 112

function barSlots(bar: Rect): Record<ButtonId | "gauge", Rect> {
  let gap = (PAGE_W - 2 * EDGE - GROUPS.flat().length * SLOT) / (GROUPS.length - 1)
  let slots: Partial<Record<ButtonId | "gauge", Rect>> = {}
  let x = EDGE
  for (let group of GROUPS) {
    for (let id of group) {
      slots[id] = { x, y: bar.y + (bar.h - SLOT) / 2, w: SLOT, h: SLOT }
      x += SLOT
    }
    x += gap
  }
  return slots as Record<ButtonId | "gauge", Rect>
}

const { gauge: standardGauge, ...standardButtons } = barSlots(ACTION_BAR.standard)
const { gauge: fullGauge, ...fullButtons } = barSlots(ACTION_BAR.full)
export const GAUGE = { standard: standardGauge, full: fullGauge } satisfies Record<PageView, Rect>
export const BUTTONS = { standard: standardButtons, full: fullButtons } satisfies Record<PageView, Record<ButtonId, Rect>>

let targets = (view: PageView): Target<ButtonId>[] => (Object.keys(BUTTONS[view]) as ButtonId[]).map(id => ({ id, rect: BUTTONS[view][id] }))
/** What can be tapped. */
export const TARGETS = { standard: targets("standard"), full: targets("full") } satisfies Record<PageView, Target<ButtonId>[]>

/** The chat box, to write in: all below the action bar, in the standard view. */
const BOX_TOP = ACTION_BAR.standard.y + ACTION_BAR_H
export const BOX: Rect = { x: 0, y: BOX_TOP, w: PAGE_W, h: PAGE_H - BOX_TOP }

/** Where the reply is in each view. Its width is the same, so its lines and the ink on them stay the same. */
const MARGIN = 72
/** The space above the first line. */
const TOP = 40
const FULL_TOP = ACTION_BAR_H + TOP
export const RESPONSE = {
  standard: { x: MARGIN, y: TOP, w: PAGE_W - 2 * MARGIN, h: ACTION_BAR.standard.y - 24 - TOP },
  full: { x: MARGIN, y: FULL_TOP, w: PAGE_W - 2 * MARGIN, h: PAGE_H - EDGE - FULL_TOP },
} satisfies Record<PageView, Rect>

/** Where the status line is: below the action bar. An error can take more than one line. */
export const STATUS = {
  standard: { x: MARGIN, y: BOX.y + TOP, w: PAGE_W - 2 * MARGIN, h: BOX.h - 2 * TOP },
  full: RESPONSE.full,
} satisfies Record<PageView, Rect>

/** Where the pen can write on the reply: all above or below the action bar. */
export const MARKS = {
  standard: { x: 0, y: 0, w: PAGE_W, h: ACTION_BAR.standard.y },
  full: { x: 0, y: ACTION_BAR_H, w: PAGE_W, h: PAGE_H - ACTION_BAR_H },
} satisfies Record<PageView, Rect>

/** The end of a standard page, from the top of the reply. */
export const STANDARD_END = MARKS.standard.y + MARKS.standard.h - RESPONSE.standard.y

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
 * not fit is cut off at the end of the page.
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
 * The first row shown after scrolling the reply up (dir -1) or down (+1) by
 * half a page, or a little less, as a page starts with a whole row. A figure
 * is one row: a scroll stops at its start, and takes all of it if it is higher
 * than half a page. So each figure is whole on some page. The last page can be
 * partly empty.
 */
export function scrollTarget(first: number, dir: -1 | 1, rows: Row[], height: number): number {
  if (dir < 0) return pageStartBefore(rows, first, height / 2)
  return pageEnd(rows, first, height) < rows.length ? pageEnd(rows, first, height / 2) : first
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
  for (let sum = rowsHeight(rows, 0, rows.length); sum < inkEnd; sum += BLANK.h) rows.push(BLANK)
  return rows
}

/** The first row of the last page of the full view that the reply, or the ink on it, fills. */
export function lastFilledPage(reply: Row[], inkEnd: number): number {
  return lastPage(filledRows(reply, inkEnd), RESPONSE.full.h)
}

/**
 * The rows that the scroll buttons go through: those of the reply, and blank ones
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
    let shown = () => rowsHeight(rows, 0, lastPage(rows, height)) + STANDARD_END
    while (shown() < inkEnd) rows.push(BLANK)
  }
  while (rows.length <= first) rows.push(BLANK)
  return rows
}

/** The parts of the screen that change together, for the mirror's requestPush. The ink and the status line give their own areas. */
let parts = (view: PageView) => ({
  /** The reply: all above the action bar, or all below it. */
  reply: MARKS[view],
  history: union(BUTTONS[view].undo, BUTTONS[view].redo)!,
  scroll: union(BUTTONS[view].scrollUp, BUTTONS[view].scrollDown)!,
  gauge: GAUGE[view],
})
export const PARTS = { standard: parts("standard"), full: parts("full") }
