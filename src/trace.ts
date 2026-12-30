// The trace: what leaves this computer for a conversation, and the transcription
// that comes back. It stands between the chat and Claude, so no message can go
// around it. It is only in memory: it is gone when the app stops, and at a new chat.

import { createSignal } from "solid-js"
import type { Claude, ContentBlock } from "./claude.ts"
import { errorText } from "./notice.ts"
import { splitTranscript } from "./reply-format.ts"

/** A request to the web that a message led to: a search or a page of Claude, or a picture that the app loads. */
export type WebRequest = { kind: "search" | "page" | "picture"; target: string }

/** One message to Claude, as it was sent. */
export type TraceEntry = {
  id: number
  at: Date
  content: ContentBlock[]
  web: WebRequest[]
  outcome:
    | { state: "waiting" }
    /** `transcript` is null when the reply has none. */
    | { state: "answered"; transcript: string | null }
    | { state: "failed"; message: string }
}

export type Trace = ReturnType<typeof createTrace>

/** Use `claude` of the result in place of the one given. */
export function createTrace(claude: Claude) {
  let [entries, setEntries] = createSignal<TraceEntry[]>([])
  let lastId = 0

  let change = (id: number, next: (entry: TraceEntry) => Partial<TraceEntry>) =>
    setEntries(all => all.map(entry => (entry.id === id ? { ...entry, ...next(entry) } : entry)))
  let addWeb = (id: number, requests: WebRequest[]) => change(id, entry => ({ web: [...entry.web, ...requests] }))

  let traced: Claude = {
    ...claude,
    async ask(content, onTool) {
      let id = ++lastId
      setEntries(all => [{ id, at: new Date(), content, web: [], outcome: { state: "waiting" } }, ...all])
      try {
        let answer = await claude.ask(content, (name, input) => {
          let request = webRequest(name, input)
          if (request) addWeb(id, [request])
          onTool?.(name, input)
        })
        change(id, () => ({ outcome: { state: "answered", transcript: splitTranscript(answer.text).transcript } }))
        return answer
      } catch (e) {
        change(id, () => ({ outcome: { state: "failed", message: errorText(e) } }))
        throw e
      }
    },
    // A message that is still on its way fails now, or its late answer finds no entry.
    newChat() {
      setEntries([])
      claude.newChat()
    },
  }

  return {
    claude: traced,
    /** The messages, the newest first. */
    entries,
    /** Adds the pictures that the app loads for the reply to the last message. */
    pictures: (urls: string[]) => addWeb(lastId, urls.map(target => ({ kind: "picture", target }))),
  }
}

function webRequest(tool: string, input: Record<string, unknown> | undefined): WebRequest | null {
  if (tool === "WebSearch") return { kind: "search", target: String(input?.query ?? "") }
  if (tool === "WebFetch") return { kind: "page", target: String(input?.url ?? "") }
  return null
}
