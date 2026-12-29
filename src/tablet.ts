// The link to the tablet, as the app uses it: the setup of a new tablet, the
// connection, and the update of the server on it.
//
// The app tries the WiFi address first, then USB. The router can give the
// tablet another address: the app reads it again at each connection by USB.

import { createSignal } from "solid-js"
import { file } from "flux:fs"
import { createTabletLink, SERVER_VERSION, spawnSsh, USB_HOST, type LinkStatus, type Spawn } from "remlink/solidrt"
import { errorText } from "./notice.ts"
import { install, isPaired, pair, sshOptions } from "./pairing.ts"
import { findWifi, parseAddress } from "./wifi.ts"

const SETTINGS_FILE = "settings.json"

export type Tablet = ReturnType<typeof createTablet>

/**
 * Call it in a component body. For tests, `spawn` replaces the tablet, which
 * then needs no setup, `wifi` replaces `findWifi`, and `installServer` replaces
 * the installation of an update.
 */
export function createTablet(options: { spawn?: Spawn; wifi?: typeof findWifi; installServer?: (host: string) => Promise<void> } = {}) {
  let wifi = options.wifi ?? (options.spawn ? null : findWifi)
  // Not a signal: connect() reads it at once, and a signal's write lands later.
  let settings: Settings = { useWifi: false, wifiAddress: null }
  let link = createTabletLink({
    hosts: () => (settings.useWifi && settings.wifiAddress ? [`root@${settings.wifiAddress}`, USB_HOST] : [USB_HOST]),
    spawn: options.spawn ?? spawnSsh(sshOptions),
    installHint: "set up the tablet again",
  })
  // With the status as given: the signal has the new one only later.
  link.onStatus(s => void refreshAddress(s))
  let [setup, setSetup] = createSignal<"first" | "again" | null>(null)

  async function start() {
    if (!options.spawn && !(await isPaired())) return void setSetup("first")
    setSetup(null)
    settings = await loadSettings()
    link.connect()
  }

  async function save(next: Settings) {
    settings = next
    await file(SETTINGS_FILE).write(JSON.stringify(next, null, 2) + "\n", { atomic: true })
  }

  /** Reads the WiFi address again when the tablet is on the cable. */
  async function refreshAddress(s: LinkStatus) {
    if (!wifi || !settings.useWifi || s.state !== "connected" || s.host !== USB_HOST) return
    try {
      let { address } = await wifi(USB_HOST)
      if (address && settings.useWifi && address !== settings.wifiAddress) await save({ useWifi: true, wifiAddress: address })
    } catch (e) {
      console.warn(`[wifi] no address: ${e}`)
    }
  }

  /** Resolves to the version of the server at the next connection. Rejects when that fails; the link itself tries again. */
  function nextServer(): Promise<string> {
    return new Promise((resolve, reject) => {
      let off = link.onStatus(s => {
        if (s.state === "connecting") return
        off()
        if (s.state === "connected") resolve(s.hello.server)
        else reject(new Error(s.state === "error" ? s.message : "The app was disconnected."))
      })
    })
  }

  /** The WiFi step of the setup. Without WiFi the app works by USB, so a failure is only a message. */
  async function setUpWifi(): Promise<string> {
    // Without an address, the next connection by USB looks for it again.
    await save({ useWifi: true, wifiAddress: null })
    let why: string
    try {
      let found = await findWifi(USB_HOST, { turnOn: true })
      if (found.address !== null) {
        await save({ useWifi: true, wifiAddress: found.address })
        return "The tablet is ready. You can unplug the cable now."
      }
      why = found.why
    } catch (e) {
      why = errorText(e)
    }
    return `The tablet is ready, but only by USB. ${why}`
  }

  return {
    link,
    /** Connects, or asks for the setup when the app does not know a tablet. */
    start,
    /** A signal: whether to show the setup, for the first tablet or once more. */
    setup,
    /** Shows the setup, for a tablet that is new or was reset. */
    askSetup() {
      link.disconnect()
      setSetup("again")
    },
    /** Pairs with the tablet on the USB cable, installs the server and connects. Resolves to what to tell the user. */
    async setUp(password: string, useWifi: boolean, onStep: (text: string) => void): Promise<string> {
      onStep("Connecting to the tablet…")
      await pair({ password })
      onStep("Installing on the tablet…")
      await install(USB_HOST)
      let result = "The tablet is ready."
      if (useWifi) {
        onStep("Looking for the tablet on WiFi…")
        result = await setUpWifi()
      } else {
        await save({ useWifi: false, wifiAddress: null })
      }
      await start()
      return result
    },
    /** Connects to an address that the user typed. Throws when it cannot be one. */
    async useAddress(text: string) {
      let address = parseAddress(text)
      if (!address) throw new Error("This is not an address. An address looks like 192.168.1.20.")
      await save({ useWifi: true, wifiAddress: address })
      await start()
    },
    /** A signal: whether the server on the tablet is not the one this app was built with. */
    needsUpdate: () => {
      let s = link.status()
      return s.state === "connected" && s.hello.server !== SERVER_VERSION
    },
    /** Installs this app's server and starts it. Rejects when the tablet does not run it then. */
    async update() {
      let s = link.status()
      if (s.state !== "connected") throw new Error("The tablet is not connected.")
      await (options.installServer ?? install)(s.host)
      // Disconnected meanwhile, by the user: leave it so. The next connection starts the new server.
      if (link.status().state === "idle") return
      link.disconnect()
      link.connect()
      let server = await nextServer()
      if (server !== SERVER_VERSION) throw new Error(`The tablet still has version ${server}.`)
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
