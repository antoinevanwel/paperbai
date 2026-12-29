---
title: Back at the root of the stack asks no blocker
description: With one entry on the stack, the router does not ask useBlocker on back, so the platform closes the app.
project: SolidRT
versions: 0.0.99
status: unfiled
created: 2026-12-30
---

# Back at the root of the stack asks no blocker

`useBlocker` of `@solidrt/router` does not guard the last entry of the stack. The
`onBack` handler of `<Router>` returns before it asks the blockers when there is
nothing to pop. Then the platform default runs: `exit()` on the desktop.

The README of the router says: "A blocked back is prevented and never falls through
to the platform."

```tsx
function Form() {
  useBlocker(() => false)
  return <text>work in progress</text>
}

<Router initial="/">
  <Route path="/" component={Form} />
</Router>
// The back button of a gamepad closes the app.
```

Escape does not close the app, because it never runs the platform default.

## What we expect

Back asks the blockers of the current entry also when there is nothing to pop. If
one of them returns false, the router prevents the event. If not, the README must
say that a blocker does not guard the last entry.

## What it does to the app

During the first setup, back closed the app. The setup is then the only page on the
stack. The workaround is an `onBack` handler in `src/routes/setup-page.tsx`. Remove it
when the router has a fix.
