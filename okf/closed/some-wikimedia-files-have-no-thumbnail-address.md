---
title: Some Wikimedia files still load as originals
description: The app knows the thumbnail address only for jpg, png, gif and svg, so other types load as original files, which Wikimedia limits.
created: 2026-12-30
closed: 2026-12-30
resolution: obsolete
---

# Some Wikimedia files still load as originals

**Obsolete:** the app has no code for one site now. It loads the address that Claude gives.

`addressesOf` in `src/images.ts` makes a thumbnail address for jpg, png, gif and
svg. For another type, such as webp or tiff, the app loads the original file.
Wikimedia limits the downloads of originals, so these can fail. A tiff cannot be
shown at all, because the decoder does not read it.

The names of the thumbnails of these types are different. We did not look them up.

## Done when

A webp or tiff picture of Wikimedia comes from a thumbnail, or there is a decision
that these types are too rare.
