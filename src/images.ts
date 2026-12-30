// Loading the web pictures a reply links to, before the reply is shown: the
// tablet gets one push with everything, not one per picture as each lands.
// Each is fetched and made into a gray texture of the size it is drawn at
// (picture.ts); an SVG is kept as source and drawn like Claude's own drawings. A
// failure is recorded, not thrown: the chat asks Claude for another picture, and
// without one the page shows a note with the reason in its place.

import { destroyTexture } from "@solidrt/core/gpu"
import { RESPONSE } from "./layout.ts"
import { pictureTexture } from "./picture.ts"
import { MAX_IMAGES, splitReply } from "./reply-format.ts"
import { FIGURE_MAX_H, type Reply, type ReplyImage } from "./reply-layout.ts"

const TOO_LARGE = "The image is too large."

const TIMEOUT_MS = 15_000
const MAX_BYTES = 20 * 1024 * 1024
/** A plain client name: some sites refuse requests without one. */
const USER_AGENT = "e-ink-reader/0.1"

/** The web pictures a reply links to, by URL (at most MAX_IMAGES). */
export function imageUrls(text: string): string[] {
  let urls = splitReply(text).flatMap(s => (s.kind === "image" ? [s.url] : []))
  return [...new Set(urls)].slice(0, MAX_IMAGES)
}

export async function loadImages(urls: string[]): Promise<Record<string, ReplyImage>> {
  let loaded = await Promise.all(urls.map(url => loadImage(url)))
  return Object.fromEntries(urls.map((url, i) => [url, loaded[i]]))
}

/** Tries an address one time: a site that refused must not get the same request again. */
async function loadImage(url: string): Promise<ReplyImage> {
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
    if (res.status === 429) return refuse("The site gets too many requests. Try again later.")
    if (!res.ok) return refuse(`The address does not work: HTTP ${res.status}.`)
    stage = `the site answered, but the image (${res.headers.get("content-length") ?? "unknown"} bytes) did not arrive completely`
    type = (res.headers.get("content-type") ?? "").toLowerCase()
    if (type.startsWith("text/html")) return refuse("The address is a web page, not an image.")
    bytes = new Uint8Array(await res.arrayBuffer())
  } catch (e) {
    if (abort.signal.aborted) return failed(url, "The download timed out.", `(${stage})`)
    return failed(url, "The download failed.", e)
  } finally {
    clearTimeout(timer)
  }
  if (bytes.length > MAX_BYTES) return failed(url, TOO_LARGE, `${Math.round(bytes.length / 1048576)} MB`)
  if (type.includes("svg") || looksLikeSvg(bytes)) return { kind: "svg", src: new TextDecoder().decode(bytes) }
  try {
    // Shrunk to at most the size it can be drawn at on the page, in tablet pixels.
    // Freed by freeImages when the reply is replaced.
    return { kind: "bitmap", ...pictureTexture(bytes, Math.round(RESPONSE.standard.w), Math.round(FIGURE_MAX_H)) }
  } catch (e) {
    // The decoder and the GPU refuse a picture with too many pixels, however small its file is.
    return failed(url, /\blimit\b/i.test(String(e)) ? TOO_LARGE : "The file could not be read as an image.", e)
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
