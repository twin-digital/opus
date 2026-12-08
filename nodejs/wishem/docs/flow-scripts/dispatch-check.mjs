// Usage: node dispatch-check.mjs --role <role> --model <model> [--owner-rule <YYYY-MM-DD>]
//   [--for-token-use --milestone-slot <n> | --delegation --total <n> | --implementers <n> --total <n>]
//   [--stability | --stability-running <n> --stability-ready <n>] [--issue <item id> --row "<row>"]
// The resource stop (the resource log and the free disk) does not apply to the roles of NO_HEAVY_ROLES.
// Prints `DISPATCH yes` (exit 0) or `DISPATCH no: <reasons>` (exit 1). Only on yes, --issue and --row
// set the board item to progress and add the row, with the role and the model, to the lead sheet.
// The counts are of the agents that run BEFORE the new one. --implementers and --total do not include
// the agents of the milestone slot (#1072); --milestone-slot counts only those agents.
// --for-token-use: the new agent works on #1072; only the slot count (cap 1) and the resources count.
// --delegation: the new agent takes no implementer slot; only the total counts. The reviews and the gate runner of a Fable
// ticket use it.
// --role and --model: the model must be in ROLE_MODELS for the role. --owner-rule gives the date of an owner rule that permits another model.
// The slot split of the owner rule of 2026-12-07 (main-health.mjs): an agent that takes an implementer slot, and a planner,
// give --stability (the work is a fix of the milestone CI Stability), or the two counts: the CI Stability agents that run,
// and the CI Stability issues that are open and can start now. The roles gate-runner, final-review, and finisher are exempt,
// and --near-merge exempts each other agent of a change that is in the final review or later (a fixer of the final fix wave).
// --role fable-slot: one of the 2 Fable slots. It needs --total, --fable-running <n>, and --issue-number <n>, and takes only an issue
// with the label agent:fable. --issue-number is needed for each role that takes an implementer slot, for each work role (planner,
// sublead, implementer, fixer, plan-fix, finisher) in each mode, with --near-merge, and with --issue. The work roles refuse an
// issue with that label. The review, gate, and ruling roles do not read the labels. Labels that GitHub does not give refuse the dispatch.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, statfsSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { setStatus } from './board.mjs'
import { execGh } from './rate-limit.mjs'
import { readMainHealth, slotRule } from './main-health.mjs'
import { STATE_DIR } from './state-dir.mjs'

export const CAPS = { implementers: 6, total: 18, milestoneSlot: 1, fableSlots: 2 }
/** The owner rules that permit a model outside ROLE_MODELS, each for its roles and its models only. */
export const OWNER_MODEL_RULES = [{ date: '2026-12-07', roles: ['diagnosis', 'audit', 'other'], models: ['fable'] }]
// The roles that do the work of an issue. Only a Fable slot does it for an issue with the label agent:fable.
const WORK_ROLES = new Set(['planner', 'sublead', 'implementer', 'fixer', 'plan-fix', 'finisher'])
// The roles whose briefs permit no heavy command.
const NO_HEAVY_ROLES = new Set(['ruling', 'ab-judge', 'scout-runner', 'scout'])
const FABLE_LABEL = 'agent:fable'
const FABLE_ROLE = 'fable-slot'
export const LIMITS = {
  maxLogAgeMs: 3 * 60_000,
  anonPct: 87,
  memoryPsi: 10,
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
  'fable-slot': ['fable'],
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
  const names = ['anon_mb', 'mem_max_mb', 'mem_psi_some60']
  if (!names.every((name) => finiteCell(field(name))) || Number(field('mem_max_mb')) <= 0) return [INVALID]
  const anonPct = Math.round((1000 * Number(field('anon_mb'))) / Number(field('mem_max_mb'))) / 10
  const reasons = []
  if (age > LIMITS.maxLogAgeMs) reasons.push(`log is ${Math.floor(age / 60_000)} min old`)
  if (anonPct >= LIMITS.anonPct) reasons.push(`anon memory ${anonPct} %`)
  if (Number(field('mem_psi_some60')) >= LIMITS.memoryPsi) reasons.push(`memory pressure ${field('mem_psi_some60')}`)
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
  labels: (issue) =>
    JSON.parse(
      execGh(['api', `repos/twin-digital/opus/issues/${issue}`, '--jq', '[.labels[].name]'], {
        env: { ...process.env, GH_ORG: 'twin-digital' },
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      }),
    ),
})

