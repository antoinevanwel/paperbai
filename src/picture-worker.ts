"use isolate"
// picture.ts off the UI thread: decoding a large JPEG would hold it.

import { preparePicture as impl, type Picture } from "./picture.ts"

export function preparePicture(bytes: Uint8Array, maxWidth: number, maxHeight: number): Picture {
  return impl(bytes, maxWidth, maxHeight)
}
