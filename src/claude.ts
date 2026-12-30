// Claude, through the Claude Code on this computer and the login of the person
// who uses it. The app holds no login or key of its own. One long-lived
// `claude -p` child in stream-json mode holds the whole conversation. Each
// ask() writes one user message (API content blocks, images included) and
// resolves with the text of the turn's `result` event.
//
// The child runs with our own system prompt and only the tools we name (none,
// or the web tools), so it behaves as a plain chat. It runs in an empty
// folder of the app's storage and in safe mode, so no CLAUDE.md, hook or
// plugin of the user takes part. Never --bare: it only reads
// ANTHROPIC_API_KEY, not the subscription login. A child that exits is started again by the next ask()
// (the conversation then starts over).

import { command, which, type Child } from "flux:subprocess"
import { dir, realpath } from "flux:fs"

export type ContentBlock =
  | { type: "text"; text: string }
  | { type: "image"; source: { type: "base64"; media_type: "image/png"; data: string } }

export type Claude = ReturnType<typeof createClaude>

/** How full the conversation's context is: the input side of the turn's last request. */
export type ContextUsage = { used: number; window: number }

export type Answer = { text: string; context: ContextUsage | null; model: string | null }

/** Gets the name of a tool that Claude starts to use, and what Claude gives to it. */
export type OnTool = (name: string, input?: Record<string, unknown>) => void

/** Whether Claude can answer. "unknown": Claude Code did not say whether it is logged in. */
export type Readiness = "ready" | "not-installed" | "logged-out" | "unknown"

/**
 * `tools`: Claude Code's built-in tools to enable, e.g. ["WebSearch",
 * "WebFetch"]. They are pre-approved: in -p mode nobody can answer a
 * permission prompt. Default: none.
 */
