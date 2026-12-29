# How the chat works

The app draws the full screen of the tablet and sends it as images. The tablet
draws only the ink of the pen, so writing has no delay.

## The screen

The screen is 1404 x 1872 pixels, in portrait. `src/layout.ts` has the geometry.

The action bar has all buttons. Its position is different in the two views:

| View | Above the action bar | Below the action bar |
|---|---|---|
| Standard | The reply. | The chat box. You write your message in it. |
| Full screen | Nothing. The action bar is at the top. | The reply, on the full page. There is no chat box. |

The chat box is the full space below the action bar. It has no lines around it.

The status line is below the action bar. It shows what to do, what Claude does, or
an error. It goes away when the reply comes. The app does not send it to Claude.

The pen and a finger can tap the buttons. The hand that holds the pen does
nothing.

The pen makes ink in these places:

| View | Page | Ink |
|---|---|---|
| Standard | A reply | In the box and on the reply. |
| Standard | No reply | In the box. |
| Full screen | A reply, an error, or an empty page | On the full page. |
| Full screen | Claude thinks | None. The reply replaces the page. |

## The full-screen view

Write the message on the page: on the reply, next to it, or below it. Scroll down
to get a blank page below the reply or below your last ink.

The lines of the reply are the same in the two views, but their position on the
screen is different. The ink moves with them, so it stays on the same words when
you change the view.

If you are at the end of a long reply, the full-screen view moves it down to fill
the page. It does not do this if there is ink in the box, because the ink would
then be on top of the text.

- When you go to the full-screen view, the ink in the box stays at its place on
  the screen. It is then ink on the page.
- When you go back, that ink stays on the page. Scroll down to see it.
- If you change the view while Claude thinks, the ink in the box goes to the next
  reply.

## Ink on the reply

You can circle, underline or write on the reply, and ask about it. Write the
question in the box, or on the reply itself.

- The ink stays with the text when you scroll.
- The eraser removes the ink, but not the reply. The tablet draws the eraser in
  white, so the text below it comes back when the pen lifts.
- Send removes the ink, because the next reply replaces the reply.

## The buttons

The buttons in the action bar, from left to right:

| Button | Function |
|---|---|
| Exit | Disconnects. The UI of the tablet comes back. |
| New chat | Starts a new conversation, and clears the screen. |
| Scroll up, scroll down | Moves the reply by half a page. A picture that does not fit is cut off at the end of the page. Scroll down to see the full picture. The button is gray when there is no more to show. |
| Undo, redo | Removes the last stroke, or puts it back. |
| Clear | Removes the ink in the box. The ink on the reply stays. In the full-screen view, it removes all ink. You cannot undo this. |
| Full screen | Changes the view. |
| Send | Sends the message to Claude, and removes the ink. |

The context gauge is next to New chat.

A message has these parts, in this order:

| Part | When |
|---|---|
| An image of the page with the reply and the ink | One for each page that has ink. |
| An image of the box | If there is ink in the box. |

If Claude gives an error, the app keeps the message. Tap Send without new ink to
send it again. If you write a new message, or tap Clear, the app drops the old one.

The gauge is a ring. It shows how much of the context window of Claude is in use.
It appears with the first reply. The window on the computer shows the number of
tokens after each reply.

## Updates of the tablet

The mirror of remlink sends the images.

- The app asks only for the part that changed: the reply, the status line, the
  history icons, the scroll icons, the gauge, or the area of the ink that
  changed. A change of the view changes the full page.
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
  line with the reason. Wikimedia limits the downloads of original files, so the
  app gets the thumbnail of 1280 pixels instead.
  A shader makes each picture gray and shrinks it to the size on the page.

## The window

The window on the computer has two pages. `src/app.tsx` has the routes.

| Path | Page | When it opens |
|---|---|---|
| `/` | The status of the link, a copy of the screen of the tablet, and the buttons. | It connects to the tablet. If the app does not know a tablet, it goes to `/setup`. |
| `/setup` | The setup of a tablet. | It disconnects from the tablet. |

The layout around the pages holds the link and the conversation. Thus the
conversation stays when the page changes. You cannot leave the setup while it
runs. When it is complete, the app goes to `/`.

## Source files

| File | Function |
|---|---|
| `index.tsx` | The window. |
| `app.tsx` | The routes, and the layout around the pages. |
| `state.ts` | What the pages share: the link, the chat, and the notice. |
| `routes/chat-page.tsx`, `routes/setup-page.tsx` | The two pages. |
| `chat.tsx` | The flow between the tablet and Claude. |
| `components/tablet-page.tsx` | The screen of the tablet. |
| `marks.ts` | The ink: on the reply or in the box, its position, and the eraser. |
| `layout.ts` | The geometry of the screen, and the pages of a long reply. |
| `components/setup-panel.tsx` | The form of the setup. |
| `components/link-bar.tsx` | The status of the link, and Connect. |
| `tablet.ts` | The steps of the setup, the link, and `settings.json`. |
| `pairing.ts` | The files with the key of the app and the key of the tablet. |
| `claude.ts`, `prompt.ts` | The Claude process and its instructions. |
| `reply-format.ts`, `reply-layout.ts` | The parts of a reply, and their sizes. |
| `images.ts`, `picture.ts` | The pictures from the web. |
