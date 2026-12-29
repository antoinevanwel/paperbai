# How the chat works

The app draws the full screen of the tablet and sends it as images. The tablet
draws only the ink of the pen, so writing has no delay.

## The screen

The screen is 1404 x 1872 pixels, in portrait. `src/layout.ts` has the geometry.

| Part | Contents |
|---|---|
| Top | The reply. The exit icon is at the right. |
| Right of the reply | Scroll up and scroll down, only if the reply is longer than the page. |
| Bottom left | Undo, redo, clear, new chat, and the context gauge. |
| Bottom | The box to write in, with Send in its corner. |

The pen makes ink only in the box. The pen and a finger can tap the buttons.
The hand that holds the pen does nothing.

## The buttons

| Button | Function |
|---|---|
| Send | Sends an image of the box to Claude. The ink stays. |
| Clear | Removes the ink. |
| Undo, redo | Removes the last stroke, or puts it back. |
| New chat | Starts a new conversation, and clears the screen. |
| Scroll up, scroll down | Moves the reply by one page. One line stays for context. |
| Exit | Disconnects. The UI of the tablet comes back. |

The gauge shows how much of the context window of Claude is in use.

## Updates of the tablet

- The app sends only the part that changed: the reply, the history icons, the
  gauge, or an area in the box.
- `src/push-queue.ts` sends the parts one by one. If two parts went as one
  image, that image could cover the box.
- A part in the box waits until the pen lifts. If not, the image would remove
  the stroke that the tablet draws at that time.
- After each connection, the mirror of remlink sends the full page.

## Claude

`src/claude.ts` starts one `claude -p` process. It holds the conversation. The
process has only the tools WebSearch and WebFetch. It runs in an empty folder
and in safe mode, so your `CLAUDE.md` files and plugins have no effect.
`src/prompt.ts` tells Claude what the page can show.

A reply can contain:

- Text, without markdown.
- Drawings, as SVG. The SVG parser of SolidRT ignores text, so
  `src/reply-format.ts` reads the labels and the page draws them.
- Pictures from the web, as `![caption](address)`. The app loads a maximum of 4
  pictures before it shows the reply.

## Source files

| File | Function |
|---|---|
| `ChatScreen.tsx` | The window, and the flow between the tablet and Claude. |
| `ChatPage.tsx` | The screen of the tablet. |
| `chat-input.ts` | Ink and taps from the pen and the fingers. |
| `ink-history.ts` | The strokes, with undo and redo. |
| `push-queue.ts` | The order of the updates. |
| `capture.tsx` | The image of the box for Claude. |
| `SetupPanel.tsx`, `pairing.ts` | The setup of a new tablet: the key of the app, and the server. |
| `wifi.ts` | The WiFi address of the tablet, and SSH over WiFi. |
| `tablet.ts` | The link, `settings.json`, and the update of the server. |
| `claude.ts`, `prompt.ts` | The Claude process and its instructions. |
| `reply-format.ts`, `reply-layout.ts` | The parts of a reply, and their sizes. |
| `images.ts`, `picture.ts`, `picture-worker.ts` | The pictures from the web. |