export function createClaude(options: { systemPrompt: string; tools?: string[] }) {
  let child: Child | null = null
  let writer: WritableStreamDefaultWriter<string | Uint8Array> | null = null
  /** The question in flight, tied to the process asked, so a killed process's late output can't settle a newer one. */
  let pending: { proc: Child; resolve: (a: Answer) => void; reject: (e: Error) => void; onTool?: OnTool } | null = null
  /** From the init event; names the model whose context window counts. */
  let model: string | null = null
  /** Input tokens (uncached + cache reads + cache writes) of the turn's latest request. */
  let lastInput = 0
  let stderrTail = ""

  async function start() {
    let exe = which("claude")
    if (!exe) throw new Error("Claude Code is not on this computer. Install it from claude.com/claude-code, and start it once to log in.")
    let work = dir("claude-chat")
    if (!(await work.exists())) await work.create()
    let cwd = await realpath("claude-chat")
    let tools = options.tools ?? []
    let args = [
      "-p",
      "--input-format", "stream-json",
      "--output-format", "stream-json",
      "--verbose",
      "--system-prompt", options.systemPrompt,
      "--tools", tools.join(","),
      ...(tools.length ? ["--allowedTools", tools.join(",")] : []),
      "--safe-mode",
      "--strict-mcp-config",
      "--no-session-persistence",
    ]
    let proc = command(exe, args, { cwd }).spawn()
    child = proc
    writer = proc.stdin.getWriter()
    stderrTail = ""
    readStderr(proc)
    readStdout(proc)
    console.log(`[claude] started in ${cwd}`)
  }

  async function readStderr(proc: Child) {
    let dec = new TextDecoder()
    let reader = proc.stderr.getReader()
    for (;;) {
      let { value, done } = await reader.read()
      if (done) break
      stderrTail = (stderrTail + dec.decode(value)).slice(-2000)
    }
  }

  async function readStdout(proc: Child) {
    let dec = new TextDecoder()
    let reader = proc.stdout.getReader()
    let buf = ""
    try {
      for (;;) {
        let { value, done } = await reader.read()
        if (done) break
        buf += dec.decode(value, { stream: true })
        let nl: number
        while ((nl = buf.indexOf("\n")) >= 0) {
          let line = buf.slice(0, nl).trim()
          buf = buf.slice(nl + 1)
          if (line && proc === child) onEvent(line)
        }
      }
    } finally {
      if (child === proc) {
        child = null
        writer = null
      }
      let exit = await proc.status()
      let why = stderrTail.trim().split("\n").filter(Boolean).pop() ?? `exit ${exit.code ?? exit.signal}`
      if (pending?.proc === proc) settle(new Error(`claude stopped: ${why}`))
    }
  }

  function onEvent(line: string) {
    let ev: any
    try {
      ev = JSON.parse(line)
    } catch {
      return
    }
    if (ev.type === "system" && ev.subtype === "init" && typeof ev.model === "string") {
      model = ev.model
      return
    }
    if (ev.type === "assistant") {
      if (ev.error === "authentication_failed") {
        settle(new Error("Claude Code is not logged in. Open a terminal, run claude, and log in with your own account. Then send again."))
        // The next ask() starts a process that reads the new login.
        stop()
        return
      }
      let u = ev.message?.usage
      if (u) lastInput = (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0)
      for (let block of ev.message?.content ?? []) if (block?.type === "tool_use" && typeof block.name === "string") pending?.onTool?.(block.name, block.input)
      return
    }
    if (ev.type !== "result") return
    if (ev.is_error) settle(new Error(typeof ev.result === "string" && ev.result ? ev.result : `claude: ${ev.subtype}`))
    else {
      let usage = (model && ev.modelUsage?.[model]) || Object.values(ev.modelUsage ?? {})[0]
      let window = Number((usage as any)?.contextWindow) || 0
      settle({ text: String(ev.result ?? ""), context: lastInput && window ? { used: lastInput, window } : null, model })
    }
  }

  function stop() {
    child?.kill()
    child = null
    writer = null
  }

  function settle(outcome: Answer | Error) {
    let p = pending
    pending = null
    if (!p) return
    if (outcome instanceof Error) p.reject(outcome)
    else p.resolve(outcome)
  }

  return {
    /** Looks for Claude Code and its login, without a message to Claude. */
    async check(): Promise<Readiness> {
      let exe = which("claude")
      if (!exe) return "not-installed"
      try {
        // The exit code also says it, but an old version without this command fails, too.
        let { stdout } = await command(exe, ["auth", "status", "--json"], { timeoutMs: 15_000 }).output()
        // The answer also has the user's account: read only this, and do not log it.
        let loggedIn = JSON.parse(String(stdout))?.loggedIn
        return loggedIn === true ? "ready" : loggedIn === false ? "logged-out" : "unknown"
      } catch {
        return "unknown"
      }
    },
    /**
     * Sends one user turn; resolves with Claude's reply and the context it
     * fills. One at a time. `onTool` is called with each tool Claude starts
     * using during the turn.
     */
    async ask(content: ContentBlock[], onTool?: OnTool): Promise<Answer> {
      if (pending) throw new Error("Claude is still answering")
      if (!writer) await start()
      lastInput = 0
      let proc = child!
      let reply = new Promise<Answer>((resolve, reject) => (pending = { proc, resolve, reject, onTool }))
      let message = { type: "user", message: { role: "user", content } }
      await writer!.write(JSON.stringify(message) + "\n")
      return reply
    },
    /** Forgets the conversation: the next ask() starts a fresh one. A pending ask() rejects. */
    newChat() {
      if (pending) settle(new Error("A new chat stopped this message."))
      stop()
    },
    dispose() {
      stop()
    },
  }
}

/** Whether Claude Code is on this computer. */
export function hasClaude(): boolean {
  return which("claude") !== null
}

/** Bytes -> base64, for an image block. */
export function toBase64(bytes: Uint8Array): string {
  let s = ""
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

/** Base64 -> bytes. */
export function fromBase64(data: string): Uint8Array {
  return Uint8Array.from(atob(data), c => c.charCodeAt(0))
}
