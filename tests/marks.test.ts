import { test, expect } from "flux:test"
import type { Chunk } from "remlink/strokes"
import { BOX, lastPage, MARKS as AREAS, pageRows, RESPONSE, rowsHeight, scrollTarget, STANDARD_END, type Row } from "../src/layout.ts"
import { createInkSorter, erased, inBox, inkEnd, marksOf, type InkPage, type Mark } from "../src/marks.ts"

const MARKS = AREAS.standard

let pen = (...points: number[]): Chunk => ({ points, width: 4, eraser: false })
let eraser = (...points: number[]): Chunk => ({ points, width: 24, eraser: true })
let round = (marks: Mark[]) => marks.map(m => m.points.map(v => Math.round(v * 100) / 100))

test("a mark is in the reply's pixels", () => {
  let [m] = marksOf(pen(100, 200, 300, 250), MARKS, 500)
  expect(m.points).toEqual([100, 700, 300, 750])
})

test("a stroke is a mark only where it is on the reply", () => {
  let bottom = MARKS.y + MARKS.h
  // Down into the box, and back.
  expect(round(marksOf(pen(100, bottom - 100, 100, bottom + 100, 300, bottom + 100, 300, bottom - 100), MARKS, 0))).toEqual([
    [100, bottom - 100, 100, bottom],
    [300, bottom, 300, bottom - 100],
  ])
  expect(marksOf(pen(300, BOX.y + 100, 400, BOX.y + 100), MARKS, 900)).toEqual([])
})

test("the eraser cuts a line in two", () => {
  // 12 for the eraser and 2 for the line's round end, on each side.
  let left = erased([pen(100, 500, 300, 500, 500, 500), eraser(250, 400, 250, 600)])
  expect(round(left)).toEqual([[100, 500, 236, 500], [264, 500, 300, 500, 500, 500]])
})

test("the eraser removes what it covers, and only what was there before it", () => {
  let line = pen(100, 500, 200, 500)
  let dot = pen(150, 505, 150, 505)
  let over = eraser(80, 500, 220, 500)
  expect(erased([line, dot, over])).toEqual([])
  expect(round(erased([over, line, dot]))).toEqual([line.points, dot.points])
})

test("the eraser leaves the lines it does not touch", () => {
  let line = pen(100, 500, 300, 500)
  expect(round(erased([line, eraser(100, 520, 300, 520)]))).toEqual([line.points])
  expect(round(erased([line, eraser(90, 480, 310, 484)]))).toEqual([line.points])
})

test("ink in the box is told from ink on the reply", () => {
  expect(inBox(pen(300, BOX.y + 100, 400, BOX.y + 100))).toBe(true)
  expect(inBox(pen(300, 500, 400, 500))).toBe(false)
})

let page = (reply: object, more: Partial<InkPage> = {}): InkPage => ({ reply, view: "standard", writable: true, top: 0, ...more })
/** One stroke in the box, and one on the reply. */
let boxed = pen(300, BOX.y + 100, 400, BOX.y + 100)
let onReply = pen(300, 500, 400, 500)

test("ink goes to the box or to the reply, and stays on its lines when the reply is paged", () => {
  let { sort } = createInkSorter()
  let reply = {}
  let first = sort([boxed, onReply], page(reply))
  expect(first.box).toEqual([boxed, onReply])
  expect(round(first.marks)).toEqual([onReply.points])
  // The same ink after paging, with a new stroke at the same place on the screen.
  let again = pen(...onReply.points)
  let paged = sort([boxed, onReply, again], page(reply, { top: 430 }))
  expect(round(paged.marks)).toEqual([onReply.points, [300, 930, 400, 930]])
})

test("ink on a reply is gone with the reply, and the ink in the box stays", () => {
  let { sort } = createInkSorter()
  sort([boxed, onReply], page({}))
  let next = sort([boxed, onReply], page({}))
  expect(next.marks).toEqual([])
  expect(next.box.includes(boxed)).toBe(true)
})

test("the full view takes the ink out of the box, and it stays on the page after that", () => {
  let { sort } = createInkSorter()
  let reply = {}
  sort([boxed], page(reply))
  let full = sort([boxed], page(reply, { view: "full", top: 86 }))
  let moved = [[300, BOX.y + 186, 400, BOX.y + 186]]
  expect([round(full.marks), full.box]).toEqual([moved, []])
  let back = sort([boxed], page(reply))
  expect([round(back.marks), back.box]).toEqual([moved, []])
})

