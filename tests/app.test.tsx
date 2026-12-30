import { test, expect, type TestApp } from "@solidrt/test"
import { decodeImage, encodeImage } from "flux:image"
import { serve } from "flux:http"
import { file } from "flux:fs"
import { theme } from "@solidrt/components"
import { inRect, type Rect } from "remlink/rect"
import { fakeServer } from "remlink/testing"
import { App } from "../src/app"
import { storePairing } from "../src/pairing.ts"
import type { Answer, Claude, ContentBlock, OnTool, Readiness } from "../src/claude.ts"
import { ACTION_BAR, BOX, BUTTONS, MARKS, PARTS, RESPONSE, STATUS, type ButtonId, type PageView } from "../src/layout.ts"
import { statusArea } from "../src/reply-layout.ts"
import { PAGE_H, PAGE_W } from "../src/page.ts"
import { applyTheme, dark, loadTheme } from "../src/theme.ts"
import { grayOf, images, overlaps, PAIRING } from "./tablet.ts"

/** A Claude that answers when the test says so. `readiness.now` is what its check gives. */
function fakeClaude() {
  let readiness: { now: Readiness } = { now: "ready" }
  let asked: { content: ContentBlock[]; tool: OnTool; answer: (a: Answer) => void; fail: (e: Error) => void }[] = []
  let chats = 1
  let claude: Claude = {
    check: async () => readiness.now,
    ask: (content, onTool) => new Promise((answer, fail) => void asked.push({ content, tool: (name, input) => onTool?.(name, input), answer, fail })),
    newChat: () => void chats++,
    dispose() {},
  }
  return { claude, asked, readiness, chats: () => chats }
}

/** The app, connected to a fake tablet that has drawn the first page. With the preview, a test can find what the tablet shows. */
async function setup(app: TestApp, preview = true) {
  await storePairing(PAIRING)
  let fake = fakeServer()
  let ai = fakeClaude()
  let root = await app.mount(() => <App spawn={fake.spawn} claude={ai.claude} preview={preview} />)
  await app.until(() => fake.sessions.length === 1 && images(fake.sessions[0]).length === 1)
  await app.settle()
  let session = fake.sessions[0]
  let down = async (points: [number, number][]) => {
    fake.pen(points.map(([x, y]) => ({ x, y, touching: true })))
    await app.settle()
  }
  let up = async (x: number, y: number) => {
    fake.pen([{ x, y }, { x, y, inRange: false }])
    await app.settle()
  }
  let stroke = async (...points: [number, number][]) => {
    await down(points)
    await up(...points.at(-1)!)
  }
  let view: PageView = "standard"
  let center = (id: ButtonId): [number, number] => {
    let r = BUTTONS[view][id]
    return [r.x + r.w / 2, r.y + r.h / 2]
  }
  let tap = async (id: ButtonId) => {
    await stroke(center(id))
    if (id === "view") view = view === "standard" ? "full" : "standard"
  }
  /** The images sent since the last call. */
  let seen = images(session).length
  let sent = () => {
    let all = images(session)
    let fresh = all.slice(seen)
    seen = all.length
    return fresh
  }
  return { ...ai, fake, root, session, down, up, stroke, center, tap, sent }
}

/** The images of a message: strips of the reply, or the box. All have the full width of the screen. */
function pictures(content: ContentBlock[]) {
  return content.flatMap(block => {
    if (block.type !== "image") return []
    let img = decodeImage(Uint8Array.from(atob(block.source.data), c => c.charCodeAt(0)))
    expect(img.width).toBe(PAGE_W)
    let gray = (x: number, y: number) => img.data[(y * img.width + x) * 4]
    /** Where the lines of ink start that cross a column. */
    let lines = (x: number) => Array.from({ length: img.height }, (_, y) => y).filter(y => gray(x, y) < 128 && (y === 0 || gray(x, y - 1) >= 128))
    /** How many dark pixels there are where the lines of a reply start. */
    let text = () => {
      let dark = 0
      for (let y = 0; y < img.height; y++) for (let x = RESPONSE.standard.x; x < 200; x++) if (gray(x, y) < 128) dark++
      return dark
    }
    return [{ height: img.height, gray, lines, text }]
  })
}

/** The app with a reply on the tablet. */
async function replied(app: TestApp, text: string) {
  let s = await setup(app)
  await s.stroke([300, 1400], [700, 1400])
  await s.tap("send")
  s.asked[0].answer(answer(text))
  await app.settle()
  s.sent()
  return s
}

/** Enough for three pages. */
const LONG = Array.from({ length: 60 }, (_, i) => `Line ${i}.`).join("\n")

/** The middle of the first line of a reply. */
const LINE = RESPONSE.standard.y + 24

const answer = (text: string): Answer => ({ text, context: { used: 2300, window: 200000 }, model: "claude-test" })

test("without settings the app connects by USB", async app => {
  let { session } = await setup(app)
  expect(session.target.host).toBe("root@10.11.99.1")
})

test("the tablet gets the page, and makes ink only in the box", async app => {
  let { session, center } = await setup(app)
  let area = session.received.filter(f => f.type === "setInk").at(-1)
  if (area?.type !== "setInk") throw new Error("no ink area")
  expect(area.on).toBe(true)
  let inks = (x: number, y: number) => area.area.some(r => inRect(r, x, y))
  expect(inks(BOX.x + 300, BOX.y + 300)).toBe(true)
  expect(inks(BOX.x + 300, BOX.y - 10)).toBe(false)
  expect(inks(...center("send"))).toBe(false)
  expect(inks(...center("clear"))).toBe(false)
  expect(inks(...center("undo"))).toBe(false)
  let gray = await grayOf(images(session)[0])
  // The action bar is between two lines, and nothing is around the box.
  expect([gray(300, ACTION_BAR.standard.y + 1), gray(300, BOX.y - 2)]).toEqual([0, 0])
  for (let [x, y] of [[300, BOX.y], [300, BOX.y + 300], [0, 1500], [PAGE_W - 1, 1500], [300, PAGE_H - 1]]) expect(gray(x, y)).toBe(255)
})

