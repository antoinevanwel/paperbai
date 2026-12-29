# paperbai

Talk to Claude in handwriting on a reMarkable 2. Write in the box on the
tablet and tap Send. The answer of Claude comes back on the screen of the
tablet, with drawings and pictures. You can write on the answer, too: mark a part
of it and ask about it. In the full-screen view, there is no box, and you write
on the full page.

The app runs on your computer. It is a [SolidRT](https://solidrt.com) app. It
uses [remlink](https://github.com/antoinevanwel/remlink) to connect to the
tablet. [docs/chat.md](docs/chat.md) tells how the app works.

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

The setup is necessary only one time. It does these steps:

1. It logs in on the tablet with the password. It does not store the password.
2. It makes a key pair, and adds the public key to the tablet. The private key
   stays on your computer. The app logs in with this key from then on.
3. It installs the remlink server in `/home/root/remlink/<version>`.

If a new version of the app needs a new server, the app installs it at the next
connection. The old one stays on the tablet. If the tablet does not know the app,
for example after a reset, click "Set up tablet".

While the app is connected, it replaces the UI of the tablet. Tap the exit icon
at the left end of the action bar to get the UI of the tablet back.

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
| `bun run check` | Builds the app and checks the types. |
| `bun run test` | Runs the tests. Do not use `bun test`. |
| `bun run okf` | Makes the list of bugs and open issues in `okf/index.md`. |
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
