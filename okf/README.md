# okf

The bugs and the open issues of this app. Each one is a file. The directory of
the file is its state, so there is no `status` field. To change the state, move
the file with `git mv`. Only `upstream/` is different.

| Place | Contents |
|---|---|
| `bugs/` | The app does something wrong, and it is not fixed. |
| `backlog/` | An open issue that is not a bug: a change that we want, or a question without an answer. |
| `done/` | Fixed bugs and closed issues. They stay for their reasons. |
| `upstream/` | Bugs and missing functions in the projects that this app uses, such as SolidRT and remlink. |
| `index.md` | The list of all files. A script makes it. Do not edit it. |

## Add a bug or an issue

1. Look in `index.md`. If the item is there, add to its file.
2. Make a file in `bugs/` or `backlog/`. The file name tells the subject, for
   example `small-pictures-are-blurry.md`.
3. Write the frontmatter and the text.
4. Run `bun run okf`.

```yaml
---
title: A short phrase
description: One or two sentences on one line. The index shows them.
created: 2026-12-30
---
```

A bug has these sections:

| Section | Contents |
|---|---|
| What happens | What the user sees, and when. |
| Cause | What is known. Tell which parts are measured, and which parts are a guess. |
| Done when | How to know that the bug is fixed. |

An issue in `backlog/` has the problem, the options, and "Done when".

## Close a bug or an issue

1. Add `completed:` with the date to the frontmatter.
2. Write at the top of the text what changed. If the decision is to change
   nothing, write the reason.
3. Move the file to `done/` with `git mv`.
4. Run `bun run okf`.

## Upstream

A file in `upstream/` is about a bug or a missing function in another project. The text is also the draft of
the report, so write it without the details of this app. Put the effect on this app
in a section at the end.

These files have a `status`, because the state is that of the other project. They
stay in `upstream/`.

| Field | Contents |
|---|---|
| `project` | The name of the project. |
| `versions` | The versions that have the bug. |
| `status` | One of the values in the next table. |
| `link` | The address of the report. Leave it out while the status is `unfiled`. |

| Status | Meaning |
|---|---|
| `unfiled` | Not reported yet. |
| `filed` | Reported. |
| `acknowledged` | The project agrees that it is a bug. |
| `fixed-upstream` | Fixed there, but this app does not have that version yet. |
| `resolved` | This app has the fix. Remove the workaround. |
| `expected` | The project says that it is correct. The workaround stays. |
| `wont-fix` | The project does not fix it. The workaround stays. |

If the bug also gives a problem in this app, that problem has its own file in
`bugs/`, with a link to the file in `upstream/`.

## Rules

- A bug that you fix immediately needs no file, unless the reason is important
  later.
- How to use the app is in `README.md`. If a fix changes that, change `README.md` too.
- Do not put private data in these files: no addresses, no names of computers, no
  text of a conversation.

`bun run test` fails if the index is old, or if a file has no frontmatter.