test("written and sent, the box goes to Claude and the reply comes back to the tablet", async app => {
  let { root, stroke, tap, sent, asked } = await setup(app)
  await stroke([300, 1400], [700, 1400])
  await tap("send")
  expect(asked.length).toBe(1)
  let block = asked[0].content[0]
  if (block.type !== "image") throw new Error("no image")
  let img = decodeImage(Uint8Array.from(atob(block.source.data), c => c.charCodeAt(0)))
  // Only the height of the ink, without the white above and below it.
  expect(img.width).toBe(BOX.w)
  expect(img.height < 20).toBe(true)
  let at = (x: number, y: number) => img.data[(y * img.width + x - BOX.x) * 4]
  let middle = Math.floor(img.height / 2)
  expect([at(500, middle), at(200, middle), at(500, 0), at(500, img.height - 1)]).toEqual([0, 255, 255, 255])
  expect(root.findAll({ text: "Thinking…" }).some(n => n.visible)).toBe(true)

  asked[0].tool("WebSearch")
  await app.settle()
  expect(root.findAll({ text: "Searching the web…" }).some(n => n.visible)).toBe(true)

  sent()
  asked[0].answer(answer("Hello there."))
  await app.settle()
  expect(root.findAll({ text: "Hello there." }).some(n => n.visible)).toBe(true)
  let pushed = sent()
  expect(pushed.map(i => i.rect)).toEqual([PARTS.standard.reply, statusArea({ kind: "thinking", label: "Searching the web…" }, "standard"), PARTS.standard.gauge])
  expect(root.findAll({ text: /context 2\.3K of 200K/ }).length).toBe(1)
  let gray = await grayOf(pushed[0])
  let dark = 0
  for (let y = RESPONSE.standard.y; y < RESPONSE.standard.y + 60; y++) for (let x = RESPONSE.standard.x; x < RESPONSE.standard.x + 300; x++) if (gray(x, y) < 128) dark++
  expect(dark > 100).toBe(true)
})

test("the tablet shows the answer without the transcription", async app => {
  let { root, stroke, tap, asked } = await setup(app)
  await stroke([300, 1400], [700, 1400])
  await tap("send")
  asked[0].answer(answer("<transcript>\nHow are you?\n</transcript>\n\nVery well."))
  await app.settle()
  expect(root.findAll({ text: "Very well." }).some(n => n.visible)).toBe(true)
  expect(root.findAll({ text: /How are you|transcript/ }).length).toBe(0)
})

test("send clears the box on the tablet", async app => {
  let { root, stroke, tap, sent, asked } = await setup(app)
  await stroke([300, 1400], [700, 1400])
  sent()
  await tap("send")
  let box = sent().filter(i => overlaps(i.rect, { x: 300, y: 1400, w: 400, h: 1 })).at(-1)!
  expect((await grayOf(box))(500, 1400)).toBe(255)
  asked[0].answer(answer("Hello."))
  await app.settle()
  await tap("send")
  expect(asked.length).toBe(1)
  expect(root.find({ text: "Nothing written yet" }).visible).toBe(true)
})

test("a reply that comes while the user writes does not touch the box", async app => {
  let { stroke, tap, down, up, sent, asked } = await setup(app)
  await stroke([300, 1400], [700, 1400])
  await tap("send")
  sent()
  await down([[300, 1600], [500, 1600]])
  asked[0].answer(answer("Here."))
  await app.settle()
  let during = sent()
  expect(during.length > 0).toBe(true)
  let status = { ...BOX, h: 100 }
  expect(during.every(i => i.rect.y + i.rect.h <= status.y + status.h)).toBe(true)
  await up(500, 1600)
})

test("undo and redo change the tablet where the stroke is", async app => {
  let { stroke, tap, sent } = await setup(app)
  await stroke([300, 1400], [700, 1400])
  await stroke([300, 1500], [700, 1500])
  sent()
  await tap("undo")
  let [undone] = sent().filter(i => overlaps(i.rect, BOX))
  expect((await grayOf(undone))(500, 1500)).toBe(255)
  await tap("redo")
  let [redone] = sent().filter(i => overlaps(i.rect, BOX))
  expect((await grayOf(redone))(500, 1500)).toBe(0)
})

test("a stroke outside the box is no ink, and nothing written is not sent", async app => {
  let { root, stroke, tap, asked } = await setup(app)
  await stroke([300, 400], [700, 400])
  await tap("send")
  expect(asked.length).toBe(0)
  expect(root.find({ text: "Nothing written yet" }).visible).toBe(true)
})

test("a finger taps a button, the hand that holds the pen does not", async app => {
  let { fake, stroke, center, asked } = await setup(app)
  await stroke([300, 1400], [700, 1400])
  let [x, y] = center("send")
  let finger = async () => {
    fake.touch([{ x, y }, { x, y, touching: false }])
    await app.settle()
  }
  await finger() // the pen has just gone
  expect(asked.length).toBe(0)
  await app.advance(2000)
  await finger()
  expect(asked.length).toBe(1)
})

test("a new chat drops the reply that is still on its way", async app => {
  let { root, stroke, tap, asked, chats } = await setup(app)
  await stroke([300, 1400], [700, 1400])
  await tap("send")
  await tap("newChat")
  expect(chats()).toBe(2)
  asked[0].answer(answer("Too late."))
  await app.settle()
  expect(root.findAll({ text: "Too late." }).length).toBe(0)
  await tap("send") // the box is empty now
  expect(asked.length).toBe(1)
})

test("an error of Claude shows, and the next send sends the message again", async app => {
  let { root, stroke, tap, asked } = await setup(app)
  await stroke([300, 1400], [700, 1400])
  await tap("send")
  asked[0].fail(new Error("claude not found on PATH"))
  await app.settle()
  expect(root.findAll({ text: "Something went wrong: claude not found on PATH" }).some(n => n.visible)).toBe(true)
  await tap("send")
  expect(asked.length).toBe(2)
  expect(asked[1].content).toEqual(asked[0].content)
})

test("clear drops a message that failed", async app => {
  let { stroke, tap, asked } = await setup(app)
  await stroke([300, 1400], [700, 1400])
  await tap("send")
  asked[0].fail(new Error("claude not found on PATH"))
  await app.settle()
  await tap("clear")
  await tap("send")
  expect(asked.length).toBe(1)
})

test("the window shows what Claude does, its model and its context", async app => {
  let { root, stroke, tap, asked } = await setup(app)
  let shows = (text: string) => root.findAll({ text }).some(n => n.visible)
  expect(shows("Ready")).toBe(true)
  await stroke([300, 1400], [700, 1400])
  await tap("send")
  expect(shows("Ready")).toBe(false)
  asked[0].answer(answer("Hello there."))
  await app.settle()
  expect([shows("Ready"), shows("claude-test · context 2.3K of 200K")]).toEqual([true, true])
})

test("a lost login shows in the window after a failed message, and can be checked again", async app => {
  let { root, stroke, tap, asked, readiness } = await setup(app)
  let blocked = () => root.findAll({ text: /^Not logged in/ }).length > 0
  await stroke([300, 1400], [700, 1400])
  await tap("send")
  readiness.now = "logged-out"
  asked[0].fail(new Error("no login"))
  await app.settle()
  expect(blocked()).toBe(true)
  readiness.now = "ready"
  await app.input([{ type: "pointer", action: "move", x: 0, y: 0 }])
  await app.settle()
  await app.tap(root.find({ text: "Check again" }))
  await app.settle()
  expect(blocked()).toBe(false)
  expect(root.find({ text: "The last message failed" }).visible).toBe(true)
})

