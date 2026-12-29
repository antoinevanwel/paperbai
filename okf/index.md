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

## Done

Fixed bugs and closed issues.

- **[Large pictures were slow to prepare](done/large-pictures-are-slow.md)** (2026-12-30)
  Shrinking a picture in TypeScript took seconds; a shader does it now, and a
  picture of 12 megapixels is ready in about 0.13 seconds.
- **[Wikimedia pictures were not shown](done/wikimedia-refuses-original-files.md)** (2026-12-29)
  Pictures "timed out" because Wikimedia limits the downloads of original files;
  the app now gets thumbnails in a standard width.

## Upstream

Bugs in the projects that this app uses. The status is that of the project.

- **[Back at the root of the stack asks no blocker](upstream/router-back-at-the-root-asks-no-blocker.md)** (unfiled, 2026-12-30)
  With one entry on the stack, the router does not ask useBlocker on back, so
  the platform closes the app.
- **[An app cannot see that fetch waits after a 429](upstream/solidrt-fetch-waits-without-a-sign.md)** (unfiled, 2026-12-30)
  After a 429 with a short Retry-After, fetch of SolidRT waits and holds the
  site, and the app sees only a request without an answer.
