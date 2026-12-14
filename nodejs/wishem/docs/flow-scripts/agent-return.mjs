// Usage: node agent-return.mjs <worktree> <dest folder>
// Copies each file of .superpowers/ and its subfolders out of a worktree, with the relative path,
// so that its removal loses no report. It leaves out files over 1 MB, symbolic links, and the
// folders triage-test-*, ci, quiet, and node_modules. It prints the number of files left out and the number of files copied.
// A file with different content never gets overwritten: the copy gets the suffix `-<hash>`.
// Prints the copied paths and `git status --short` of the worktree, at most 10 lines.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync } from 'node:fs'
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path'
import { isMain } from './main-guard.mjs'

const MAX_LINES = 10
const COPIED_LINES = 5
const USAGE = 'usage: node agent-return.mjs <worktree> <dest folder>'

const hash = (buffer) => createHash('sha256').update(buffer).digest('hex').slice(0, 8)
const cap = (lines, max) =>
  lines.length <= max ? lines : [...lines.slice(0, max - 1), `... ${lines.length - max + 1} more`]

// Resolves symbolic links, also in the part of the path that does not exist yet.
const realOf = (path) => {
  const rest = []
  let current = resolve(path)
  while (!existsSync(current)) {
    rest.unshift(basename(current))
    current = dirname(current)
  }
  return join(realpathSync(current), ...rest)
}

const MAX_BYTES = 1024 * 1024
const SKIPPED_FOLDERS = new Set(['ci', 'quiet', 'node_modules'])
const isSkippedFolder = (name) => SKIPPED_FOLDERS.has(name) || name.startsWith('triage-test-')

// `lost` counts the files left out that are not in a skipped folder. A symbolic link is never followed.
const reportFiles = (folder) => {
  const found = []
  let leftOut = 0
  let lost = 0
  const leave = (skipping) => {
    leftOut += 1
    if (!skipping) lost += 1
  }
  const walk = (dir, skipping) => {
    for (const name of readdirSync(dir).toSorted()) {
      const full = join(dir, name)
      const stat = lstatSync(full)
      if (stat.isSymbolicLink()) leave(skipping)
      else if (stat.isDirectory()) walk(full, skipping || isSkippedFolder(name))
      else if (!stat.isFile() || skipping || stat.size > MAX_BYTES) leave(skipping)
      else found.push(full)
    }
  }
  walk(folder, false)
  return { files: found, leftOut, lost }
}

// Returns the path of the new copy, or undefined when the destination has the same content already.
const copyOne = (source, destFolder) => {
  const content = readFileSync(source)
  const name = basename(source)
  mkdirSync(destFolder, { recursive: true })
  const same = (path) => existsSync(path) && readFileSync(path).equals(content)
  const plain = join(destFolder, name)
  if (!existsSync(plain)) return copy(source, plain)
  if (same(plain)) return undefined
  const extension = extname(name)
  const suffixed = join(destFolder, `${basename(name, extension)}-${hash(content)}${extension}`)
  return same(suffixed) ? undefined : copy(source, suffixed)
}
const copy = (source, target) => {
  copyFileSync(source, target)
  return target
}

/** Returns `{ output, code }`, and `lost` (see `reportFiles`) after a copy. */
export const agentReturn = (argv) => {
  if (argv.length !== 2) return { output: USAGE, code: 2 }
  const worktree = resolve(argv[0])
  const folder = join(worktree, '.superpowers')
  if (!existsSync(worktree)) {
    return {
      output: `agent-return: ${worktree} does not exist; an isolated agent with no tracked change loses its worktree, so recover the text from its transcript`,
      code: 1,
    }
  }
  if (!existsSync(folder)) return { output: `agent-return: no .superpowers folder in ${worktree}`, code: 1 }
  if (lstatSync(folder).isSymbolicLink()) return { output: `agent-return: ${folder} is a symbolic link`, code: 1 }
  const realWorktree = realpathSync(worktree)
  const dest = realOf(argv[1])
  if (dest === realWorktree || dest.startsWith(`${realWorktree}${sep}`)) {
    return { output: `agent-return: ${dest} is inside the worktree`, code: 1 }
  }
  mkdirSync(dest, { recursive: true })
  const { files, leftOut, lost } = reportFiles(folder)
  const copied = files
    .map((file) => copyOne(file, join(dest, dirname(relative(folder, file)))))
    .filter((path) => path !== undefined)
  const copiedLines = cap(
    copied.length === 0 ? ['nothing new to copy'] : copied.map((path) => `copied ${path}`),
    COPIED_LINES,
  )
  let status
  try {
    status = execFileSync('git', ['status', '--short'], { cwd: worktree, encoding: 'utf8' })
      .split('\n')
      .filter((line) => line !== '')
  } catch (error) {
    status = [`git status failed: ${String(error.stderr ?? error.message).split('\n')[0]}`]
  }
  const leftLine = `left out ${leftOut} file(s), copied ${copied.length} file(s)`
  const statusLines = cap(status.length === 0 ? ['git status: clean'] : status, MAX_LINES - copiedLines.length - 1)
  return { output: [...copiedLines, leftLine, ...statusLines].join('\n'), code: 0, lost }
}

if (isMain(import.meta.url)) {
  const { output, code } = agentReturn(process.argv.slice(2))
  console[code === 0 ? 'log' : 'error'](output)
  process.exit(code)
}
