# How the chat works

The app draws the full screen of the tablet and sends it as images. The tablet
draws only the ink of the pen, so writing has no delay.

## The screen

The screen is 1404 x 1872 pixels, in portrait. `src/layout.ts` has the geometry.

| Part | Contents |
|---|---|
| Top | The reply. The exit icon is at the right. |
| Right of the reply | Scroll up and scroll down, only if the reply is longer than the page. |
| Bottom left | Undo, redo, new chat, and the context gauge. |
| Bottom | The box to write in. Clear is in its top right corner, and Send in its bottom right corner. |

The pen makes ink in the box and on the reply. While there is no reply, it makes
ink only in the box. The pen and a finger can tap the buttons.
The hand that holds the pen does nothing.

## Marks on the reply

You can circle, underline or write on the reply, and ask about it. Write the
question in the box, or on the reply itself.

- The marks stay with the text when you scroll.
- The eraser removes the marks, but not the reply. The tablet draws the eraser in
  white, so the text below it comes back when the pen lifts.
- Send removes the marks, because the next reply replaces the reply.

## The buttons

| Button | Function |
|---|---|
| Send | Sends the message to Claude, and removes the ink. |
| Clear | Removes the ink in the box and on the reply. |
| Undo, redo | Removes the last stroke in the box or on the reply, or puts it back. |
| New chat | Starts a new conversation, and clears the screen. |
| Scroll up, scroll down | Moves the reply by one page. One line stays for context. |
| Exit | Disconnects. The UI of the tablet comes back. |

A message has these parts, in this order:

| Part | When |
|---|---|
| An image of the reply with the marks | One for each page that has marks. |
| An image of the box | If there is ink in the box. |

If Claude gives an error, the app keeps the message. Tap Send with an empty box to
send it again. If you write a new message, or tap Clear, the app drops the old one.

The gauge is a ring. It shows how much of the context window of Claude is in use.
It appears with the first reply. The window on the computer shows the number of
tokens after each reply.

## Updates of the tablet

The mirror of remlink sends the images.

- The app asks only for the part that changed: the reply, the history icons, the
  gauge, or the area of the ink that changed.
- The mirror sends parts that are far apart one by one.
- A part where the pen writes waits until the pen lifts. If not, the image would
  remove the stroke that the tablet draws at that time.
- After each connection, the mirror sends the full page.
- If an update fails, the window shows the error. The mirror sends that part
  again with the next update.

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
  pictures before it shows the reply. If a download takes more than 15 seconds,
  the app tries one more time. If the app cannot show a picture, the page shows a
  line with the reason.

## Source files

| File | Function |
|---|---|
| `ChatScreen.tsx` | The window, and the flow between the tablet and Claude. |
| `ChatPage.tsx` | The screen of the tablet. |
| `marks.ts` | The ink on the reply: its position, and the eraser. |
| `layout.ts` | The geometry of the screen, and the pages of a long reply. |
| `SetupPanel.tsx` | The window for the setup of a new tablet. |
| `tablet.ts` | The steps of the setup, the link, and `settings.json`. |
| `pairing.ts` | The files with the key of the app and the key of the tablet. |
| `claude.ts`, `prompt.ts` | The Claude process and its instructions. |
| `reply-format.ts`, `reply-layout.ts` | The parts of a reply, and their sizes. |
| `images.ts`, `picture.ts`, `picture-worker.ts` | The pictures from the web. |
