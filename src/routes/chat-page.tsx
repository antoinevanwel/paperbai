// The path /: the status of the tablet and of Claude. The tablet has the chat
// and all its buttons.

import { Show, useContext } from "solid-js"
import { Card, Text, View } from "@solidrt/components"
import { useNavigate } from "@solidrt/router"
import { ClaudeBar } from "@/components/claude-bar"
import { ConnectButton } from "@/components/connect-button"
import { IconButton, lineIcon } from "@/components/icon-button"
import { LinkBar } from "@/components/link-bar"
import { TabletPreview } from "@/components/tablet-preview"
import { ThemeButton } from "@/components/theme-button"
import { AppContext } from "@/state.ts"

const MAGNIFIER = lineIcon(`<circle cx="11" cy="11" r="7"/><path d="M20.5 20.5L16 16"/>`)

export function ChatPage() {
  let { tablet, chat, notice, preview } = useContext(AppContext)
  let navigate = useNavigate()

  return (
    <View layout={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 16, gap: 16 }}>
      <Card layout={{ width: "100%", maxWidth: 520, flexShrink: 0, gap: 16, padding: 24 }}>
        <View layout={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text variant="heading" layout={{ flex: 1 }}>Status</Text>
          <ConnectButton tablet={tablet} />
          <IconButton label="trace" icon={MAGNIFIER} onPress={() => void navigate("/trace")} />
          <ThemeButton />
        </View>
        <LinkBar tablet={tablet} />
        <ClaudeBar chat={chat} />
      </Card>
      <Show when={preview}>
        <TabletPreview chat={chat} layout={{ width: "100%", flex: 1, minHeight: 0, maxHeight: 560 }} />
      </Show>
      <Text color="textMuted" layout={{ maxWidth: 520 }}>{notice() ?? " "}</Text>
    </View>
  )
}
