import { test, expect, type TestApp } from "@solidrt/test"
import { requestBack } from "@solidrt/core"
import { file } from "flux:fs"
import type { InstallOptions, PairOptions, Wifi, WifiOptions } from "remlink/solidrt"
import { fakeServer } from "remlink/testing"
import { App } from "../src/app"
import { loadPairing, storePairing } from "../src/pairing.ts"
import { SetupPanel } from "../src/components/setup-panel"
import { createTablet, parseAddress, statusText, type Tablet } from "../src/tablet.ts"
import type { Claude } from "../src/claude.ts"
import { PAIRING } from "./tablet.ts"

/** What remlink does over SSH, without a tablet. `calls` has the steps in order. */
function fakeRemote(wifi: Wifi) {
  let calls: string[] = []
  let pairings: PairOptions[] = []
  let remote = {
    async pairTablet(options: PairOptions) {
      calls.push("pair")
      pairings.push(options)
      return PAIRING
    },
    async installServer(host: string, _ssh: unknown, _options?: InstallOptions) {
      calls.push(`install ${host}`)
    },
    async findWifi(_ssh: unknown, options?: WifiOptions) {
      calls.push(options?.turnOn ? "turn on wifi" : "find wifi")
      return wifi
    },
  }
  return { calls, pairings, remote }
}

test("the setup pairs, installs and finds WiFi; a second one keeps the key", async app => {
  let fake = fakeServer()
  let { calls, pairings, remote } = fakeRemote({ address: "192.168.1.20" })
  let tablet!: Tablet
  await app.mount(() => {
    tablet = createTablet({ spawn: fake.spawn, remote })
    return <view />
  })
  expect(await loadPairing()).toBe(null)
  expect(await tablet.setUp("secret", true, () => {})).toBe("The tablet is ready. You can unplug the cable now.")
  expect(calls).toEqual(["pair", "install root@10.11.99.1", "turn on wifi"])
  expect([pairings[0].password, pairings[0].pairing]).toEqual(["secret", undefined])
  expect(await loadPairing()).toEqual(PAIRING)
  await tablet.start()
  await app.until(() => tablet.link.isConnected())
  expect(fake.sessions.map(s => s.target.host)).toEqual(["root@192.168.1.20"])

  await tablet.stop()
  await tablet.setUp("secret", false, () => {})
  expect(pairings[1].pairing).toEqual(PAIRING)
  expect(await file("settings.json").json()).toEqual({ useWifi: false, wifiAddress: null })
})

test("without WiFi the setup says why, and the app connects by USB", async app => {
  let fake = fakeServer()
  let { remote } = fakeRemote({ address: null, reason: "no-wifi" })
  let tablet!: Tablet
  await app.mount(() => {
    tablet = createTablet({ spawn: fake.spawn, remote })
    return <view />
  })
  expect(await tablet.setUp("secret", true, () => {})).toBe("The tablet is ready, but only by USB. The tablet is not connected to WiFi.")
  await tablet.start()
  await app.until(() => tablet.link.isConnected())
  expect(fake.sessions.map(s => s.target.host)).toEqual(["root@10.11.99.1"])
})

test("a tablet without the server of this version gets it at the connection", async app => {
  await storePairing(PAIRING)
  let options = { installed: false }
  let fake = fakeServer(options)
  let done!: () => void
  let { remote } = fakeRemote({ address: null, reason: "no-wifi" })
  let tablet!: Tablet
  await app.mount(() => {
    tablet = createTablet({ spawn: fake.spawn, remote: { ...remote, installServer: () => new Promise(resolve => (done = resolve)) } })
    return <view />
  })
  await tablet.start()
  await app.until(() => tablet.link.status().state === "installing")
  expect(statusText(tablet.link.status())).toBe("Installing on the tablet…")
  options.installed = true
  done()
  await app.until(() => tablet.link.isConnected())
})

test("an address can be typed with root@, but not with spaces or a port", () => {
  expect(parseAddress(" root@192.168.1.20 ")).toBe("192.168.1.20")
  expect(parseAddress("tablet.local")).toBe("tablet.local")
  for (let bad of ["", "192.168.1.20:22", "a b", "-oProxy", "me@host"]) expect(parseAddress(bad)).toBe(null)
})

test("WiFi comes before USB, and a connection by USB brings a new address", async app => {
  await storePairing(PAIRING)
  await file("settings.json").write(JSON.stringify({ useWifi: true, wifiAddress: "192.168.1.20" }))
  let fake = fakeServer({ reachable: host => host !== "root@192.168.1.20" })
  let tablet!: Tablet
  await app.mount(() => {
    tablet = createTablet({ spawn: fake.spawn, remote: fakeRemote({ address: "192.168.1.30" }).remote })
    return <view />
  })
  let hosts = () => fake.sessions.map(s => s.target.host)
  await tablet.start()
  await app.until(() => tablet.link.isConnected())
  expect(hosts()).toEqual(["root@192.168.1.20", "root@10.11.99.1"])
  await app.settle()
  expect(await file("settings.json").json()).toEqual({ useWifi: true, wifiAddress: "192.168.1.30" })
  fake.drop()
  await app.advance(4000)
  expect(hosts().at(-1)).toBe("root@192.168.1.30")
})