test("the window has no preview unless the start asks for it, and the tablet gets the reply without it", async app => {
  let { root, stroke, tap, asked, sent } = await setup(app, false)
  expect(root.findAll({ label: "preview" }).length).toBe(0)
  await stroke([300, 1400], [700, 1400])
  await tap("send")
  sent()
  asked[0].answer(answer("Hello there."))
  await app.settle()
  let page = await grayOf(sent().find(i => overlaps(i.rect, PARTS.standard.reply))!)
  let line = Array.from({ length: 300 }, (_, i) => page(RESPONSE.standard.x + i, LINE))
  expect(line.some(g => g < 128)).toBe(true)
})

test("the window shows the version of the server while the tablet is connected", async app => {
  let { root, tap } = await setup(app)
  // The version that the fake server tells.
  expect(root.find({ text: "remlink-server fake" }).visible).toBe(true)
  await tap("exit")
  expect(root.findAll({ text: /^remlink-server/ }).length).toBe(0)
})

test("dark mode changes the window and is stored, and the tablet stays white", async app => {
  applyTheme()
  let { root, stroke, tap, asked, sent } = await setup(app)
  let light = { ...theme.color }
  let toggle = async () => {
    await app.tap(root.find({ label: "dark mode" }))
    await app.settle()
  }
  sent()
  await toggle()
  expect([dark(), theme.color.background === light.background]).toEqual([true, false])
  expect(sent()).toEqual([])
  await stroke([300, 1400], [700, 1400])
  await tap("send")
  sent()
  asked[0].answer(answer("Hello there."))
  await app.settle()
  let page = await grayOf(sent().find(i => overlaps(i.rect, PARTS.standard.reply))!)
  expect(page(700, LINE + 300)).toBe(255)
  // As at the next start.
  expect(await file("theme.json").json()).toEqual({ dark: true })
  applyTheme()
  await loadTheme()
  await app.settle()
  expect(dark()).toBe(true)
  await toggle()
  expect({ ...theme.color }).toEqual(light)
})

test("exit hands the tablet back", async app => {
  let { root, session, tap } = await setup(app)
  await tap("exit")
  expect(session.received.at(-1)?.type).toBe("bye")
  expect(root.find({ text: "Not connected" }).visible).toBe(true)
})

test("the power button hands the tablet back, and Connect takes it again", async app => {
  let { root, fake, session } = await setup(app)
  session.powerButton()
  await app.settle()
  await app.advance(20000)
  expect(root.find({ text: "Not connected" }).visible).toBe(true)
  expect(fake.sessions.length).toBe(1)
  await app.tap(root.find({ label: "connect" }))
  await app.until(() => fake.sessions.length === 2)
})

test("a picture in a reply is loaded and goes to the tablet with the text", async app => {
  let data = new Uint8Array(300 * 200 * 4)
  for (let i = 0; i < data.length; i += 4) data.set([0, 0, 0, 255], i)
  let png = encodeImage({ data, width: 300, height: 200 })
  let server = serve({ port: 0, fetch: () => new Response(png as Uint8Array<ArrayBuffer>, { headers: { "content-type": "image/png" } }) })
  let { root, stroke, tap, sent, asked } = await setup(app)
  await stroke([300, 1400], [700, 1400])
  await tap("send")
  asked[0].answer(answer(`Look:\n\n![A black box](http://127.0.0.1:${server.port}/box.png)`))
  await app.until(() => root.findAll({ text: "A black box" }).length > 0)
  await app.settle()
  server.close()
  let reply = sent().filter(i => i.rect.h === PARTS.standard.reply.h).at(-1)!
  let gray = await grayOf(reply)
  expect(gray(RESPONSE.standard.x + RESPONSE.standard.w / 2, RESPONSE.standard.y + 43 + 24 + 200)).toBe(0)
})

/** The app with a reply that has two pictures, of which the site has only the first. `other` is the message about the second. */
async function missingPicture(app: TestApp) {
  let png = encodeImage({ data: new Uint8Array(30 * 20 * 4).fill(255), width: 30, height: 20 })
  let calls: string[] = []
  let server = serve({
    port: 0,
    fetch: req => {
      calls.push(req.url)
      if (!req.url.startsWith("/good")) return new Response("", { status: 404 })
      return new Response(png as Uint8Array<ArrayBuffer>, { headers: { "content-type": "image/png" } })
    },
  })
  let at = (path: string) => `http://127.0.0.1:${server.port}${path}`
  let s = await setup(app)
  await s.stroke([300, 1400], [700, 1400])
  await s.tap("send")
  s.asked[0].answer(answer(`Look:\n\n![A box](${at("/good-1.png")})\n\n![A cat](${at("/gone.png")})`))
  await app.until(() => s.asked.length === 2)
  await app.settle()
  let [other] = s.asked[1].content
  return { ...s, at, calls, server, other: other.type === "text" ? other.text : "" }
}

test("a picture that does not load is replaced by another one of Claude", async app => {
  let { root, asked, at, calls, server, other } = await missingPicture(app)
  expect(asked[1].content.length).toBe(1)
  expect(other).toContain(`1. ${at("/gone.png")} (The address does not work: HTTP 404.)`)
  expect(other.includes(at("/good-1.png"))).toBe(false)
  expect(root.findAll({ text: "Looking for another image…" }).length > 0).toBe(true)
  asked[1].answer(answer(`1. ![Another cat](${at("/good-2.png")})`))
  await app.until(() => root.findAll({ text: "Another cat" }).length > 0)
  await app.settle()
  server.close()
  expect(root.findAll({ text: "A box" }).length > 0).toBe(true)
  expect(asked.length).toBe(2)
  expect(calls.sort()).toEqual(["/gone.png", "/good-1.png", "/good-2.png"])
})

test("Claude is asked for another picture only one time", async app => {
  let { root, asked, at, calls, server } = await missingPicture(app)
  asked[1].answer(answer(`1. ![Another cat](${at("/gone-2.png")})`))
  let note = "(Image not shown: Another cat. The address does not work: HTTP 404.)"
  await app.until(() => root.findAll({ text: note }).length > 0)
  await app.settle()
  server.close()
  expect(asked.length).toBe(2)
  expect(calls.length).toBe(3)
})

test("without another picture the reply shows the reason", async app => {
  let { root, asked, at, calls, server, stroke, tap } = await missingPicture(app)
  let note = "(Image not shown: A cat. The address does not work: HTTP 404.)"
  // The same address again gets no request.
  asked[1].answer(answer(`1. ![A cat](${at("/gone.png")})`))
  await app.until(() => root.findAll({ text: note }).length > 0)
  await app.settle()
  server.close()
  expect(calls.length).toBe(2)
  // And the next message is sent as usual.
  await stroke([300, 1400], [700, 1400])
  await tap("send")
  expect(asked.length).toBe(3)
})

