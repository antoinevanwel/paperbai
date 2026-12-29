---
title: clear(area) cannot select strokes
description: clear() of remlink selects strokes by the place where the pen went down, so it also removes strokes that now belong to other content.
project: remlink
versions: 0.11.0
status: unfiled
created: 2026-12-30
---

# clear(area) cannot select strokes

`clear(area)` uses the place where the pen went down. In a page that scrolls, or
that has two layouts, a stroke stays with the content that it was made on. It can
then be at another place than where the pen made it. Thus `clear(area)` also removes
strokes that started in the area, but that are now part of other content.

## What we expect

A function that selects the strokes, as an alternative to the area. It gets the
chunks of a stroke, which the app also gets from `finished`.

```ts
clear(which?: Rect | Rect[] | ((chunks: Chunk[]) => boolean)): Rect | null
```

## What it does to the app

Ink from the full-screen view can have started where the box is. The workaround is
in `clearBox` in `src/chat.tsx`: it gives `clear()` a rectangle of one pixel at the
start of each stroke that must go.

The workaround has a gap. Strokes that `undo()` removed are not in `finished`, so
`redo()` can bring them back after the clear.
