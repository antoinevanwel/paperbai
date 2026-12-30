// The link to the tablet, as the app uses it: the setup of a new tablet, and the
// connection. The link installs the server itself when the tablet does not have
// it, for example after an update of the app.
//
// The app tries the WiFi address first, then USB. The router can give the
// tablet another address: the app reads it again at each connection by USB.

import { createSignal } from "solid-js"
import { file } from "flux:fs"
import { createTabletLink, findWifi, installServer, pairTablet, spawnSsh, USB_HOST, type LinkStatus, type Spawn, type Wifi } from "remlink/solidrt"
import { errorText } from "./notice.ts"
import { loadPairing, ssh, storePairing } from "./pairing.ts"

const SETTINGS_FILE = "settings.json"

const NO_WIFI = {
  "no-wifi": "The tablet is not connected to WiFi.",
  unreachable: "This computer cannot reach the tablet by WiFi. Check that both are on the same network.",
  "not-allowed": "The tablet did not turn on SSH over WiFi.",
}

/** What remlink does on the tablet over SSH. */
const REMOTE = { pairTablet, installServer, findWifi }

export type Tablet = ReturnType<typeof createTablet>

/** For tests: `spawn` replaces the tablet, and `remote` what remlink does over SSH. */
export type TabletOptions = { spawn?: Spawn; remote?: Partial<typeof REMOTE> }

/** Call it in a component body. */
export function createTablet(options: TabletOptions = {}) {
  let remote = { ...REMOTE, ...options.remote }
  // Not a signal: connect() reads it at once, and a signal's write lands later.
  let settings: Settings = { useWifi: false, wifiAddress: null }
  let link = createTabletLink({
    hosts: () => (settings.useWifi && settings.wifiAddress ? [`root@${settings.wifiAddress}`, USB_HOST] : [USB_HOST]),
    spawn: options.spawn ?? spawnSsh(ssh),
    install: (host, signal) => remote.installServer(host, ssh, { signal }),
  })
  // With the status as given: the signal has the new one only later.
  link.onStatus(s => void refreshAddress(s))
  let [known, setKnown] = createSignal(false)

  /** Counts the calls of start and stop: a start that still reads its files does not connect after a later stop. */
  let calls = 0
  /** Whether open() connects: at the start of the app, and after a stop. Not after a disconnect by the user. */
  let connectOnOpen = true

  async function checkKnown() {
    let found = (await loadPairing()) !== null
    setKnown(found)
    return found
  }

  async function save(next: Settings) {
    settings = next
    await file(SETTINGS_FILE).write(JSON.stringify(next, null, 2) + "\n", { atomic: true })
  }

  /** Reads the WiFi address again when the tablet is on the cable. */
  async function refreshAddress(s: LinkStatus) {
    if (!settings.useWifi || s.state !== "connected" || s.host !== USB_HOST) return
    try {
      let { address } = await remote.findWifi(ssh)
      if (address && settings.useWifi && address !== settings.wifiAddress) await save({ useWifi: true, wifiAddress: address })
    } catch (e) {
      console.warn(`[wifi] no address: ${e}`)
    }
  }

  /** The WiFi step of the setup. Without WiFi the app works by USB, so a failure is only a message. */
  async function setUpWifi(): Promise<string> {
    // Without an address, the next connection by USB looks for it again.
    await save({ useWifi: true, wifiAddress: null })
    let found: Wifi
    try {
      found = await remote.findWifi(ssh, { turnOn: true })
    } catch (e) {
      return `The tablet is ready, but only by USB. ${errorText(e)}`
    }
    if (found.address === null) return `The tablet is ready, but only by USB. ${NO_WIFI[found.reason]}`
    await save({ useWifi: true, wifiAddress: found.address })
    return "The tablet is ready. You can unplug the cable now."
  }

  /** Connects. Resolves to false when the app does not know a tablet: it then needs the setup. */
  async function start(): Promise<boolean> {
    connectOnOpen = false
    let call = ++calls
    if (!(await checkKnown())) return false
    let stored = await loadSettings()
    if (call !== calls) return true
    settings = stored
    link.connect()
    return true
  }

  return {
    link,
    /** A signal: whether the app was set up with a tablet. `start` and `stop` look for it. */
    known,
    start,
    /** For when the chat page opens: `start`, but a tablet that the user disconnected stays so. */
    open: async (): Promise<boolean> => (connectOnOpen ? start() : checkKnown()),
    /** Disconnects, for the setup of a tablet. */
    async stop() {
      calls++
      connectOnOpen = true
      link.disconnect()
      await checkKnown()
    },
    /** Pairs with the tablet on the USB cable, and installs the server. Resolves to what to tell the user. `start` then connects. */
    async setUp(password: string, useWifi: boolean, onStep: (text: string) => void): Promise<string> {
      onStep("Connecting to the tablet…")
      // With the pairing that the app has, the tablet gets no second key.
      await storePairing(await remote.pairTablet({ password, comment: "paperbai", pairing: (await loadPairing()) ?? undefined }))
      onStep("Installing on the tablet…")
      // The link would do this too, but here the setup shows it when it fails.
      await remote.installServer(USB_HOST, ssh)
      if (useWifi) {
        onStep("Looking for the tablet on WiFi…")
        return await setUpWifi()
      }
      await save({ useWifi: false, wifiAddress: null })
      return "The tablet is ready."
    },
    /** Stores an address that the user typed, for the next `start`. Throws when it cannot be one. */
    async useAddress(text: string) {
      let address = parseAddress(text)
      if (!address) throw new Error("This is not an address. An address looks like 192.168.1.20.")
      await save({ useWifi: true, wifiAddress: address })
    },
  }
}

/** The link's status as a line of text. */
export function statusText(s: LinkStatus): string {
  switch (s.state) {
    case "idle":
      return "Not connected"
    case "connecting":
      return "Connecting…"
    case "installing":
      return "Installing on the tablet…"
    case "connected":
      return s.host === USB_HOST ? "Connected by USB" : "Connected by WiFi"
    case "error":
      return s.message
  }
}

/** Whether to use WiFi, and the last address that worked or that the user typed. */
type Settings = { useWifi: boolean; wifiAddress: string | null }

async function loadSettings(): Promise<Settings> {
  let settings: Settings = { useWifi: false, wifiAddress: null }
  try {
    let f = file(SETTINGS_FILE)
    if (!(await f.exists())) return settings
    let stored = await f.json()
    settings.useWifi = stored?.useWifi === true
    if (typeof stored?.wifiAddress === "string") settings.wifiAddress = parseAddress(stored.wifiAddress)
  } catch (e) {
    console.warn(`${SETTINGS_FILE} is not readable, using the default: ${e}`)
  }
  return settings
}

/** What the user typed as an address, or null when it cannot be one. */
export function parseAddress(text: string): string | null {
  let address = text.trim().replace(/^root@/, "")
  return /^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$/.test(address) ? address : null
}