test("a stop during the start leaves the tablet disconnected", async app => {
  await storePairing(PAIRING)
  let fake = fakeServer()
  let tablet!: Tablet
  await app.mount(() => {
    tablet = createTablet({ spawn: fake.spawn })
    return <view />
  })
  let started = tablet.start()
  await tablet.stop()
  await started
  await app.settle()
  expect([tablet.link.status().state, fake.sessions.length]).toEqual(["idle", 0])
})

test("on the first start the app asks for the setup, and connects to nothing", async app => {
  let root = await app.load(() => import("../src/index"))
  await app.settle()
  expect(root.find({ text: "Set up your tablet" }).visible).toBe(true)
  expect(root.findAll({ text: "Cancel" }).length).toBe(0)
  expect(root.findAll({ label: "connect" }).length).toBe(0)
})

test("the setup shows its steps, then what went wrong, and can be tried again", async app => {
  let passwords: string[] = []
  let wifi: boolean[] = []
  let step!: (text: string) => void
  let fail!: (e: Error) => void
  let onSetUp = (password: string, useWifi: boolean, onStep: (text: string) => void) => {
    passwords.push(password)
    wifi.push(useWifi)
    step = onStep
    return new Promise<void>((_, reject) => (fail = reject))
  }
  let root = await app.mount(() => <SetupPanel onSetUp={onSetUp} hasClaude={false} />)
  expect(root.find({ text: /^Claude Code is not on this computer/ }).visible).toBe(true)
  await app.tap(root.find({ kind: "view", label: "password" }))
  await app.type("secret")
  await app.key("Enter")
  expect(passwords).toEqual(["secret"])
  step("Installing on the tablet…")
  await app.settle()
  expect(root.find({ text: "Installing on the tablet…" }).visible).toBe(true)
  fail(new Error("could not download"))
  await app.settle()
  expect(root.find({ text: "could not download" }).visible).toBe(true)
  await app.tap(root.find({ label: "use wifi" }))
  await app.tap(root.find({ text: "Set up" }))
  expect(passwords.length).toBe(2)
  expect(wifi).toEqual([true, false])
})

const noClaude: Claude = { check: async () => "ready", ask: () => new Promise(() => {}), newChat() {}, dispose() {} }

test("a tablet that does not work can be set up again", async app => {
  await storePairing(PAIRING)
  let fake = fakeServer({ installed: false })
  let remote = { installServer: () => Promise.reject(new Error("no space on the tablet")) }
  let root = await app.mount(() => <App spawn={fake.spawn} remote={remote} claude={noClaude} />)
  await app.until(() => root.findAll({ text: "Set up tablet" }).length > 0)
  await app.settle()
  expect(root.find({ text: /no space on the tablet/ }).visible).toBe(true)
  // The first event of a mouse makes the buttons smaller, and they move.
  await app.input([{ type: "pointer", action: "move", x: 0, y: 0 }])
  await app.settle()
  await app.tap(root.find({ text: "Set up tablet" }))
  await app.settle()
  expect(root.find({ text: "Set up your tablet" }).visible).toBe(true)
  await app.tap(root.find({ label: "address" }))
  await app.type("1.2.3.4:5")
  await app.key("Enter")
  await app.settle()
  expect(root.find({ text: /^This is not an address/ }).visible).toBe(true)
  let before = fake.sessions.length
  await app.tap(root.find({ text: "Cancel" }))
  await app.until(() => fake.sessions.length > before && root.findAll({ text: "Set up your tablet" }).length === 0)
})

/** The app with a setup that waits in the installation until `done`. */
async function inSetup(app: TestApp) {
  let fake = fakeServer()
  let done!: () => void
  let { remote } = fakeRemote({ address: null, reason: "no-wifi" })
  let installServer = () => new Promise<void>(resolve => (done = resolve))
  let root = await app.mount(() => <App spawn={fake.spawn} remote={{ ...remote, installServer }} claude={noClaude} />)
  let onSetup = () => root.findAll({ text: "Set up your tablet" }).length > 0
  let install = async () => {
    await app.until(onSetup)
    await app.settle()
    await app.tap(root.find({ kind: "view", label: "password" }))
    await app.type("secret")
    await app.key("Enter")
    await app.until(() => root.findAll({ text: "Installing on the tablet…" }).length > 0)
  }
  return { fake, root, onSetup, install, done: () => done() }
}

test("the first start goes from the setup to the chat, and back does not close the app in between", async app => {
  let { fake, root, onSetup, install, done } = await inSetup(app)
  await install()
  // True: a handler took it. If not, back closes the app here.
  expect(requestBack()).toBe(true)
  await app.settle()
  expect([onSetup(), fake.sessions.length]).toEqual([true, 0])
  done()
  await app.until(() => !onSetup() && fake.sessions.length === 1)
  expect(root.find({ text: /^The tablet is ready, but only by USB/ }).visible).toBe(true)
})

test("a second setup cannot be left while it runs", async app => {
  await storePairing(PAIRING)
  let { fake, onSetup, install, done } = await inSetup(app)
  await app.until(() => fake.sessions.length === 1)
  await app.link("/setup")
  await install()
  await app.back()
  await app.link("/")
  await app.settle()
  expect([onSetup(), fake.sessions.length]).toEqual([true, 1])
  done()
  await app.until(() => !onSetup() && fake.sessions.length === 2)
})
