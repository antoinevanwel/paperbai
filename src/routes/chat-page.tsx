// The path /: the link's status, a copy of the tablet's screen, and the same
// buttons. The page connects to the tablet when it opens.

import { onSettled, useContext } from "solid-js"
import { Button, Text, View } from "@solidrt/components"
import { useNavigate } from "@solidrt/router"
import { LinkBar } from "@/components/link-bar"
import type { ButtonId } from "@/layout.ts"
import { PAGE_H, PAGE_W } from "@/page.ts"
import { AppContext } from "@/state.ts"
import { PAGE_EDGE } from "@/theme.ts"

export function ChatPage() {
  let { tablet, chat, notice } = useContext(AppContext)
  let navigate = useNavigate()

  onSettled(() => {
    void tablet.start().then(known => {
      if (!known) void navigate("/setup", { reset: true })
    })
  })

  let tool = (label: string, id: ButtonId, disabled = () => false) => (
    <Button variant="secondary" onPress={() => chat.press(id)} disabled={disabled()}>
      {label}
    </Button>
  )

  return (
    <View layout={{ flex: 1, padding: 16, gap: 12 }}>
      <View layout={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <LinkBar tablet={tablet} />
        {tool("Undo", "undo", () => !chat.canUndo())}
        {tool("Redo", "redo", () => !chat.canRedo())}
        {tool("New chat", "newChat")}
        {tool("Clear", "clear")}
        {tool("Up", "scrollUp", () => !chat.canScroll(-1))}
        {tool("Down", "scrollDown", () => !chat.canScroll(1))}
        <Button variant="secondary" onPress={() => chat.press("view")}>
          {chat.view() === "standard" ? "Full screen" : "Show the box"}
        </Button>
        {tool("Send", "send", chat.thinking)}
      </View>

      <view flex={1} minHeight={0} designSize={[PAGE_W, PAGE_H]} label="page">
        <d-rect x={-1} y={-1} w={PAGE_W + 2} h={PAGE_H + 2} color={PAGE_EDGE} />
        <chat.Page inWindow />
      </view>

      <Text color="textMuted">{notice() ?? " "}</Text>
    </View>
  )
}
