// Usage: node dispatch-check.mjs --role <role> --model <model> [--owner-rule <YYYY-MM-DD>]
//   [--for-token-use --milestone-slot <n> | --delegation --total <n> | --implementers <n> --total <n>]
//   [--stability | --stability-running <n> --stability-ready <n>] [--issue <item id> --row "<row>"]
// Prints `DISPATCH yes` (exit 0) or `DISPATCH no: <reasons>` (exit 1). Only on yes, --issue and --row
// set the board item to progress and add the row, with the role and the model, to the lead sheet.
// The counts are of the agents that run BEFORE the new one. --implementers and --total do not include
// the agents of the milestone slot (#1072); --milestone-slot counts only those agents.
// --for-token-use: the new agent works on #1072; only the slot count (cap 1) and the resources count.
// --delegation: the new agent takes no implementer slot; only the total counts.
// --role and --model: the model must be in ROLE_MODELS for the role. --owner-rule gives the date of an owner rule that permits another model.
// The slot split of the owner rule of 2026-12-07 (main-health.mjs): an agent that takes an implementer slot, and a planner,
// give --stability (the work is a fix of the milestone CI Stability), or the two counts: the CI Stability agents that run,
// and the CI Stability issues that are open and can start now. The roles gate-runner, final-review, and finisher are exempt.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, statfsSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { setStatus } from './board.mjs'
import { readMainHealth, slotRule } from './main-health.mjs'
import { STATE_DIR } from './state-dir.mjs'

export const CAPS = { implementers: 4, total: 7, milestoneSlot: 1 }
export const LIMITS = {
  maxLogAgeMs: 3 * 60_000,
  anonPct: 80,
  memoryPsi: 10,
  throttledPct: 20,
  minFreeBytes: 10 * 1024 ** 3,
}
/** The models that each role can use. */
export const ROLE_MODELS = {
  planner: ['opus'],
  'plan-review': ['opus'],
  'plan-fix': ['opus', 'sonnet'],
  'final-review': ['opus'],
  'flow-review': ['opus'],
  'ci-fix-review': ['opus'],
  ruling: ['opus'],
  escalation: ['opus'],
  audit: ['opus'],
  sublead: ['sonnet'],
  implementer: ['sonnet'],
  fixer: ['sonnet'],
  'task-review': ['sonnet'],
  're-review': ['sonnet'],
  'test-review': ['sonnet'],
  'gate-runner': ['sonnet'],
  finisher: ['sonnet'],
  'break-test': ['sonnet'],
  diagnosis: ['sonnet'],
  tester: ['sonnet'],
  'scout-runner': ['sonnet'],
  scout: ['haiku', 'sonnet'],
  'ab-judge': ['fable'],
  other: ['sonnet', 'haiku'],
}
const FAMILIES = ['opus', 'sonnet', 'haiku', 'fable']
const NEAR_MERGE = new Set(['gate-runner', 'final-review', 'finisher'])

const INVALID = 'resource log line not valid'
const MAX_FUTURE_MS = 5000
const finiteCell = (cell) => cell !== undefined && cell.trim() !== '' && Number.isFinite(Number(cell))

const logReasons = (csv, now) => {
  const lines = (csv ?? '').split('\n').filter((entry) => entry !== '')
  if (lines.length < 2) return ['resource log has no data']
  const header = lines[0].split(',')
  const cells = lines.at(-1).split(',')
  if (cells.length !== header.length) return [INVALID]
  const field = (name) => (header.includes(name) ? cells[header.indexOf(name)] : undefined)
  const age = now - Date.parse(field('time') ?? '')
  if (!Number.isFinite(age) || age < -MAX_FUTURE_MS) return [INVALID]
  const names = ['anon_mb', 'mem_max_mb', 'mem_psi_some10', 'throttled_pct']
  if (!names.every((name) => finiteCell(field(name))) || Number(field('mem_max_mb')) <= 0) return [INVALID]
  const anonPct = Math.round((1000 * Number(field('anon_mb'))) / Number(field('mem_max_mb'))) / 10
  const reasons = []
  if (age > LIMITS.maxLogAgeMs) reasons.push(`log is ${Math.floor(age / 60_000)} min old`)
  if (anonPct >= LIMITS.anonPct) reasons.push(`anon memory ${anonPct} %`)
  if (Number(field('mem_psi_some10')) >= LIMITS.memoryPsi) reasons.push(`memory pressure ${field('mem_psi_some10')}`)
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
  mainHealth: readMainHealth,
})

const USAGE = `usage: node dispatch-check.mjs --role <role> --model <model> [--owner-rule <YYYY-MM-DD>] [--for-token-use --milestone-slot <n> | --delegation --total <n> | --implementers <n> --total <n>] [--stability | --stability-running <n> --stability-ready <n>] [--issue <item id> --row "<row>"]
roles: ${Object.keys(ROLE_MODELS).join(', ')}`

