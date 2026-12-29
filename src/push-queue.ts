// The parts of the page that wait to go to the tablet, one by one.
//
// The mirror joins what it is asked for while it is busy into one rectangle.
// On this page that would be wrong: the reply and the gauge together span the
// box, and a push of the box removes the stroke that the tablet is drawing
// there. So each part goes alone, and a part in the box waits for the pen.

import type { Rect } from "remlink/rect"

export type PushQueue = ReturnType<typeof createPushQueue>

/** `send` resolves when the part is on the tablet. `mustWait` holds a part back until `resume`. */
export function createPushQueue(send: (part: Rect) => Promise<void>, mustWait: (part: Rect) => boolean) {
  let queue: Rect[] = []
  let sending = false

  async function resume() {
    if (sending) return
    sending = true
    try {
      for (;;) {
        let i = queue.findIndex(part => !mustWait(part))
        if (i < 0) break
        await send(queue.splice(i, 1)[0])
      }
    } finally {
      sending = false
    }
  }

  return {
    /** Adds parts. A part that already waits is not added again: it goes out as it is then. */
    push(...parts: Rect[]) {
      for (let part of parts) if (!queue.includes(part)) queue.push(part)
      return resume()
    },
    /** Goes on with the parts that no longer have to wait. */
    resume,
  }
}
