// The path /setup: the setup of a tablet, for the first one or once more. The
// page disconnects when it opens. The chat page connects again.

import { onSettled, useContext } from "solid-js"
import { useBlocker, useNavigate } from "@solidrt/router"
import { hasClaude } from "@/claude.ts"
import { SetupPanel } from "@/components/SetupPanel"
import { AppContext } from "@/state.ts"

export function SetupRoute() {
  let { tablet, flash } = useContext(AppContext)
  let navigate = useNavigate()
  // Not a signal: the blocker reads it at once, and a signal's write lands later.
  let busy = false
  useBlocker(() => !busy)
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
