// What the pages share. The root layout (app.tsx) makes it, so it stays when the
// window shows another page.
import { createContext } from "solid-js"
import type { Chat } from "./chat"
import type { createNotice } from "./notice.ts"
import type { Tablet } from "./tablet.ts"
import type { Trace } from "./trace.ts"

export type AppState = ReturnType<typeof createNotice> & { tablet: Tablet; chat: Chat; trace: Trace; preview: boolean }

export const AppContext = createContext<AppState>()
