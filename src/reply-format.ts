// A reply as blocks: prose, drawings Claude wrote as inline SVG, and pictures
// from the web it linked with <img src> (or markdown's ![alt](url)). Pure, so
// it runs under bun and in tests.
//
// The renderer's SVG parser skips <text>, so a drawing's labels are pulled out
// here and drawn as text on top of it (svgLabels). Only labels placed in the
// document's own coordinates come out right: a transform on a <text> or on a
// group around it is not applied, and neither are the rules of a <style>
// element. The system prompt asks for that shape.

/** At most this many pictures per reply are loaded, and Claude is told so. */
export const MAX_IMAGES = 4

/**
 * Takes the transcription of the user's message out of a reply: the system prompt
 * asks for it between <transcript> tags, before the answer. Without a complete
 * pair of tags the whole reply is the answer, so that nothing of it is lost.
 */
export function splitTranscript(reply: string): { transcript: string | null; text: string } {
  let m = /<transcript>([\s\S]*?)<\/transcript>/i.exec(reply)
  if (!m) return { transcript: null, text: reply.trim() }
  let transcript = m[1].trim()
  let text = [reply.slice(0, m.index).trim(), reply.slice(m.index + m[0].length).trim()].filter(Boolean).join("\n\n")
  // Only a transcription is still better than an empty page.
  return { transcript, text: text || transcript }
}

export type Segment = { kind: "text"; text: string } | { kind: "svg"; src: string } | { kind: "image"; url: string; alt: string }

/**
 * A block that is not prose: an <svg> document, bare or inside a code fence
 * (```svg, ```xml, ```html or plain ```), an <img> tag, or a markdown image.
 */
const BLOCK =
  /```[a-z]*[ \t]*\n?\s*(<svg\b[\s\S]*?<\/svg>)\s*```|(<svg\b[\s\S]*?<\/svg>)|(<img\b[^>]*>)|!\[([^\]\n]*)\]\(\s*<?(https?:\/\/[^\s)>]+)>?(?:\s+"[^"]*")?\s*\)/gi

export function splitReply(text: string): Segment[] {
  let out: Segment[] = []
  let pushText = (t: string) => {
    let trimmed = t.replace(/^\s*\n/, "").replace(/\s+$/, "")
    if (trimmed.trim()) out.push({ kind: "text", text: trimmed })
  }
  let at = 0
  for (let m of text.matchAll(BLOCK)) {
    let block = blockOf(m)
    if (!block) continue // an <img> without a web address stays in the prose
    pushText(text.slice(at, m.index))
    out.push(block)
    at = m.index + m[0].length
  }
  pushText(text.slice(at))
  return out
}

/** The block of a match of BLOCK, or null for an <img> without a web address. */
function blockOf(m: string[]): Exclude<Segment, { kind: "text" }> | null {
  if (m[1] ?? m[2]) return { kind: "svg", src: m[1] ?? m[2] }
  if (!m[3]) return { kind: "image", url: m[5], alt: m[4].trim() }
  let a = attributes(m[3].slice(4, m[3].endsWith("/>") ? -2 : -1))
  let url = a.src ? decodeEntities(a.src) : ""
  return /^https?:\/\//i.test(url) ? { kind: "image", url, alt: decodeEntities(a.alt ?? "").trim() } : null
}

/** A picture from the web, as a reply names it. */
export type Picture = { url: string; alt: string }

/**
 * The pictures in Claude's answer to otherPicturesRequest (prompt.ts), by the number
 * of the picture that each one replaces, from 1. A number without a picture is left out.
 */
export function otherPictures(answer: string): Map<number, Picture> {
  let out = new Map<number, Picture>()
  for (let [, n, rest] of answer.matchAll(/^\s*(\d+)[.):]\s*(.+)$/gm)) {
    let picture = splitReply(rest).find(s => s.kind === "image")
    if (picture) out.set(Number(n), { url: picture.url, alt: picture.alt })
  }
  return out
}

/** The reply with other pictures, by the address of the one that each replaces. A picture without a description keeps the old one. */
export function replacePictures(text: string, others: Map<string, Picture>): string {
  return text.replace(BLOCK, (...m) => {
    let block = blockOf(m)
    let other = block?.kind === "image" ? others.get(block.url) : undefined
    return block?.kind === "image" && other ? `![${(other.alt || block.alt).replace(/[\]\n]/g, " ")}](${other.url})` : m[0]
  })
}

