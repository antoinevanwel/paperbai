---
title: The first tap of a test can miss its target
description: The first event of app.tap makes the buttons smaller, so in a row of buttons the target moves away from the point of the tap.
project: SolidRT
versions: 0.0.99
status: unfiled
created: 2026-12-30
---

# The first tap of a test can miss its target

Before the first pointer event, the buttons of `@solidrt/components` have more
padding than after an event of a mouse. `app.tap` calculates its point, and then its
first event changes the layout. In a row with some buttons, the target moves away
from the point. The tap does nothing, and there is no error.

## What we expect

One of these:

- `app.tap` calculates the point again after its move event.
- A test starts with the layout for a mouse.

## What it does to the app

It is only in the tests. The workaround is a `move` event and `app.settle()` before
the first tap, in `tests/setup.test.tsx`.
