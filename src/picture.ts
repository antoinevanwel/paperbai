// A picture from the web, made ready for the page: decoded, flattened onto
// white (the page is white, and the tablet has no alpha), and shrunk to fit
// the size it is drawn at by averaging, so a large photo does not alias. Pure;
// the app calls it in an isolate (picture-worker.ts).

import { decodeImage } from "flux:image"

export type Picture = { data: Uint8Array; width: number; height: number }

export function preparePicture(bytes: Uint8Array, maxWidth: number, maxHeight: number): Picture {
  let img = decodeImage(bytes)
  let src = img.data
  // Premultiplied over white: c + 255 * (1 - a).
  for (let i = 0; i < src.length; i += 4) {
    let under = 255 - src[i + 3]
    if (under === 0) continue
    src[i] += under
    src[i + 1] += under
    src[i + 2] += under
    src[i + 3] = 255
  }
  let scale = Math.min(1, maxWidth / img.width, maxHeight / img.height)
  if (scale >= 1) return { data: src, width: img.width, height: img.height }
  return shrink(src, img.width, img.height, Math.max(1, Math.round(img.width * scale)), Math.max(1, Math.round(img.height * scale)))
}

/** Box-filter downscale: each output pixel is the average of the source pixels it covers. */
export function shrink(src: Uint8Array, sw: number, sh: number, dw: number, dh: number): Picture {
  let out = new Uint8Array(dw * dh * 4)
  let sum = new Float64Array(dw * 4)
  let count = new Float64Array(dw)
  // Which output column each source column falls in.
  let colOf = new Int32Array(sw)
  for (let x = 0; x < sw; x++) colOf[x] = Math.min(dw - 1, Math.floor((x * dw) / sw))
  let sy = 0
  for (let y = 0; y < dh; y++) {
    sum.fill(0)
    count.fill(0)
    let syEnd = Math.max(sy + 1, Math.min(sh, Math.round(((y + 1) * sh) / dh)))
    for (; sy < syEnd; sy++) {
      let row = sy * sw * 4
      for (let x = 0; x < sw; x++) {
        let c = colOf[x]
        let i = row + x * 4
        sum[c * 4] += src[i]
        sum[c * 4 + 1] += src[i + 1]
        sum[c * 4 + 2] += src[i + 2]
        sum[c * 4 + 3] += src[i + 3]
        count[c]++
      }
    }
    let o = y * dw * 4
    for (let c = 0; c < dw; c++) {
      let n = count[c] || 1
      out[o + c * 4] = sum[c * 4] / n
      out[o + c * 4 + 1] = sum[c * 4 + 1] / n
      out[o + c * 4 + 2] = sum[c * 4 + 2] / n
      out[o + c * 4 + 3] = sum[c * 4 + 3] / n
    }
  }
  return { data: out, width: dw, height: dh }
}