test("ink that crosses the edge of the box is whole on the page of the full view", () => {
  let { sort } = createInkSorter()
  let reply = {}
  let bottom = MARKS.y + MARKS.h
  let crossing = pen(300, bottom - 50, 300, BOX.y + 50)
  sort([crossing], page(reply))
  expect(round(sort([crossing], page(reply, { view: "full" })).marks)).toEqual([
    [300, bottom - 50, 300, bottom],
    [300, BOX.y, 300, BOX.y + 50],
  ])
})

test("ink in the box waits while Claude thinks, and goes to the reply that comes", () => {
  let { sort } = createInkSorter()
  sort([boxed], page({}))
  let thinking = sort([boxed], page({}, { view: "full", writable: false }))
  expect([thinking.marks, thinking.box]).toEqual([[], [boxed]])
  let answered = sort([boxed], page({}, { view: "full" }))
  expect([round(answered.marks), answered.box]).toEqual([[boxed.points], []])
})

test("ink that undo took away and redo brings back has its old place", () => {
  let { sort } = createInkSorter()
  let reply = {}
  sort([onReply], page(reply))
  expect(sort([], page(reply, { top: 430 })).marks).toEqual([])
  expect(round(sort([onReply], page(reply, { top: 430 })).marks)).toEqual([onReply.points])
})

test("the lookup knows the ink that undo took away, also after the view changes", () => {
  let { sort, isBox } = createInkSorter()
  let reply = {}
  let full = page(reply, { view: "full" })
  let onPage = pen(...boxed.points)
  sort([onPage], page(reply))
  sort([onPage], full)
  sort([onPage, boxed], page(reply))
  // Undo takes both away.
  sort([], page(reply))
  expect([isBox(onPage), isBox(boxed)]).toEqual([false, true])
  // Redo would put both on the page here,
  sort([], full)
  expect([isBox(onPage), isBox(boxed)]).toEqual([false, false])
  // but the box is there while Claude thinks, and when the view goes back.
  sort([], page(reply, { view: "full", writable: false }))
  expect([isBox(onPage), isBox(boxed)]).toEqual([false, true])
  sort([], page(reply))
  expect([isBox(onPage), isBox(boxed)]).toEqual([false, true])
  expect(sort([onPage, boxed], page(reply)).box).toEqual([boxed])
})

test("the lookup knows the stroke in progress by the view", () => {
  let { sort, isBox } = createInkSorter()
  sort([], page({}))
  expect(isBox(boxed)).toBe(true)
  sort([], page({}, { view: "full" }))
  expect(isBox(boxed)).toBe(false)
  sort([], page({}, { view: "full", writable: false }))
  expect(isBox(boxed)).toBe(false)
})

let lines = (n: number): Row[] => Array.from({ length: n }, () => ({ h: 43 }))

test("the standard view has blank rows only to reach ink below the reply", () => {
  expect(pageRows(lines(5), "standard", 0, 0).length).toBe(5)
  // Ink at the end of the page is there without scrolling.
  let bottom = STANDARD_END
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
  let ink = inkEnd([pen(300, 1500, 400, 1500)])
  let rows = pageRows(lines(1), "full", ink, 0)
  let start = rowsHeight(rows, 0, lastPage(rows, height))
  expect(start >= ink && start < ink + 43).toBe(true)
})

test("scrolling goes by half a page, and up goes back the same way", () => {
  for (let view of ["standard", "full"] as const) {
    let height = RESPONSE[view].h
    let step = Math.floor(height / 2 / 43)
    let rows = pageRows(lines(60), view, 0, 0)
    let starts = [0]
    for (let next; (next = scrollTarget(starts.at(-1)!, 1, rows, height)) !== starts.at(-1); ) starts.push(next)
    expect(starts).toEqual(Array.from({ length: starts.length }, (_, i) => i * step))
    // To the end of the reply, and in the full view to a blank page after it.
    expect(starts.at(-1)! >= (view === "full" ? 60 : 60 - Math.floor(height / 43))).toBe(true)
    for (let i = starts.length - 1; i > 0; i--) expect(scrollTarget(starts[i], -1, rows, height)).toBe(starts[i - 1])
    expect(scrollTarget(0, -1, rows, height)).toBe(0)
  }
})
