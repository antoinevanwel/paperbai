import { test, expect } from "@solidrt/test"
import { file } from "flux:fs"
import { listen } from "flux:net"
import { connect, generateKey } from "flux:ssh"
import { command, which } from "flux:subprocess"
import { fakeServer } from "remlink/testing"
import { ChatScreen } from "../src/ChatScreen"
import { LinkBar } from "../src/components/LinkBar"
import { isPaired, pair, sshOptions } from "../src/pairing.ts"
import { SetupPanel } from "../src/SetupPanel"
import { createTablet, type Tablet } from "../src/tablet"
import { findWifi, parseAddress, type Wifi } from "../src/wifi.ts"
import type { Claude } from "../src/claude.ts"

async function sh(script: string, ...args: string[]): Promise<string> {
  let { success, stdout, stderr } = await command("sh", ["-c", script, "sh", ...args]).output()
  if (!success) throw new Error(`${script}: ${stderr}`)
  return String(stdout).trim()
}

/**
 * Runs `body` with a real OpenSSH server on a loopback port, which plays the
 * tablet. Its commands get a temporary folder as HOME: they must never reach
 * the ~/.ssh of the person who runs the tests. A server without root cannot
 * check a password, so the first login is with a key. `home`/bin is first on
 * the PATH, for the programs that only a tablet has.
 */
async function withSshServer(body: (at: { host: string; port: number; firstKey: string; home: string }) => Promise<void>) {
  let sshd = which("sshd")
  if (!sshd) throw new Error("this test needs sshd (OpenSSH) on the PATH")
  let home = await sh("mktemp -d")
  try {
    let first = generateKey()
    await sh('mkdir "$1/.ssh" "$1/bin"; printf %s "$2" > "$1/.ssh/authorized_keys"; ssh-keygen -q -t ed25519 -N "" -C "" -f "$1/host"', home, first.publicKey)
    let free = await listen(0, { host: "127.0.0.1" })
    let port = free.localPort
    free.close()
    let config = [
      `ListenAddress 127.0.0.1:${port}`,
      `HostKey ${home}/host`,
      `PidFile ${home}/pid`,
      `AuthorizedKeysFile ${home}/.ssh/authorized_keys`,
      `ForceCommand HOME=${home} PATH=${home}/bin:$PATH sh -c "$SSH_ORIGINAL_COMMAND"`,
      "StrictModes no",
      "UsePAM no",
      "PasswordAuthentication no",
    ]
    await file(`${home}/config`).write(config.join("\n") + "\n")
    await sh('"$1" -f "$2/config" -E "$2/log"; for i in $(seq 50); do [ -s "$2/pid" ] && exit; sleep 0.1; done; cat "$2/log" >&2; exit 1', sshd, home)
    await body({ host: `${await sh("id -un")}@127.0.0.1`, port, firstKey: first.privateKey, home })
  } finally {
    await sh('[ -s "$1/pid" ] && kill "$(cat "$1/pid")"; rm -r "$1"', home)
  }
}

test("after the pairing the app logs in with its own key, and a second pairing adds none", async () => {
  await withSshServer(async ({ host, port, firstKey, home }) => {
    expect(await isPaired()).toBe(false)
    await pair({ privateKey: firstKey }, { host, port })
    await pair({ privateKey: firstKey }, { host, port })
    expect(await isPaired()).toBe(true)
    let lines = (await file(`${home}/.ssh/authorized_keys`).text()).split("\n").filter(Boolean)
    expect(lines.length).toBe(2) // the first key, and the app's
    expect(lines[1].endsWith("paperbai")).toBe(true)

    let [username, address] = host.split("@")
    let session = await connect(address, { username, port, ...(await sshOptions()) })
    expect((await session.command("echo $HOME").output()).stdout).toBe(home + "\n")
    session.close()
  })
})

test("the app turns on SSH over WiFi, and finds the address where it can log in", async app => {
  await withSshServer(async ({ host, port, firstKey, home }) => {
    let program = (name: string, script: string) => sh('printf "#!/bin/sh\n%s\n" "$2" > "$1"; chmod +x "$1"', `${home}/bin/${name}`, script)
    let turnedOn = () => file(`${home}/wlan`).exists()
    await pair({ privateKey: firstKey }, { host, port })

    await program("ip", "exit 1")
    expect(await findWifi(host, { port })).toEqual({ address: null, why: "The tablet is not connected to WiFi." })
    await program("ip", `[ "$*" = "-4 addr show wlan0" ] && echo "    inet 127.0.0.1/24 brd 127.0.0.255 scope global wlan0"`)
    // An older version of the tablet's software has no rm-ssh-over-wlan.
    expect(await findWifi(host, { port, turnOn: true })).toEqual({ address: "127.0.0.1" })
    await program("rm-ssh-over-wlan", 'echo "$1" > ~/wlan')
    expect(await findWifi(host, { port })).toEqual({ address: "127.0.0.1" })
    expect(await turnedOn()).toBe(false)
    expect(await findWifi(host, { port, turnOn: true })).toEqual({ address: "127.0.0.1" })
    expect(await file(`${home}/wlan`).text()).toBe("on\n")
    await program("rm-ssh-over-wlan", "echo no >&2; exit 1")
    expect(await findWifi(host, { port, turnOn: true })).toEqual({ address: null, why: "The tablet did not turn on SSH over WiFi: no" })
    // Nothing answers there.
    await program("ip", 'echo "inet 127.0.0.2/24"')
    let found: Wifi | undefined
    findWifi(host, { port }).then(f => (found = f))
    await app.until(() => found !== undefined) // the retries wait on app time
    expect(found).toEqual({ address: null, why: "This computer cannot reach the tablet by WiFi. Check that both are on the same network." })
  })
})

