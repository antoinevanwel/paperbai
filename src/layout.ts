// The chat screen's geometry, in the tablet's portrait pixels (what the pen
// reports and what goes to the tablet). Pure, shared by the page and the input.

import { union, type Rect } from "remlink/rect"
import type { Target } from "remlink/targets"
import { PAGE_H, PAGE_W } from "./page.ts"

const MARGIN = 72

/**
 * The bottom band: a column of controls on the left (undo, redo, new chat, the
 * context gauge, top to bottom) and the rounded input box beside it, with clear
 * and send in its right corners.
 * The response area is above the band.
 */
const EDGE = 40
const BAND_TOP = 1200
const BAND_H = PAGE_H - BAND_TOP - EDGE
const SIDE = 112
const SIDE_GAP = 24

export const BOX = { x: EDGE + SIDE + SIDE_GAP, y: BAND_TOP, w: PAGE_W - 2 * EDGE - SIDE - SIDE_GAP, h: BAND_H, radius: 48 }

export type ButtonId = "send" | "clear" | "undo" | "redo" | "newChat" | "exit" | "scrollUp" | "scrollDown"

/** Exit, in the top-right corner: hands the tablet back to its own UI. */
const EXIT: Rect = { x: PAGE_W - EDGE - SIDE, y: EDGE, w: SIDE, h: SIDE }

/** The reply text, kept clear of the exit button on its right. */
export const RESPONSE = { x: MARGIN, y: MARGIN, w: EXIT.x - 16 - MARGIN, h: BOX.y - 60 - MARGIN }

/** Where the pen can write on the reply: the full width, also around the exit and scroll buttons. */
const MARKS_EDGE = 16
export const MARKS: Rect = { x: MARKS_EDGE, y: MARKS_EDGE, w: PAGE_W - 2 * MARKS_EDGE, h: BOX.y - 20 - MARKS_EDGE }

const SLOTS = 4

/** One of the side column's equal slots, top to bottom. */
function sideSlot(i: number): Rect {
  let slot = BAND_H / SLOTS
  return { x: EDGE, y: Math.round(BAND_TOP + i * slot + (slot - SIDE) / 2), w: SIDE, h: SIDE }
}

/** The context gauge: a display, not a button. */
export const GAUGE = sideSlot(3)

/** Send sits in the box's bottom-right corner. */
const BUTTON = SIDE
const BUTTON_PAD = 24
const BUTTON_Y = BOX.y + BOX.h - BUTTON_PAD - BUTTON

/** Clear sits in the box's top-right corner, centered above Send. It is smaller, to leave room to write. */
const CLEAR = 88
const CLEAR_PAD = BUTTON_PAD + (BUTTON - CLEAR) / 2

/** Scroll up and down: stacked at the bottom of the right column, beside the reply's last lines. */
const SCROLL_DOWN: Rect = { x: EXIT.x, y: RESPONSE.y + RESPONSE.h - SIDE, w: SIDE, h: SIDE }
const SCROLL_UP: Rect = { ...SCROLL_DOWN, y: SCROLL_DOWN.y - SIDE - SIDE_GAP }

export const BUTTONS: Record<ButtonId, Rect> = {
  undo: sideSlot(0),
  redo: sideSlot(1),
  clear: { x: BOX.x + BOX.w - CLEAR_PAD - CLEAR, y: BOX.y + CLEAR_PAD, w: CLEAR, h: CLEAR },
  newChat: sideSlot(2),
  exit: EXIT,
  scrollUp: SCROLL_UP,
  scrollDown: SCROLL_DOWN,
  send: { x: BOX.x + BOX.w - BUTTON_PAD - BUTTON, y: BUTTON_Y, w: BUTTON, h: BUTTON },
}

/**
 * The reply as a column of rows, top to bottom: each text line is a row, and
 * so is each drawing (with its margins). A page shows whole rows only.
 */
export type Row = { h: number; line: boolean }

/** The row after the last one that fits on a page starting at `first` (always at least one row). */
export function pageEnd(rows: Row[], first: number, height: number): number {
  let end = first
  let sum = 0
  while (end < rows.length && (end === first || sum + rows[end].h <= height)) sum += rows[end++].h
  return end
}

/** The first row of a page that ends at `end`, as far back as fits (at least one row). */
function pageStartBefore(rows: Row[], end: number, height: number): number {
  let f = end
  let sum = 0
  while (f > 0 && (f === end || sum + rows[f - 1].h <= height)) sum += rows[--f].h
  return f
}

/**
 * The first row shown after paging the reply up (dir -1) or down (+1) by a
 * page. A text line at the page's edge stays in view, for context; the last
 * page is kept full.
 */
export function scrollTarget(first: number, dir: -1 | 1, rows: Row[], height: number): number {
  if (dir > 0) {
    let end = pageEnd(rows, first, height)
    if (end >= rows.length) return first
    let next = end - 1 > first && rows[end - 1].line ? end - 1 : end
    return Math.max(first, Math.min(next, pageStartBefore(rows, rows.length, height)))
  }
  if (first <= 0) return 0
  let end = rows[first].line ? first + 1 : first
  return Math.max(0, Math.min(first - 1, pageStartBefore(rows, end, height)))
}

/** The height of rows `from` to `to` (exclusive). */
export function rowsHeight(rows: Row[], from: number, to: number): number {
  let sum = 0
  for (let i = from; i < to; i++) sum += rows[i].h
  return sum
}

/** What can be tapped now. The scroll buttons are there only for a reply longer than a page. */
export function targets(scrolls: boolean): Target<ButtonId>[] {
  let ids = (Object.keys(BUTTONS) as ButtonId[]).filter(id => scrolls || (id !== "scrollUp" && id !== "scrollDown"))
  return ids.map(id => ({ id, rect: BUTTONS[id] }))
}

/** The parts of the page that change together, for the mirror's requestPush. The ink gives its own areas. */
export const PARTS = {
  /** The reply with its scroll buttons: all above the box and its outline. */
  reply: { x: 0, y: 0, w: PAGE_W, h: BOX.y - 8 },
  history: union(BUTTONS.undo, BUTTONS.redo)!,
  gauge: GAUGE,
} satisfies Record<string, Rect>
