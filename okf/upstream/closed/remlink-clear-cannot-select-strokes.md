---
title: clear(area) cannot select strokes
description: clear() of remlink selects strokes by the place where the pen went down, so it also removes strokes that now belong to other content.
project: remlink
versions: 0.11.0
link: https://github.com/antoinevanwel/remlink/commit/0bbd45a892aa07b80f5f62cf6f1d846290b24f43
created: 2026-12-30
closed: 2026-12-30
resolution: fixed
---

# clear(area) cannot select strokes

Fixed in remlink 0.12.0: `clear()` also takes a function that gets the chunks of a
stroke. It also gets the strokes that `undo()` removed.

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

Ink from the full-screen view can have started where the box is. `clearBox` in
`src/chat.tsx` had a workaround: it gave `clear()` a rectangle of one pixel at the
start of each stroke that had to go. Strokes that `undo()` removed are not in
`finished`, so `redo()` could bring them back after the clear.

The workaround is gone. `clearBox` gives a function to `clear()`. That function asks
`isBox` of the ink sorter in `src/marks.ts`, which also knows the removed strokes.
