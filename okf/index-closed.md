# Index of the closed files

`scripts/build-okf-index.ts` makes this file. Do not edit it. The rules are in
[README.md](README.md). What is open is in [index.md](index.md).

## Closed

Bugs and issues that are fixed, or that we decided not to change.

- **[Large pictures were slow to prepare](closed/large-pictures-are-slow.md)** (fixed, 2026-12-30)
  Shrinking a picture in TypeScript took seconds; a shader does it now, and a
  picture of 12 megapixels is ready in about 0.13 seconds.
- **[Small Wikimedia pictures are enlarged](closed/small-wikimedia-pictures-are-enlarged.md)** (obsolete, 2026-12-30)
  Wikimedia makes the thumbnail of 1280 pixels also from a smaller original, so
  a small picture can come out large and blurry on the page.
- **[Some Wikimedia files still load as originals](closed/some-wikimedia-files-have-no-thumbnail-address.md)** (obsolete, 2026-12-30)
  The app knows the thumbnail address only for jpg, png, gif and svg, so other
  types load as original files, which Wikimedia limits.
- **[Wikimedia pictures were not shown](closed/wikimedia-refuses-original-files.md)** (fixed, 2026-12-29)
  Pictures "timed out" because Wikimedia limits the downloads of original files;
  the app now asks Claude for a medium size, and for another picture after a
  failure.

## Upstream, closed

Reports about those projects that are fixed, or that the project does not change.

- **[clear(area) cannot select strokes](upstream/closed/remlink-clear-cannot-select-strokes.md)** (fixed, 2026-12-30)
  clear() of remlink selects strokes by the place where the pen went down, so it
  also removes strokes that now belong to other content.
- **[The power button does nothing during a session](upstream/closed/remlink-power-button-does-nothing.md)** (fixed, 2026-12-30)
  The server of remlink takes the power key and discards its events, so the user
  cannot put the tablet to sleep while an app is connected.
- **[Touch can be dead after a session](upstream/closed/remlink-touch-is-dead-after-a-session.md)** (fixed, 2026-12-31)
  After a session, the UI of the tablet can ignore all taps, also on the
  passcode screen, probably because it missed the lift of a finger.
