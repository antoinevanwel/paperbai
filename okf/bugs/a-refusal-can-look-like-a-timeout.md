---
title: A refusal can look like a timeout
description: When a site gives "too many requests" with a short wait, fetch waits without a sign, and the page says that the download timed out.
created: 2026-12-30
---

# A refusal can look like a timeout

## What happens

The page shows "The download timed out", but the site refused the request. The other
pictures of the same site wait too, and can also time out.

## Cause

After a 429 with a `Retry-After` of 60 seconds or less, `fetch` of SolidRT waits for
that time and tries again. It holds all requests to the same site. This is
documented behavior. The app stops after 15 seconds (`TIMEOUT_MS` in
`src/images.ts`), so it never sees the 429. Measured with a local server.

With a longer `Retry-After`, `fetch` gives the 429 to the app, and the page shows
the correct reason.

The app cannot see the wait. The log line of a timeout tells that the site
possibly asked to wait.

## Options

- Wait for a change in SolidRT that shows the refusal to the app
  ([upstream](../upstream/solidrt-fetch-waits-without-a-sign.md)).
- Change the text on the page, so that it names both possible reasons.

## Done when

The page does not say that a download timed out when the site refused it.
