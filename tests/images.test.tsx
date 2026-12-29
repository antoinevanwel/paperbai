import { test, expect } from "@solidrt/test"
import { serve } from "flux:http"
import { encodeImage } from "flux:image"
import { destroyTexture, readTexture } from "@solidrt/core/gpu"
import { addressesOf, loadImages } from "../src/images.ts"
import { pictureTexture } from "../src/picture.ts"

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

test("a Wikimedia picture comes from a thumbnail in a standard width, then from the original", () => {
  let base = "https://upload.wikimedia.org/wikipedia/commons"
  let cat = [`${base}/thumb/3/3a/Cat03.jpg/1280px-Cat03.jpg`, `${base}/thumb/3/3a/Cat03.jpg/960px-Cat03.jpg`, `${base}/3/3a/Cat03.jpg`]
  expect(addressesOf(`${base}/3/3a/Cat03.jpg`)).toEqual(cat)
  expect(addressesOf(`${base}/3/3a/Cat03.jpg?download`)).toEqual(cat)
  expect(addressesOf(`${base}/thumb/3/3a/Cat03.jpg/1200px-Cat03.jpg`)).toEqual(cat)
  expect(addressesOf("https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3a/Cat03.jpg/500px-Cat03.jpg")).toEqual(cat)
  expect(addressesOf(`${base}/a/ab/Map.svg`)[0]).toBe(`${base}/thumb/a/ab/Map.svg/1280px-Map.svg.png`)
  // No thumbnail with a name we know, or another site.
  expect(addressesOf(`${base}/a/ab/Book.pdf`)).toEqual([`${base}/a/ab/Book.pdf`])
  expect(addressesOf("https://example.org/thumb/a/b.jpg/100px-b.jpg")).toEqual(["https://example.org/thumb/a/b.jpg/100px-b.jpg"])
})

test("the original is loaded when Wikimedia has no thumbnail", async () => {
  let calls: string[] = []
  globalThis.fetch = (async (url: string) => {
    calls.push(url)
    return url.includes("/thumb/") ? new Response("", { status: 404 }) : new Response(SVG, { headers: { "content-type": "image/svg+xml" } })
  }) as typeof fetch
  let url = "https://upload.wikimedia.org/wikipedia/commons/a/ab/Map.svg"
  expect((await loadImages([url]))[url].kind).toBe("svg")
  expect(calls).toEqual(addressesOf(url))
})

test("a site that gets too many requests gets no other request for the picture", async () => {
  let calls: string[] = []
  globalThis.fetch = (async (url: string) => {
    calls.push(url)
    return new Response("", { status: 429 })
  }) as typeof fetch
  let url = "https://upload.wikimedia.org/wikipedia/commons/3/3a/Cat03.jpg"
  let image = (await loadImages([url]))[url]
  expect(image.kind === "error" && image.message).toBe("The site gets too many requests. Try again later.")
  expect(calls).toEqual([addressesOf(url)[0]])
})

test("a download that stalls once is tried again", async app => {
  let calls = stallingFetch(1)
  let url = "https://example.org/a.svg"
  let loading = loadImages([url])
  await app.advance(15_100)
  expect((await loading)[url]).toEqual({ kind: "svg", src: SVG })
  expect(calls).toEqual([url, url])
})

test("a download that stalls twice says that it timed out", async app => {
  let calls = stallingFetch(2)
  let url = "https://example.org/a.png"
  let loading = loadImages([url])
  await app.advance(15_100)
  await app.advance(15_100)
  let image = (await loading)[url]
  expect(image.kind === "error" && image.message).toBe("The download timed out.")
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
      if (path === "/busy.png") return new Response("wait", { status: 429, headers: { "retry-after": "600" } })
      if (path === "/page") return new Response("<html></html>", { headers: { "content-type": "text/html" } })
      return new Response("", { status: 404 })
    },
  })
  let at = (path: string) => `http://127.0.0.1:${server.port}${path}`
  let paths = ["/huge.png", "/broken.png", "/page", "/missing.png", "/busy.png"]
  let loaded = await loadImages(paths.map(at))
  let reasons = paths.map(path => {
    let image = loaded[at(path)]
    return image.kind === "error" ? image.message : image.kind
  })
  expect(reasons).toEqual([
    "The image is too large.",
    "The file could not be read as an image.",
    "The address is a web page, not an image.",
    "The address does not work: HTTP 404.",
    "The site gets too many requests. Try again later.",
  ])
  expect(calls.length).toBe(5)
})

test("the answer of a wrong address is closed, so that it does not hold up the next pictures", async () => {
  let closed: string[] = []
  globalThis.fetch = (async (url: string) => {
    let body = new ReadableStream({ cancel: () => void closed.push(url) })
    return url.endsWith("page") ? new Response(body, { headers: { "content-type": "text/html" } }) : new Response(body, { status: 404 })
  }) as typeof fetch
  let urls = ["https://example.org/missing.png", "https://example.org/page"]
  await loadImages(urls)
  expect(closed.sort()).toEqual(urls)
})

/** The pixels of a prepared picture, as [gray, alpha]. The picture has these pixels in one row, or in rows of `width`. */
function prepared(pixels: number[][], width: number, maxWidth: number, maxHeight: number) {
  let height = pixels.length / width
  let picture = pictureTexture(encodeImage({ data: new Uint8Array(pixels.flat()), width, height }), maxWidth, maxHeight)
  let { data, ...size } = readTexture(picture.texture)
  destroyTexture(picture.texture)
  expect(size).toEqual({ width: picture.width, height: picture.height })
  let out: number[] = []
  for (let i = 0; i < data.length; i += 4) {
    expect([data[i + 1], data[i + 2], data[i + 3]]).toEqual([data[i], data[i], 255])
    out.push(data[i])
  }
  return { ...size, gray: out }
}

const gray = (v: number) => [v, v, v, 255]
const CLEAR = [0, 0, 0, 0]

test("a picture becomes gray on white, and is not enlarged", async app => {
  await app.mount(() => <view />)
  // Premultiplied: the last pixel is black at half alpha.
  let { width, height, gray } = prepared([[255, 0, 0, 255], [0, 255, 0, 255], [0, 0, 255, 255], CLEAR, [255, 255, 255, 255], [0, 0, 0, 128]], 3, 100, 100)
  expect([width, height]).toEqual([3, 2])
  expect(gray).toEqual([76, 150, 29, 255, 255, 127])
})

test("a picture shrinks to fit by averaging all pixels that each new one covers", async app => {
  await app.mount(() => <view />)
  let [b, w] = [gray(0), CLEAR]
  expect(prepared([b, b, w, w, b, b, w, w], 4, 2, 100)).toEqual({ width: 2, height: 1, gray: [0, 255] })
  // The top stays the top.
  expect(prepared([b, b, b, b, w, w, w, w], 2, 100, 2)).toEqual({ width: 1, height: 2, gray: [0, 255] })
  // The middle pixel counts for half in each of the two: (0 + 45) / 1.5 and (45 + 180) / 1.5.
  expect(prepared([gray(0), gray(90), gray(180)], 3, 2, 100)).toEqual({ width: 2, height: 1, gray: [30, 150] })
})
