// The entry: handwriting on the reMarkable, answered by Claude.
import { argv } from "flux:process"
import { render } from "@solidrt/core"
import { theme, Window } from "@solidrt/components"
import { App } from "./app"
import { applyTheme, loadTheme } from "./theme.ts"

applyTheme()
void loadTheme()

render(() => (
  <Window title="paperbai" style={{ backgroundColor: theme.color.background }}>
    <App preview={argv.includes("--preview")} />
  </Window>
))
