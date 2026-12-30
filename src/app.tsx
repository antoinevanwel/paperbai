// The pages of the window, and the layout around them. The layout holds the link
// to the tablet and the conversation: a page only shows them. It connects to the
// tablet, so this does not depend on the page that the app starts on: a reload
// starts on the page that was there.

import { SafeArea } from "@solidrt/components"
import { Outlet, Route, Router, useLocation, useNavigate } from "@solidrt/router"
import { createEffect, createMemo } from "solid-js"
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

/** Tests replace the tablet and Claude, and start on another page with `initial`. `preview` shows a copy of the tablet's screen on the chat page, for development. */
type AppProps = TabletOptions & { claude?: Claude; preview?: boolean; initial?: string }

export function App(props: AppProps) {
  return (
    <Router initial={props.initial ?? "/"}>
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
  let location = useLocation()
  let navigate = useNavigate()
  // At the start, and when the user leaves the setup, which disconnects. Not at
  // each change of the page: a tablet that the user disconnected stays so.
  let inSetup = createMemo(() => location()?.path === "/setup")
  createEffect(
    () => inSetup(),
    inSetup => {
      if (inSetup) return
      void tablet.start().then(known => {
        if (!known) void navigate("/setup", { reset: true })
      })
    },
  )
  return (
    <AppContext value={{ ...notice, tablet, chat, trace, preview: props.preview === true }}>
      <SafeArea>
        <chat.Captures />
        <Outlet />
      </SafeArea>
    </AppContext>
  )
}
