// Usage: node read-many.mjs <file>[:<from>-<to> | :<line> | :<line>@<fromByte>-<toByte>] ...
// Prints file ranges, at most 40 KB. A relative path starts at the repository root. See docs/flow/scripts.md.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { fit, isError, sliceBytes } from './read-limit.mjs'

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

// Splits `<file>:<from>-<to>`, `<file>:<line>`, and `<file>:<line>@<fromByte>-<toByte>`.
const parseArg = (arg) => {
  let match = /^(.*):(\d+)@(\d+)-(\d+)$/.exec(arg)
  if (match)
    return { name: match[1], from: Number(match[2]), to: Number(match[2]), bytes: [Number(match[3]), Number(match[4])] }
  match = /^(.*):(\d+)-(\d+)$/.exec(arg)
  if (match) return { name: match[1], from: Number(match[2]), to: Number(match[3]) }
  match = /^(.*):(\d+)$/.exec(arg)
  return match ? { name: match[1], from: Number(match[2]), to: Number(match[2]) } : { name: arg }
}

/** Returns `{ output, code }`. */
export const readMany = (argv, { cwd = process.cwd(), allowed = ALLOWED } = {}) => {
  if (argv.length === 0) return { output: USAGE, code: 2 }
  const root = repoRoot(cwd)
  const allowedReal = allowed.map(real)
  const blocks = []
  const notes = []
  for (const arg of argv) {
    const { name, from, to, bytes } = parseArg(arg)
    if (from !== undefined && (from < 1 || to < from || (bytes && bytes[1] <= bytes[0]))) {
      notes.push(`BAD RANGE: ${arg}`)
      continue
    }
    const path = resolve(root, name)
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
    const shown = inside(root, path) ? relative(root, path) : path
    if (lines.length === 0 && from === undefined) {
      notes.push(`EMPTY: ${shown}`)
      continue
    }
    const start = from ?? 1
    if (start > lines.length) {
      notes.push(`NOT FOUND: ${name}:${start}-${to} is past the end (the file has ${lines.length} lines)`)
      continue
    }
    if (bytes) {
      const part = sliceBytes(lines[start - 1], bytes[0], bytes[1])
      if (part.to <= part.from) {
        notes.push(`BAD RANGE: ${arg} (no whole character in the range)`)
        continue
      }
      blocks.push({
        label: `${shown}:${start}@${part.from}-${part.to}`,
        first: start,
        lines: [part.text],
        path: shown,
        offset: part.from,
        fullBytes: part.total,
        rest: () => `${shown}:${start}@${part.from}-${part.to}`,
      })
      continue
    }
    const end = Math.min(to ?? lines.length, lines.length)
    const clamped = to !== undefined && to > lines.length
    blocks.push({
      label: `${shown}:${start}-${end}${clamped ? ` (the file has ${lines.length} lines)` : ''}`,
      first: start,
      lines: lines.slice(start - 1, end),
      path: shown,
      from: start,
      to: end,
    })
  }
  const { text, truncated, overflow } = fit(blocks, notes)
  return {
    output: text,
    code:
      notes.some(isError) || overflow ? 1
      : truncated ? 3
      : 0,
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { output, code } = readMany(process.argv.slice(2))
  console.log(output)
  process.exit(code)
}
