---
title: An app cannot see that fetch waits after a 429
description: After a 429 with a short Retry-After, fetch of SolidRT waits and holds the site, and the app sees only a request without an answer.
project: SolidRT
versions: 0.0.99
status: unfiled
created: 2026-12-30
---

# An app cannot see that fetch waits after a 429

After a 429, `fetch` waits for the `Retry-After` and tries again. While it waits, it
holds all other requests to that site. This is documented for a wait of 60 seconds
or less. But nothing shows the wait: no result, no event, and no line in the log.

An app with a timeout of its own that is shorter than the wait never gets the 429.

```ts
// The server gives 429 with `Retry-After: 8`, and then 200.
let abort = new AbortController()
setTimeout(() => abort.abort(), 5000)
await fetch(url, { signal: abort.signal }) // AbortError, no sign of the 429
```

## What we expect

- A line in the log of the dev client when a site is on hold, with the site and the
  time.
- An option for one request that gives the 429 immediately, for example
  `retry: false`. Or the 429 as the `cause` of the abort error.

## What it does to the app

[A refusal can look like a timeout](../bugs/a-refusal-can-look-like-a-timeout.md).
There is no workaround. The log line of a timeout names both possible reasons.
