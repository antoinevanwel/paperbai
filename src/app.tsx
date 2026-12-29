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
import { AppContext } from "./state.ts"
import { createTablet, type TabletOptions } from "./tablet.ts"

/** Tests replace the tablet and Claude. */
type AppProps = TabletOptions & { claude?: Claude }

export function App(props: AppProps) {
  return (
    <Router initial="/">
      <Route path="/" component={() => <Layout spawn={props.spawn} remote={props.remote} claude={props.claude} />}>
        <Route path="/" component={ChatPage} />
        <Route path="/setup" component={SetupPage} />
      </Route>
    </Router>
  )
}

function Layout(props: AppProps) {
  let notice = createNotice(4000)
  let tablet = createTablet({ spawn: props.spawn, remote: props.remote })
  let claude = props.claude ?? createClaude({ systemPrompt: SYSTEM_PROMPT, tools: ["WebSearch", "WebFetch"] })
  let chat = createChat({ link: tablet.link, claude, flash: notice.flash })
  return (
    <AppContext value={{ ...notice, tablet, chat }}>
      <SafeArea>
        <chat.Captures />
        <Outlet />
      </SafeArea>
    </AppContext>
  )
}
