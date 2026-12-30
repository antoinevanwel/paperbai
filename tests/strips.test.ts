import { test, expect } from "flux:test"
import { MARKS, type Row } from "../src/layout.ts"
import type { Mark } from "../src/marks.ts"
import { CONTEXT, inkStrips, MAX_HEIGHT, PADDING, type Strip } from "../src/strips.ts"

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

test("a figure is whole on a strip that has a part of it", () => {
  let rows: Row[] = [...lines(20), { h: 600, figure: true }, ...lines(20)]
  let from = 20 * LINE
  let [strip] = inkStrips([ink(from + 300)], rows)
  expect([strip.top <= from, bottom(strip) >= from + 600]).toEqual([true, true])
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