const USAGE = `usage: node dispatch-check.mjs --role <role> --model <model> [--owner-rule <YYYY-MM-DD>] [--for-token-use --milestone-slot <n> | --delegation --total <n> | --implementers <n> --total <n>] [--stability | --near-merge | --stability-running <n> --stability-ready <n>] [--fable-running <n>] [--issue-number <n>] [--issue <item id> --row "<row>"]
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
    if (health.state === 'broken' && ready > 0) return [`${main}: no new planner while CI Stability work is ready`]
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
    '--fable-running',
    '--issue-number',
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
  const rule = OWNER_MODEL_RULES.find((entry) => entry.date === ownerRule)
  if (ownerRule !== undefined && rule === undefined) bad = true
  const fableSlot = role === FABLE_ROLE
  const issueNumber = option('--issue-number')
  const fableRunning = count('--fable-running')
  if (issueNumber !== undefined && !/^\d+$/.test(issueNumber)) bad = true
  if (fableSlot && (fableRunning === undefined || forTokenUse || delegation)) bad = true
  const takesIssue =
    fableSlot ||
    (!forTokenUse && !delegation) ||
    WORK_ROLES.has(role) ||
    argv.includes('--near-merge') ||
    issue !== undefined
  if (takesIssue && issueNumber === undefined) bad = true
  for (const [flag, name, cap, needed] of [
    ['--implementers', 'implementers', CAPS.implementers, !forTokenUse && !delegation && !fableSlot],
    ['--total', 'total', CAPS.total, !forTokenUse],
    ['--milestone-slot', 'milestone slot', CAPS.milestoneSlot, forTokenUse],
  ]) {
    const value = count(flag)
    if ((needed || option(flag) !== undefined) && value === undefined) bad = true
    if (needed && value !== undefined) checks.push([name, value, cap])
  }
  if (fableSlot && fableRunning !== undefined) checks.push(['fable slots', fableRunning, CAPS.fableSlots])
  const nearMerge = NEAR_MERGE.has(role) || argv.includes('--near-merge')
  const takesSlot = !forTokenUse && !delegation && !fableSlot && !nearMerge
  const split = !argv.includes('--stability') && (takesSlot || role === 'planner')
  const running = count('--stability-running')
  const ready = count('--stability-ready')
  if (split && (running === undefined || ready === undefined)) bad = true
  if (bad) return { output: USAGE, code: 2 }
  const family = FAMILIES.find((name) => model.includes(name))
  if (!ROLE_MODELS[role].includes(family)) {
    if (rule === undefined) {
      const permitted = ROLE_MODELS[role].join(', ')
      return {
        output: `DISPATCH no: model ${model} is not permitted for the role ${role} (permitted: ${permitted})`,
        code: 1,
      }
    }
    if (!rule.roles.includes(role) || !rule.models.includes(family)) {
      return {
        output: `DISPATCH no: the owner rule ${rule.date} does not permit the model ${model} for the role ${role} (roles: ${rule.roles.join(', ')}; models: ${rule.models.join(', ')})`,
        code: 1,
      }
    }
  }
  const heavy = !NO_HEAVY_ROLES.has(role)
  const reasons = heavy ? logReasons(deps.readLog(), deps.now()) : []
  for (const [name, value, cap] of checks) {
    if (value >= cap) reasons.push(`${name} ${value} (cap ${cap})`)
  }
  if (heavy && deps.freeBytes() < LIMITS.minFreeBytes) reasons.push('less than 10 GB free in /tmp')
  if (issueNumber !== undefined && (fableSlot || WORK_ROLES.has(role))) {
    try {
      const labelled = deps.labels(issueNumber).includes(FABLE_LABEL)
      if (labelled && !fableSlot) {
        reasons.push(`#${issueNumber} has the label ${FABLE_LABEL}: only a Fable slot (--role ${FABLE_ROLE}) takes it`)
      }
      if (!labelled && fableSlot) {
        reasons.push(`#${issueNumber} has no label ${FABLE_LABEL}: a Fable slot takes only such an issue`)
      }
    } catch {
      reasons.push(`the labels of #${issueNumber} are not readable`)
    }
  }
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