test("an error of Claude in the search for another picture does not take the reply away", async app => {
  let { root, asked, server } = await missingPicture(app)
  asked[1].fail(new Error("overloaded"))
  await app.until(() => root.findAll({ text: "(Image not shown: A cat. The address does not work: HTTP 404.)" }).length > 0)
  await app.settle()
  server.close()
  expect(root.findAll({ text: "Look:" }).length > 0).toBe(true)
})

test("a new chat stops the search for another picture", async app => {
  let { root, asked, calls, at, server, tap } = await missingPicture(app)
  await tap("newChat")
  asked[1].answer(answer(`1. ![Another cat](${at("/good-2.png")})`))
  await app.settle()
  server.close()
  expect(calls.length).toBe(2)
  expect(root.findAll({ text: "Look:" }).length).toBe(0)
})

test("the pen writes on the reply, but not on what is there without one", async app => {
  let { session, stroke, tap, asked } = await setup(app)
  let inks = () => {
    let area = session.received.filter(f => f.type === "setInk").at(-1)
    if (area?.type !== "setInk") throw new Error("no ink area")
    return area.area.some(r => inRect(r, 700, 800)) && !area.area.some(r => inRect(r, BUTTONS.standard.exit.x + 5, BUTTONS.standard.exit.y + 5))
  }
  expect(inks()).toBe(false)
  await stroke([300, 1400], [700, 1400])
  await tap("send")
  expect(inks()).toBe(false)
  asked[0].answer(answer("Hello."))
  await app.settle()
  expect(inks()).toBe(true)
})

test("a marked reply goes to Claude with its marks, before the box", async app => {
  let { stroke, tap, sent, asked } = await replied(app, "Hello there.")
  await stroke([300, 120], [700, 120])
  await stroke([300, 1500], [700, 1500])
  sent()
  await tap("send")
  expect(asked[1].content.map(b => b.type)).toEqual(["text", "image", "text", "image"])
  let [reply, box] = pictures(asked[1].content)
  expect(reply.lines(600).length).toBe(1)
  expect(reply.text() > 100).toBe(true)
  expect(reply.height < 300).toBe(true) // and not the blank page below it
  expect(box.height < 20).toBe(true)
  expect(box.gray(500, Math.floor(box.height / 2))).toBe(0)
  // The tablet has neither ink any more.
  let pushed = sent()
  for (let [x, y] of [[500, 120], [500, 1500]]) {
    let last = pushed.filter(i => inRect(i.rect, x, y)).at(-1)!
    expect((await grayOf(last))(x, y)).toBe(255)
  }
})

test("without marks only the box is sent, and marks alone can be sent", async app => {
  let { stroke, tap, asked } = await replied(app, "Hello there.")
  await stroke([300, 1500], [700, 1500])
  await tap("send")
  expect(asked[1].content.map(b => b.type)).toEqual(["image"])
  asked[1].answer(answer("Again."))
  await app.settle()
  await stroke([300, 800], [700, 800])
  await tap("send")
  expect(asked[2].content.map(b => b.type)).toEqual(["text", "image"])
})

test("a mark stays with its text on a long reply, and marks near each other are sent as one image", async app => {
  let { stroke, tap, sent, asked } = await replied(app, LONG)
  await stroke([600, 1000], [900, 1000])
  sent()
  await tap("scrollDown")
  let page = await grayOf(sent().filter(i => i.rect.h === PARTS.standard.reply.h).at(-1)!)
  // Half a page up, by whole lines.
  let step = Math.floor(RESPONSE.standard.h / 2 / 43.2) * 43.2
  expect([page(700, 1000), page(700, Math.round(1000 - step))]).toEqual([255, 0])
  await stroke([600, 500], [900, 500])
  await tap("scrollUp")
  page = await grayOf(sent().filter(i => i.rect.h === PARTS.standard.reply.h).at(-1)!)
  expect(page(700, 1000)).toBe(0)
  expect(page(700, 500)).toBe(255)
  await tap("send")
  let [strip, ...more] = pictures(asked[1].content)
  expect(more.length).toBe(0)
  let [upper, lower, ...others] = strip.lines(700)
  expect(others).toEqual([])
  expect(Math.abs(lower - upper - Math.abs(500 + step - 1000)) <= 1).toBe(true)
  expect(strip.height < 600).toBe(true)
})

test("marks far from each other on a long reply are sent as two strips, with the lines around them", async app => {
  let { stroke, tap, asked } = await replied(app, LONG)
  await stroke([600, 200], [900, 200])
  await tap("scrollDown")
  await tap("scrollDown")
  await stroke([600, 800], [900, 800])
  await tap("send")
  expect(asked[1].content.map(b => b.type)).toEqual(["text", "image", "image"])
  for (let strip of pictures(asked[1].content)) {
    expect(strip.lines(700).length).toBe(1)
    expect(strip.text() > 500).toBe(true)
    expect(strip.height < 500).toBe(true)
  }
})

test("a small mark in the full view does not send the full page", async app => {
  let { stroke, tap, asked } = await replied(app, LONG)
  await tap("view")
  await stroke([700, 900], [710, 900])
  await tap("send")
  let [strip, ...more] = pictures(asked[1].content)
  expect(more.length).toBe(0)
  expect(strip.lines(705).length).toBe(1)
  expect(strip.height < 500).toBe(true)
})

test("undo takes a mark away on another page than it was made on", async app => {
  let { stroke, tap, sent, asked } = await replied(app, LONG)
  await stroke([600, 1000], [900, 1000])
  await tap("scrollDown")
  await tap("undo")
  await tap("scrollUp")
  expect((await grayOf(sent().filter(i => i.rect.h === PARTS.standard.reply.h).at(-1)!))(700, 1000)).toBe(255)
  await tap("send")
  expect(asked.length).toBe(1)
})

test("the eraser removes a mark, and the text under it comes back", async app => {
  let { fake, stroke, sent } = await replied(app, "Hello there, this is a line of text.")
  await stroke([80, LINE], [700, LINE])
  sent()
  fake.pen([[60, LINE], [760, LINE]].map(([x, y]) => ({ x, y, touching: true, eraser: true })))
  await app.settle()
  fake.pen([{ x: 760, y: LINE, eraser: true }, { x: 760, y: LINE, inRange: false }])
  await app.settle()
  let gray = await grayOf(sent().at(-1)!)
  let dark = 0
  for (let x = 80; x < 480; x++) if (gray(x, LINE) < 128) dark++
  expect(dark > 20 && dark < 300).toBe(true) // letters, and no line
  expect(gray(680, LINE)).toBe(255)
})

