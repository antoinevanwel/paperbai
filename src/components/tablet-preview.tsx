// A small copy of the tablet's screen, to look at during development:
// `bun run dev:preview` shows it. A LAYOUT component.

import type { Chat } from "@/chat"
import { PAGE_H, PAGE_W } from "@/page.ts"
import { PAGE_EDGE } from "@/theme.ts"

const MAX_H = 560

export function TabletPreview(props: { chat: Chat }) {
  return (
    <view width="100%" flex={1} minHeight={0} maxHeight={MAX_H} designSize={[PAGE_W, PAGE_H]} label="preview">
      <d-rect x={-1} y={-1} w={PAGE_W + 2} h={PAGE_H + 2} color={PAGE_EDGE} />
      <props.chat.Page inWindow />
    </view>
  )
}
