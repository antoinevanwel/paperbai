---
title: The parse-svg example has designSize where SVG has viewBox
description: The SVG strings in an example of SolidRT have the attribute designSize, so a copy of them has no viewBox.
project: SolidRT
versions: 0.0.99
status: unfiled
created: 2026-12-30
---

# The parse-svg example has designSize where SVG has viewBox

`examples/parse-svg.tsx` of `@solidrt/core` has `<svg designSize="0 0 100 100">` in
its SVG strings. That is not an attribute of SVG. A copy of the example thus gives a
document without a viewBox.

## What we expect

`viewBox="0 0 100 100"`, and the same for the string with `0 0 24 24`.

## What it does to the app

Nothing.
