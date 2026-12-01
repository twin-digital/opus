// Usage: node agent-return.mjs <worktree> <dest folder>
// Copies .superpowers/*.txt and .superpowers/*.mjs out of a worktree, so that its removal loses no report.
// A file with different content never gets overwritten: the copy gets the suffix `-<hash>`.
// Prints the copied paths and `git status --short` of the worktree, at most 10 lines.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { extname, join, resolve, sep, basename } from 'node:path'
import { pathToFileURL } from 'node:url'

const MAX_LINES = 10
const COPIED_LINES = 5
const USAGE = 'usage: node agent-return.mjs <worktree> <dest folder>'

const hash = (buffer) => createHash('sha256').update(buffer).digest('hex').slice(0, 8)
const cap = (lines, max) =>
  lines.length <= max ? lines : [...lines.slice(0, max - 1), `... ${lines.length - max + 1} more`]

// Returns the path of the new copy, or undefined when the destination has the same content already.
const copyOne = (source, destFolder) => {
  const content = readFileSync(source)
  const name = basename(source)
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

/** Returns `{ output, code }`. */
export const agentReturn = (argv) => {
  if (argv.length !== 2) return { output: USAGE, code: 2 }
  const worktree = resolve(argv[0])
  const dest = resolve(argv[1])
  const folder = join(worktree, '.superpowers')
  if (!existsSync(worktree)) return { output: `agent-return: ${worktree} does not exist`, code: 1 }
  if (!existsSync(folder)) return { output: `agent-return: no .superpowers folder in ${worktree}`, code: 1 }
  if (dest === worktree || dest.startsWith(`${worktree}${sep}`)) {
    return { output: `agent-return: ${dest} is inside the worktree`, code: 1 }
  }
  mkdirSync(dest, { recursive: true })
  const copied = readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(txt|mjs)$/.test(entry.name))
    .map((entry) => copyOne(join(folder, entry.name), dest))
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
  const statusLines = cap(status.length === 0 ? ['git status: clean'] : status, MAX_LINES - copiedLines.length)
  return { output: [...copiedLines, ...statusLines].join('\n'), code: 0 }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { output, code } = agentReturn(process.argv.slice(2))
  console[code === 0 ? 'log' : 'error'](output)
  process.exit(code)
}
