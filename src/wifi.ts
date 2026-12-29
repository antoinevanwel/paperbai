// The tablet on WiFi: the app asks the tablet for its address over the USB
// cable, and checks that it can log in there. Newer versions of the tablet's
// software refuse SSH over WiFi until `rm-ssh-over-wlan on` has run once.

import { connect, type Session } from "flux:ssh"
import { sshOptions } from "./pairing.ts"

const TURN_ON = "if command -v rm-ssh-over-wlan >/dev/null; then rm-ssh-over-wlan on; fi"
const GET_ADDRESS = "ip -4 addr show wlan0"
// SSH can need a moment to start on WiFi after it was turned on.
const TRIES = 4
const RETRY_MS = 1000
const LOGIN_TIMEOUT_MS = 5000

/** `address` is null when the app cannot use WiFi: `why` tells the user the reason. */
export type Wifi = { address: string } | { address: null; why: string }

/** `turnOn`: let the tablet accept SSH over WiFi first. `port` is for tests. */
export type WifiOptions = { turnOn?: boolean; port?: number }

/** Finds the WiFi address of the paired tablet at `host` (`user@address`). Rejects when `host` does not answer. */
export async function findWifi(host: string, { turnOn = false, port }: WifiOptions = {}): Promise<Wifi> {
  let [username, usbAddress] = host.split("@")
  let session = await login(username, usbAddress, port)
  let address: string | undefined
  try {
    if (turnOn) {
      let { success, stderr } = await session.command(TURN_ON).output()
      if (!success) return { address: null, why: `The tablet did not turn on SSH over WiFi: ${String(stderr).trim()}` }
    }
    let { stdout } = await session.command(GET_ADDRESS).output()
    address = /\binet (\d+(?:\.\d+){3})/.exec(String(stdout))?.[1]
  } finally {
    session.close()
  }
  if (!address) return { address: null, why: "The tablet is not connected to WiFi." }

  // A network can keep its devices apart: only a login shows that this works.
  for (let i = 1; ; i++) {
    try {
      ;(await login(username, address, port)).close()
      return { address }
    } catch (e) {
      if (i === TRIES) {
        console.warn(`[wifi] ${address}: ${e}`)
        return { address: null, why: "This computer cannot reach the tablet by WiFi. Check that both are on the same network." }
      }
      await new Promise<void>(r => setTimeout(() => r(), RETRY_MS))
    }
  }
}

async function login(username: string, address: string, port?: number): Promise<Session> {
  return connect(address, { username, port, timeoutMs: LOGIN_TIMEOUT_MS, ...(await sshOptions()) })
}

/** What the user typed as an address, or null when it cannot be one. */
export function parseAddress(text: string): string | null {
  let address = text.trim().replace(/^root@/, "")
  return /^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$/.test(address) ? address : null
}
