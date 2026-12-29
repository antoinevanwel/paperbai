// Page content as pixels at the tablet's resolution: the image for Claude. (The
// mirror of remlink/solidrt captures for the tablet, but does not give its
// pixels.)

import { createSignal, flush, Show } from "solid-js"
import { displayScale, type Element } from "@solidrt/core"
import { captureSnapshot } from "@solidrt/core/gpu"
import { fitPixels, type Pixels } from "remlink/pixels"

/**
 * Call it in a component body. Mount `<Capture>` once, below a parent with
 * layout. Its children exist only during a capture.
 */
export function createPageCapture(size: () => { width: number; height: number }) {
  let [captures, setCaptures] = createSignal(0)
  let node: { id: number } | undefined

  async function capture(): Promise<Pixels> {
    if (!node) throw new Error("the page capture is not mounted")
    let { width, height } = size()
    setCaptures(n => n + 1)
    flush()
    try {
      return fitPixels(await captureSnapshot(node.id), width, height)
    } finally {
      setCaptures(n => n - 1)
    }
  }

  // In the window but clipped to a transparent pixel: laid out, never seen.
  function Capture(props: { children: Element }) {
    return (
      <view position="absolute" left={0} top={0} width={1} height={1} overflow="hidden" opacity={0} pointerEvents="none">
        <view
          position="absolute"
          left={0}
          top={0}
          width={size().width / displayScale()}
          height={size().height / displayScale()}
          designSize={[size().width, size().height]}
          overflow="hidden"
          ref={el => (node = el)}
        >
          <Show when={captures() > 0}>{props.children}</Show>
        </view>
      </view>
    )
  }

  return { capture, Capture }
}
