// The path /: the status of the tablet and of Claude. The tablet has the chat
// and all its buttons. The page connects to the tablet when it opens, unless the
// user disconnected it.

import { onSettled, Show, useContext } from "solid-js"
import { Button, Card, Text, View } from "@solidrt/components"
import { useNavigate } from "@solidrt/router"
import { ClaudeBar } from "@/components/claude-bar"
import { LinkBar } from "@/components/link-bar"
import { TabletPreview } from "@/components/tablet-preview"
import { ThemeButton } from "@/components/theme-button"
import { AppContext } from "@/state.ts"

export function ChatPage() {
  let { tablet, chat, notice, preview } = useContext(AppContext)
  let navigate = useNavigate()

  onSettled(() => {
    void tablet.open().then(known => {
      if (!known) void navigate("/setup", { reset: true })
    })
  })

  return (
    <View layout={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 16, gap: 16 }}>
      <Card layout={{ width: "100%", maxWidth: 520, flexShrink: 0, gap: 16, padding: 24 }}>
        <View layout={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text variant="heading" layout={{ flex: 1 }}>Status</Text>
          <Button variant="ghost" onPress={() => void navigate("/trace")}>Trace</Button>
          <ThemeButton />
        </View>
        <LinkBar tablet={tablet} />
        <ClaudeBar chat={chat} />
      </Card>
      <Show when={preview}>
        <TabletPreview chat={chat} />
      </Show>
      <Text color="textMuted" layout={{ maxWidth: 520 }}>{notice() ?? " "}</Text>
    </View>
  )
}
