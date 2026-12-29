// The entry: handwriting on the reMarkable, answered by Claude (docs/chat.md).
import { render } from "@solidrt/core"
import { theme, Window } from "@solidrt/components"
import { applyTheme } from "./theme"
import { ChatScreen } from "./ChatScreen"

applyTheme()

render(() => (
  <Window title="paperbai" style={{ backgroundColor: theme.color.background }}>
    <ChatScreen />
  </Window>
))
