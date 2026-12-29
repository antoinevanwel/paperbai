import { test, expect } from "flux:test"
import type { Chunk } from "remlink/strokes"
import { BOX, MARKS } from "../src/layout.ts"
import { erased, inBox, marksOf, type Mark } from "../src/marks.ts"

let pen = (...points: number[]): Chunk => ({ points, width: 4, eraser: false })
let eraser = (...points: number[]): Chunk => ({ points, width: 24, eraser: true })
let mark = (chunk: Chunk): Mark => ({ ...chunk, row: 0 })
let round = (marks: Mark[]) => marks.map(m => m.points.map(v => Math.round(v * 100) / 100))

test("a mark is in the reply's pixels, under what is scrolled past", () => {
  let [m] = marksOf(pen(100, 200, 300, 250), 12, 500)
  expect(m.points).toEqual([100, 700, 300, 750])
  expect(m.row).toBe(12)
})

test("a stroke is a mark only where it is on the reply", () => {
  let bottom = MARKS.y + MARKS.h
  // Down into the box, and back.
  expect(round(marksOf(pen(100, bottom - 100, 100, bottom + 100, 300, bottom + 100, 300, bottom - 100), 0, 0))).toEqual([
    [100, bottom - 100, 100, bottom],
    [300, bottom, 300, bottom - 100],
  ])
  expect(marksOf(pen(300, BOX.y + 100, 400, BOX.y + 100), 0, 900)).toEqual([])
})

test("the eraser cuts a line in two", () => {
  // 12 for the eraser and 2 for the line's round end, on each side.
  let left = erased([pen(100, 500, 300, 500, 500, 500), eraser(250, 400, 250, 600)].map(mark))
  expect(round(left)).toEqual([[100, 500, 236, 500], [264, 500, 300, 500, 500, 500]])
})

test("the eraser removes what it covers, and only what was there before it", () => {
  let line = pen(100, 500, 200, 500)
  let dot = pen(150, 505, 150, 505)
  let over = eraser(80, 500, 220, 500)
  expect(erased([line, dot, over].map(mark))).toEqual([])
  expect(round(erased([over, line, dot].map(mark)))).toEqual([line.points, dot.points])
})

test("the eraser leaves the lines it does not touch", () => {
  let line = pen(100, 500, 300, 500)
  expect(round(erased([line, eraser(100, 520, 300, 520)].map(mark)))).toEqual([line.points])
  expect(round(erased([line, eraser(90, 480, 310, 484)].map(mark)))).toEqual([line.points])
})

test("ink in the box is told from ink on the reply", () => {
  expect(inBox(pen(300, BOX.y + 100, 400, BOX.y + 100))).toBe(true)
  expect(inBox(pen(300, 500, 400, 500))).toBe(false)
})
