// The status of Claude: whether it can answer, what it does now, its model, and
// how full its context is. A LAYOUT component.

import { Show } from "solid-js"
import { Button } from "@solidrt/components"
import type { Chat } from "@/chat"
import type { Readiness } from "@/claude.ts"
import { formatTokens } from "@/format.ts"
import { StatusLine, type StatusTone } from "./status-line"

const READINESS: Record<Readiness | "checking", { tone: StatusTone; text: string }> = {
  checking: { tone: "busy", text: "Checking…" },
  ready: { tone: "ok", text: "Ready" },
  "not-installed": { tone: "error", text: "Claude Code is not on this computer. Install it from claude.com/claude-code." },
  "logged-out": { tone: "error", text: "Not logged in. Open a terminal, run claude, and log in." },
  unknown: { tone: "off", text: "The app cannot tell whether Claude Code is logged in." },
}

export function ClaudeBar(props: { chat: Chat }) {
  let status = (): { tone: StatusTone; text: string } => {
    let activity = props.chat.activity()
    if (activity) return { tone: "busy", text: activity }
    let readiness = props.chat.readiness()
    if (readiness === "ready" && props.chat.failed()) return { tone: "error", text: "The last message failed" }
    return READINESS[readiness]
  }
  let detail = () => {
    let context = props.chat.context()
    let parts = [props.chat.model(), context && `context ${formatTokens(context.used)} of ${formatTokens(context.window)}`]
    return parts.filter(Boolean).join(" · ")
  }
  let blocked = () => !["ready", "checking"].includes(props.chat.readiness())
  return (
    <StatusLine label="Claude" tone={status().tone} text={status().text} detail={detail()}>
      <Show when={blocked()}>
        <Button variant="secondary" onPress={() => void props.chat.checkClaude()}>
          Check again
        </Button>
      </Show>
    </StatusLine>
  )
}