test("clear empties the box, and the ink on the reply stays", async app => {
  let { stroke, tap, sent, asked } = await replied(app, "Hello there.")
  await stroke([300, 800], [700, 800])
  await stroke([300, 1500], [700, 1500])
  sent()
  await tap("clear")
  let box = sent().filter(i => inRect(i.rect, 500, 1500)).at(-1)!
  expect((await grayOf(box))(500, 1500)).toBe(255)
  await tap("undo") // the ink on the reply still has its undo
  await tap("redo")
  await tap("send")
  expect(asked[1].content.map(b => b.type)).toEqual(["text", "image"])
  expect(pictures(asked[1].content)[0].lines(500).length).toBe(1)
})

test("clear removes all ink in the full view", async app => {
  let { stroke, tap, asked } = await replied(app, "Hello there.")
  await stroke([300, 800], [700, 800])
  await tap("view")
  await stroke([300, 1500], [700, 1500])
  await tap("clear")
  await tap("send")
  expect(asked.length).toBe(1)
})

test("clear leaves the ink of the full view that was made where the box is", async app => {
  let { stroke, tap, asked } = await replied(app, "Hello there.")
  await tap("view")
  await stroke([300, 1500], [700, 1500])
  await tap("view")
  await stroke([300, 1600], [700, 1600])
  await tap("clear")
  await tap("send")
  expect(asked[1].content.map(b => b.type)).toEqual(["text", "image"])
  expect(pictures(asked[1].content)[0].lines(500).length).toBe(1)
})

test("redo does not bring back ink of the box after a clear", async app => {
  // With ink from the full view where the box is, and without it.
  let { stroke, tap, asked } = await replied(app, "Hello there.")
  for (let fromFull of [false, true]) {
    if (fromFull) {
      await tap("view")
      await stroke([300, 1500], [700, 1500])
      await tap("view")
    }
    await stroke([300, 1700], [700, 1700]) // stays, so that there is something to clear
    await stroke([300, 1600], [700, 1600])
    await tap("undo")
    await tap("clear")
    await tap("redo")
    await tap("send")
    expect(asked.length).toBe(fromFull ? 2 : 1)
  }
  // Only the ink on the page.
  expect(asked[1].content.map(b => b.type)).toEqual(["text", "image"])
})

/** The app after a message that failed: clear drops it, also without ink in the box. */
async function failed(app: TestApp) {
  let s = await setup(app)
  await s.stroke([300, 1400], [700, 1400])
  await s.tap("send")
  s.asked[0].fail(new Error("claude not found on PATH"))
  await app.settle()
  return s
}

test("ink that undo took away before a change of the view goes with the box, too", async app => {
  let { stroke, tap, asked } = await failed(app)
  await stroke([300, 1600], [700, 1600])
  await tap("undo")
  await tap("view")
  await tap("view")
  await tap("clear")
  await tap("redo")
  await tap("send")
  expect(asked.length).toBe(1)
})

test("clear leaves the ink of the page that undo took away", async app => {
  let { stroke, tap, asked } = await failed(app)
  await tap("view")
  await stroke([300, 1500], [700, 1500])
  await tap("view")
  await tap("undo")
  await tap("clear")
  await tap("redo")
  await tap("send")
  expect(asked[1].content.map(b => b.type)).toEqual(["image"])
  expect(pictures(asked[1].content)[0].lines(500).length).toBe(1)
})

test("new chat is gray without a conversation, and leaves the ink then", async app => {
  let { session, stroke, tap, sent, asked, chats } = await setup(app)
  let { newChat } = BUTTONS.standard
  expect((await darkest(images(session), newChat)) > 100).toBe(true)
  await stroke([300, 1400], [700, 1400])
  await tap("newChat")
  expect(chats()).toBe(1)
  sent()
  await tap("send")
  expect(asked.length).toBe(1)
  expect(await darkest(sent(), newChat)).toBe(0)
  await tap("newChat")
  expect(chats()).toBe(2)
  expect((await darkest(sent(), newChat)) > 100).toBe(true)
})

test("clear is black only when it has something to remove", async app => {
  let { stroke, tap, sent } = await replied(app, "Hello there.")
  let standard = BUTTONS.standard.clear
  let full = BUTTONS.full.clear
  await stroke([300, 1500], [700, 1500])
  expect(await darkest(sent(), standard)).toBe(0)
  await tap("undo")
  expect((await darkest(sent(), standard)) > 100).toBe(true)
  await tap("clear") // does nothing: redo still has the stroke
  await tap("redo")
  expect(await darkest(sent(), standard)).toBe(0)
  await tap("clear")
  expect((await darkest(sent(), standard)) > 100).toBe(true)
  // Ink on the reply: only the full view clears it.
  await stroke([300, 800], [700, 800])
  await tap("view")
  expect(await darkest(sent(), full)).toBe(0)
  await tap("view")
  expect((await darkest(sent(), standard)) > 100).toBe(true)
})

test("clear is black after a message that failed, until it drops the message", async app => {
  let { tap, sent } = await failed(app)
  expect(await darkest(sent(), BUTTONS.standard.clear)).toBe(0)
  await tap("clear")
  expect((await darkest(sent(), BUTTONS.standard.clear)) > 100).toBe(true)
})

test("a failed send keeps the marks for the next", async app => {
  let { stroke, tap, asked } = await replied(app, "Hello there.")
  await stroke([300, 800], [700, 800])
  await tap("send")
  asked[1].fail(new Error("no network"))
  await app.settle()
  await tap("send")
  expect(asked.length).toBe(3)
  expect(asked[2].content).toEqual(asked[1].content)
})

/** Where the tablet draws ink now. */
function inkOf(session: Awaited<ReturnType<typeof setup>>["session"]) {
  let area = session.received.filter(f => f.type === "setInk").at(-1)
  if (area?.type !== "setInk") throw new Error("no ink area")
  return (x: number, y: number) => area.on && area.area.some(r => inRect(r, x, y))
}

test("the bar takes no ink, and a stroke into it ends at its edge", async app => {
  let { session, center, stroke, tap, asked } = await replied(app, LONG)
  let inks = inkOf(session)
  for (let id of Object.keys(BUTTONS.standard) as ButtonId[]) expect(inks(...center(id))).toBe(false)
  let { y, h } = ACTION_BAR.standard
  expect([y - 5, y + 2, y + h - 3, y + h + 5].map(at => inks(150, at))).toEqual([true, false, false, true])
  await stroke([1300, 500], [1300, y + h / 2])
  await tap("send")
  expect(asked[1].content.map(b => b.type)).toEqual(["text", "image"]) // nothing in the box
  // From where it started to the bar, and no more.
  let [strip] = pictures(asked[1].content)
  let dark = Array.from({ length: strip.height }, (_, at) => strip.gray(1300, at)).filter(g => g < 128).length
  expect(Math.abs(dark - (y - 500)) < 12).toBe(true)
})