export type SvgLabel = {
  text: string
  x: number
  /** Where `y` sits on the text: the baseline (SVG's default), its middle, or its top. */
  baseline: "alphabetic" | "middle" | "hanging"
  y: number
  anchor: "start" | "middle" | "end"
  fontSize: number
  fontWeight: 400 | 700
  fontStyle: "normal" | "italic"
  fontFamily: "sans" | "serif" | "mono"
  color: string
}

/** A comment (skipped), a <text> with its content, or the start or end of an element that can have a <text> in it. */
const LABEL_OR_PARENT = /<!--[\s\S]*?-->|<text\b([^>]*)>([\s\S]*?)<\/text>|<(\/?)(?:svg|g|a)\b([^>]*)>/gi

/** What a <text> takes from the elements around it, when it does not set it itself. */
const INHERITED = ["text-anchor", "dominant-baseline", "font-size", "font-weight", "font-style", "font-family", "fill"]

/** The <text> elements of an SVG document, with what is needed to draw them. */
export function svgLabels(src: string): SvgLabel[] {
  let labels: SvgLabel[] = []
  // What each open element passes on, the innermost one last.
  let open: Record<string, string>[] = []
  for (let m of src.matchAll(LABEL_OR_PARENT)) {
    let inherited = open.at(-1) ?? {}
    if (m[4] !== undefined) {
      if (m[3]) open.pop()
      else if (!m[4].endsWith("/")) open.push(passedOn(inherited, attributes(m[4])))
      continue
    }
    if (m[1] === undefined) continue
    let own = attributes(m[1])
    let a = { ...own, ...passedOn(inherited, own) }
    let text = decodeEntities(m[2].replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim()
    if (!text) continue
    let weight = a["font-weight"] ?? ""
    let family = (a["font-family"] ?? "").toLowerCase()
    let fill = a["fill"]
    let baseline = (a["dominant-baseline"] ?? a["alignment-baseline"] ?? "").toLowerCase()
    labels.push({
      text,
      x: number(a["x"], 0) + number(a["dx"], 0),
      y: number(a["y"], 0) + number(a["dy"], 0),
      baseline: baseline === "middle" || baseline === "central" ? "middle" : baseline === "hanging" || baseline.includes("before-edge") ? "hanging" : "alphabetic",
      anchor: a["text-anchor"] === "middle" ? "middle" : a["text-anchor"] === "end" ? "end" : "start",
      fontSize: number(a["font-size"], 16),
      fontWeight: weight === "bold" || weight === "bolder" || Number(weight) >= 600 ? 700 : 400,
      fontStyle: a["font-style"] === "italic" ? "italic" : "normal",
      fontFamily: family.includes("mono") || family.includes("courier") ? "mono" : family.includes("serif") && !family.includes("sans") ? "serif" : "sans",
      color: fill && fill !== "none" && fill !== "currentColor" ? fill : "#000000",
    })
  }
  return labels
}

/** The inherited settings inside an element: its own, else those from around it. */
function passedOn(around: Record<string, string>, own: Record<string, string>): Record<string, string> {
  let out = { ...around }
  for (let name of INHERITED) if (own[name] !== undefined && own[name] !== "inherit") out[name] = own[name]
  return out
}

/** An element's attributes, with `style="a: b; ..."` entries merged in (style wins, as in SVG). */
function attributes(source: string): Record<string, string> {
  let out: Record<string, string> = {}
  for (let m of source.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) out[m[1].toLowerCase()] = m[2] ?? m[3]
  if (out.style) {
    for (let decl of out.style.split(";")) {
      let i = decl.indexOf(":")
      if (i > 0) out[decl.slice(0, i).trim().toLowerCase()] = decl.slice(i + 1).trim()
    }
  }
  return out
}

/** A length's number ("14", "14px", "1.5e1"); `fallback` for anything else. Lists ("10 20") take the first. */
function number(value: string | undefined, fallback: number): number {
  let n = parseFloat(value ?? "")
  return Number.isFinite(n) ? n : fallback
}

function decodeEntities(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/g, "&")
}
