import { test, expect } from "@solidrt/test"
import { createTexture, type TextureId } from "@solidrt/core/gpu"
import { TabletPage } from "../src/components/tablet-page"
import { RESPONSE, scrollTarget } from "../src/layout.ts"
import { PAGE_H, PAGE_W } from "../src/page.ts"
import { FIGURE_MAX_H, replyLayout, type Reply } from "../src/reply-layout.ts"

const DRAWING = `<svg viewBox="0 0 600 320">
  <rect x="60" y="60" width="200" height="200" fill="#ddd" stroke="#000" stroke-width="3"/>
  <circle cx="440" cy="160" r="100" fill="none" stroke="#000" stroke-width="3"/>
  <line x1="260" y1="160" x2="340" y2="160" stroke="#000" stroke-width="3"/>
  <text x="160" y="295" font-size="24" text-anchor="middle">square</text>
  <text x="440" y="160" font-size="24" text-anchor="middle" dominant-baseline="middle">circle</text>
</svg>`

const REPLY: Reply = {
  kind: "text",
  text: `A square and a circle, joined by a line:\n\n${DRAWING}\n\nThe square has corners; the circle has none.`,
}

function Page(props: { reply: Reply; scroll: number }) {
  return (
    <view label="page" width={PAGE_W / 2} height={PAGE_H / 2} designSize={[PAGE_W, PAGE_H]}>
      <TabletPage
        view="standard"
        reply={props.reply}
        marks={[]}
        chunks={[]}
        canNewChat={false}
        canUndo={false}
        canRedo={false}
        canClear={false}
        canScrollUp={false}
        canScrollDown={false}
        context={null}
        scroll={props.scroll}
      />
    </view>
  )
}

test("a reply with a drawing shows its prose, its shapes and its labels", async app => {
  let root = await app.mount(() => <Page reply={REPLY} scroll={0} />)
  await app.settle()
  expect(root.find({ text: "A square and a circle, joined by a line:" }).visible).toBe(true)
  expect(root.find({ text: "square" }).visible).toBe(true)
  expect(root.find({ text: "circle" }).visible).toBe(true)
  expect(root.find({ text: "The square has corners; the circle has none." }).visible).toBe(true)
  // Label inside the circle: centered on the circle's center (440 of 600 across the drawing's width).
  let circle = root.find({ text: "circle" }).box
  let page = root.find({ label: "page" }).box
  // As wide as the reply, or as high as a drawing can be.
  let drawingW = (Math.min(RESPONSE.standard.w, (FIGURE_MAX_H * 600) / 320) / PAGE_W) * page.width
  let drawingLeft = page.x + (page.width - drawingW) / 2
  expect(Math.abs(circle.x + circle.width / 2 - (drawingLeft + (440 / 600) * drawingW)) < 3).toBe(true)
}, { size: [PAGE_W / 2, PAGE_H / 2] })

test("an invalid drawing becomes a note, not an error", async app => {
  let reply: Reply = { kind: "text", text: "Before.\n\n<svg viewBox='0 0 10 10'><path d='M 0 0 L'/><rect></svg>\n\nAfter." }
  let root = await app.mount(() => <Page reply={reply} scroll={0} />)
  await app.settle()
  expect(root.find({ text: "Before." }).visible).toBe(true)
  expect(root.find({ text: "After." }).visible).toBe(true)
}, { size: [PAGE_W / 2, PAGE_H / 2] })

test("a long reply scrolls down to the whole drawing", async app => {
  let para = (i: number) => `Paragraph ${i}: some words to fill the line and wrap it onto a second line on the tablet.`
  let reply: Reply = {
    kind: "text",
    text: [1, 2, 3, 4, 5, 6].map(para).join("\n\n") + `\n\n${DRAWING}\n\n` + [7, 8, 9].map(para).join("\n\n"),
  }
  let rows = replyLayout(reply).rows
  let next = scrollTarget(0, 1, rows, RESPONSE.standard.h)
  next = scrollTarget(next, 1, rows, RESPONSE.standard.h)
  expect(next > 0).toBe(true)
  let root = await app.mount(() => <Page reply={reply} scroll={next} />)
  await app.settle()
  // The drawing is cut off under the first page's text, and whole after two scrolls.
  expect(root.find({ text: "square" }).visible).toBe(true)
  expect(root.find({ text: "circle" }).visible).toBe(true)
  // Its whole row (the square's top to the label under it) is inside the reply area.
  let page = root.find({ label: "page" }).box
  let k = page.height / PAGE_H
  let square = root.find({ text: "square" }).box
  expect(square.y + square.height <= page.y + (RESPONSE.standard.y + RESPONSE.standard.h) * k).toBe(true)
  // The first page's text scrolled up out of view.
  let prose = root.find({ text: /^Paragraph 1:/ }).box
  expect(prose.y < page.y + RESPONSE.standard.y * k).toBe(true)
}, { size: [PAGE_W / 2, PAGE_H / 2] })

test("a picture is drawn full width with its caption under it", async app => {
  // A 300 x 200 gray picture, as images.ts would have loaded it (made once the app's GPU is up).
  // Opaque: premultiplied 128 at alpha 128 would be half-transparent white, invisible on the page.
  let gray = () => {
    let px = new Uint8Array(300 * 200 * 4)
    for (let i = 0; i < px.length; i += 4) px.set([128, 128, 128, 255], i)
    return createTexture(px, 300, 200)
  }
  let reply = (texture: TextureId): Reply => ({
    kind: "text",
    text: "Look:\n\n![A gray rectangle](https://example.org/gray.png)\n\n![Missing](https://example.org/404.png)\n\n![Extra](https://example.org/extra.png)\n\nThat is all.",
    images: {
      "https://example.org/gray.png": { kind: "bitmap", texture, width: 300, height: 200 },
      "https://example.org/404.png": { kind: "error", message: "The address does not work: HTTP 404." },
    },
  })
  let root = await app.mount(() => <Page reply={reply(gray())} scroll={0} />)
  await app.settle()
  let page = root.find({ label: "page" }).box
  let k = page.width / PAGE_W
  let pic = root.find({ kind: "texture" }).box
  // Scaled up to twice its pixels at most (300 -> 600 tablet pixels), centered in the reply's width.
  expect(Math.round(pic.width / k)).toBe(600)
  expect(Math.round(pic.height / k)).toBe(400)
  expect(Math.abs(pic.x + pic.width / 2 - (page.x + (RESPONSE.standard.x + RESPONSE.standard.w / 2) * k)) < 1).toBe(true)
  let mid = root.find({ kind: "texture" }).pixel(Math.round(pic.width / 2), Math.round(pic.height / 2))
  expect(Math.abs(mid[0] - 128) <= 2).toBe(true)
  let caption = root.find({ text: "A gray rectangle" }).box
  expect(caption.y > pic.y + pic.height).toBe(true)
  expect(root.find({ text: "(Image not shown: Missing. The address does not work: HTTP 404.)" }).visible).toBe(true)
  // Not in `images`: over the maximum for one reply.
  expect(root.find({ text: "(Image not shown: Extra. There are too many images in this reply.)" }).visible).toBe(true)
  expect(root.find({ text: "That is all." }).visible).toBe(true)
}, { size: [PAGE_W / 2, PAGE_H / 2] })
