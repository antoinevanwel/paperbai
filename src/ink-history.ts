// The box's ink as whole strokes, with undo and redo. Pure, so it runs in
// tests without an app.
//
// The StrokeBuilder hands out chunks (a stroke is split wherever its width
// changes); this groups them back into strokes: a stroke ends when the pen
// lifts (the update's `live` is null). Undo removes the last finished stroke,
// redo puts it back, and a new stroke drops what could be redone. Both return
// the area to push to the tablet.

import { union, type Rect } from "remlink/rect"
import { inkBox, type Chunk, type PenUpdate } from "remlink/strokes"

export type InkState = { chunks: Chunk[]; canUndo: boolean; canRedo: boolean }

export class InkHistory {
  private strokes: Chunk[][] = []
  private undone: Chunk[][] = []
  /** Finished chunks of the stroke still being drawn. */
  private current: Chunk[] = []

  /** Takes a StrokeBuilder update; returns true when state() changed. */
  apply(u: Pick<PenUpdate, "finished" | "live">): boolean {
    let changed = false
    if (u.finished.length) {
      if (this.current.length === 0) this.undone = [] // a new stroke: nothing to redo any more
      this.current.push(...u.finished)
      changed = true
    }
    if (!u.live && this.current.length) {
      this.strokes.push(this.current)
      this.current = []
      changed = true
    }
    return changed
  }

  /** Null when there is nothing to undo. */
  undo(): Rect | null {
    let s = this.strokes.pop()
    if (!s) return null
    this.undone.push(s)
    return areaOf(s)
  }

  /** Null when there is nothing to redo. */
  redo(): Rect | null {
    let s = this.undone.pop()
    if (!s) return null
    this.strokes.push(s)
    return areaOf(s)
  }

  clear() {
    this.strokes = []
    this.undone = []
    this.current = []
  }

  get isEmpty(): boolean {
    return this.strokes.length === 0 && this.current.length === 0
  }

  state(): InkState {
    return { chunks: [...this.strokes.flat(), ...this.current], canUndo: this.strokes.length > 0, canRedo: this.undone.length > 0 }
  }
}

/** The area a stroke's ink can cover. */
function areaOf(stroke: Chunk[]): Rect | null {
  let area: Rect | null = null
  for (let { points } of stroke) for (let i = 0; i < points.length; i += 2) area = union(area, inkBox(points[i], points[i + 1]))
  return area
}
