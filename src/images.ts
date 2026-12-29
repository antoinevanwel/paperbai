// Loading the web pictures a reply links to, before the reply is shown: the
// tablet gets one push with everything, not one per picture as each lands.
// Each is fetched, decoded and shrunk to the size it is drawn at in an
// isolate (picture-worker.ts), and uploaded as a texture; an SVG is kept as source and
// drawn like Claude's own drawings. A failure is recorded, not thrown: the page
// shows a note with the reason in its place.

import { createTexture, destroyTexture } from "@solidrt/core/gpu"
import type { Isolated } from "flux:isolate"
import type * as PictureWorker from "./picture-worker.ts"
import { RESPONSE } from "./layout.ts"
import { MAX_IMAGES, splitReply } from "./reply-format.ts"
import { FIGURE_MAX_H, type Reply, type ReplyImage } from "./reply-layout.ts"

type Pictures = Isolated<typeof PictureWorker>
/**
 * `timedOut`: the download stalled, so the same address can work the next time.
 * `refused`: the site gets too many requests, so it must not get another one now.
 */
type Loaded = ReplyImage & { timedOut?: boolean; refused?: boolean }

const TOO_LARGE = "The image is too large."

const TIMEOUT_MS = 15_000
const MAX_BYTES = 20 * 1024 * 1024
/** A plain client name: some image hosts (Wikimedia) refuse requests without one. */
const USER_AGENT = "e-ink-reader/0.1"

/** The web pictures a reply links to, by URL (at most MAX_IMAGES). */
export function imageUrls(text: string): string[] {
  let urls = splitReply(text).flatMap(s => (s.kind === "image" ? [s.url] : []))
  return [...new Set(urls)].slice(0, MAX_IMAGES)
}

export async function loadImages(urls: string[], pictures: Pictures): Promise<Record<string, ReplyImage>> {
  let loaded = await Promise.all(urls.map(url => loadImage(url, pictures)))
  return Object.fromEntries(urls.map((url, i) => [url, loaded[i]]))
}

async function loadImage(url: string, pictures: Pictures): Promise<ReplyImage> {
  let [first, ...others] = addressesOf(url)
  let image = await loadOne(first, pictures)
  // A download that times out gets one more try: at the next address, or else at the same one.
  if (image.timedOut) return loadOne(others[0] ?? first, pictures)
  for (let address of others) {
    if (image.kind !== "error" || image.timedOut || image.refused) break
    image = await loadOne(address, pictures)
  }
  return image
}

/**
 * Where to get a picture, the best address first. Wikimedia limits the
 * downloads of original files, and asks for thumbnails in its standard widths
 * instead (https://w.wiki/GHai): try those, then the original. It makes them
 * from every original, also from a narrower one, and those of an SVG are PNGs.
 */
export function addressesOf(url: string): string[] {
  let m = /^https:\/\/(?:upload|thumb)\.wikimedia\.org\/wikipedia\/([^/]+)\/(?:thumb\/)?([0-9a-f]\/[0-9a-f]{2})\/([^/?]+\.(?:jpe?g|png|gif|svg))(?:\/[^/]+)?(?:\?.*)?$/i.exec(url)
  if (!m) return [url]
  let [, wiki, folder, name] = m
  let base = `https://upload.wikimedia.org/wikipedia/${wiki}`
  let suffix = /\.svg$/i.test(name) ? ".png" : ""
  return [...["1280", "960"].map(width => `${base}/thumb/${folder}/${name}/${width}px-${name}${suffix}`), `${base}/${folder}/${name}`]
}

async function loadOne(url: string, pictures: Pictures): Promise<Loaded> {
  let abort = new AbortController()
  let timer = setTimeout(() => abort.abort(), TIMEOUT_MS)
  let bytes: Uint8Array
  let type: string
  // Also when the site refuses: after a 429, fetch waits and tries again without a word.
  let stage = "the site did not answer, or asked to wait"
  try {
    let res = await fetch(url, { signal: abort.signal, headers: { "User-Agent": USER_AGENT, Accept: "image/*" } })
    let refuse = (message: string) => {
      // An answer that nobody reads keeps its place in the queue for the site.
      res.body?.cancel().catch(() => {})
      return failed(url, message)
    }
    if (res.status === 429) return { ...refuse("The site gets too many requests. Try again later."), refused: true }
    if (!res.ok) return refuse(`The address does not work: HTTP ${res.status}.`)
    stage = `the site answered, but the image (${res.headers.get("content-length") ?? "unknown"} bytes) did not arrive completely`
    type = (res.headers.get("content-type") ?? "").toLowerCase()
    if (type.startsWith("text/html")) return refuse("The address is a web page, not an image.")
    bytes = new Uint8Array(await res.arrayBuffer())
  } catch (e) {
    if (abort.signal.aborted) return { ...failed(url, "The download timed out.", `(${stage})`), timedOut: true }
    return failed(url, "The download failed.", e)
  } finally {
    clearTimeout(timer)
  }
  if (bytes.length > MAX_BYTES) return failed(url, TOO_LARGE, `${Math.round(bytes.length / 1048576)} MB`)
  if (type.includes("svg") || looksLikeSvg(bytes)) return { kind: "svg", src: new TextDecoder().decode(bytes) }
  try {
    // Shrunk to at most the size it can be drawn at on the page, in tablet pixels.
    let pic = await pictures.preparePicture(bytes, Math.round(RESPONSE.standard.w), Math.round(FIGURE_MAX_H))
    // Freed by freeImages when the reply is replaced, not by an owner: this runs after an await.
    let texture = createTexture(pic.data, pic.width, pic.height, { autoFree: false, filter: "linear", mipmap: true })
    return { kind: "bitmap", texture, width: pic.width, height: pic.height }
  } catch (e) {
    // The decoder refuses a picture with too many pixels, however small its file is.
    return failed(url, /memory limit/i.test(String(e)) ? TOO_LARGE : "The file could not be read as an image.", e)
  }
}

/** A failed load: `message` is for the page, `detail` only for the log. */
function failed(url: string, message: string, detail?: unknown): ReplyImage {
  console.warn(`[chat] image not loaded (${url}): ${message}${detail === undefined ? "" : ` ${detail}`}`)
  return { kind: "error", message }
}

function looksLikeSvg(bytes: Uint8Array): boolean {
  let head = new TextDecoder().decode(bytes.subarray(0, 512)).trimStart()
  return head.startsWith("<svg") || (head.startsWith("<?xml") && head.includes("<svg"))
}

/** Frees the textures of a reply's pictures. */
export function freeImages(reply: Reply) {
  if (reply.kind !== "text" || !reply.images) return
  for (let img of Object.values(reply.images)) if (img.kind === "bitmap") destroyTexture(img.texture)
}
