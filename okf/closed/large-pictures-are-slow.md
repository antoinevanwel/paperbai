---
title: Large pictures were slow to prepare
description: Shrinking a picture in TypeScript took seconds; a shader does it now, and a picture of 12 megapixels is ready in about 0.13 seconds.
created: 2026-12-30
closed: 2026-12-30
resolution: fixed
---

# Large pictures were slow to prepare

**Fixed:** a shader shrinks the picture, puts it on white and makes it gray, in one
pass (`src/picture.ts`). The isolate is gone.

The reply comes on the screen when all its pictures are ready, so a large picture
held up the reply. Measured on a desktop computer:

| Picture | Before | After |
|---|---|---|
| 1 megapixel | 0.3 s | 0.01 s |
| 12 megapixels | 3.3 s | 0.13 s |
| 48 megapixels | 12.9 s | 0.5 s |

"After" is with the drawing on the GPU. The test pictures have few details.

## Cause

The loops over the pixels in TypeScript. For 12 megapixels, the decoder of SolidRT
used only 0.14 seconds.

## What to know

- `<texture>` reads only the full-size level of a texture, so `mipmap: true` does not
  help it. Without the average in the shader, a large photo gets jagged edges.
- The decoder now runs on the UI thread, so the window stops for the time in the
  table. The tablet draws its own ink at that time.
