---
title: Wikimedia pictures were not shown
description: Pictures "timed out" because Wikimedia limits the downloads of original files; the app now gets thumbnails in a standard width.
created: 2026-12-29
closed: 2026-12-29
resolution: fixed
---

# Wikimedia pictures were not shown

**Fixed:** the app gets the thumbnail of 1280 pixels, then the one of 960, and the
original last. When a site gets too many requests, the app stops and tells the
reason. The prompt gives Claude the maximum of 4 pictures. The tests use a fake site:
when this file was made, no real question had confirmed the fix.

## What happened

Some pictures of a reply had a line in their place: "The download timed out". Other
pictures of the same reply were correct. A second try did not help.

## Cause

Claude gave links to original files. Wikimedia limits these downloads, and its
error page asks for thumbnails in the sizes of https://w.wiki/GHai. After the
refusal, `fetch` waited without a sign (refer to
[A refusal can look like a timeout](../bugs/a-refusal-can-look-like-a-timeout.md)).

The refusal was not recorded during a real question. A test with four original files
gave the same result, and showed the refusal after 10 to 20 seconds.

## What was not the cause

| Idea | Result |
|---|---|
| The files are too large | The files were smaller than 1 MB. |
| Too many pictures at the same time | 64 downloads at the same time from a local server were correct. |
| The connection to the tablet | The same picture came on the tablet in 0.4 seconds. |

## For the next time

- Pictures that Wikimedia has in its cache are not limited. A test that uses the same
  pictures again finds nothing.
- Do not test with many requests to Wikimedia. It blocks the connection for 10
  minutes, also for the app. Use a local server.
