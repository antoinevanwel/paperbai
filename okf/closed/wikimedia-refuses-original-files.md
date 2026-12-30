---
title: Wikimedia pictures were not shown
description: Pictures "timed out" because Wikimedia limits the downloads of original files; the app now asks Claude for a medium size, and for another picture after a failure.
created: 2026-12-29
closed: 2026-12-29
resolution: fixed
---

# Wikimedia pictures were not shown

**Fixed:** in a general way, for all sites:

- The prompt asks for a picture of 1000 to 1500 pixels wide, and not for the original
  file.
- When a picture does not load, the app asks Claude one time for another one, and gives the
  reason.
- The app tries each address one time. The prompt gives Claude the maximum of 4 pictures.

The first fix changed each Wikimedia address to that of a thumbnail. We removed it: the app
must not have code for one site. The tests use a fake site. No real question has confirmed
the general fix.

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
