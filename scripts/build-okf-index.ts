// Makes the two indexes of okf/ from the frontmatter of its files (okf/README.md):
// index.md has what is open and the notes, and index-closed.md has what is closed. The
// closed part grows without a limit, and is seldom read.
//
//   bun scripts/build-okf-index.ts           writes the indexes
//   bun scripts/build-okf-index.ts --check   fails if an index is old
//
// Both also fail on a problem in a file: a field that is wrong, a description that is too
// long for a list, a reference to a file that does not exist, or a note that nothing names.
//
// The directory of a file is its state, so a `status` field is an error: the two
// could disagree. Only an open report in upstream/ has one, for the state in the other
// project. A closed file has a `resolution`: why it closed. The index shows only the
// frontmatter, so a file without it is an error too.

import { spawnSync } from "node:child_process"
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join, posix } from "node:path"

const ROOT = join(import.meta.dirname, "..")
const OKF = join(ROOT, "okf")
const WIDTH = 80
const DESCRIPTION_MAX = 200

/** The directories, in the order of the indexes. */
const SECTIONS = [
  { dir: "notes", title: "Notes", about: "Facts and decisions. Read a note before you work on its subject." },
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
  let length = fields.description?.length ?? 0
  if (length > DESCRIPTION_MAX) problems.push(`${path}: the description has ${length} characters, and the maximum is ${DESCRIPTION_MAX}`)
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

type Reference = { from: string; to: string }

/** Each reference to a file: the relative links in the markdown files, and the `okf/...` paths in all files. Paths from the root of the project. */
function references(): Reference[] {
  let listed = spawnSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: ROOT, encoding: "utf8" })
  if (listed.status !== 0) throw new Error(`git cannot list the files: ${listed.stderr}`)
  return [...new Set(listed.stdout.split("\0"))].flatMap(from => {
    if (!from || INDEXES.some(({ file }) => from === `okf/${file}`) || !existsSync(join(ROOT, from))) return []
    let text = readFileSync(join(ROOT, from), "utf8")
    let found = [...text.matchAll(/(?<![\w./-])okf\/[\w./-]+\.md\b/g)].map(m => m[0])
    if (from.endsWith(".md")) {
      // A link in code is an example.
      let prose = text.replace(/^```.*?^```/gms, "").replace(/`[^`\n]*`/g, "")
      for (let [, target] of prose.matchAll(/\]\(([^)\s#]+)/g)) {
        if (!/^([a-z][a-z0-9+.-]*:|\/)/i.test(target)) found.push(posix.join(posix.dirname(from), decodeURI(target)))
      }
    }
    return [...new Set(found)].map(to => ({ from, to }))
  })
}

const INDEXES = [
  { file: "index.md", title: "Index", closed: false, other: "What is closed is in [index-closed.md](index-closed.md)." },
  { file: "index-closed.md", title: "Index of the closed files", closed: true, other: "What is open is in [index.md](index.md)." },
]

let sections = SECTIONS.map(section => ({ ...section, notes: notesIn(section.dir) }))
let contentOf = ({ title, closed, other }: (typeof INDEXES)[number]) => [
  `# ${title}`,
  "",
  "`scripts/build-okf-index.ts` makes this file. Do not edit it. The rules are in",
  `[README.md](README.md). ${other}`,
  ...sections.filter(({ dir }) => dir.endsWith("closed") === closed).flatMap(({ title, about, notes }) => [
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
for (let index of INDEXES) {
  let path = join(OKF, index.file)
  let content = contentOf(index)
  if (!check) writeFileSync(path, content)
  else if (!existsSync(path) || readFileSync(path, "utf8") !== content) problems.push(`${index.file} is old: run \`bun run okf\``)
}

let refs = references()
for (let { from, to } of refs) if (!existsSync(join(ROOT, to))) problems.push(`${from}: there is no ${to}`)
for (let { path } of sections.find(({ dir }) => dir === "notes")!.notes) {
  if (!refs.some(({ from, to }) => to === `okf/${path}` && from !== to)) problems.push(`${path}: nothing names this note: name it in AGENTS.md, in the source or in another file of okf/`)
}

for (let problem of problems) console.error(`okf: ${problem}`)
if (problems.length) process.exit(1)
console.log(`okf: ${sections.map(({ dir, notes }) => `${notes.length} ${dir}`).join(", ")}`)
