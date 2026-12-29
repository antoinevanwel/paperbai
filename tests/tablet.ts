// What the tests read back from remlink's fake tablet.
import type { HostFrame, Rect } from "remlink/protocol"
import type { FakeSession } from "remlink/testing"

export type Image = Extract<HostFrame, { type: "image" }>

/** The images a session got, in order. */
export function images(session: FakeSession): Image[] {
  return session.received.filter((f): f is Image => f.type === "image")
}

export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

/** Reads the gray of a sent image at a point of the tablet's screen. */
export async function grayOf(image: Image): Promise<(x: number, y: number) => number> {
  let raw = new Blob([image.data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream("deflate"))
  let gray = new Uint8Array(await new Response(raw).arrayBuffer())
  let r = image.rect
  return (x, y) => {
    if (x < r.x || y < r.y || x >= r.x + r.w || y >= r.y + r.h) throw new Error(`${x},${y} is not in the image`)
    return gray[(y - r.y) * r.w + (x - r.x)]
  }
}