/** The darkest pixel of a button in the last image that has it. */
async function darkest(sent: ReturnType<typeof images>, r: Rect) {
  let gray = await grayOf(sent.filter(i => overlaps(i.rect, r)).at(-1)!)
  let min = 255
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) min = Math.min(min, gray(x, y))
  return min
}

test("scroll up and down are gray when there is nothing to scroll", async app => {
  let { stroke, tap, sent, asked } = await setup(app)
  await stroke([300, 1400], [700, 1400])
  await tap("send")
  sent()
  asked[0].answer(answer(LONG))
  await app.settle()
  let scrollDown = BUTTONS.standard.scrollDown
  expect(await darkest(sent(), scrollDown)).toBe(0)
  for (let i = 0; i < 5; i++) await tap("scrollDown")
  expect((await darkest(sent(), scrollDown)) > 100).toBe(true)
})

test("scroll down is gray in the full view when the page shows the end of the reply", async app => {
  // Too long for the standard view, but not for the full view.
  let { tap, sent } = await replied(app, LONG.split("\n").slice(0, 30).join("\n"))
  await tap("view")
  expect((await darkest(sent(), BUTTONS.full.scrollDown)) > 100).toBe(true)
  await tap("scrollDown")
  expect(sent().length).toBe(0)
  await tap("view")
  expect(await darkest(sent(), BUTTONS.standard.scrollDown)).toBe(0)
})

test("the full view has no box, and ink on the full page", async app => {
  let { session, tap, sent } = await setup(app)
  await tap("view")
  let inks = inkOf(session)
  for (let y of [300, BOX.y - 5, BOX.y + 5, 1800]) expect(inks(700, y)).toBe(true)
  let page = await grayOf(sent().at(-1)!)
  expect([page(300, ACTION_BAR.standard.y + 1), page(300, BOX.y - 2), page(300, ACTION_BAR.full.h - 2)]).toEqual([255, 255, 0])
  await tap("view")
  inks = inkOf(session)
  expect([inks(700, 300), inks(700, 1800)]).toEqual([false, true])
  page = await grayOf(sent().at(-1)!)
  expect([page(300, ACTION_BAR.standard.y + 1), page(300, BOX.y - 2), page(300, ACTION_BAR.full.h - 2)]).toEqual([0, 0, 255])
})

test("a page of writing goes to Claude as one image, without the hint on it", async app => {
  let { root, stroke, tap, sent, asked } = await setup(app)
  await tap("view")
  // Over the hint, and to the end of the page.
  let ys = Array.from({ length: 11 }, (_, i) => 200 + i * 150)
  for (let y of ys) await stroke([600, y], [700, y])
  sent()
  await tap("send")
  expect(asked[0].content.map(b => b.type)).toEqual(["image"])
  let [page] = pictures(asked[0].content)
  expect(page.lines(650).map(y => y - page.lines(650)[0])).toEqual(ys.map(y => y - 200))
  let dark = 0
  for (let y = 0; y < page.height; y++) for (let x = 72; x < 500; x++) if (page.gray(x, y) < 250) dark++
  expect(dark).toBe(0)
  // The tablet has the ink no more.
  let last = sent().filter(i => inRect(i.rect, 650, 1700)).at(-1)!
  expect((await grayOf(last))(650, 1700)).toBe(255)
  asked[0].answer(answer("Hello there."))
  await app.settle()
  expect(root.findAll({ text: "Hello there." }).some(n => n.visible)).toBe(true)

  // The reply with the writing below it, at the height where the box was.
  await stroke([300, 1500], [700, 1500])
  await tap("send")
  expect(asked[1].content.map(b => b.type)).toEqual(["text", "image"])
  expect(pictures(asked[1].content)[0].lines(500).length).toBe(1)
})

test("the full page takes no ink while Claude thinks", async app => {
  let { session, stroke, tap, asked } = await setup(app)
  await tap("view")
  await stroke([300, 400], [700, 400])
  await tap("send")
  expect(inkOf(session)(700, 800)).toBe(false)
  asked[0].fail(new Error("no network"))
  await app.settle()
  expect(inkOf(session)(700, 800)).toBe(true)
})

test("ink in the box stays at its place in the full view, and then belongs to the page", async app => {
  let { stroke, tap, sent, asked } = await replied(app, "Hello there.")
  await stroke([300, 1500], [700, 1500])
  await tap("view")
  expect((await grayOf(sent().at(-1)!))(500, 1500)).toBe(0)
  // Back: below the end of the page, one scroll down.
  await tap("view")
  expect((await grayOf(sent().at(-1)!))(500, 1500)).toBe(255)
  await tap("scrollDown")
  let page = await grayOf(sent().filter(i => i.rect.h === PARTS.standard.reply.h).at(-1)!)
  let found = 0
  for (let y = MARKS.standard.y; y < ACTION_BAR.standard.y; y++) if (page(500, y) === 0) found++
  expect(found > 0).toBe(true)
  await tap("send")
  let images = pictures(asked[1].content)
  expect(images.length).toBe(1)
  expect(images[0].lines(500).length).toBe(1)
})

test("ink that was in the box before the reply came goes to that reply in the full view", async app => {
  let { stroke, tap, sent, asked } = await setup(app)
  await stroke([300, 1400], [700, 1400])
  await tap("send")
  await stroke([300, 1600], [700, 1600])
  await tap("view")
  expect((await grayOf(sent().at(-1)!))(500, 1600)).toBe(0)
  asked[0].answer(answer("Hello."))
  await app.settle()
  let last = sent().filter(i => inRect(i.rect, 500, 1600)).at(-1)!
  expect((await grayOf(last))(500, 1600)).toBe(0)
  await tap("send")
  expect(pictures(asked[1].content)[0].lines(500).length).toBe(1)
})

test("the full view scrolls to the end of the reply and no further, and takes ink there", async app => {
  let { stroke, tap, sent, asked } = await replied(app, LONG)
  await tap("view")
  expect(await darkest(sent(), BUTTONS.full.scrollDown)).toBe(0)
  for (let i = 0; i < 4; i++) await tap("scrollDown")
  let pushed = sent()
  expect((await darkest(pushed, BUTTONS.full.scrollDown)) > 100).toBe(true)
  // The last page has the end of the reply on it.
  let page = await grayOf(pushed.filter(i => i.rect.h === PARTS.full.reply.h).at(-1)!)
  let dark = 0
  for (let y = MARKS.full.y; y < 1850; y++) for (let x = RESPONSE.full.x; x < 200; x++) if (page(x, y) < 128) dark++
  expect(dark > 100).toBe(true)
  await stroke([300, 1000], [700, 1000])
  await tap("undo")
  await tap("redo")
  await tap("send")
  let found = pictures(asked[1].content)
  expect(found.length).toBe(1)
  expect(found[0].lines(500).length).toBe(1)
})

