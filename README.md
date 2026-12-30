# Paperbai

[![Made with SolidRT](https://solidrt.com/badge/made-with-solidrt.svg)](https://solidrt.com)
[![License: GPL-3.0-or-later](https://img.shields.io/badge/license-GPL--3.0--or--later-blue)](LICENSE)

Talk to Claude in handwriting on a reMarkable 2. Write in the box on the
tablet and tap Send. The answer of Claude comes back on the screen of the
tablet, with drawings and pictures. You can write on the answer, too: mark a part
of it and ask about it. In the full-screen view, there is no box, and you write
on the full page.

The app runs on your computer. It uses
[remlink](https://github.com/antoinevanwel/remlink) to connect to the tablet.

## Requirements

- A reMarkable 2 and its USB cable.
- [Claude Code](https://claude.com/claude-code) on your computer. Start `claude`
  once and log in with your own account. The app uses that login.
- Access to the internet.

## Start the app

1. Start the app. From the source: `bun install`, then `bun run dev`.
2. The app shows the setup. Connect the tablet by USB, type the password of the
   tablet, and click "Set up".
3. Write in the box on the tablet, and tap Send.

![The setup page, with the steps, the field for the password, and the WiFi option](renders/setup-page.png)

The setup is necessary only one time. It does these steps:

1. It logs in on the tablet with the password. It does not store the password.
2. It makes a key pair, and adds the public key to the tablet. The private key
   stays on your computer. The app logs in with this key from then on.
3. It installs the remlink server in `/home/root/remlink/<version>`.

If a new version of the app needs a new server, the app installs it at the next
connection. The old one stays on the tablet. If the tablet does not know the app,
for example after a reset, click "Set up tablet".

While the app is connected, it replaces the UI of the tablet. To get the UI of the
tablet back, tap Exit or press the power button of the tablet. Press the power
button again to put the tablet to sleep. To continue, click the plug in the app.

## Use the app

The action bar on the tablet has all buttons. Tap them with the pen or a finger.
From left to right:

| Button | Function |
|---|---|
| Exit | Disconnects. The UI of the tablet comes back. |
| New chat | Starts a new conversation, and clears the screen. The button is gray before the first message. |
| Undo, redo | Removes the last stroke, or puts it back. |
| Clear | Removes the ink in the box. In the full-screen view, it removes all ink. You cannot undo this. The button is gray when there is nothing to remove. After an error, it also drops the message that failed. |
| Scroll up, scroll down | Moves the reply by half a page. The button is gray when there is no more to show. |
| Full screen | Changes the view. |
| Send | Sends the message to Claude, and removes the ink. |

The ring next to New chat shows how much of the context window of Claude is in
use. It is empty before the first reply.

There are two views:

| View | Where you write |
|---|---|
| Standard | In the box below the action bar, and on the reply above it. |
| Full screen | On the full page: on the reply, next to it, or below it. There is no box. |

- To ask about a part of a reply, circle it, underline it or write on it. The ink
  stays with the text when you scroll or change the view.
- The eraser removes ink. It does not remove the reply.
- When you go to the full-screen view, the ink in the box becomes ink on the page.
  It stays on the page when you go back. Scroll down to see it.
- Claude gets images of only the parts of the reply that have ink, and an image of
  the box if there is ink in it. Each image has the full width of the page.
- A part of the reply has about 100 pixels above and below the ink. Parts that overlap
  become one image. A drawing or a picture is cut off there, but a line of text is not.
- The image of the box has only the height of the ink.
- If Claude gives an error, tap Send without new ink to send the message again.

A reply can have text, drawings, and a maximum of 4 pictures from the web. The
tablet shows them in gray. If a picture does not load, the app asks Claude one time for
another one. This makes the reply slower. If that picture does not load either, a line
gives the reason.

Claude can search the web and read web pages. It has no other tools. It does not
use your `CLAUDE.md` files and plugins.

## The window on the computer

You use the chat on the tablet. The window shows the status, and has no buttons
for the chat.

| Part | What it shows |
|---|---|
| Tablet | The status of the connection. While the tablet is connected, also the version of the remlink server on it. "Set up tablet" appears after an error. |
| Claude | If Claude can answer, or what it does now. After the first reply, also the model and the used part of the context window. |
| Plug | Connects to the tablet. While the app is connected, the plug has a line through it, and a click disconnects. |
| Magnifying glass | Opens the trace: the page with the data that the app sent. |
| Moon or sun | Makes the window dark (moon) or light (sun). The screen of the tablet does not change. |

The app looks for Claude Code and its login when it starts, and after an error.
If there is a problem, correct it, and click "Check again".

### See what the app sends

Click the magnifying glass to see each message to Claude, the newest first. The page
also shows a copy of the screen of the tablet, with what you write.

| Part | What it shows |
|---|---|
| Images | The images of your handwriting, as Claude got them, with their size. |
| Text | The text that the app sent with the images. The app can also send a message of its own, to ask for another picture. |
| Web search, Web page | What Claude searched for, and the pages that it read. |
| Picture | The addresses of the pictures that the app loaded for the reply. |
| Transcription | What Claude read in your handwriting. If the message failed, the page shows the error. |

The page does not show the instructions that the app gives to Claude at the start of
a conversation (`src/prompt.ts`), or the data between the app and the tablet. The
app keeps the trace only in memory. It is gone when you start a new chat, or close
the app.

## Use WiFi

The setup also prepares WiFi, if "Also connect over WiFi" is on:

1. It turns on SSH over WiFi on the tablet, if the software of the tablet has
   that setting.
2. It reads the WiFi address of the tablet, and logs in there as a test.

The tablet and the computer must be on the same network. After the setup, you
can remove the cable. The app tries WiFi first, then USB.

The router can give the tablet a new address. Then do one of these steps:

- Connect the tablet by USB. The app reads the new address.
- Click "Set up tablet", and type the new address. The tablet shows it below the
  password.

If SSH over WiFi is on, each device on the network can try to log in on the
tablet. It needs the password or a key. To turn it off, connect by USB, and run
this command on the tablet:

```sh
rm-ssh-over-wlan off
```

## Scripts

| Command | Function |
|---|---|
| `bun run dev` | Starts the dev server and the app. |
| `bun run dev:preview` | The same, and the page with the status also shows a small copy of the screen of the tablet. |
| `bun run check` | Builds the app and checks the types. |
| `bun run test` | Runs the tests. Do not use `bun test`. |
| `bun run okf` | Makes the lists of the bugs, the open issues and the notes in `okf/`, and checks the files. |
| `bun run okf:move` | Moves a file in `okf/` to another state. Refer to `okf/README.md`. |
| `bun run pack` | Makes a standalone build in `dist/`. |

## License

Copyright (C) 2026 Antoine van Wel

This program is free software. You can redistribute it and/or modify it under
the terms of the GNU General Public License as published by the Free Software
Foundation, either version 3 of the License, or (at your option) any later
version.

This program is distributed in the hope that it will be useful, but WITHOUT ANY
WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A
PARTICULAR PURPOSE. Refer to [LICENSE](LICENSE) for the full text.
