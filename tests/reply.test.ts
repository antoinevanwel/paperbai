import { test, expect } from "flux:test"
import { encodeImage } from "flux:image"
import { pageEnd, scrollTarget, shownHeight } from "../src/layout.ts"
import { splitReply, svgLabels } from "../src/reply-format.ts"
import { preparePicture, shrink } from "../src/picture.ts"
import { formatTokens } from "../src/format.ts"

test("token counts read short", () => {
  expect(formatTokens(850)).toBe("850")
  expect(formatTokens(2300)).toBe("2.3K")
  expect(formatTokens(41200)).toBe("41K")
  expect(formatTokens(1200000)).toBe("1.2M")
})

let lines = (n: number) => Array.from({ length: n }, () => ({ h: 10 }))

test("scrollTarget goes by half a page, and stops when the end is shown", () => {
  // 45 lines, 18 to a page.
  let rows = lines(45)
  expect(scrollTarget(0, 1, rows, 180)).toBe(9)
  expect(scrollTarget(18, 1, rows, 180)).toBe(27)
  expect(scrollTarget(27, 1, rows, 180)).toBe(27)
  expect(scrollTarget(27, -1, rows, 180)).toBe(18)
  expect(scrollTarget(5, -1, rows, 180)).toBe(0)
  // A reply that fits never moves.
  expect(scrollTarget(0, 1, lines(12), 180)).toBe(0)
  expect(scrollTarget(0, -1, lines(12), 180)).toBe(0)
})

test("a drawing that does not fit is cut off, and whole after scrolling", () => {
  // 10 lines, a drawing 150 tall, 10 lines; a page is 165.
  let rows = [...lines(10), { h: 150, figure: true }, ...lines(10)]
  expect(pageEnd(rows, 0, 165)).toBe(10) // the drawing does not fit after the lines
  expect(shownHeight(rows, 0, 165)).toBe(165) // but its top fills the page
  expect(shownHeight(rows, 0, 105)).toBe(105)
  expect(shownHeight(lines(20), 0, 165)).toBe(160) // a line is not cut
  expect(scrollTarget(0, 1, rows, 165)).toBe(8)
  expect(scrollTarget(8, 1, rows, 165)).toBe(10) // stops at the drawing
  expect(pageEnd(rows, 10, 165)).toBe(12) // the whole drawing, then one line
  expect(scrollTarget(10, 1, rows, 165)).toBe(11) // past all of it
  expect(scrollTarget(11, -1, rows, 165)).toBe(10)
  expect(scrollTarget(10, -1, rows, 165)).toBe(2)
})

test("splitReply finds bare and fenced SVG between paragraphs", () => {
  let svg = '<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>'
  expect(splitReply(`Here:\n\n${svg}\n\nDone.`)).toEqual([
    { kind: "text", text: "Here:" },
    { kind: "svg", src: svg },
    { kind: "text", text: "Done." },
  ])
  expect(splitReply("```svg\n" + svg + "\n```")).toEqual([{ kind: "svg", src: svg }])
  expect(splitReply("No drawing.\n\nTwo paragraphs.")).toEqual([{ kind: "text", text: "No drawing.\n\nTwo paragraphs." }])
})

test("svgLabels reads text, position, anchor, baseline and font", () => {
  let src = `<svg viewBox="0 0 600 300">
    <text x="300" y="40" font-size="28" text-anchor="middle" font-weight="bold">Title &amp; more</text>
    <text x="10" y="100" style="font-size: 22px; dominant-baseline: middle" fill="#888">a<tspan> b</tspan></text>
    <text x="0" y="0"> </text>
  </svg>`
  let [a, b, ...rest] = svgLabels(src)
  expect(rest).toEqual([])
  expect([a.text, a.x, a.y, a.anchor, a.fontSize, a.fontWeight, a.baseline]).toEqual(["Title & more", 300, 40, "middle", 28, 700, "alphabetic"])
  expect([b.text, b.fontSize, b.baseline, b.anchor, b.color]).toEqual(["a b", 22, "middle", "start", "#888"])
})

test("splitReply finds markdown and <img> pictures, and leaves an <img> without a web address in the prose", () => {
  let md = "Here it is:\n\n![The Eiffel Tower at dusk](https://upload.wikimedia.org/a/b/Eiffel.jpg)\n\nTall, isn't it?"
  expect(splitReply(md)).toEqual([
    { kind: "text", text: "Here it is:" },
    { kind: "image", url: "https://upload.wikimedia.org/a/b/Eiffel.jpg", alt: "The Eiffel Tower at dusk" },
    { kind: "text", text: "Tall, isn't it?" },
  ])
  expect(splitReply('<img src="https://x.org/a.png?w=1&amp;h=2" alt="A &amp; B"/>')).toEqual([
    { kind: "image", url: "https://x.org/a.png?w=1&h=2", alt: "A & B" },
  ])
  expect(splitReply('See <img src="local.png"> here.')).toEqual([{ kind: "text", text: 'See <img src="local.png"> here.' }])
})

test("preparePicture flattens transparency onto white and shrinks to fit by averaging", () => {
  // 4 x 2: left half black, right half fully transparent.
  let data = new Uint8Array(4 * 2 * 4)
  for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) data.set([0, 0, 0, 255], (y * 4 + x) * 4)
  let png = encodeImage({ data, width: 4, height: 2 })
  let full = preparePicture(png, 100, 100)
  expect([full.width, full.height]).toEqual([4, 2])
  expect(Array.from(full.data.subarray(12, 16))).toEqual([255, 255, 255, 255]) // transparent -> white
  let half = preparePicture(png, 2, 100)
  expect([half.width, half.height]).toEqual([2, 1])
  expect(Array.from(half.data)).toEqual([0, 0, 0, 255, 255, 255, 255, 255])
  // Uneven ratios cover every source pixel once: a 3 -> 2 average of [0, 90, 180] gives [0..90] and [180].
  let row = shrink(new Uint8Array([0, 0, 0, 255, 90, 90, 90, 255, 180, 180, 180, 255]), 3, 1, 2, 1)
  expect(row.data[0] + row.data[4]).toBe(45 + 180)
})
