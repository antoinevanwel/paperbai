---
title: The power button does nothing during a session
description: The server of remlink takes the power key and discards its events, so the user cannot put the tablet to sleep while an app is connected.
project: remlink
versions: 0.11.0
link: https://github.com/antoinevanwel/remlink/commit/3785f41bbf2fe0a39a6b83fd965ff1444441d681
created: 2026-12-30
closed: 2026-12-30
resolution: fixed
---

# The power button does nothing during a session

Fixed in remlink 0.12.0: a press on the button ends the session, and the UI of the
tablet comes back. The next press puts the tablet to sleep. The link does not
connect again by itself.

During a session, a press on the power button of the tablet has no effect. The
tablet does not go to sleep. After the session ends, the button works again.

## Cause

This comes from the source. It was not measured on a tablet.

- `run.sh` freezes xochitl. xochitl is the program that reacts to the button.
- The server takes `/dev/input/event0`, the power key, with `EVIOCGRAB`. An
  `EvdevDevice` without a subclass discards all events (`main.cpp`,
  `REMLINK_GRAB_DEVICES`).
- The protocol has no frame for the button, so the app does not know about the press.

The grab is necessary. Without it, xochitl gets the old presses when it continues.
An empty `REMLINK_GRAB_DEVICES` is thus not a solution.

## What we expect

A press on the button ends the session, and the tablet goes to sleep.

1. The server reads the press of `KEY_POWER`.
2. The server tells the computer the reason, in a new frame. Then it ends the
   session as it does for a BYE.
3. `run.sh` lets xochitl continue, and then puts the tablet to sleep.
4. The link does not connect again by itself. Its status tells the app that the
   user put the tablet to sleep.

Step 4 is necessary. If the server only quits, the link sees a lost connection. It
tries again after some seconds, and can take the screen again before the tablet sleeps.

How to do step 3 is an open question. The sleep must go through xochitl, because
xochitl draws the sleep screen and asks for the passcode. One option is to write a
press of the key to the input device after xochitl continues. Test this on a tablet.

## What it does to the app

The user had to disconnect or quit the app before the tablet could sleep. There was
no workaround in the app, because the app did not get the press.
