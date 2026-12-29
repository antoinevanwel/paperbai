---
title: The size limit of a picture comes late
description: The app compares the size of a picture file with the maximum only after the full download.
created: 2026-12-30
---

# The size limit of a picture comes late

The app refuses a file above `MAX_BYTES` (`src/images.ts`), but only after the full
download. The reply waits for a picture that it does not show.

## Options

- Read the `content-length` of the answer, and refuse the picture before the
  download. Not all sites give it, so the check after the download stays.

## Done when

The app refuses a file that is too large before it downloads it, when the site gives
the size.
