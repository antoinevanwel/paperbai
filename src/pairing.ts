// The first connection to a tablet, without a terminal: the app logs in once
// with the tablet's password and leaves a key of its own there. After that it
// logs in with the key, and can install the remlink server.
//
// The tablet's own key is stored at the pairing and must be the same from then
// on. The app does not ask the user to check its fingerprint: the tablet shows
// it nowhere, and the pairing goes over the USB cable.

import { file } from "flux:fs"
import { connect, generateKey, parsePrivateKey, SshError, type Auth, type HostKeyPin } from "flux:ssh"
import { installServer, USB_HOST, type InstallOptions, type SshOptions } from "remlink/solidrt"
import { errorText } from "./notice.ts"

const KEY_FILE = "tablet-key"
const HOST_KEY_FILE = "tablet-host-key.json"
const INSTALL_TIMEOUT_MS = 180_000

// Adds the key on stdin once. The empty line is for a file that does not end with one.
const ADD_KEY = `umask 077; mkdir -p ~/.ssh && touch ~/.ssh/authorized_keys && key=$(cat) && { grep -qxF "$key" ~/.ssh/authorized_keys || printf '\\n%s\\n' "$key" >> ~/.ssh/authorized_keys; }`

export async function isPaired(): Promise<boolean> {
  return (await file(KEY_FILE).exists()) && (await file(HOST_KEY_FILE).exists())
}

/** How the app logs in on the tablet that it is paired with. */
export async function sshOptions(): Promise<SshOptions> {
  if (!(await isPaired())) throw new Error("this app is not set up with a tablet")
  return { auth: { privateKey: await file(KEY_FILE).text() }, hostKey: (await file(HOST_KEY_FILE).json()) as HostKeyPin }
}

/** Where to pair: the tablet on the USB cable, but for tests. */
export type PairTarget = { host?: string; port?: number }

/** Logs in with `auth`, the password, and stores what `sshOptions` needs. */
export async function pair(auth: Auth, target: PairTarget = {}): Promise<void> {
  let [username, address] = (target.host ?? USB_HOST).split("@")
  let stored = file(KEY_FILE)
  // The same key again, so that a second setup leaves no second key on the tablet.
  let privateKey = (await stored.exists()) ? await stored.text() : generateKey({ comment: "paperbai" }).privateKey
  let { publicKey } = await parsePrivateKey(privateKey)
  let session = await connect(address, { username, port: target.port, auth, hostKey: () => true })
  try {
    let { success, stderr } = await session.command(ADD_KEY, { stdin: publicKey }).output()
    if (!success) throw new Error(`The tablet did not take the key: ${String(stderr).trim()}`)
    let { type, fingerprint } = session.hostKey
    await stored.write(privateKey, { private: true, atomic: true })
    await file(HOST_KEY_FILE).write(JSON.stringify({ type, fingerprint }), { atomic: true })
  } finally {
    session.close()
  }
}

/** Installs or updates the remlink server on the paired tablet. */
export function install(host: string, options: InstallOptions = {}): Promise<void> {
  return installServer(host, sshOptions, { signal: AbortSignal.timeout(INSTALL_TIMEOUT_MS), ...options })
}

/** What went wrong with the setup, for a user who does not know SSH. */
export function setupErrorText(e: unknown): string {
  if (e instanceof SshError) {
    if (e.code === "unreachable" || e.code === "timeout") return "The tablet does not answer. Check the USB cable, and wake the tablet."
    if (e.code === "auth") return "The tablet did not accept the password."
    if (e.code === "host-key") return "This is not the tablet that was set up before."
  }
  return errorText(e)
}