test("the full view fills the page with the reply, also from its end", async app => {
  let { stroke, tap, sent } = await replied(app, LONG)
  let lowestText = async () => {
    let gray = await grayOf(sent().at(-1)!)
    let low = 0
    for (let y = MARKS.full.y; y < 1850; y++) for (let x = RESPONSE.full.x; x < 200; x++) if (gray(x, y) < 128) low = y
    return low
  }
  await tap("view")
  expect((await lowestText()) > 1750).toBe(true)
  await tap("view")
  for (let i = 0; i < 3; i++) await tap("scrollDown")
  await tap("view")
  expect((await lowestText()) > 1750).toBe(true)

  // With ink in the box, the reply stays: the ink is then below it, not on it.
  await tap("view")
  for (let i = 0; i < 3; i++) await tap("scrollDown")
  await stroke([300, 1400], [700, 1400])
  await tap("view")
  expect((await lowestText()) < BOX.y).toBe(true)
})

test("a drawing that does not fit is cut off, and whole after scrolling", async app => {
  let text = Array.from({ length: 16 }, (_, i) => `Line ${i}.`).join("\n")
  let { tap, sent } = await replied(app, `${text}\n\n<svg viewBox="0 0 600 300"><rect x="0" y="0" width="600" height="300" fill="#000"/></svg>\n\nDone.`)
  // The rows of the screen in which the drawing is, in the last image of the reply.
  let drawn = (gray: (x: number, y: number) => number) => {
    let ys = []
    for (let y = MARKS.standard.y; y < ACTION_BAR.standard.y; y++) if (gray(1200, y) === 0) ys.push(y)
    return { top: ys[0], end: ys.at(-1)! + 1 }
  }
  let page = async () => drawn(await grayOf(sent().filter(i => i.rect.h === PARTS.standard.reply.h).at(-1)!))
  await tap("scrollDown")
  let whole = await page()
  // Twice as wide as high, and the full width of the reply.
  expect(Math.abs(whole.end - whole.top - RESPONSE.standard.w / 2) <= 2).toBe(true)
  await tap("scrollUp")
  let cut = await page()
  expect(cut.end).toBe(RESPONSE.standard.y + RESPONSE.standard.h)
  expect(cut.end - cut.top > 50 && cut.end - cut.top < whole.end - whole.top).toBe(true)
})

/** How many dark pixels an image has at the status line. */
async function darkAt(image: Parameters<typeof grayOf>[0], view: PageView) {
  let gray = await grayOf(image)
  let dark = 0
  for (let y = STATUS[view].y; y < STATUS[view].y + 43; y++) for (let x = STATUS[view].x; x < 600; x++) if (gray(x, y) < 200) dark++
  return dark
}

test("the status line is below the action bar, and goes when the reply comes", async app => {
  let { session, stroke, tap, sent, asked } = await setup(app)
  expect((await darkAt(images(session)[0], "standard")) > 100).toBe(true)
  await tap("view")
  expect((await darkAt(sent().at(-1)!, "full")) > 100).toBe(true)
  await tap("view")
  await stroke([300, 1500], [700, 1500])
  sent()
  await tap("send")
  let status = () => sent().filter(i => inRect(i.rect, STATUS.standard.x, STATUS.standard.y)).at(-1)!
  expect((await darkAt(status(), "standard")) > 100).toBe(true)
  asked[0].answer(answer("Hello there."))
  await app.settle()
  expect(await darkAt(status(), "standard")).toBe(0)
})

test("the eraser on the status line does not remove it, and the line is not sent", async app => {
  let { fake, stroke, tap, sent, asked } = await setup(app)
  let y = STATUS.standard.y + 24
  await stroke([80, y], [900, y])
  sent()
  fake.pen([[60, y], [950, y]].map(([x, y]) => ({ x, y, touching: true, eraser: true })))
  await app.settle()
  fake.pen([{ x: 950, y, eraser: true }, { x: 950, y, inRange: false }])
  await app.settle()
  let gone = sent().filter(i => inRect(i.rect, 300, y)).at(-1)!
  expect((await darkAt(gone, "standard")) > 100).toBe(true)
  await stroke([300, 1500], [700, 1500])
  await tap("send")
  let [box] = pictures(asked[0].content)
  expect(box.height < 20).toBe(true)
})

test("a mark stays on its line when the view changes, and undo removes it there", async app => {
  let { stroke, tap, sent } = await replied(app, "Hello there, this is a line of text.")
  await stroke([700, LINE], [900, LINE])
  await tap("view")
  let line = RESPONSE.full.y + 24
  let page = await grayOf(sent().at(-1)!)
  expect([page(800, line), page(800, line + 40)]).toEqual([0, 255])
  await tap("undo")
  page = await grayOf(sent().filter(i => inRect(i.rect, 800, line)).at(-1)!)
  expect(page(800, line)).toBe(255)
})

test("the conversation stays when the window shows the setup, and back connects again", async app => {
  let { root, fake } = await replied(app, "Hello there.")
  let replies = () => root.findAll({ text: "Hello there." }).filter(n => n.visible).length
  let before = replies()
  await app.link("/setup")
  await app.settle()
  expect(root.find({ text: "Set up your tablet" }).visible).toBe(true)
  expect(fake.sessions.length).toBe(1)
  await app.back()
  await app.until(() => fake.sessions.length === 2 && images(fake.sessions[1]).length > 0)
  await app.settle()
  expect(replies()).toBe(before)
  let gray = await grayOf(images(fake.sessions[1])[0])
  let line = Array.from({ length: 300 }, (_, i) => gray(RESPONSE.standard.x + i, LINE))
  expect(line.some(g => g < 128)).toBe(true)
})

