# okf

The bugs, the open issues and the notes of this app. Each one is a file. The directory of
the file is its state, so there is no `status` field. To change the state, move
the file with `bun run okf:move`. Only an open report in `upstream/` has a `status`.

| Place | Contents |
|---|---|
| `bugs/` | The app does something wrong, and it is not fixed. |
| `backlog/` | An open issue that is not a bug: a change that we want, or a question without an answer. |
| `closed/` | Bugs and issues that are fixed, or that we decided not to change. They stay for their reasons. |
| `upstream/` | Open bugs and missing functions in the projects that this app uses, such as SolidRT and remlink. |
| `upstream/closed/` | Reports about those projects that are fixed, or that the project does not change. |
| `notes/` | Facts and decisions that stay true. They have no state. |
| `index.md` | The list of the open files and the notes. A script makes it. Do not edit it. |
| `index-closed.md` | The list of the files in `closed/` and `upstream/closed/`. The same script makes it. |

## Add a bug or an issue

1. Look in `index.md` and `index-closed.md`. If the item is there, add to its file. If it
   is closed and the problem is back, move it to `bugs/` first.
2. Make a file in `bugs/` or `backlog/`. The file name tells the subject, for
   example `small-pictures-are-blurry.md`.
3. Write the frontmatter and the text.
4. Run `bun run okf`.

```yaml
---
title: A short phrase
description: One or two sentences on one line, with a maximum of 200 characters. The index shows them.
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

1. Write at the top of the text what changed. If nothing changed, write the reason.
2. Move the file, with a resolution from the table:

```sh
bun run okf:move small-pictures-are-blurry closed fixed
```

| Resolution | Meaning |
|---|---|
| `fixed` | The problem is gone. This is also the value for a missing function that was added. |
| `wont-fix` | It is a real problem, but the decision is not to change it. |
| `expected` | It is not a bug. It works as intended. |
| `duplicate` | Another file is about the same problem. Start the text with a link to that file. |
| `obsolete` | It does not apply now, for example because the function is gone. |

## Move a file

`bun run okf:move <file> <directory> [value]`

| Argument | Contents |
|---|---|
| `file` | The name of the file. The directory and `.md` are optional. |
| `directory` | `bugs`, `backlog` or `closed`. For a report about another project: `upstream` or `upstream/closed`. |
| `value` | The resolution for `closed` and `upstream/closed`. The status for `upstream`. |

The command also does these steps:

- It sets or removes `closed`, `resolution` and `status`.
- It corrects the links to the file and the links in the file.
- It corrects each path that starts with `okf/`, also in the comments of the source.
- It makes the indexes.

It does not find a file name without its path.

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

- Move the file to `upstream/closed`.
- Use `fixed` only when this app has the fix and the workaround is gone.
- With `wont-fix` and `expected`, the decision is that of the project. The workaround
  stays.

If the bug also gives a problem in this app, that problem has its own file in
`bugs/`, with a link to the file in `upstream/`.

## Notes

A note is a fact that was measured, or a decision, that is important after the work is
done.

- Put it in a comment in the source if one source file is its natural place. Make a
  note only if there is no such file.
- A note must be true without "as of this date". A text that needs a date, such as a
  review or a plan, is not a note.
- Name the note at the place where a person needs it: in `AGENTS.md`, in a comment in the
  source, or in another file of `okf/`. An index is not sufficient.
- If a note is not true now, correct it or delete it.

When you close a bug, look for such facts in its file. Move them to the source or to a
note.

## Reviews

A review has no directory. Correct a finding immediately, or give it a file in `bugs/` or
`backlog/`. If the review is too large to do this in one step, make the review a file in
`backlog/`. Close it when each finding is corrected, has a file, or is rejected with a
reason.

## Rules

- A bug that you fix immediately needs no file, unless the reason is important
  later.
- How to use the app is in `README.md`. If a fix changes that, change `README.md` too.
- Do not put private data in these files: no addresses, no names of computers, no
  text of a conversation.

`bun run test` fails in these conditions:

- An index is old.
- A file has no frontmatter, or its fields do not agree with its directory.
- A description has more than 200 characters.
- A link in a markdown file, or a path that starts with `okf/`, goes to a file that does
  not exist.
- Nothing names a note.
