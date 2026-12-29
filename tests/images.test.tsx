import { test, expect } from "@solidrt/test"
import { alternatives } from "../src/images.ts"

test("alternatives offers standard Wikimedia thumbnail widths, then the original", () => {
  let base = "https://upload.wikimedia.org/wikipedia/commons"
  expect(alternatives(`${base}/thumb/3/3a/Cat03.jpg/1200px-Cat03.jpg`)).toEqual([
    `${base}/thumb/3/3a/Cat03.jpg/1280px-Cat03.jpg`,
    `${base}/thumb/3/3a/Cat03.jpg/960px-Cat03.jpg`,
    `${base}/3/3a/Cat03.jpg`,
  ])
  expect(alternatives(`${base}/3/3a/Cat03.jpg`)).toEqual([])
  expect(alternatives("https://example.org/thumb/a/b.jpg/100px-b.jpg")).toEqual([])
})
