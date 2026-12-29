import { test, expect } from "flux:test"
import type { Rect } from "remlink/rect"
import type { Chunk } from "remlink/strokes"
import { InkHistory } from "../src/ink-history.ts"
import { createPushQueue } from "../src/push-queue.ts"

let chunk = (x: number): Chunk => ({ points: [x, 0, x + 1, 1], width: 2, eraser: false })

test("ink history groups chunks into strokes, and undo/redo works per stroke", () => {
  let h = new InkHistory()
  // Stroke 1 in two chunks (its width changed), then the lift.
  h.apply({ finished: [chunk(1)], live: chunk(2) })
  h.apply({ finished: [chunk(2)], live: null })
  h.apply({ finished: [chunk(3)], live: null }) // stroke 2
  expect(h.state().chunks.length).toBe(3)
  expect(h.undo()).not.toBe(null)
  expect(h.state().chunks.map(c => c.points[0])).toEqual([1, 2])
  expect(h.undo()).not.toBe(null)
  expect(h.state()).toEqual({ chunks: [], canUndo: false, canRedo: true })
  expect(h.undo()).toBe(null)
  expect(h.redo()).not.toBe(null)
  expect(h.state().chunks.map(c => c.points[0])).toEqual([1, 2])
})

test("a new stroke drops the redo stack; clear empties everything", () => {
  let h = new InkHistory()
  h.apply({ finished: [chunk(1)], live: null })
  h.undo()
  expect(h.state().canRedo).toBe(true)
  h.apply({ finished: [chunk(5)], live: null })
  expect(h.state().canRedo).toBe(false)
  h.clear()
  expect(h.isEmpty).toBe(true)
  expect(h.state()).toEqual({ chunks: [], canUndo: false, canRedo: false })
})

test("undo gives the area of the whole stroke, with the reach of the ink", () => {
  let h = new InkHistory()
  h.apply({ finished: [chunk(100), chunk(200)], live: null })
  expect(h.undo()).toEqual({ x: 88, y: -12, w: 125, h: 25 })
})

test("parts go out one by one, and a part that must wait goes after resume", async () => {
  let sent: string[] = []
  let writing = true
  let a: Rect = { x: 0, y: 0, w: 1, h: 1 }
  let box: Rect = { x: 5, y: 5, w: 1, h: 1 }
  let b: Rect = { x: 9, y: 9, w: 1, h: 1 }
  let name = (r: Rect) => (r === a ? "a" : r === b ? "b" : "box")
  let queue = createPushQueue(async part => void sent.push(name(part)), part => writing && part === box)
  await queue.push(a, box, box, b)
  expect(sent).toEqual(["a", "b"])
  writing = false
  await queue.resume()
  expect(sent).toEqual(["a", "b", "box"])
})
