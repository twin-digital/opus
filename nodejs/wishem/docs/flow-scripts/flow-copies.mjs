// Usage: node flow-copies.mjs [--line | --all]
// Lists the copies of the flow scripts in the state folder: role, state, time, path, and a summary line.
// With no option it prints at most 10 lines: flow-main, the flagged copies, "... N more", and the summary. --all prints each copy.
// --line prints the FLOW SCRIPTS line of the resume block of the lead.
import { existsSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { FLOW_SCRIPTS, checkCopy } from './copy-check.mjs'
import { isMain } from './main-guard.mjs'
import { STATE_DIR, requireStateDir } from './state-dir.mjs'

const MAX_DEPTH = 7
const MAX_LINES = 10
const MARKERS = ['land.mjs', 'after-merge.mjs']
const SKIPPED = new Set(['node_modules', '.git'])

const mtimeOf = (dir) => {
  for (const name of MARKERS) {
    try {
      return statSync(join(dir, name)).mtimeMs
    } catch {
      // try the next file
    }
  }
  return 0
}

const realOrNull = (path) => {
  try {
    return realpathSync(path)
  } catch {
    return null
  }
}

/** Finds each folder at a depth of at most 7 below `stateDir` that holds `land.mjs` or `after-merge.mjs`. */
export const findCopies = (stateDir = STATE_DIR) => {
  const base = realOrNull(stateDir) ?? stateDir
  const found = new Map()
  const walk = (dir, depth) => {
    let entries
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    if (entries.some((e) => e.isFile() && MARKERS.includes(e.name))) found.set(dir, mtimeOf(dir))
    if (depth >= MAX_DEPTH) return
    for (const e of entries) {
      if (e.isDirectory() && !SKIPPED.has(e.name)) walk(join(dir, e.name), depth + 1)
    }
  }
  walk(base, 0)
  const mainPath = realOrNull(join(base, 'flow-main', FLOW_SCRIPTS))
  if (mainPath !== null && !found.has(mainPath)) found.set(mainPath, mtimeOf(mainPath))
  const copies = [...found].map(([path, mtimeMs]) => {
    let role = 'other'
    if (path === mainPath) role = 'flow-main'
    else if (
      path.startsWith(`${base}/`) &&
      path
        .slice(base.length + 1)
        .split('/')[0]
        .startsWith('flow-main-')
    )
      role = 'kept'
    return { path, role, mtimeMs }
  })
  return copies.sort((a, b) =>
    a.path < b.path ? -1
    : a.path > b.path ? 1
    : 0,
  )
}

const stamp = (ms) => `${new Date(ms).toISOString().slice(0, 16)}Z`

/**
 * Gives the lines of the copies and one summary line. With `all`, one line for each copy.
 * Else at most 10 lines: flow-main, the copies that are not current first, "... N more", and the summary.
 */
export const listCopies = (options = {}) => {
  const { stateDir = STATE_DIR, cwd, check = checkCopy, all = false } = options
  const copies = findCopies(stateDir)
  const order = { 'flow-main': 0, kept: 1, other: 2 }
  copies.sort((a, b) => order[a.role] - order[b.role])
  const rows = copies.map((c) => ({ c, result: check(c.path, { cwd }) }))
  const line = ({ c, result }) => `${c.role} ${result.state} ${stamp(c.mtimeMs)} ${c.path}`
  let shown = rows
  let more = 0
  if (!all && rows.length + 1 > MAX_LINES) {
    const budget = MAX_LINES - 2
    const head = rows.filter(({ c }) => c.role === 'flow-main')
    const rest = rows.filter(({ c }) => c.role !== 'flow-main')
    const flagged = rest.filter(({ result }) => result.state !== 'current')
    const current = rest.filter(({ result }) => result.state === 'current')
    shown = [...head, ...flagged, ...current].slice(0, budget)
    more = rows.length - shown.length
  }
  const lines = shown.map(line)
  if (more > 0)
    lines.push(`... ${more} more: node ${join(dirname(fileURLToPath(import.meta.url)), 'flow-copies.mjs')} --all`)
  const main = rows.find(({ c }) => c.role === 'flow-main')
  const others = rows.filter(({ c }) => c.role === 'other')
  const kept = rows.filter(({ c }) => c.role === 'kept').length
  const oldCount = others.filter(({ result }) => result.state === 'old').length
  lines.push(
    `flow-copies: ${copies.length} copies: flow-main ${main === undefined ? 'missing' : main.result.state}; ${kept} kept; ${others.length} other (${oldCount} old)`,
  )
  return lines
}

/** Gives the FLOW SCRIPTS line of the resume block. Throws when there is no flow-main. */
export const flowScriptsLine = (options = {}) => {
  const { stateDir = STATE_DIR, cwd, check = checkCopy } = options
  const copies = findCopies(stateDir)
  const main = copies.find((c) => c.role === 'flow-main')
  if (main === undefined) throw new Error(`no flow-main in ${stateDir}`)
  const result = check(main.path, { cwd })
  let text = 'current'
  if (result.state === 'old') {
    text = `DIFFERS from origin/main: refresh it with node ${stateDir}/flow-main/${FLOW_SCRIPTS}/refresh-flow-main.mjs`
  } else if (result.state === 'unknown') {
    text = `unknown: ${result.error}`
  }
  const others = copies.filter((c) => c.role === 'other').length
  return `FLOW SCRIPTS: run each flow script from ${main.path} only (flow-main ${text}); ${others} other copies in the state folder: node ${main.path}/flow-copies.mjs`
}

if (isMain(import.meta.url)) {
  const args = process.argv.slice(2)
  requireStateDir('flow-copies')
  if (args.length === 0) {
    console.log(listCopies().join('\n'))
  } else if (args.length === 1 && args[0] === '--all') {
    console.log(listCopies({ all: true }).join('\n'))
  } else if (args.length === 1 && args[0] === '--line') {
    try {
      console.log(flowScriptsLine())
    } catch (error) {
      console.error(`flow-copies: ${error.message}`)
      process.exitCode = 1
    }
  } else {
    console.error('usage: node flow-copies.mjs [--line | --all]')
    process.exitCode = 2
  }
}
