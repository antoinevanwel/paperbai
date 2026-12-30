# Index of the closed files

`scripts/build-okf-index.ts` makes this file. Do not edit it. The rules are in
[README.md](README.md). What is open is in [index.md](index.md).

## Closed

Bugs and issues that are fixed, or that we decided not to change.

- **[Large pictures were slow to prepare](closed/large-pictures-are-slow.md)** (fixed, 2026-12-30)
  Shrinking a picture in TypeScript took seconds; a shader does it now, and a
  picture of 12 megapixels is ready in about 0.13 seconds.
- **[Wikimedia pictures were not shown](closed/wikimedia-refuses-original-files.md)** (fixed, 2026-12-29)
  Pictures "timed out" because Wikimedia limits the downloads of original files;
  the app now gets thumbnails in a standard width.

## Upstream, closed

Reports about those projects that are fixed, or that the project does not change.

- **[clear(area) cannot select strokes](upstream/closed/remlink-clear-cannot-select-strokes.md)** (fixed, 2026-12-30)
  clear() of remlink selects strokes by the place where the pen went down, so it
  also removes strokes that now belong to other content.
- **[The power button does nothing during a session](upstream/closed/remlink-power-button-does-nothing.md)** (fixed, 2026-12-30)
  The server of remlink takes the power key and discards its events, so the user
  cannot put the tablet to sleep while an app is connected.
