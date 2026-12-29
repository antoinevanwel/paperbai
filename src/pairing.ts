// What the app stores to log in on its tablet: the key pair of the app, and the
// tablet's own key, which must be the same from then on. remlink makes them
// (pairTablet) from the tablet's password, which is not stored.

import { file } from "flux:fs"
import { SshError } from "flux:ssh"
import { loginOptions, type Pairing, type SshOptions } from "remlink/solidrt"
import { errorText } from "./notice.ts"

const KEY_FILE = "tablet-key"
const HOST_KEY_FILE = "tablet-host-key.json"

/** Null when the app does not know a tablet. */
export async function loadPairing(): Promise<Pairing | null> {
  try {
    let key = file(KEY_FILE)
    let hostKey = file(HOST_KEY_FILE)
    if (!(await key.exists()) || !(await hostKey.exists())) return null
    return { privateKey: await key.text(), hostKey: await hostKey.json() }
  } catch (e) {
    console.warn(`the pairing with the tablet is not readable: ${e}`)
    return null
  }
}

export async function storePairing({ privateKey, hostKey }: Pairing): Promise<void> {
  await file(KEY_FILE).write(privateKey, { private: true, atomic: true })
  await file(HOST_KEY_FILE).write(JSON.stringify(hostKey), { atomic: true })
}

/** How the app logs in on its tablet, read again at each login. */
export async function ssh(): Promise<SshOptions> {
  let pairing = await loadPairing()
  if (!pairing) throw new Error("this app is not set up with a tablet")
  return loginOptions(pairing)
}

/** What went wrong with the setup, for a user who does not know SSH. */
export function setupErrorText(e: unknown): string {
  if (e instanceof SshError) {
    if (e.code === "unreachable" || e.code === "timeout") return "The tablet does not answer. Check the USB cable, and wake the tablet."
    if (e.code === "auth") return "The tablet did not accept the password."
    if (e.code === "host-key") return "This is not the tablet that was set up before."
    if (e.code === "disconnected") return "The connection to the tablet stopped. Try again."
  }
  return errorText(e)
}
