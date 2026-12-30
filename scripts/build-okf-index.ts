// Makes okf/index.md from the frontmatter of the files in okf/ (okf/README.md).
//
//   bun scripts/build-okf-index.ts           writes the index
//   bun scripts/build-okf-index.ts --check   fails if the index is old
//
// The directory of a file is its state, so a `status` field is an error: the two
// could disagree. Only an open report in upstream/ has one, for the state in the other
// project. A closed file has a `resolution`: why it closed. The index shows only the
// frontmatter, so a file without it is an error too.

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const OKF = join(import.meta.dirname, "..", "okf")
const INDEX = join(OKF, "index.md")
const WIDTH = 80

/** The directories, in the order of the index. */
const SECTIONS = [
  { dir: "bugs", title: "Bugs", about: "The app does something wrong, and it is not fixed." },
  { dir: "backlog", title: "Backlog", about: "Open issues that are not bugs." },
  { dir: "closed", title: "Closed", about: "Bugs and issues that are fixed, or that we decided not to change." },
  { dir: "upstream", title: "Upstream", about: "Open bugs and missing functions in the projects that this app uses. The status is that of the project." },
  { dir: "upstream/closed", title: "Upstream, closed", about: "Reports about those projects that are fixed, or that the project does not change." },
]

/** The fields that a directory needs besides title, description and created. */
const EXTRA: Record<string, string[]> = {
  closed: ["closed", "resolution"],
  upstream: ["project", "versions", "status"],
  "upstream/closed": ["project", "versions", "closed", "resolution"],
}
const STATUSES = ["unfiled", "filed", "acknowledged", "fixed-upstream"]
const RESOLUTIONS = ["fixed", "wont-fix", "expected", "duplicate", "obsolete"]

type Note = { dir: string; path: string; fields: Record<string, string> }

/** The `key: value` lines between the two `---` lines at the top. */
function frontmatter(text: string): Record<string, string> {
  let lines = text.split(/\r?\n/)
  let end = lines.indexOf("---", 1)
  if (lines[0] !== "---" || end < 0) return {}
  let pairs = lines.slice(1, end).flatMap(line => {
    let m = /^(\w+):\s*(.*)$/.exec(line)
    return m ? [[m[1], m[2].trim()]] : []
  })
  return Object.fromEntries(pairs)
}

function notesIn(dir: string): Note[] {
  if (!existsSync(join(OKF, dir))) return []
  let files = readdirSync(join(OKF, dir)).filter(name => name.endsWith(".md"))
  return files.sort().map(name => ({ dir, path: `${dir}/${name}`, fields: frontmatter(readFileSync(join(OKF, dir, name), "utf8")) }))
}

function problemsOf({ dir, path, fields }: Note): string[] {
  let required = ["title", "description", "created", ...(EXTRA[dir] ?? [])]
  let problems = required.filter(key => !fields[key]).map(key => `${path}: no "${key}" in the frontmatter`)
  if (EXTRA[dir]?.includes("resolution")) {
    if (fields.resolution && !RESOLUTIONS.includes(fields.resolution)) problems.push(`${path}: "resolution" must be one of ${RESOLUTIONS.join(", ")}`)
  } else {
    for (let key of ["closed", "resolution"]) if (key in fields) problems.push(`${path}: "${key}" is only for files in closed/ and upstream/closed/`)
  }
  if (dir === "upstream") {
    if (fields.status && !STATUSES.includes(fields.status)) problems.push(`${path}: "status" must be one of ${STATUSES.join(", ")}`)
    if (fields.status && fields.status !== "unfiled" && !fields.link) problems.push(`${path}: no "link" to the report`)
  } else if ("status" in fields) problems.push(`${path}: remove "status": only an open report in upstream/ has one`)
  return problems
}

/** Breaks a text into lines with an indent. */
function wrap(text: string, indent: string): string[] {
  let lines: string[] = []
  for (let word of text.split(/\s+/)) {
    let last = lines.at(-1)
    if (last !== undefined && last.length + 1 + word.length <= WIDTH) lines[lines.length - 1] = `${last} ${word}`
    else lines.push(indent + word)
  }
  return lines
}

let sections = SECTIONS.map(section => ({ ...section, notes: notesIn(section.dir) }))
let content = [
  "# Index",
  "",
  "`scripts/build-okf-index.ts` makes this file. Do not edit it. The rules are in",
  "[README.md](README.md).",
  ...sections.flatMap(({ title, about, notes }) => [
    "",
    `## ${title}`,
    "",
    about,
    "",
    ...(notes.length ? notes.flatMap(({ path, fields }) => [`- **[${fields.title}](${path})** (${[fields.status ?? fields.resolution, fields.closed ?? fields.created].filter(Boolean).join(", ")})`, ...wrap(fields.description ?? "", "  ")]) : ["Nothing."]),
  ]),
  "",
].join("\n")

let check = process.argv.includes("--check")
let problems = sections.flatMap(section => section.notes.flatMap(problemsOf))
if (check && (!existsSync(INDEX) || readFileSync(INDEX, "utf8") !== content)) problems.push("index.md is old: run `bun run okf`")
if (!check) writeFileSync(INDEX, content)

for (let problem of problems) console.error(`okf: ${problem}`)
if (problems.length) process.exit(1)
console.log(`okf: ${sections.map(({ dir, notes }) => `${notes.length} ${dir}`).join(", ")}`)
