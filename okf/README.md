# okf

The bugs and the open issues of this app. Each one is a file. The directory of
the file is its state, so there is no `status` field. To change the state, move
the file with `git mv`. Only an open report in `upstream/` has a `status`.

| Place | Contents |
|---|---|
| `bugs/` | The app does something wrong, and it is not fixed. |
| `backlog/` | An open issue that is not a bug: a change that we want, or a question without an answer. |
| `closed/` | Bugs and issues that are fixed, or that we decided not to change. They stay for their reasons. |
| `upstream/` | Open bugs and missing functions in the projects that this app uses, such as SolidRT and remlink. |
| `upstream/closed/` | Reports about those projects that are fixed, or that the project does not change. |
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

1. Add `closed:` with the date to the frontmatter, and `resolution:` with a value
   from the table.
2. Write at the top of the text what changed. If nothing changed, write the reason.
3. Move the file to `closed/` with `git mv`.
4. Correct the links to the file, also in the comments of the source.
5. Run `bun run okf`.

| Resolution | Meaning |
|---|---|
| `fixed` | The problem is gone. This is also the value for a missing function that was added. |
| `wont-fix` | It is a real problem, but the decision is not to change it. |
| `expected` | It is not a bug. It works as intended. |
| `duplicate` | Another file is about the same problem. Start the text with a link to that file. |
| `obsolete` | It does not apply now, for example because the function is gone. |

## Upstream

A file in `upstream/` is about a bug or a missing function in another project. The text is also the draft of
the report, so write it without the details of this app. Put the effect on this app
in a section at the end.

| Field | Contents |
|---|---|
| `project` | The name of the project. |
| `versions` | The versions that have the bug. |
| `status` | The state in the other project: a value from the next table. Only for an open report. |
| `link` | The address of the report. Leave it out while the status is `unfiled`. |

| Status | Meaning |
|---|---|
| `unfiled` | Not reported yet. |
| `filed` | Reported. |
| `acknowledged` | The project agrees that it is a bug. |
| `fixed-upstream` | Fixed there, but this app does not have that version yet. |

Close a report as you close a bug, with these differences:

- Remove `status`. `closed` and `resolution` replace it.
- Move the file to `upstream/closed/`.
- Use `fixed` only when this app has the fix and the workaround is gone.
- With `wont-fix` and `expected`, the decision is that of the project. The workaround
  stays.

If the bug also gives a problem in this app, that problem has its own file in
`bugs/`, with a link to the file in `upstream/`.

## Rules

- A bug that you fix immediately needs no file, unless the reason is important
  later.
- How to use the app is in `README.md`. If a fix changes that, change `README.md` too.
- Do not put private data in these files: no addresses, no names of computers, no
  text of a conversation.

`bun run test` fails if the index is old, if a file has no frontmatter, or if the
fields of a file do not agree with its directory.
