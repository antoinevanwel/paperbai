# Paperbai

[![Made with SolidRT](https://solidrt.com/badge/made-with-solidrt.svg)](https://solidrt.com)
[![License: GPL-3.0-or-later](https://img.shields.io/badge/license-GPL--3.0--or--later-blue)](LICENSE)

Chat with Claude in handwriting on a reMarkable 2. Write on the tablet and tap
Send. Claude's reply appears on the screen, with drawings and pictures. To ask
about part of a reply, mark it with the pen.

![The app window: on the left, the handwriting that Claude got; on the right, the tablet screen, with a circled part of the reply and a question about it](renders/ask-about-reply.png)

The app runs on your computer and connects to the tablet with
[remlink](https://github.com/antoinevanwel/remlink).

## Requirements

- A reMarkable 2 and its USB cable.
- [Claude Code](https://claude.com/claude-code), logged in with your account.
- Internet access.

## Start

1. Run `bun install`, then `bun run dev`.
2. Connect the tablet by USB.
3. Type the tablet's password and click "Set up".

![The setup page, with the steps, the field for the password, and the WiFi option](renders/setup-page.png)

You do the setup one time. It adds an SSH key to the tablet and installs the
remlink server. The app does not store your password.

While connected, Paperbai replaces the tablet's own screens. To get them back,
tap Exit or press the power button. To reconnect, click the plug in the app.

## On the tablet

| Button | Function |
|---|---|
| Exit | Disconnects. |
| New chat | Starts a new conversation. |
| Undo, redo | Removes or restores the last stroke. |
| Clear | Removes the ink in the box, or all ink in full screen. You cannot undo this. |
| Scroll up, down | Moves the reply by half a page. |
| Full screen | Hides the box, so you can write on the full page. |
| Send | Sends your ink to Claude. |

The ring next to New chat shows how full Claude's context is.

- Circle, underline or write on the reply to ask about it. Claude gets only the
  marked parts and the box.
- The eraser removes ink, not the reply.
- To retry after an error, tap Send.

Claude can search the web and read pages. It has no other tools, and does not
use your `CLAUDE.md` files or plugins. A reply has a maximum of 4 pictures,
shown in gray.

## On the computer

The window shows the status of the tablet and of Claude. The plug connects or
disconnects. The moon or sun changes the window's colors.

The magnifying glass shows what the app sent to Claude, and how Claude read your
handwriting. The app keeps this only until you start a new chat or close the app.

## WiFi

Turn on "Also connect over WiFi" during setup. Then you can remove the cable.
The tablet and computer must be on the same network.

If the tablet gets a new address, connect it by USB again.

**Note:** With SSH over WiFi on, any device on the network can try to log in to
the tablet with the password or a key. To turn it off, connect by USB and run
`rm-ssh-over-wlan off` on the tablet.

## Development

| Command | Function |
|---|---|
| `bun run dev` | Starts the app. |
| `bun run dev:preview` | Starts the app with a copy of the tablet screen. |
| `bun run check` | Builds and checks types. |
| `bun run test` | Runs the tests. |
| `bun run pack` | Makes a standalone build. |

## License

Copyright (C) 2026 Antoine van Wel

This program is free software. You can redistribute it and/or modify it under
the terms of the GNU General Public License as published by the Free Software
Foundation, either version 3 of the License, or (at your option) any later
version.

This program is distributed in the hope that it will be useful, but WITHOUT ANY
WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A
PARTICULAR PURPOSE. Refer to [LICENSE](LICENSE) for the full text.
