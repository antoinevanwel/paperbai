# Index

`scripts/build-okf-index.ts` makes this file. Do not edit it. The rules are in
[README.md](README.md).

## Bugs

The app does something wrong, and it is not fixed.

- **[A refusal can look like a timeout](bugs/a-refusal-can-look-like-a-timeout.md)** (2026-12-30)
  When a site gives "too many requests" with a short wait, fetch waits without a
  sign, and the page says that the download timed out.
- **[Small Wikimedia pictures are enlarged](bugs/small-wikimedia-pictures-are-enlarged.md)** (2026-12-30)
  Wikimedia makes the thumbnail of 1280 pixels also from a smaller original, so
  a small picture can come out large and blurry on the page.

## Backlog

Open issues that are not bugs.

- **[Some Wikimedia files still load as originals](backlog/some-wikimedia-files-have-no-thumbnail-address.md)** (2026-12-30)
  The app knows the thumbnail address only for jpg, png, gif and svg, so other
  types load as original files, which Wikimedia limits.
- **[The size limit of a picture comes late](backlog/the-size-limit-of-a-picture-comes-late.md)** (2026-12-30)
  The app compares the size of a picture file with the maximum only after the
  full download.

## Closed

Bugs and issues that are fixed, or that we decided not to change.

- **[Large pictures were slow to prepare](closed/large-pictures-are-slow.md)** (fixed, 2026-12-30)
  Shrinking a picture in TypeScript took seconds; a shader does it now, and a
  picture of 12 megapixels is ready in about 0.13 seconds.
- **[Wikimedia pictures were not shown](closed/wikimedia-refuses-original-files.md)** (fixed, 2026-12-29)
  Pictures "timed out" because Wikimedia limits the downloads of original files;
  the app now gets thumbnails in a standard width.

## Upstream

Open bugs and missing functions in the projects that this app uses. The status is that of the project.

- **[Back at the root of the stack asks no blocker](upstream/router-back-at-the-root-asks-no-blocker.md)** (unfiled, 2026-12-30)
  With one entry on the stack, the router does not ask useBlocker on back, so
  the platform closes the app.
- **[A binary import in a dependency gives a path](upstream/solidrt-binary-import-in-a-dependency.md)** (unfiled, 2026-12-30)
  In a .ts module of a dependency, an import with type binary gives a string and
  not the bytes, and the build shows no error.
- **[An app cannot see that fetch waits after a 429](upstream/solidrt-fetch-waits-without-a-sign.md)** (unfiled, 2026-12-30)
  After a 429 with a short Retry-After, fetch of SolidRT waits and holds the
  site, and the app sees only a request without an answer.
- **[The first tap of a test can miss its target](upstream/solidrt-first-tap-of-a-test-can-miss.md)** (unfiled, 2026-12-30)
  The first event of app.tap makes the buttons smaller, so in a row of buttons
  the target moves away from the point of the tap.
- **[parseSvg drops the text of an SVG](upstream/solidrt-parse-svg-drops-text.md)** (unfiled, 2026-12-30)
  parseSvg skips the text elements, so a diagram loses its labels, and an app
  must find and place them itself.
- **[The parse-svg example has designSize where SVG has viewBox](upstream/solidrt-parse-svg-example-has-no-viewbox.md)** (unfiled, 2026-12-30)
  The SVG strings in an example of SolidRT have the attribute designSize, so a
  copy of them has no viewBox.

## Upstream, closed

Reports about those projects that are fixed, or that the project does not change.

- **[clear(area) cannot select strokes](upstream/closed/remlink-clear-cannot-select-strokes.md)** (fixed, 2026-12-30)
  clear() of remlink selects strokes by the place where the pen went down, so it
  also removes strokes that now belong to other content.
- **[The power button does nothing during a session](upstream/closed/remlink-power-button-does-nothing.md)** (fixed, 2026-12-30)
  The server of remlink takes the power key and discards its events, so the user
  cannot put the tablet to sleep while an app is connected.
