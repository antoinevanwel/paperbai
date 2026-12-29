import { test, expect } from "@solidrt/test"
import { serve } from "flux:http"
import { isolate } from "flux:isolate"
import { alternatives, loadImages } from "../src/images.ts"
import type * as PictureWorker from "../src/picture-worker.ts"

const pictures = isolate<typeof PictureWorker>("picture-worker")
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>'

/** A fetch that stalls until it is aborted, for the first `stalls` calls. */
function stallingFetch(stalls: number) {
  let calls: string[] = []
  globalThis.fetch = ((url: string, init: RequestInit) => {
    calls.push(url)
    if (calls.length > stalls) return Promise.resolve(new Response(SVG, { headers: { "content-type": "image/svg+xml" } }))
    return new Promise((_, reject) => init.signal!.addEventListener("abort", () => reject(new Error("aborted"))))
  }) as typeof fetch
  return calls
}

/** The start of a PNG file that says it has this size, with no pixels in it. */
function pngHeader(width: number, height: number): Uint8Array {
  let chunk = (type: string, data: number[]) => {
    let body = [...new TextEncoder().encode(type), ...data]
    let crc = ~0
    for (let byte of body) {
      crc ^= byte
      for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
    }
    return [...u32(data.length), ...body, ...u32(~crc)]
  }
  let u32 = (n: number) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]
  return new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, ...chunk("IHDR", [...u32(width), ...u32(height), 8, 6, 0, 0, 0]), ...chunk("IDAT", [])])
}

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

test("a download that stalls once is tried again", async app => {
  let calls = stallingFetch(1)
  let url = "https://example.org/a.svg"
  let checked: string[] = []
  let loading = loadImages([url], pictures, url => void checked.push(url))
  await app.advance(15_100)
  expect((await loading)[url]).toEqual({ kind: "svg", src: SVG })
  expect(checked).toEqual([url])
  expect(calls).toEqual([url, url])
})

test("a download that stalls twice says that it timed out", async app => {
  let calls = stallingFetch(2)
  let url = "https://example.org/a.png"
  let checked: string[] = []
  let loading = loadImages([url], pictures, url => void checked.push(url))
  await app.advance(15_100)
  await app.advance(15_100)
  let image = (await loading)[url]
  expect(image.kind === "error" && image.message).toBe("The download timed out.")
  expect(checked).toEqual([url])
  expect(calls).toEqual([url, url])
})

test("a failure other than a timeout gives its reason, without a second try", async () => {
  let calls: string[] = []
  let server = serve({
    port: 0,
    fetch: req => {
      let path = req.url
      calls.push(path)
      if (path === "/huge.png") return new Response(pngHeader(17000, 12000), { headers: { "content-type": "image/png" } })
      if (path === "/broken.png") return new Response("not an image", { headers: { "content-type": "image/png" } })
      if (path === "/page") return new Response("<html></html>", { headers: { "content-type": "text/html" } })
      return new Response("", { status: 404 })
    },
  })
  let at = (path: string) => `http://127.0.0.1:${server.port}${path}`
  let paths = ["/huge.png", "/broken.png", "/page", "/missing.png"]
  let checked: string[] = []
  let loaded = await loadImages(paths.map(at), pictures, url => void checked.push(url))
  let reasons = paths.map(path => {
    let image = loaded[at(path)]
    return image.kind === "error" ? image.message : image.kind
  })
  expect(reasons).toEqual([
    "The image is too large.",
    "The file could not be read as an image.",
    "The address is a web page, not an image.",
    "The address does not work: HTTP 404.",
  ])
  expect(calls.length).toBe(4)
  expect(checked).toEqual([])
})
