// The tablet's pen and fingers on the chat screen: ink in the box, with undo
// and redo, and taps on the buttons.
//
// remlink's createTabletInput does the same for a page that is ink everywhere
// and has no undo. This page has neither, so the parts are wired here: the
// palm filter, the two routers and the stroke builder. A target without a
// button covers all that is not the box, so a stroke that starts there is no ink.

import { createSignal, onSettled } from "solid-js"
import { grow, subtract, type Rect } from "remlink/rect"
import type { TabletLink } from "remlink/solidrt"
import { StrokeBuilder, type Chunk, type Hover } from "remlink/strokes"
import { PenRouter, TouchRouter, type Target } from "remlink/targets"
import { PalmFilter } from "remlink/touch"
import type { PenSample } from "remlink/protocol"
import { PAGE_H, PAGE_W } from "./page"
import { InkHistory } from "./ink-history.ts"
import { BOX, INK_AREA, type ButtonId } from "./layout.ts"

type Id = ButtonId | "outside"

const OUTSIDE: Target<Id>[] = subtract({ x: 0, y: 0, w: PAGE_W, h: PAGE_H }, [BOX]).map(rect => ({ id: "outside", rect }))
/** A finger still taps a button this far from it. */
const FINGER_SLOP = 24

export type ChatInputOptions = {
  link: TabletLink
  targets: () => Target<ButtonId>[]
  onTap: (id: ButtonId) => void
  /** A stroke has ended: the box can be pushed again. */
  onStrokeEnd: () => void
}

export function createChatInput(options: ChatInputOptions) {
  let { link, targets } = options
  let palm = new PalmFilter()
  let pen = new PenRouter<Id>(() => [...targets(), ...OUTSIDE])
  let touch = new TouchRouter(() => [...targets(), ...targets().map(t => ({ ...t, rect: grow(t.rect, FINGER_SLOP) }))])
  let builder = new StrokeBuilder()
  let history = new InkHistory()
  let writing = false

  let [ink, setInk] = createSignal(history.state())
  let [live, setLive] = createSignal<Chunk | null>(null)
  let [hover, setHover] = createSignal<Hover | null>(null)

  link.setInk(INK_AREA)

  function onPen(samples: PenSample[]) {
    touch.push(palm.pen(samples)) // cancels the contacts of the hand
    let routed = pen.push(samples)
    if (routed.ink.length) {
      let update = builder.push(routed.ink)
      if (history.apply(update)) setInk(history.state())
      setLive(update.live)
      setHover(update.hover)
      let wasWriting = writing
      writing = update.live !== null
      if (wasWriting && !writing) options.onStrokeEnd()
    }
    for (let id of routed.taps) if (id !== "outside") options.onTap(id)
  }

  onSettled(() => {
    let off = [
      link.onHello(() => palm.reset()),
      link.onPen(onPen),
      link.onTouch(samples => {
        for (let id of touch.push(palm.touch(samples))) options.onTap(id)
      }),
    ]
    return () => {
      for (let f of off) f()
    }
  })

  /** Runs a change of the history; returns the area to push, or null when nothing changed. */
  function change(what: () => Rect | null): Rect | null {
    let area = what()
    if (area) setInk(history.state())
    return area
  }

  return {
    /** A signal: the ink, and what can be undone and redone. */
    ink,
    live,
    hover,
    /** Whether a stroke is being drawn now. Not a signal. */
    isWriting: () => writing,
    /** Whether nothing is written. Not a signal. */
    isEmpty: () => history.isEmpty,
    undo: () => change(() => history.undo()),
    redo: () => change(() => history.redo()),
    /** Empties the box. */
    clear() {
      builder.reset()
      history.clear()
      setInk(history.state())
      setLive(null)
    },
  }
}
