---
title: Touch can be dead after a session
description: After a session, the UI of the tablet can ignore all taps, also on the passcode screen, probably because it missed the lift of a finger.
project: remlink
versions: 0.12.0
link: https://github.com/antoinevanwel/remlink/commit/e84e48d70c0d95f7cb44dced2d25841ce04004db
created: 2026-12-30
closed: 2026-12-31
resolution: fixed
---

# Touch can be dead after a session

Fixed in remlink 0.12.1: before the server takes the touchscreen or the pen, it lets go
of all that is down. xochitl gets these events, also while it is frozen. This comes from
the source of remlink. It was not measured on a tablet with this app.

After a session, xochitl can ignore each tap with one finger. On the passcode screen,
the user cannot type the passcode. Sleep does not help. A new session
works, but touch is still dead after it.

## Workaround

1. Put five fingers on the screen, and lift them. Do this two or three times.
2. Type the passcode with one finger.

## What was measured

This was measured on one tablet, with firmware 3.29.2.1.

- The last session ended correctly, and xochitl was thawed. No server was running, and
  only xochitl had the touchscreen open.
- `/dev/input/event2` gave a correct down and up for each tap. xochitl did not react.
- The touch with five fingers repaired it immediately, without a restart of xochitl.

## Cause

This comes from the source and from the workaround. The moment of the fault was not
recorded.

1. A finger or a palm is on the screen when a session starts. xochitl gets its down.
2. `run.sh` freezes xochitl, and the server takes the touchscreen with `EVIOCGRAB`.
3. The finger lifts. Only the server gets this event.
4. xochitl continues, and still has a finger in that slot. Each tap is then a touch
   with two fingers.

A touch with many fingers uses that slot again, and its lift clears the slot.

`EvdevDevice` takes the device in its constructor, and does not look for a finger on the
screen.

## What we expect

Touch always works after a session.

The server can take the touchscreen only when no slot has a finger
(`EVIOCGMTSLOTS`, `ABS_MT_TRACKING_ID`). xochitl then gets each lift, also
while it is frozen, because the kernel keeps the events for it. A check before the
freeze is not sufficient: a finger can come down between the freeze and the grab.

Two points are open:

- A palm can stay on the screen. The wait must have a limit, or the server must repair
  the slots after the session.
- xochitl gets the taps from before the grab when it continues.

The pen can have the same problem. This was not examined.

## What it does to the app

The user cannot unlock the tablet after a session, and thinks that the tablet is
broken. There is no workaround in the app.
