// The entry: handwriting on the reMarkable, answered by Claude (docs/chat.md).
import { render } from "@solidrt/core"
import { theme, Window } from "@solidrt/components"
import { App } from "./app"
import { applyTheme } from "./theme.ts"

applyTheme()

render(() => (
  <Window title="paperbai" style={{ backgroundColor: theme.color.background }}>
    <App />
  </Window>
))