test("an address can be typed with root@, but not with spaces or a port", () => {
  expect(parseAddress(" root@192.168.1.20 ")).toBe("192.168.1.20")
  expect(parseAddress("tablet.local")).toBe("tablet.local")
  for (let bad of ["", "192.168.1.20:22", "a b", "-oProxy", "me@host"]) expect(parseAddress(bad)).toBe(null)
})

test("WiFi comes before USB, and a connection by USB brings a new address", async app => {
  await file("settings.json").write(JSON.stringify({ useWifi: true, wifiAddress: "192.168.1.20" }))
  let fake = fakeServer({ reachable: host => host !== "root@192.168.1.20" })
  let tablet!: Tablet
  await app.mount(() => {
    tablet = createTablet({ spawn: fake.spawn, wifi: async () => ({ address: "192.168.1.30" }) })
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

test("on the first start the app asks for the setup, and connects to nothing", async app => {
  let root = await app.load(() => import("@/index.tsx"))
  await app.settle()
  expect(root.find({ text: "Set up your tablet" }).visible).toBe(true)
  expect(root.findAll({ text: "Cancel" }).length).toBe(0)
  expect(root.findAll({ text: "Connect" }).length).toBe(0)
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

const noClaude: Claude = { ask: () => new Promise(() => {}), newChat() {}, dispose() {} }

test("a tablet that does not work can be set up again", async app => {
  let fake = fakeServer({ installed: false })
  let root = await app.mount(() => <ChatScreen spawn={fake.spawn} claude={noClaude} />)
  await app.until(() => root.findAll({ text: "Set up tablet" }).length > 0)
  await app.frame()
  expect(root.find({ text: /server not installed on the tablet: set up the tablet again/ }).visible).toBe(true)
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

test("Update shows only for a server of another version", async app => {
  let { version } = await import("../node_modules/remlink/package.json")
  let fake = fakeServer({ hello: { server: version } })
  let root = await app.mount(() => <ChatScreen spawn={fake.spawn} claude={noClaude} />)
  await app.until(() => root.findAll({ text: "Connected by USB" }).length > 0)
  expect(root.findAll({ text: "Update tablet" }).length).toBe(0)
  fake.drop()
  await app.advance(4000)
  fake.sessions.at(-1)!.hello({ server: "0.7.0" })
  await app.settle()
  expect(root.find({ text: "Update tablet" }).visible).toBe(true)
})

test("an update is done only when the new server has started", async app => {
  let { version } = await import("../node_modules/remlink/package.json")
  let hello = { server: "0.7.0" }
  let fake = fakeServer({ hello })
  let installs: { done: () => void; fail: (e: Error) => void }[] = []
  let results: string[] = []
  let tablet!: Tablet
  let root = await app.mount(() => {
    tablet = createTablet({ spawn: fake.spawn, installServer: () => new Promise((done, fail) => void installs.push({ done, fail })) })
    let onUpdate = () => tablet.update().then(() => void results.push("ok"), e => void results.push(e.message))
    return (
      <view flexDirection="row" width={600}>
        <LinkBar tablet={tablet} onUpdate={onUpdate} />
      </view>
    )
  })
  await tablet.start()
  await app.until(() => root.findAll({ text: "Update tablet" }).length > 0)
  await app.frame()

  await app.tap(root.find({ text: "Update tablet" }))
  await app.frame(2) // not settle: the button has a spinner now
  installs[0].fail(new Error("could not download"))
  await app.settle()
  expect(results).toEqual(["could not download"])

  // The files are there, but the old server still answers.
  await app.tap(root.find({ text: "Update tablet" }))
  installs[1].done()
  await app.until(() => results.length === 2)
  expect(results[1]).toBe("The tablet still has version 0.7.0.")
  await app.settle()

  await app.tap(root.find({ text: "Update tablet" }))
  await app.frame(2)
  expect(results.length).toBe(2)
  hello.server = version
  installs[2].done()
  await app.until(() => results.length === 3)
  await app.settle()
  expect(results[2]).toBe("ok")
  expect(tablet.link.isConnected()).toBe(true)
  expect(root.findAll({ text: "Update tablet" }).length).toBe(0)
})

test("a tablet that the user disconnects during an update stays disconnected", async app => {
  let fake = fakeServer()
  let installed!: () => void
  let tablet!: Tablet
  await app.mount(() => {
    tablet = createTablet({ spawn: fake.spawn, installServer: () => new Promise(done => (installed = done)) })
    return <view />
  })
  await tablet.start()
  await app.until(() => tablet.link.isConnected())
  let update = tablet.update()
  tablet.link.disconnect()
  await app.settle()
  installed()
  await update
  await app.settle()
  expect(tablet.link.status().state).toBe("idle")
  expect(fake.sessions.length).toBe(1)
})
