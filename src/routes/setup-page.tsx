// The path /setup: the setup of a tablet, for the first one or once more. The
// page disconnects when it opens. The layout (app.tsx) connects again after it.

import { onSettled, useContext } from "solid-js"
import { onBack } from "@solidrt/core"
import { useBlocker, useNavigate } from "@solidrt/router"
import { hasClaude } from "@/claude.ts"
import { SetupPanel } from "@/components/setup-panel"
import { AppContext } from "@/state.ts"

export function SetupPage() {
  let { tablet, flash } = useContext(AppContext)
  let navigate = useNavigate()
  // Not a signal: the guards read it at once, and a signal's write lands later.
  let busy = false
  useBlocker(() => !busy)
  // When this is the only page of the stack, the router does not ask the
  // blocker, and back closes the app (okf/upstream/router-back-at-the-root-asks-no-blocker.md).
  onBack(e => {
    if (busy) e.preventDefault()
  })
  let toChat = () => void navigate("/", { reset: true })

  onSettled(() => void tablet.stop())

  async function setUp(password: string, useWifi: boolean, onStep: (text: string) => void) {
    busy = true
    try {
      flash(await tablet.setUp(password, useWifi, onStep), 15_000)
    } finally {
      busy = false
    }
    toChat()
  }

  async function useAddress(address: string) {
    await tablet.useAddress(address)
    toChat()
  }

  return <SetupPanel onSetUp={setUp} again={tablet.known() ? { cancel: toChat, useAddress } : undefined} hasClaude={hasClaude()} />
}
