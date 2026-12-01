// Usage: node read-many.mjs <file>[:<from>-<to>] ...
// Prints each file range with a header line and line numbers, in one output of at most 40 KB.
// A cut or unprinted range is listed with the line to continue from (exit 3).
// A missing file, a bad range, or a refused path gives one line and exit 1 at the end.
// A path must be inside the repository root or inside /workspace/.agent/wishem/.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { isAbsolute, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { fit } from './read-limit.mjs'

const USAGE = 'usage: node read-many.mjs <file>[:<from>-<to>] ...'
const ALLOWED = ['/workspace/.agent/wishem']

const inside = (parent, path) => path === parent || path.startsWith(parent.endsWith(sep) ? parent : `${parent}${sep}`)
const real = (path) => (existsSync(path) ? realpathSync(path) : path)

const repoRoot = (cwd) => {
  try {
    return realpathSync(
      execFileSync('git', ['rev-parse', '--show-toplevel'], {
        cwd,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim(),
    )
  } catch {
    return realpathSync(cwd)
  }
}

// Splits `<file>:<from>-<to>`; a name with no range has `from` undefined.
const parseArg = (arg) => {
  const match = /^(.*):(\d+)-(\d+)$/.exec(arg)
  return match ? { name: match[1], from: Number(match[2]), to: Number(match[3]) } : { name: arg }
}

/** Returns `{ output, code }`. */
export const readMany = (argv, { cwd = process.cwd(), allowed = ALLOWED } = {}) => {
  if (argv.length === 0) return { output: USAGE, code: 2 }
  const root = repoRoot(cwd)
  const allowedReal = allowed.map(real)
  const blocks = []
  const notes = []
  for (const arg of argv) {
    const { name, from, to } = parseArg(arg)
    if (from !== undefined && (from < 1 || to < from)) {
      notes.push(`BAD RANGE: ${arg}`)
      continue
    }
    const path = resolve(cwd, name)
    const target = real(path)
    if (![root, ...allowedReal].some((parent) => inside(parent, path) && inside(parent, target))) {
      notes.push(`REFUSED: ${name} is outside the repository root`)
      continue
    }
    if (!existsSync(path)) {
      notes.push(`NOT FOUND: ${name}`)
      continue
    }
    if (!statSync(path).isFile()) {
      notes.push(`NOT A FILE: ${name}`)
      continue
    }
    const lines = readFileSync(path, 'utf8').split('\n')
    if (lines.at(-1) === '') lines.pop()
    const start = from ?? 1
    if (start > lines.length) {
      notes.push(`NOT FOUND: ${name}:${start}-${to} is past the end (the file has ${lines.length} lines)`)
      continue
    }
    const end = Math.min(to ?? lines.length, lines.length)
    const clamped = to !== undefined && to > lines.length
    const shown = isAbsolute(name) && inside(root, path) ? relative(root, path) : name
    blocks.push({
      label: `${shown}:${start}-${end}${clamped ? ` (the file has ${lines.length} lines)` : ''}`,
      first: start,
      lines: lines.slice(start - 1, end),
    })
  }
  const { text, truncated } = fit(blocks, notes)
  return {
    output: text,
    code:
      notes.length > 0 ? 1
      : truncated ? 3
      : 0,
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { output, code } = readMany(process.argv.slice(2))
  console.log(output)
  process.exit(code)
}
