// Usage: node dispatch-check.mjs --implementers <n> --total <n> [--token-use <n>] [--issue <item id> --row "<row>"]
// Prints `DISPATCH yes` (exit 0) or `DISPATCH no: <reasons>` (exit 1). Only on yes, --issue and --row
// set the board item to progress and add the row to the lead sheet. The counts are of the agents that run now.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, statfsSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { setStatus } from './board.mjs'
import { STATE_DIR } from './state-dir.mjs'

export const CAPS = { implementers: 1, total: 7, tokenUse: 1 }
export const LIMITS = { maxLogAgeMs: 3 * 60_000, memoryPct: 80, throttledPct: 20, minFreeBytes: 10 * 1024 ** 3 }

const logReasons = (csv, now) => {
  const lines = (csv ?? '').split('\n').filter((entry) => entry !== '')
  if (lines.length < 2) return ['resource log has no data']
  const header = lines[0].split(',')
  const cells = lines.at(-1).split(',')
  const field = (name) => cells[header.indexOf(name)]
  const age = now - Date.parse(field('time'))
  if (Number.isNaN(age)) return ['resource log time is not valid']
  const reasons = []
  if (age > LIMITS.maxLogAgeMs) reasons.push(`log is ${Math.floor(age / 60_000)} min old`)
  if (Number(field('mem_pct')) >= LIMITS.memoryPct) reasons.push(`memory ${field('mem_pct')} %`)
  if (Number(field('throttled_pct')) >= LIMITS.throttledPct) reasons.push(`throttling ${field('throttled_pct')} %`)
  return reasons
}

const defaults = () => ({
  now: () => Date.now(),
  readLog: () => {
    const file = join(STATE_DIR, 'resources.csv')
    return existsSync(file) ? readFileSync(file, 'utf8') : undefined
  },
  freeBytes: () => {
    const stat = statfsSync('/tmp')
    return stat.bavail * stat.bsize
  },
  setBoard: setStatus,
  addRow: (row) => {
    const result = spawnSync(process.execPath, [join(import.meta.dirname, 'sheet.mjs'), 'add', row], {
      encoding: 'utf8',
    })
    if (result.status !== 0) throw new Error(result.stderr.trim())
  },
})

const USAGE =
  'usage: node dispatch-check.mjs --implementers <n> --total <n> [--token-use <n>] [--issue <item id> --row "<row>"]'

/** Returns `{ output, code }`. The overrides replace the clock, the log, the disk, the board, and the sheet. */
export const dispatch = (argv, overrides = {}) => {
  const deps = { ...defaults(), ...overrides }
  const option = (name) => {
    const index = argv.indexOf(name)
    return index === -1 ? undefined : argv[index + 1]
  }
  const count = (name) => (/^\d+$/.test(option(name) ?? '') ? Number(option(name)) : undefined)
  const implementers = count('--implementers')
  const total = count('--total')
  const tokenUse = option('--token-use') === undefined ? 0 : count('--token-use')
  const issue = option('--issue')
  const row = option('--row')
  const bad =
    implementers === undefined ||
    total === undefined ||
    tokenUse === undefined ||
    (issue === undefined) !== (row === undefined)
  if (bad) return { output: USAGE, code: 2 }
  const reasons = logReasons(deps.readLog(), deps.now())
  for (const [name, value, cap] of [
    ['implementers', implementers, CAPS.implementers],
    ['total', total, CAPS.total],
    ['token use', tokenUse, CAPS.tokenUse],
  ]) {
    if (value >= cap) reasons.push(`${name} ${value} (cap ${cap})`)
  }
  if (deps.freeBytes() < LIMITS.minFreeBytes) reasons.push('less than 10 GB free in /tmp')
  if (reasons.length > 0) return { output: `DISPATCH no: ${reasons.join('; ')}`, code: 1 }
  if (issue !== undefined) {
    deps.setBoard(issue, 'progress')
    deps.addRow(row)
  }
  return { output: 'DISPATCH yes', code: 0 }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { output, code } = dispatch(process.argv.slice(2))
  console[code === 2 ? 'error' : 'log'](output)
  process.exit(code)
}
