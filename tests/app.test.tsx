import { test, expect, type TestApp } from "@solidrt/test"
import { decodeImage, encodeImage } from "flux:image"
import { serve } from "flux:http"
import { inRect } from "remlink/rect"
import { fakeServer } from "remlink/testing"
import { ChatScreen } from "../src/ChatScreen"
import type { Answer, Claude, ContentBlock } from "../src/claude.ts"
import { BOX, BUTTONS, MARKS, PARTS, RESPONSE, type ButtonId } from "../src/layout.ts"
import { grayOf, images, overlaps } from "./tablet"

/** A Claude that answers when the test says so. */
function fakeClaude() {
  let asked: { content: ContentBlock[]; tool: (name: string) => void; answer: (a: Answer) => void; fail: (e: Error) => void }[] = []
  let chats = 1
  let claude: Claude = {
    ask: (content, onTool) => new Promise((answer, fail) => void asked.push({ content, tool: name => onTool?.(name), answer, fail })),
    newChat: () => void chats++,
    dispose() {},
  }
  return { claude, asked, chats: () => chats }
}

/** The app, connected to a fake tablet that has drawn the first page. */
async function setup(app: TestApp) {
  let fake = fakeServer()
  let ai = fakeClaude()
  let root = await app.mount(() => <ChatScreen spawn={fake.spawn} claude={ai.claude} />)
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
  let center = (id: ButtonId): [number, number] => [BUTTONS[id].x + BUTTONS[id].w / 2, BUTTONS[id].y + BUTTONS[id].h / 2]
  let tap = (id: ButtonId) => stroke(center(id))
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

/** The images of a message, as readers of the gray at a point of the tablet's screen. */
function pictures(content: ContentBlock[]) {
  return content.flatMap(block => {
    if (block.type !== "image") return []
    let img = decodeImage(Uint8Array.from(atob(block.source.data), c => c.charCodeAt(0)))
    let from = img.height === MARKS.h ? MARKS : BOX
    expect([img.width, img.height]).toEqual([from.w, from.h])
    return [{ from, gray: (x: number, y: number) => img.data[((y - from.y) * img.width + x - from.x) * 4] }]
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

const answer = (text: string): Answer => ({ text, context: { used: 2300, window: 200000 } })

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
  expect(gray(BOX.x + 300, BOX.y)).toBe(0) // the outline
  expect(gray(BOX.x + 300, BOX.y + 300)).toBe(255)
})

test("written and sent, the box goes to Claude and the reply comes back to the tablet", async app => {
  let { root, stroke, tap, sent, asked } = await setup(app)
  await stroke([300, 1400], [700, 1400])
  await tap("send")
  expect(asked.length).toBe(1)
  let block = asked[0].content[0]
  if (block.type !== "image") throw new Error("no image")
  let img = decodeImage(Uint8Array.from(atob(block.source.data), c => c.charCodeAt(0)))
  expect([img.width, img.height]).toEqual([BOX.w, BOX.h])
  let at = (x: number, y: number) => img.data[((y - BOX.y) * img.width + x - BOX.x) * 4]
  expect(at(500, 1400)).toBe(0)
  expect(at(500, 1500)).toBe(255)
  expect(root.findAll({ text: "Thinking…" }).some(n => n.visible)).toBe(true)

  asked[0].tool("WebSearch")
  await app.settle()
  expect(root.findAll({ text: "Searching the web…" }).some(n => n.visible)).toBe(true)

  sent()
  asked[0].answer(answer("Hello there."))
  await app.settle()
  expect(root.findAll({ text: "Hello there." }).some(n => n.visible)).toBe(true)
  let pushed = sent()
  expect(pushed.map(i => i.rect)).toEqual([PARTS.reply, PARTS.gauge])
  expect(root.findAll({ text: /context 2\.3K of 200K tokens/ }).length).toBe(1)
  let gray = await grayOf(pushed[0])
  let dark = 0
  for (let y = RESPONSE.y; y < RESPONSE.y + 60; y++) for (let x = RESPONSE.x; x < RESPONSE.x + 300; x++) if (gray(x, y) < 128) dark++
  expect(dark > 100).toBe(true)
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
  expect(during.some(i => overlaps(i.rect, BOX))).toBe(false)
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

test("clear waits for the stroke that the tablet is drawing", async app => {
  let { root, stroke, down, up, sent } = await setup(app)
  await stroke([300, 1400], [700, 1400])
  await down([[300, 1600], [500, 1600]])
  sent()
  await app.tap(root.find({ text: "Clear" }))
  await app.settle()
  expect(sent().filter(i => overlaps(i.rect, BOX))).toEqual([])
  await up(500, 1600)
  let [box] = sent().filter(i => overlaps(i.rect, BOX))
  let gray = await grayOf(box)
  expect(gray(500, 1400)).toBe(255)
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

test("exit hands the tablet back", async app => {
  let { root, session, tap } = await setup(app)
  await tap("exit")
  expect(session.received.at(-1)?.type).toBe("bye")
  expect(root.find({ text: "Not connected" }).visible).toBe(true)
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
  let reply = sent().filter(i => i.rect.h === PARTS.reply.h).at(-1)!
  let gray = await grayOf(reply)
  expect(gray(RESPONSE.x + RESPONSE.w / 2, RESPONSE.y + 43 + 24 + 200)).toBe(0)
})

test("the pen writes on the reply, but not on what is there without one", async app => {
  let { session, stroke, tap, asked } = await setup(app)
  let inks = () => {
    let area = session.received.filter(f => f.type === "setInk").at(-1)
    if (area?.type !== "setInk") throw new Error("no ink area")
    return area.area.some(r => inRect(r, 700, 800)) && !area.area.some(r => inRect(r, BUTTONS.exit.x + 5, BUTTONS.exit.y + 5))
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
  await stroke([300, 800], [700, 800])
  await stroke([300, 1500], [700, 1500])
  sent()
  await tap("send")
  expect(asked[1].content.map(b => b.type)).toEqual(["text", "image", "text", "image"])
  let [reply, box] = pictures(asked[1].content)
  expect(reply.gray(500, 800)).toBe(0)
  expect(reply.gray(500, 900)).toBe(255)
  let dark = 0
  for (let y = RESPONSE.y; y < RESPONSE.y + 60; y++) for (let x = RESPONSE.x; x < RESPONSE.x + 300; x++) if (reply.gray(x, y) < 128) dark++
  expect(dark > 100).toBe(true) // the text is there
  expect(box.gray(500, 1500)).toBe(0)
  // The tablet has neither ink any more.
  let pushed = sent()
  for (let [x, y] of [[500, 800], [500, 1500]]) {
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

test("a mark stays with its text on a long reply, and each marked page is sent", async app => {
  let { stroke, tap, sent, asked } = await replied(app, LONG)
  await stroke([600, 1000], [900, 1000])
  sent()
  await tap("scrollDown")
  let page = await grayOf(sent().filter(i => i.rect.h === PARTS.reply.h).at(-1)!)
  expect(page(700, 1000)).toBe(255) // not on the page that is there now
  await stroke([600, 500], [900, 500])
  await tap("scrollUp")
  page = await grayOf(sent().filter(i => i.rect.h === PARTS.reply.h).at(-1)!)
  expect(page(700, 1000)).toBe(0)
  expect(page(700, 500)).toBe(255)
  await tap("send")
  let [first, second, ...more] = pictures(asked[1].content)
  expect(more.length).toBe(0)
  expect([first.gray(700, 1000), first.gray(700, 500)]).toEqual([0, 255])
  expect([second.gray(700, 1000), second.gray(700, 500)]).toEqual([255, 0])
})

test("undo takes a mark away on another page than it was made on", async app => {
  let { stroke, tap, sent, asked } = await replied(app, LONG)
  await stroke([600, 1000], [900, 1000])
  await tap("scrollDown")
  await tap("undo")
  await tap("scrollUp")
  expect((await grayOf(sent().filter(i => i.rect.h === PARTS.reply.h).at(-1)!))(700, 1000)).toBe(255)
  await tap("send")
  expect(asked.length).toBe(1)
})

test("the eraser removes a mark, and the text under it comes back", async app => {
  let { fake, stroke, sent } = await replied(app, "Hello there, this is a line of text.")
  await stroke([80, 100], [700, 100])
  sent()
  fake.pen([[60, 100], [760, 100]].map(([x, y]) => ({ x, y, touching: true, eraser: true })))
  await app.settle()
  fake.pen([{ x: 760, y: 100, eraser: true }, { x: 760, y: 100, inRange: false }])
  await app.settle()
  let gray = await grayOf(sent().at(-1)!)
  let dark = 0
  for (let x = 80; x < 480; x++) if (gray(x, 100) < 128) dark++
  expect(dark > 20 && dark < 300).toBe(true) // letters, and no line
  expect(gray(680, 100)).toBe(255)
})

test("clear removes the marks too, and a failed send keeps them for the next", async app => {
  let { stroke, tap, asked } = await replied(app, "Hello there.")
  await stroke([300, 800], [700, 800])
  await tap("clear")
  await tap("send")
  expect(asked.length).toBe(1)
  await stroke([300, 800], [700, 800])
  await tap("send")
  asked[1].fail(new Error("no network"))
  await app.settle()
  await tap("send")
  expect(asked.length).toBe(3)
  expect(asked[2].content).toEqual(asked[1].content)
})

test("the pen writes beside the reply too, around the buttons there", async app => {
  let { session, stroke, tap, sent, asked } = await replied(app, LONG)
  let area = session.received.filter(f => f.type === "setInk").at(-1)
  if (area?.type !== "setInk") throw new Error("no ink area")
  let inks = (x: number, y: number) => area.area.some(r => inRect(r, x, y))
  let x = BUTTONS.exit.x + BUTTONS.exit.w / 2
  let up = BUTTONS.scrollUp
  expect(inks(x, 500)).toBe(true)
  for (let id of ["exit", "scrollUp", "scrollDown"] as const) expect(inks(x, BUTTONS[id].y + 5)).toBe(false)

  // From between the buttons down over scroll up.
  await stroke([up.x + 10, 500], [up.x + 10, up.y + 50])
  await tap("scrollDown")
  await tap("scrollUp")
  let gray = await grayOf(sent().filter(i => i.rect.h === PARTS.reply.h).at(-1)!)
  expect(gray(up.x + 10, 600)).toBe(0)
  expect(gray(up.x + 10, up.y + 10)).toBe(255)
  await tap("send")
  expect(pictures(asked[1].content)[0].gray(up.x + 10, 600)).toBe(0)
})
