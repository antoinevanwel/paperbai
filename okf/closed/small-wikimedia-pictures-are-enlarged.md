---
title: Small Wikimedia pictures are enlarged
description: Wikimedia makes the thumbnail of 1280 pixels also from a smaller original, so a small picture can come out large and blurry on the page.
created: 2026-12-30
closed: 2026-12-30
resolution: obsolete
---

# Small Wikimedia pictures are enlarged

**Obsolete:** the app has no code for one site now. It loads the address that Claude gives.

## What happens

A picture that is small on Wikimedia, such as an icon, can fill the width of the
reply and look blurry. Nobody saw this on the tablet yet. It follows from the code.

## Cause

The app asks for the thumbnail of 1280 pixels first (`addressesOf` in
`src/images.ts`). Wikimedia enlarges a smaller original to that width. Measured: an
original of 500 x 1200 pixels gives a thumbnail of 1280 x 3072.

`src/reply-layout.ts` never draws a picture at more than twice its pixels
(`PICTURE_MAX_SCALE`). It gets the pixels of the thumbnail, so this limit does not
work here.

## Options

- Ask the API of Wikimedia for the size of the original. This is one more request
  for each picture.
- Ask for a smaller thumbnail. Then a large picture is less sharp.

## Done when

A small original is not drawn at more than twice its own pixels.
