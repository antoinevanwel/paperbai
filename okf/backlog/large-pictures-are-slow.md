---
title: Large pictures are slow to prepare
description: Decoding and shrinking a picture of 48 megapixels takes about 13 seconds, without a time limit, and the reply waits for it.
created: 2026-12-30
---

# Large pictures are slow to prepare

The reply comes on the screen when all its pictures are ready. The time limit of 15
seconds is only for the download. Decoding and shrinking have no limit, and all
pictures use the same isolate.

Measured with `preparePicture` on a desktop computer:

| Picture | Time |
|---|---|
| 1 megapixel | 0.3 s |
| 12 megapixels | 3.3 s |
| 48 megapixels | 12.9 s |
| 108 megapixels | 28.9 s |
| 204 megapixels | Refused: the decoder is at its memory limit. |

Wikimedia pictures come as thumbnails now, so this is mostly for other sites. A
photo of 12 megapixels is normal there.

The limit for the size of a file (`MAX_BYTES` in `src/images.ts`) also comes late: the
app compares the size only after the full download. The `content-length` of the
answer usually gives it before that.

## Options

- Shrink on the GPU instead of in JavaScript (`shrink` in `src/picture.ts`). First
  measure how much of the time is decoding, and how much is shrinking.
- Read the size from the start of the file, and refuse a picture above a limit.

## Done when

A photo of 12 megapixels is ready in less than one second, or there is a decision
that the current time is acceptable.
