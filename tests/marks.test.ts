import { test, expect } from "flux:test"
import type { Chunk } from "remlink/strokes"
import { BOX, lastPage, MARKS as AREAS, pageRows, RESPONSE, rowsHeight, scrollTarget, type Row } from "../src/layout.ts"
import { erased, inBox, inkEnd, marksOf, type Mark } from "../src/marks.ts"

const MARKS = AREAS.standard

let pen = (...points: number[]): Chunk => ({ points, width: 4, eraser: false })
let eraser = (...points: number[]): Chunk => ({ points, width: 24, eraser: true })
let mark = (chunk: Chunk): Mark => ({ ...chunk, row: 0 })
let round = (marks: Mark[]) => marks.map(m => m.points.map(v => Math.round(v * 100) / 100))

test("a mark is in the reply's pixels, under what is scrolled past", () => {
  let [m] = marksOf(pen(100, 200, 300, 250), MARKS, 12, 500)
  expect(m.points).toEqual([100, 700, 300, 750])
  expect(m.row).toBe(12)
})

test("a stroke is a mark only where it is on the reply", () => {
  let bottom = MARKS.y + MARKS.h
  // Down into the box, and back.
  expect(round(marksOf(pen(100, bottom - 100, 100, bottom + 100, 300, bottom + 100, 300, bottom - 100), MARKS, 0, 0))).toEqual([
    [100, bottom - 100, 100, bottom],
    [300, bottom, 300, bottom - 100],
  ])
  expect(marksOf(pen(300, BOX.y + 100, 400, BOX.y + 100), MARKS, 0, 900)).toEqual([])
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

let lines = (n: number): Row[] => Array.from({ length: n }, () => ({ h: 43 }))

test("the standard view has blank rows only to reach ink below the reply", () => {
  expect(pageRows(lines(5), "standard", 0, 0).length).toBe(5)
  // Ink at the end of the page is there without scrolling.
  let bottom = MARKS.y + MARKS.h
  expect(pageRows(lines(5), "standard", bottom, 0).length).toBe(5)
  let rows = pageRows(lines(5), "standard", bottom + 500, 0)
  let last = lastPage(rows, RESPONSE.standard.h)
  expect(last > 0).toBe(true)
  expect(rowsHeight(rows, 0, last) + bottom >= bottom + 500).toBe(true)
})

test("the full view always has a blank page below the text and the ink", () => {
  let height = RESPONSE.full.h
  // An empty page is that already.
  expect(lastPage(pageRows(lines(1), "full", 0, 0), height)).toBe(0)
  expect(lastPage(pageRows(lines(60), "full", 0, 0), height)).toBe(60)
  let ink = inkEnd([mark(pen(300, 1500, 400, 1500))])
  let rows = pageRows(lines(1), "full", ink, 0)
  let start = rowsHeight(rows, 0, lastPage(rows, height)) + RESPONSE.full.y
  expect(start >= ink && start < ink + 43).toBe(true)
})

test("no row is on two pages, and up goes back the same way", () => {
  for (let view of ["standard", "full"] as const) {
    let height = RESPONSE[view].h
    let onPage = Math.floor(height / 43)
    let rows = pageRows(lines(60), view, 0, 0)
    let starts = [0]
    for (let next; (next = scrollTarget(starts.at(-1)!, 1, rows, height)) !== starts.at(-1); ) starts.push(next)
    expect(starts).toEqual(Array.from({ length: starts.length }, (_, i) => i * onPage))
    // All of the reply, and in the full view a blank page after it.
    expect(starts.at(-1)! >= (view === "full" ? 60 : 60 - onPage)).toBe(true)
    for (let i = starts.length - 1; i > 0; i--) expect(scrollTarget(starts[i], -1, rows, height)).toBe(starts[i - 1])
    expect(scrollTarget(0, -1, rows, height)).toBe(0)
  }
})
