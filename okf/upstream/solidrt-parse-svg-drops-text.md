---
title: parseSvg drops the text of an SVG
description: parseSvg skips the text elements, so a diagram loses its labels, and an app must find and place them itself.
project: SolidRT
versions: 0.0.99
status: unfiled
created: 2026-12-30
---

# parseSvg drops the text of an SVG

`parseSvg` skips the `<text>` elements of a document. This is documented. A diagram
then loses its labels.

The app must find them in the source with a regular expression, and place each one.
This has two problems:

- `y` in SVG is the baseline, but `y` of a `<d-text>` is the top of the line.
- A transform on the text, or on a group around it, is lost.

## What we expect

One of these:

- The text elements as data next to `draws`, with the transform applied: the string,
  the position, the anchor, the baseline, the font and the color.
- A `<d-text>` that can be placed by its baseline.

## What it does to the app

`svgLabels` in `src/reply-format.ts` finds the labels, and the page draws them on top
of the drawing. A label with a transform comes out at the wrong place, so the prompt
asks for drawings without one.
