// Loading the web pictures a reply links to, before the reply is shown: the
// tablet gets one push with everything, not one per picture as each lands.
// Each is fetched, decoded and shrunk to the size it is drawn at in an
// isolate (picture-worker.ts), and uploaded as a texture; an SVG is kept as source and
// drawn like Claude's own drawings. A failure is recorded, not thrown: the page
// shows a note with the reason in its place.

import { createTexture, destroyTexture } from "@solidrt/core/gpu"
import type { Isolated } from "flux:isolate"
import { command } from "flux:subprocess"
import type * as PictureWorker from "./picture-worker.ts"
import { RESPONSE } from "./layout.ts"
import { splitReply } from "./reply-format.ts"
import { FIGURE_MAX_H, type Reply, type ReplyImage } from "./reply-layout.ts"

type Pictures = Isolated<typeof PictureWorker>
/** `timedOut`: the download stalled, so the same address can work the next time. */
type Loaded = ReplyImage & { timedOut?: boolean }

const TOO_LARGE = "The image is too large."

/** At most this many pictures per reply are loaded. */
const MAX_IMAGES = 4
const TIMEOUT_MS = 15_000
const MAX_BYTES = 20 * 1024 * 1024
/** A plain client name: some image hosts (Wikimedia) refuse requests without one. */
const USER_AGENT = "e-ink-reader/0.1"

/** The web pictures a reply links to, by URL (at most MAX_IMAGES). */
export function imageUrls(text: string): string[] {
  let urls = splitReply(text).flatMap(s => (s.kind === "image" ? [s.url] : []))
  return [...new Set(urls)].slice(0, MAX_IMAGES)
}

/** `check` looks into a download that stalled; a test replaces it. */
export async function loadImages(urls: string[], pictures: Pictures, check: (url: string) => void = checkOutside): Promise<Record<string, ReplyImage>> {
  let loaded = await Promise.all(urls.map(url => loadImage(url, pictures, check)))
  return Object.fromEntries(urls.map((url, i) => [url, loaded[i]]))
}

async function loadImage(url: string, pictures: Pictures, check: (url: string) => void): Promise<ReplyImage> {
  let first = await loadOne(url, pictures)
  if (first.kind !== "error") return first
  if (first.timedOut) check(url)
  let others = alternatives(url)
  // A stalled download gets a second try: at the other addresses, or else at the same one.
  if (first.timedOut && !others.length) others = [url]
  for (let alt of others) {
    let next = await loadOne(alt, pictures)
    if (next.kind !== "error") return next
  }
  return first
}

/**
 * Other addresses for the same picture. Wikimedia serves thumbnails only at
 * standard widths (1200px is refused, 1280px works), and a model writing a
 * thumbnail address often picks another width: try the standard ones, then
 * the original file.
 */
export function alternatives(url: string): string[] {
  let m = /^(https:\/\/upload\.wikimedia\.org\/wikipedia\/[^/]+)\/thumb\/(.+)\/(\d+)px-[^/]+$/.exec(url)
  if (!m) return []
  let [, base, file, width] = m
  let name = file.split("/").pop()!
  let thumbs = ["1280", "960"].filter(w => w !== width).map(w => `${base}/thumb/${file}/${w}px-${name}${name.toLowerCase().endsWith(".svg") ? ".png" : ""}`)
  return [...thumbs, `${base}/${file}`]
}

async function loadOne(url: string, pictures: Pictures): Promise<Loaded> {
  let abort = new AbortController()
  let timer = setTimeout(() => abort.abort(), TIMEOUT_MS)
  let bytes: Uint8Array
  let type: string
  let stage = "the site did not answer"
  try {
    let res = await fetch(url, { signal: abort.signal, headers: { "User-Agent": USER_AGENT, Accept: "image/*" } })
    if (!res.ok) return failed(url, `The address does not work: HTTP ${res.status}.`)
    stage = `the site answered, but the image (${res.headers.get("content-length") ?? "unknown"} bytes) did not arrive completely`
    type = (res.headers.get("content-type") ?? "").toLowerCase()
    if (type.startsWith("text/html")) return failed(url, "The address is a web page, not an image.")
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

/**
 * Downloads a stalled picture with curl, for the log only. If curl gets it
 * while the app does not, the app's own connection is the problem, not the
 * site or the network.
 */
async function checkOutside(url: string) {
  let result: string
  try {
    let format = "HTTP %{http_code}, %{size_download} bytes in %{time_total} s"
    let args = ["-sSL", "--proto", "=http,https", "--max-time", "10", "-A", USER_AGENT, "-o", "/dev/null", "-w", format, "--url", url]
    let out = await command("curl", args).output()
    result = `${out.stdout} ${out.stderr}`.trim()
  } catch (e) {
    result = `curl did not run: ${e}`
  }
  console.warn(`[chat] the same image outside the app (${url}): ${result}`)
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