test("the trace shows each message to Claude with its image, its web requests and the transcription", async app => {
  let { root, stroke, tap, asked } = await setup(app)
  let shows = (text: string | RegExp) => root.findAll({ text }).some(n => n.visible)
  await app.link("/trace")
  await app.settle()
  expect(shows(/^Nothing sent yet/)).toBe(true)
  await stroke([300, 1400], [700, 1600])
  await tap("send")
  await app.settle()
  let block = asked[0].content[0]
  if (block.type !== "image") throw new Error("no image")
  let png = Uint8Array.from(atob(block.source.data), c => c.charCodeAt(0))
  let sent = decodeImage(png)
  expect(shows(`${sent.width} × ${sent.height} pixels, ${Math.max(1, Math.round(png.length / 1024))} KB`)).toBe(true)
  let image = root.find({ label: "sent image" }).box!
  expect(Math.abs(image.width / image.height - sent.width / sent.height) < 0.05).toBe(true)
  expect(shows("Waiting for the reply…")).toBe(true)

  asked[0].tool("WebSearch", { query: "weather today" })
  asked[0].tool("WebFetch", { url: "https://example.com/weather" })
  asked[0].answer(answer("<transcript>\nHow is the weather?\n</transcript>\n\nIt rains."))
  await app.settle()
  expect([shows("Web search: weather today"), shows("Web page: https://example.com/weather")]).toEqual([true, true])
  expect([shows("Transcription"), shows("How is the weather?")]).toEqual([true, true])

  // The next message comes above it, and an error shows.
  await stroke([300, 1400], [700, 1400])
  await tap("send")
  asked[1].fail(new Error("overloaded"))
  await app.settle()
  expect(shows("Failed: overloaded")).toBe(true)
  expect(root.findAll({ text: /^Sent to Claude at/ }).length).toBe(2)
  let y = (text: string) => root.find({ text }).box!.y
  expect(y("Failed: overloaded") < y("How is the weather?")).toBe(true)
})

test("the trace has the pictures that the app loads, and its own message about one that failed", async app => {
  let { root, at, server } = await missingPicture(app)
  await app.link("/trace")
  await app.settle()
  server.close()
  let all = (text: string | RegExp) => root.findAll({ text }).length
  expect([all(`Picture: ${at("/good-1.png")}`), all(`Picture: ${at("/gone.png")}`)]).toEqual([1, 1])
  expect(all(/^From the app: these pictures/)).toBe(1)
})

test("the way back from the trace does not connect a tablet that the user disconnected", async app => {
  let { root, fake, tap } = await setup(app)
  await tap("exit")
  await app.input([{ type: "pointer", action: "move", x: 0, y: 0 }])
  await app.settle()
  await app.tap(root.find({ label: "trace" }))
  await app.settle()
  await app.input([{ type: "pointer", action: "move", x: 0, y: 0 }])
  await app.settle()
  await app.tap(root.find({ label: "back" }))
  await app.settle()
  expect(root.find({ text: "Not connected" }).visible).toBe(true)
  expect(fake.sessions.length).toBe(1)
})

test("the app connects when it starts on the trace", async app => {
  await storePairing(PAIRING)
  let fake = fakeServer()
  let root = await app.mount(() => <App spawn={fake.spawn} claude={fakeClaude().claude} initial="/trace" />)
  await app.until(() => fake.sessions.length === 1 && images(fake.sessions[0]).length === 1)
  await app.settle()
  expect(root.find({ text: /^Nothing sent yet/ }).visible).toBe(true)
  await app.link("/")
  await app.settle()
  expect(root.find({ text: "Connected by USB" }).visible).toBe(true)
  expect(fake.sessions.length).toBe(1)
})

test("a new chat empties the trace, and a late reply does not come back in it", async app => {
  let { root, stroke, tap, asked } = await setup(app, false)
  let count = () => root.findAll({ text: /^Sent to Claude at/ }).length
  let empty = () => root.findAll({ text: /^Nothing sent yet/ }).some(n => n.visible)
  await app.link("/trace")
  let send = async () => {
    await stroke([300, 1400], [700, 1400])
    await tap("send")
    await app.settle()
  }
  await send()
  asked[0].answer(answer("<transcript>First</transcript>\n\nYes."))
  await app.settle()
  await send()
  expect(count()).toBe(2)
  await tap("newChat")
  await app.settle()
  expect([count(), empty()]).toEqual([0, true])
  asked[1].tool("WebSearch", { query: "late" })
  asked[1].answer(answer("<transcript>Second</transcript>\n\nYes."))
  await app.settle()
  expect([count(), empty()]).toEqual([0, true])
  await send()
  expect([count(), empty()]).toEqual([1, false])
})

/** Opens the trace, writes a line, and gives the boxes of the tablet's screen and of the trace of a message. */
async function screenOnTrace(app: TestApp) {
  let { root, stroke, tap, asked, down } = await setup(app, false)
  await app.link("/trace")
  await stroke([300, 1400], [700, 1400])
  await tap("send")
  asked[0].answer(answer("Hello there."))
  await app.settle()
  let screen = root.find({ label: "preview" })
  expect(screen.find({ text: "Hello there." }).visible).toBe(true)
  // Also the stroke that the pen still makes, in the middle of the box.
  let [x, y] = [PAGE_W / 2, BOX.y + BOX.h / 2]
  let box = screen.box!
  let scale = Math.min(box.width / PAGE_W, box.height / PAGE_H)
  let at = [box.width / 2, (box.height - PAGE_H * scale) / 2 + y * scale].map(Math.round) as [number, number]
  let dark = () => [-2, -1, 0, 1, 2].some(d => screen.pixel(at[0], at[1] + d)[0] < 128)
  expect(dark()).toBe(false)
  await down([[x - 200, y], [x + 200, y]])
  expect(dark()).toBe(true)
  return { screen: box, message: root.find({ text: /^Sent to Claude at/ }).box! }
}

test("the trace shows the screen of the tablet beside the messages", async app => {
  let { screen, message } = await screenOnTrace(app)
  expect(screen.x > message.x + message.width).toBe(true)
})

test("the trace shows the screen of the tablet above the messages in a narrow window", async app => {
  let { screen, message } = await screenOnTrace(app)
  expect(screen.y + screen.height <= message.y).toBe(true)
}, { size: [500, 900] })

test("the trace goes to a new message, also when the user scrolled down", async app => {
  let { root, stroke, tap, asked } = await setup(app)
  await app.link("/trace")
  let send = async (words: string) => {
    await stroke([300, 1400], [700, 1400])
    await tap("send")
    asked.at(-1)!.answer(answer(`<transcript>${words}</transcript>\n\nYes.`))
    await app.settle()
  }
  let list = () => root.find({ text: "Trace" }).box!
  let y = (text: string) => root.find({ text }).box!.y
  for (let i = 1; i <= 5; i++) await send(`Message ${i}`)
  let top = y("Message 5")
  await send("Message 6")
  expect(Math.abs(y("Message 6") - top) < 1).toBe(true)
  await app.input([{ type: "wheel", x: list().x + 20, y: top, deltaX: 0, deltaY: 300 }])
  await app.settle()
  expect(root.findAll({ text: "Message 6" }).some(n => n.visible && Math.abs(n.box!.y - top) < 1)).toBe(false)
  await send("Message 7")
  expect(Math.abs(y("Message 7") - top) < 1).toBe(true)
})
