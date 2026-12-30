import { test, expect } from "flux:test"
import { pageEnd, scrollTarget, shownHeight } from "../src/layout.ts"
import { otherPictures, replacePictures, splitReply, splitTranscript, svgLabels } from "../src/reply-format.ts"
import { formatTokens } from "../src/format.ts"

test("token counts read short", () => {
  expect(formatTokens(850)).toBe("850")
  expect(formatTokens(2300)).toBe("2.3K")
  expect(formatTokens(41200)).toBe("41K")
  expect(formatTokens(1200000)).toBe("1.2M")
})

test("the transcription is taken out of a reply", () => {
  expect(splitTranscript("<transcript>\nWhy?\n\n[a sketch]\n</transcript>\n\nBecause.\n\nReally.\n")).toEqual({ transcript: "Why?\n\n[a sketch]", text: "Because.\n\nReally." })
  expect(splitTranscript("I looked it up.\n<transcript>Why?</transcript>\nBecause.")).toEqual({ transcript: "Why?", text: "I looked it up.\n\nBecause." })
  // No complete pair of tags, or no answer: the page still shows what there is.
  expect(splitTranscript(" Because.\n")).toEqual({ transcript: null, text: "Because." })
  expect(splitTranscript("<transcript>Why? Because.")).toEqual({ transcript: null, text: "<transcript>Why? Because." })
  expect(splitTranscript("<transcript>Why?</transcript>")).toEqual({ transcript: "Why?", text: "Why?" })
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

test("svgLabels takes the settings of a label from the elements around it", () => {
  let src = `<svg viewBox="0 0 600 300" font-size="18" fill="#444">
    <g text-anchor="middle" style="font-weight: bold">
      <!-- <g text-anchor="end"> -->
      <g stroke="#000"/>
      <text x="150" y="40">Grouped</text>
      <g font-size="14"><text x="150" y="80" text-anchor="start" font-weight="normal" fill="#000">Own</text></g>
      <text x="150" y="120">Grouped again</text>
    </g>
    <text x="10" y="160">Outside</text>
  </svg>`
  expect(svgLabels(src).map(l => [l.text, l.anchor, l.fontSize, l.fontWeight, l.color])).toEqual([
    ["Grouped", "middle", 18, 700, "#444"],
    ["Own", "start", 14, 400, "#000"],
    ["Grouped again", "middle", 18, 700, "#444"],
    ["Outside", "start", 18, 400, "#444"],
  ])
})

test("splitReply finds markdown and <img> pictures, and leaves an <img> without a web address in the prose", () => {
  let md = "Here it is:\n\n![The Eiffel Tower at dusk](https://example.org/a/b/Eiffel.jpg)\n\nTall, isn't it?"
  expect(splitReply(md)).toEqual([
    { kind: "text", text: "Here it is:" },
    { kind: "image", url: "https://example.org/a/b/Eiffel.jpg", alt: "The Eiffel Tower at dusk" },
    { kind: "text", text: "Tall, isn't it?" },
  ])
  expect(splitReply('<img src="https://x.org/a.png?w=1&amp;h=2" alt="A &amp; B"/>')).toEqual([
    { kind: "image", url: "https://x.org/a.png?w=1&h=2", alt: "A & B" },
  ])
  expect(splitReply('See <img src="local.png"> here.')).toEqual([{ kind: "text", text: 'See <img src="local.png"> here.' }])
})

test("other pictures are read by their number, and what is not a picture is left out", () => {
  let answer = "Here they are:\n1. ![A cat](https://x.org/cat.jpg)\n2. none\n 3) ![](https://x.org/dog.jpg)\n![No number](https://x.org/a.jpg)"
  expect([...otherPictures(answer)]).toEqual([
    [1, { url: "https://x.org/cat.jpg", alt: "A cat" }],
    [3, { url: "https://x.org/dog.jpg", alt: "" }],
  ])
})

test("other pictures come in the places of the old ones, and the rest of the reply stays", () => {
  let text = 'One:\n\n![Old cat](https://x.org/1.jpg)\n\nTwo:\n\n<img src="https://x.org/2.jpg?a=1&amp;b=2" alt="Old dog"/>\n\n![Good](https://x.org/3.jpg)\n<svg viewBox="0 0 1 1"></svg>'
  let others = new Map([
    ["https://x.org/1.jpg", { url: "https://y.org/1.jpg", alt: "New cat for $1" }],
    ["https://x.org/2.jpg?a=1&b=2", { url: "https://y.org/2.jpg", alt: "" }],
  ])
  expect(replacePictures(text, others)).toBe(
    'One:\n\n![New cat for $1](https://y.org/1.jpg)\n\nTwo:\n\n![Old dog](https://y.org/2.jpg)\n\n![Good](https://x.org/3.jpg)\n<svg viewBox="0 0 1 1"></svg>',
  )
})
