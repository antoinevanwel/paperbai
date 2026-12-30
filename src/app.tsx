// The pages of the window, and the layout around them. The layout holds the link
// to the tablet and the conversation: a page only shows them.

import { SafeArea } from "@solidrt/components"
import { Outlet, Route, Router } from "@solidrt/router"
import { createChat } from "./chat"
import { createClaude, type Claude } from "./claude.ts"
import { createNotice } from "./notice.ts"
import { SYSTEM_PROMPT } from "./prompt.ts"
import { ChatPage } from "./routes/chat-page"
import { SetupPage } from "./routes/setup-page"
import { TracePage } from "./routes/trace-page"
import { AppContext } from "./state.ts"
import { createTablet, type TabletOptions } from "./tablet.ts"
import { createTrace } from "./trace.ts"

/** Tests replace the tablet and Claude. `preview` shows a copy of the tablet's screen, for development. */
type AppProps = TabletOptions & { claude?: Claude; preview?: boolean }

export function App(props: AppProps) {
  return (
    <Router initial="/">
      <Route path="/" component={() => <Layout spawn={props.spawn} remote={props.remote} claude={props.claude} preview={props.preview} />}>
        <Route path="/" component={ChatPage} />
        <Route path="/setup" component={SetupPage} />
        <Route path="/trace" component={TracePage} />
      </Route>
    </Router>
  )
}

function Layout(props: AppProps) {
  let notice = createNotice(4000)
  let tablet = createTablet({ spawn: props.spawn, remote: props.remote })
  let trace = createTrace(props.claude ?? createClaude({ systemPrompt: SYSTEM_PROMPT, tools: ["WebSearch", "WebFetch"] }))
  let chat = createChat({ link: tablet.link, claude: trace.claude, flash: notice.flash, onPictures: trace.pictures })
  return (
    <AppContext value={{ ...notice, tablet, chat, trace, preview: props.preview === true }}>
      <SafeArea>
        <chat.Captures />
        <Outlet />
      </SafeArea>
    </AppContext>
  )
}
