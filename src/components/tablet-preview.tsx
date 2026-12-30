// A small copy of the tablet's screen, with the pen and the stroke in progress.
// The trace shows it, and with `bun run dev:preview` also the chat page.

import type { LayoutProps } from "@solidrt/core"
import type { Chat } from "@/chat"
import { PAGE_H, PAGE_W } from "@/page.ts"
import { PAGE_EDGE } from "@/theme.ts"

/** A LAYOUT component. The screen keeps its shape, in the center of the space that `layout` gives. */
export function TabletPreview(props: { chat: Chat; layout: LayoutProps }) {
  return (
    <view {...props.layout} designSize={[PAGE_W, PAGE_H]} label="preview">
      <d-rect x={-1} y={-1} w={PAGE_W + 2} h={PAGE_H + 2} color={PAGE_EDGE} />
      <props.chat.Page inWindow />
    </view>
  )
}
