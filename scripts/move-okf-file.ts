// Moves a file of okf/ to another directory, which changes its state (okf/README.md).
//
//   bun scripts/move-okf-file.ts <file> <directory> [value]
//
//   bun scripts/move-okf-file.ts small-pictures-are-blurry closed fixed
//   bun scripts/move-okf-file.ts small-pictures-are-blurry bugs
//
// The path of a file has its state in it, so a move breaks each reference to the file.
// This corrects the links in the markdown files, the links in the moved file itself, and
// each `okf/...` path in the source. It also sets the fields that the new directory
// needs, and makes the indexes again. `value` is the resolution, or the status in upstream/.

import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import { basename, join, posix } from "node:path"

const ROOT = join(import.meta.dirname, "..")

/** The directories a file can move between. A report about another project stays in upstream/. */
const GROUPS = [["bugs", "backlog", "closed"], ["upstream", "upstream/closed"]]
const RESOLUTIONS = ["fixed", "wont-fix", "expected", "duplicate", "obsolete"]
const STATUSES = ["unfiled", "filed", "acknowledged", "fixed-upstream"]

function fail(message: string): never {
  console.error(`okf: ${message}`)
  process.exit(1)
}

function git(...args: string[]) {
  return spawnSync("git", args, { cwd: ROOT, encoding: "utf8" })
}

/** Sets a field of the frontmatter, or removes it when the value is null. */
function setField(text: string, key: string, value: string | null): string {
  let lines = text.split("\n")
  let end = lines.findIndex((line, i) => i > 0 && line.trim() === "---")
  if (lines[0].trim() !== "---" || end < 0) fail("the file has no frontmatter")
  let at = lines.findIndex((line, i) => i > 0 && i < end && line.startsWith(`${key}:`))
  let line = value === null ? [] : [`${key}: ${value}`]
  if (at < 0) lines.splice(end, 0, ...line)
  else lines.splice(at, 1, ...line)
  return lines.join("\n")
}

/** Changes the target of each relative link to a file. `change` gets it as written, without the #anchor. */
function mapLinks(text: string, change: (target: string) => string): string {
  return text.replace(/(\]\()([^)\s#]+)/g, (all, open: string, target: string) => (/^([a-z][a-z0-9+.-]*:|\/)/i.test(target) ? all : open + change(target)))
}

let [file, to, value, ...rest] = process.argv.slice(2)
if (!file || !to || rest.length) fail("use: bun run okf:move <file> <directory> [resolution or status]")
to = to.replace(/^okf\//, "").replace(/\/$/, "")

let name = `${basename(file, ".md")}.md`
let found = GROUPS.flat().filter(dir => existsSync(join(ROOT, "okf", dir, name)))
if (found.length === 0) fail(`there is no ${name} in ${GROUPS.flat().join(", ")}`)
if (found.length > 1) fail(`${name} is in more than one directory: ${found.join(", ")}`)
let from = found[0]
if (from === to) fail(`${name} is already in ${to}/`)
let group = GROUPS.find(dirs => dirs.includes(from))!
if (!group.includes(to)) fail(`a file in ${from}/ can move only to ${group.filter(dir => dir !== from).join("/ or ")}/`)

let closes = to.endsWith("closed")
let values = closes ? RESOLUTIONS : to === "upstream" ? STATUSES : []
if (values.length ? !values.includes(value) : value) fail(values.length ? `give one of these values after ${to}: ${values.join(", ")}` : `${to}/ has no resolution or status`)

let oldPath = `okf/${from}/${name}`
let newPath = `okf/${to}/${name}`

// The moved file: its fields, and its own links, which start from another directory now.
let text = readFileSync(join(ROOT, oldPath), "utf8")
text = setField(text, "closed", closes ? new Date().toLocaleDateString("sv-SE") : null)
text = setField(text, "resolution", closes ? value : null)
text = setField(text, "status", to === "upstream" ? value : null)
text = mapLinks(text, target => {
  let path = posix.join(posix.dirname(oldPath), target)
  return posix.relative(posix.dirname(newPath), path === oldPath ? newPath : path)
}).replaceAll(oldPath, newPath)

mkdirSync(join(ROOT, "okf", to), { recursive: true })
// Git does not move a file that it does not know yet.
if (git("mv", oldPath, newPath).status !== 0) renameSync(join(ROOT, oldPath), join(ROOT, newPath))
writeFileSync(join(ROOT, newPath), text)
console.log(`okf: ${oldPath} -> ${newPath}`)

// The files that refer to it. The indexes are made again below.
let listed = git("ls-files", "-z", "--cached", "--others", "--exclude-standard")
if (listed.status !== 0) fail(`git cannot list the files, so the references are not corrected: ${listed.stderr}`)
for (let path of new Set(listed.stdout.split("\0"))) {
  if (!path || path === newPath || path === "okf/index.md" || path === "okf/index-closed.md" || !existsSync(join(ROOT, path))) continue
  let before = readFileSync(join(ROOT, path))
  if (!before.includes(name)) continue
  let content = before.toString("utf8")
  // Not text: writing it back would damage it.
  if (!Buffer.from(content).equals(before)) continue
  let after = content.replaceAll(oldPath, newPath)
  if (path.endsWith(".md")) {
    let dir = posix.dirname(path)
    after = mapLinks(after, target => (posix.join(dir, target) === oldPath ? posix.relative(dir, newPath) : target))
  }
  if (after === content) continue
  writeFileSync(join(ROOT, path), after)
  console.log(`okf: corrected the references in ${path}`)
}

let index = spawnSync("bun", [join(import.meta.dirname, "build-okf-index.ts")], { stdio: "inherit" })
if (closes) console.log("okf: write at the top of the file what changed, or why nothing changed")
process.exit(index.status ?? 1)
