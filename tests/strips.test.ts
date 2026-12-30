import { test, expect } from "flux:test"
import { BOX, MARKS, type Row } from "../src/layout.ts"
import type { Mark } from "../src/marks.ts"
import { boxStrip, CONTEXT, inkStrips, MAX_HEIGHT, PADDING, type Strip } from "../src/strips.ts"

const LINE = 43
let lines = (n: number): Row[] => Array.from({ length: n }, () => ({ h: LINE }))
/** A line of ink, 4 pixels wide, from `top` to `bottom`. */
let ink = (top: number, bottom = top + 4): Mark => ({ points: [100, top + 2, 300, bottom - 2], width: 4, eraser: false })
let bottom = (s: Strip) => s.top + s.height

test("without ink there is nothing to send", () => {
  expect(inkStrips([], lines(60))).toEqual([])
})

test("a small mark gives a strip of whole lines around it", () => {
  let [strip, ...more] = inkStrips([ink(1000)], lines(60))
  expect(more).toEqual([])
  expect([strip.top % LINE, strip.height % LINE]).toEqual([0, 0])
  let [above, below] = [1000 - strip.top, bottom(strip) - 1004]
  expect(above >= CONTEXT && above < CONTEXT + LINE).toBe(true)
  expect(below >= CONTEXT && below < CONTEXT + LINE).toBe(true)
})

test("strips that overlap are one, and others stay apart, from top to bottom", () => {
  let near = inkStrips([ink(1200), ink(1000)], lines(60))
  expect(near.length).toBe(1)
  expect(near[0].top <= 1000 - CONTEXT && bottom(near[0]) >= 1204 + CONTEXT).toBe(true)
  let far = inkStrips([ink(2000), ink(500)], lines(60))
  expect(far.length).toBe(2)
  expect(bottom(far[0]) < far[1].top).toBe(true)
})

test("a figure is cut off at the same distance from the ink, with ink on it or next to it", () => {
  let rows: Row[] = [...lines(20), { h: 600, figure: true }, ...lines(3), { h: 500, figure: true }, ...lines(20)]
  let first = { top: 20 * LINE, bottom: 20 * LINE + 600 }
  let second = { top: first.bottom + 3 * LINE, bottom: first.bottom + 3 * LINE + 500 }
  let around = (top: number) => ({ top: top - CONTEXT, height: 4 + 2 * CONTEXT })
  // In the middle of the first figure.
  expect(inkStrips([ink(first.top + 300)], rows)).toEqual([around(first.top + 300)])
  // On the lines between the figures: a part of both.
  expect(inkStrips([ink(first.bottom + 60)], rows)).toEqual([around(first.bottom + 60)])
  // At the end of the second one: the lines below it are whole.
  let [strip] = inkStrips([ink(second.bottom - 20)], rows)
  expect(strip.top).toBe(second.bottom - 20 - CONTEXT)
  expect(bottom(strip)).toBe(second.bottom + 2 * LINE)
})

test("a strip ends with the reply, or with the ink below it", () => {
  let end = 5 * LINE
  expect(bottom(inkStrips([ink(end - 40)], lines(5))[0])).toBe(end)
  expect(bottom(inkStrips([ink(end + 100)], lines(5))[0])).toBe(end + 104 + PADDING)
  // Far below the reply there is only the ink.
  expect(inkStrips([ink(1000)], lines(5))).toEqual([{ top: 1000 - PADDING, height: 4 + 2 * PADDING }])
})

test("a full page of writing is one strip", () => {
  let page = Array.from({ length: 20 }, (_, i) => ink(-40 + i * 87, -40 + i * 87 + 50))
  page.push(ink(MARKS.full.h - 44))
  expect(inkStrips(page, []).length).toBe(1)
  expect(inkStrips([ink(-40, MARKS.full.h - 40)], []).length).toBe(1)
})

test("a strip that is too high for one image is cut between lines and between ink", () => {
  let marks = Array.from({ length: 24 }, (_, i) => ink(i * 100 + 10, i * 100 + 70))
  let strips = inkStrips(marks, lines(60))
  expect(strips.length).toBe(2)
  expect(strips[1].top).toBe(bottom(strips[0]))
  expect(strips[1].top % LINE).toBe(0)
  for (let strip of strips) expect(strip.height <= MAX_HEIGHT + 1).toBe(true)
  expect(marks.some(m => m.points[1] - 2 < strips[1].top && m.points[3] + 2 > strips[1].top)).toBe(false)
  // Ink without a gap is cut all the same.
  for (let strip of inkStrips([ink(0, 5000)], lines(20))) expect(strip.height <= MAX_HEIGHT + 1).toBe(true)
})

test("of the box only the height of the ink is sent, and one pixel around it", () => {
  let pen = (...points: number[]): Mark => ({ points, width: 4, eraser: false })
  let line = pen(300, BOX.y + 100, 400, BOX.y + 150)
  expect(boxStrip([line])).toEqual({ top: 97, height: 56 })
  expect(boxStrip([line, pen(500, BOX.y + 300, 500, BOX.y + 300)])).toEqual({ top: 97, height: 206 })
  // Not outside the box.
  expect(boxStrip([pen(300, 500, 300, BOX.y + 20)])).toEqual({ top: 0, height: 23 })
  expect(boxStrip([pen(300, 500, 400, 500)])).toBe(null)
  // Ink that was erased does not count.
  let eraser = { points: [280, BOX.y + 300, 420, BOX.y + 300], width: 24, eraser: true }
  let gone = pen(300, BOX.y + 300, 400, BOX.y + 300)
  expect(boxStrip([line, gone, eraser])).toEqual({ top: 97, height: 56 })
  expect(boxStrip([gone, eraser])).toBe(null)
})