/** Returns the reasons of the slot split. `split` is `{ planner, implementers, running, ready }`. */
const splitReasons = (deps, { planner, implementers, running, ready }) => {
  let health
  try {
    health = deps.mainHealth()
  } catch {
    return ['the state of main is not readable']
  }
  const { reserved } = slotRule(health.state, CAPS.implementers)
  const open = Math.max(0, Math.min(reserved, running + ready) - running)
  const main = `main is ${health.state} (${health.failed} of the last ${health.total} runs failed)`
  if (planner) {
    return health.state !== 'stable' && open > 0 ?
        [`${main}: no new planner while a reserved slot has no CI Stability work`]
      : []
  }
  if (health.state === 'broken' && ready > 0) return [`${main}: no new feature work while CI Stability work is ready`]
  if (open > 0 && implementers + 1 + open > CAPS.implementers) {
    return [`${main}: ${open} ${open === 1 ? 'slot is' : 'slots are'} reserved for CI Stability work that is ready`]
  }
  return []
}

/** Returns `{ output, code }`. The overrides replace the clock, the log, the disk, the board, the sheet, and the state of main. */
export const dispatch = (argv, overrides = {}) => {
  const deps = { ...defaults(), ...overrides }
  const valueOptions = [
    '--implementers',
    '--total',
    '--milestone-slot',
    '--issue',
    '--row',
    '--role',
    '--model',
    '--owner-rule',
    '--stability-running',
    '--stability-ready',
  ]
  const badValue = valueOptions.some((name) => {
    const index = argv.indexOf(name)
    return index !== -1 && (argv[index + 1] === undefined || argv[index + 1].startsWith('--'))
  })
  if (badValue) return { output: USAGE, code: 2 }
  const option = (name) => {
    const index = argv.indexOf(name)
    return index === -1 ? undefined : argv[index + 1]
  }
  const count = (name) => (/^\d+$/.test(option(name) ?? '') ? Number(option(name)) : undefined)
  const forTokenUse = argv.includes('--for-token-use')
  const delegation = argv.includes('--delegation')
  const issue = option('--issue')
  const row = option('--row')
  const role = option('--role')
  const model = option('--model')
  const ownerRule = option('--owner-rule')
  const checks = []
  let bad = (issue === undefined) !== (row === undefined) || (forTokenUse && delegation)
  if (model === undefined || !Object.hasOwn(ROLE_MODELS, role ?? '')) bad = true
  if (ownerRule !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(ownerRule)) bad = true
  for (const [flag, name, cap, needed] of [
    ['--implementers', 'implementers', CAPS.implementers, !forTokenUse && !delegation],
    ['--total', 'total', CAPS.total, !forTokenUse],
    ['--milestone-slot', 'milestone slot', CAPS.milestoneSlot, forTokenUse],
  ]) {
    const value = count(flag)
    if ((needed || option(flag) !== undefined) && value === undefined) bad = true
    if (needed && value !== undefined) checks.push([name, value, cap])
  }
  const takesSlot = !forTokenUse && !delegation && !NEAR_MERGE.has(role)
  const split = !argv.includes('--stability') && (takesSlot || role === 'planner')
  const running = count('--stability-running')
  const ready = count('--stability-ready')
  if (split && (running === undefined || ready === undefined)) bad = true
  if (bad) return { output: USAGE, code: 2 }
  const family = FAMILIES.find((name) => model.includes(name))
  if (ownerRule === undefined && !ROLE_MODELS[role].includes(family)) {
    const permitted = ROLE_MODELS[role].join(', ')
    return {
      output: `DISPATCH no: model ${model} is not permitted for the role ${role} (permitted: ${permitted})`,
      code: 1,
    }
  }
  const reasons = logReasons(deps.readLog(), deps.now())
  for (const [name, value, cap] of checks) {
    if (value >= cap) reasons.push(`${name} ${value} (cap ${cap})`)
  }
  if (deps.freeBytes() < LIMITS.minFreeBytes) reasons.push('less than 10 GB free in /tmp')
  if (split) {
    reasons.push(
      ...splitReasons(deps, {
        planner: role === 'planner',
        implementers: count('--implementers') ?? 0,
        running,
        ready,
      }),
    )
  }
  if (reasons.length > 0) return { output: `DISPATCH no: ${reasons.join('; ')}`, code: 1 }
  if (issue !== undefined) {
    deps.setBoard(issue, 'progress')
    const note = ` [${role} ${model}${ownerRule === undefined ? '' : `, owner rule ${ownerRule}`}]`
    const end = /\s*\|\s*$/.exec(row)?.index ?? row.length
    try {
      deps.addRow(`${row.slice(0, end)}${note}${row.slice(end)}`)
    } catch (error) {
      const why = (error instanceof Error ? error.message : String(error)).replaceAll(/\s+/g, ' ')
      return { output: `DISPATCH error: board item ${issue} is set to progress, sheet row not added: ${why}`, code: 1 }
    }
  }
  return { output: 'DISPATCH yes', code: 0 }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { output, code } = dispatch(process.argv.slice(2))
  console[code === 2 ? 'error' : 'log'](output)
  process.exit(code)
}
