// Usage: node dispatch-check.mjs [--agent <agent>] --role <role> --model <model> [--owner-rule <YYYY-MM-DD>]
//   [--for-token-use --milestone-slot <n> | --delegation --total <n> | --implementers <n> --total <n>]
//   [--stability | --stability-running <n> --stability-ready <n>] [--change-line] [--repo <path>] [--issue <issue> --row "<row>"]
// The resource stop (the resource log and the free disk) does not apply to the roles of NO_HEAVY_ROLES.
// Prints `DISPATCH yes` (exit 0) or `DISPATCH no: <reasons>` (exit 1), then `[script <commit>, limits <path>]` on the same line.
// A `limits.json` path outside the control folder refuses the dispatch. Only on yes, --issue and --row
// add the row, with the role and the model, to the lead sheet. A dispatch makes no board write (`board-sync.mjs` does).
// The counts are of the agents that run BEFORE the new one. --implementers and --total do not include
// the agents of the milestone slot (#1072); --milestone-slot counts only those agents.
// --for-token-use: the new agent works on #1072; only the slot count (cap 1) and the resources count.
// --delegation: the new agent takes no implementer slot; only the total counts. The reviews and the gate runner of a Fable
// ticket use it.
// --agent gives the name of the agent of the dispatch (subagent_type). role.mjs gives the role from the agent and --role, as for the hook:
// --role is then optional, and an agent and a role that are not permitted together refuse the dispatch.
// --role and --model: the model must be in ROLE_MODELS for the role. --owner-rule gives the date of an owner rule that permits another model.
// The slot split of the owner rule of 2026-12-07 (main-health.mjs): an agent that takes an implementer slot, and a planner,
// give --stability (the work is a fix of the milestone CI Stability), or the two counts: the CI Stability agents that run,
// and the CI Stability issues that are open and can start now. The roles gate-runner, final-review, and finisher are exempt,
// and --near-merge exempts each other agent of a change that is in the final review or later (a fixer of the final fix wave).
// --role fable-slot: one of the 2 Fable slots. It needs --total, --fable-running <n>, and --issue-number <n>, and takes only an issue
// with the label agent:fable. --issue-number is needed for each role that takes an implementer slot, for each work role (planner,
// sublead, implementer, fixer, plan-fix, finisher) in each mode, with --near-merge, and with --issue. The work roles refuse an
// issue with that label. A work role with a model that is not opus refuses an issue with the label plan:milestone.
// The review, gate, and ruling roles do not read the labels.
// With --issue-number, the check reads the ref origin/main of the repository of --repo (default: the working directory), and does not
// fetch. It prints the newest 5 commits that name #<n>, and the count of the others. A sublead, an implementer, and a fixer are refused when origin/main has `openspec/changes/<n>-*` and there is no
// --change-line (the brief has a line `Change:`). A read that fails adds `(origin/main not readable)` and refuses nothing.
// Each answer of GitHub (the labels of an issue, the state of main) is saved in `control/last-known/` of the state folder.
// Each saved value has the time of the save. When GitHub gives no answer, the check uses the saved value and ends the line with
// `(saved labels of #<n>, <age> old)` or `(saved state of main, <age> old)`. A saved value has no age limit.
// A saved value with no valid time or shape counts as not saved. A work role is refused when no labels are saved for the issue,
// and a split role is refused when no state of main is saved.
// The caps and the resource stops are the values of `control/limits.json` of the state folder (limits.mjs). The values of
// DEFAULT_LIMITS apply to each value that the file does not give. A file with a value that is not valid refuses the dispatch. The line then tells the lead agent to send a `request` mail to the concierge.
import { spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, statfsSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { capacity, currentSession, liveClaims, openClaims } from './capacity.mjs'
import { isMain } from './main-guard.mjs'
import { execGh } from './rate-limit.mjs'
import { DEFAULT_LIMITS, limitsFile, loadLimits } from './limits.mjs'
import { readMainHealth, slotRule } from './main-health.mjs'
import { dispatchRole, modelFault, OWNER_MODEL_RULES, roleFault, ROLE_MODELS, slotKind } from './role.mjs'
import { STATE_DIR } from './state-dir.mjs'
import { clearHandOff, writeHandOff } from './work-events.mjs'
import { logFacts } from './claim-check.mjs'
import { logReasons } from './resource-verdict.mjs'

export { OWNER_MODEL_RULES, ROLE_MODELS }

/** The caps of the code: the defaults of `limits.json`. */
export const CAPS = DEFAULT_LIMITS.caps
// The roles that do the work of an issue. Only a Fable slot does it for an issue with the label agent:fable.
const WORK_ROLES = new Set(['planner', 'sublead', 'implementer', 'fixer', 'plan-fix', 'finisher'])
// The roles whose briefs permit no heavy command.
const NO_HEAVY_ROLES = new Set(['ruling', 'ab-judge', 'scout-runner', 'scout'])
// The roles that write the code of a change.
const IMPLEMENTING_ROLES = new Set(['sublead', 'implementer', 'fixer'])
const GIT_TIMEOUT_MS = 2000
const MAX_COMMITS = 5
const FABLE_LABEL = 'agent:fable'
const FABLE_ROLE = 'fable-slot'
const PLAN_LABEL = 'plan:milestone'
const NEAR_MERGE = new Set(['gate-runner', 'final-review', 'finisher'])

/** Returns a store of the last known answers of GitHub: one JSON file for each key in `dir`. A file that is missing or not valid gives `undefined`. */
export const fileStore = (dir) => ({
  load: (key) => {
    try {
      return JSON.parse(readFileSync(join(dir, `${key}.json`), 'utf8'))
    } catch {
      return undefined
    }
  },
  store: (key, value) => {
    mkdirSync(dir, { recursive: true })
    const temp = join(dir, `${key}.${process.pid}.tmp`)
    writeFileSync(temp, JSON.stringify(value))
    renameSync(temp, join(dir, `${key}.json`))
  },
})

// The time limit of the label read. It is less than the time limit of the dispatch hook (10 s).
const LABELS_TIMEOUT_MS = 5000

/** Returns the commit of this copy of the script: `commit.txt` of refresh-flow-main.mjs, else the checkout, else `unknown`. */
const readScriptCommit = () => {
  try {
    return readFileSync(join(import.meta.dirname, 'commit.txt'), 'utf8').trim()
  } catch {
    const result = spawnSync('git', ['-C', import.meta.dirname, 'rev-parse', '--short=9', 'HEAD'], {
      encoding: 'utf8',
      timeout: GIT_TIMEOUT_MS,
      killSignal: 'SIGKILL',
    })
    return result.status === 0 ? result.stdout.trim() : 'unknown'
  }
}

/** Returns `{ plans, commits }` of origin/main of the repository at `repo` for an issue: the change folders, and one line for each commit that names `#<issue>`. */
const readIssueOnMain = (issue, repo) => {
  const git = (...args) => {
    const result = spawnSync('git', ['-C', repo, ...args], {
      encoding: 'utf8',
      timeout: GIT_TIMEOUT_MS,
      killSignal: 'SIGKILL',
    })
    if (result.status !== 0) throw new Error(`git ${args[0]} failed`)
    return result.stdout.split('\n').filter((line) => line !== '')
  }
  const folders = git('ls-tree', '--full-tree', '-d', '--name-only', 'origin/main', 'openspec/changes/')
  return {
    plans: folders.filter((folder) => folder.startsWith(`openspec/changes/${issue}-`)),
    commits: git('log', '--extended-regexp', `--grep=#${issue}([^0-9]|$)`, '--format=%h %s', 'origin/main'),
  }
}

const defaults = () => ({
  issueOnMain: readIssueOnMain,
  now: () => Date.now(),
  readLog: () => {
    const file = join(STATE_DIR, 'resources.csv')
    return existsSync(file) ? readFileSync(file, 'utf8') : undefined
  },
  freeBytes: () => {
    const stat = statfsSync('/tmp')
    return stat.bavail * stat.bsize
  },
  addRow: (row) => {
    const result = spawnSync(process.execPath, [join(import.meta.dirname, 'sheet.mjs'), 'add', row], {
      encoding: 'utf8',
    })
    if (result.status !== 0) throw new Error(result.stderr.trim())
  },
  handOff: (fields) => writeHandOff(STATE_DIR, fields),
  clearHandOff: (fields) => clearHandOff(STATE_DIR, fields),
  mainHealth: readMainHealth,
  limits: loadLimits,
  limitsPath: limitsFile,
  scriptCommit: readScriptCommit,
  claims: () => openClaims(),
  shadowLog: false,
  facts: logFacts,
  currentSession: () => currentSession(),
  mismatchLog: (text) => {
    mkdirSync(join(STATE_DIR, 'control'), { recursive: true })
    appendFileSync(join(STATE_DIR, 'control', 'count-mismatch.log'), text)
  },
  loadSaved: (key) => fileStore(join(STATE_DIR, 'control', 'last-known')).load(key),
  storeSaved: (key, value) => fileStore(join(STATE_DIR, 'control', 'last-known')).store(key, value),
  labels: (issue) =>
    JSON.parse(
      execGh(
        [
          'api',
          `repos/twin-digital/opus/issues/${issue}`,
          '--jq',
          '{labels: [.labels[].name], milestone: .milestone.number}',
        ],
        {
          env: { ...process.env, GH_ORG: 'twin-digital' },
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'pipe'],
          timeout: LABELS_TIMEOUT_MS,
          killSignal: 'SIGKILL',
        },
      ),
    ),
})

const USAGE = `usage: node dispatch-check.mjs [--agent <agent>] --role <role> --model <model> [--owner-rule <YYYY-MM-DD>] [--for-token-use --milestone-slot <n> | --delegation --total <n> | --implementers <n> --total <n>] [--stability | --near-merge | --stability-running <n> --stability-ready <n>] [--fable-running <n>] [--change-line] [--repo <path>] [--issue-number <n>] [--issue <issue> --row "<row>"]
roles: ${Object.keys(ROLE_MODELS).join(', ')}`

const validLabels = (value) =>
  Array.isArray(value) || (value !== null && typeof value === 'object' && Array.isArray(value.labels))
const validMain = (value) => value !== null && typeof value === 'object' && typeof value.state === 'string'

// A fault of the save does not change the answer. A saved value is `{ savedAt, value }`.
const save = (deps, key, value) => {
  try {
    deps.storeSaved(key, { savedAt: new Date(deps.now()).toISOString(), value })
  } catch {}
}
/** Returns `{ value, age }` of a saved value that has a valid time and a valid shape, or `undefined`. */
const lastKnown = (deps, key, valid) => {
  try {
    const entry = deps.loadSaved(key)
    const at = typeof entry?.savedAt === 'string' ? Date.parse(entry.savedAt) : Number.NaN
    if (!Number.isFinite(at) || !valid(entry.value)) return undefined
    return { value: entry.value, age: Math.max(0, deps.now() - at) }
  } catch {
    return undefined
  }
}
const ageText = (ms) => {
  const minutes = Math.floor(ms / 60_000)
  return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h${minutes % 60}m`
}

/** Returns the reasons of the slot split. `split` is `{ planner, implementers, running, ready, cap }`. */
const splitReasons = (deps, marks, { planner, implementers, running, ready, cap }) => {
  let health
  try {
    health = deps.mainHealth()
    if (!validMain(health)) throw new Error('state of main not valid')
    save(deps, 'main', health)
  } catch {
    const known = lastKnown(deps, 'main', validMain)
    if (known === undefined) return ['the state of main is not readable and none is saved']
    health = known.value
    marks.push(`(saved state of main, ${ageText(known.age)} old)`)
  }
  const { reserved } = slotRule(health.state, cap)
  const open = Math.max(0, Math.min(reserved, running + ready) - running)
  const main = `main is ${health.state} (${health.failed} of the last ${health.total} runs failed)`
  if (planner) {
    if (health.state === 'broken' && ready > 0) return [`${main}: no new planner while CI Stability work is ready`]
    return health.state !== 'stable' && open > 0 ?
        [`${main}: no new planner while a reserved slot has no CI Stability work`]
      : []
  }
  if (health.state === 'broken' && ready > 0) return [`${main}: no new feature work while CI Stability work is ready`]
  if (open > 0 && implementers + 1 + open > cap) {
    return [`${main}: ${open} ${open === 1 ? 'slot is' : 'slots are'} reserved for CI Stability work that is ready`]
  }
  return []
}

/**
 * The shadow step: counts from the slot record, and compares them with the counts of the lead.
 * With `deps.shadowLog` on and a difference, it adds one line to `control/count-mismatch.log`. It never changes the answer: a fault is ignored.
 * `lead` has the counts that the lead gave, by name.
 */
const shadow = (deps, limits, lead) => {
  try {
    if (!deps.shadowLog || Object.keys(lead).length === 0) return
    const now = deps.now()
    const held = capacity(limits, liveClaims(deps.claims(), { now, facts: deps.facts, current: deps.currentSession() }))
    const names = {
      implementers: held.implementation,
      total: held.total,
      milestoneSlot: held.milestone,
      fableRunning: held.fable,
    }
    const record = Object.fromEntries(Object.keys(lead).map((name) => [name, names[name].held]))
    if (Object.keys(lead).every((name) => lead[name] === record[name])) return
    const claims = held.total.claims
      .concat(held.milestone.claims)
      .map(({ id, issue, role, slot, since }) => ({ id, issue, role, slot, since }))
    const fields = [new Date(now).toISOString(), `lead=${JSON.stringify(lead)}`, `record=${JSON.stringify(record)}`]
    deps.mismatchLog(`${fields.join('\t')}\tclaims=${JSON.stringify(claims)}\n`)
  } catch {}
}

const COUNT_OPTIONS = ['--milestone-slot', '--implementers', '--total', '--issue-number']
const TEXT_OPTIONS = ['--agent', '--role', '--model', '--owner-rule', '--issue', '--row', '--repo']
// The order of the texts: the order of the options of USAGE.
const FAULT_ORDER = [
  '--agent',
  '--role',
  '--model',
  '--owner-rule',
  'mode',
  '--milestone-slot',
  '--implementers',
  '--total',
  '--stability-running',
  '--stability-ready',
  '--fable-running',
  '--issue-number',
  '--issue',
  '--row',
  '--repo',
]

/**
 * Returns one text for each fault of the options in `argv`, in the order of the options of USAGE, or `[]` when they are valid.
 * It has no side effect and reads no file.
 */
export const argvFaults = (argv) => {
  const found = new Map()
  const add = (key, text) => {
    if (!found.has(key)) found.set(key, text)
  }
  const present = (name) => argv.includes(name)
  const option = (name) => {
    const value = argv[argv.indexOf(name) + 1]
    return present(name) && value !== undefined && !value.startsWith('--') ? value : undefined
  }
  for (const name of TEXT_OPTIONS) if (present(name) && option(name) === undefined) add(name, `${name} needs a value`)
  for (const name of COUNT_OPTIONS) {
    if (present(name) && !/^\d+$/.test(option(name) ?? '')) add(name, `${name} needs a number`)
  }
  // A count that the line needs: it is present and a number.
  const countNeeded = (name) => {
    if (!present(name)) add(name, `${name} is missing`)
    else if (!/^\d+$/.test(option(name) ?? '')) add(name, `${name} needs a number`)
  }
  const forTokenUse = present('--for-token-use')
  const delegation = present('--delegation')
  const agent = option('--agent')
  const named = option('--role')
  const brief = named === undefined ? '' : `Role: ${named}`
  const role = agent === undefined ? named : dispatchRole({ agent, brief })
  if (present('--issue') !== present('--row')) {
    add(present('--issue') ? '--row' : '--issue', '--issue and --row go together')
  }
  if (forTokenUse && delegation) add('mode', '--for-token-use and --delegation cannot go together')
  if (!present('--model')) add('--model', '--model is missing')
  if (role === undefined) {
    if (!present('--role')) add('--role', '--role is missing')
  } else if (!Object.hasOwn(ROLE_MODELS, role)) add('--role', '--role names no role')
  const ownerRule = option('--owner-rule')
  if (ownerRule !== undefined && !OWNER_MODEL_RULES.some((entry) => entry.date === ownerRule)) {
    add('--owner-rule', '--owner-rule names no owner rule')
  }
  const kind = slotKind({ role, forTokenUse, delegation })
  if (role === FABLE_ROLE) {
    if (forTokenUse || delegation) add('--role', `--role ${FABLE_ROLE} cannot go with --for-token-use or --delegation`)
    countNeeded('--fable-running')
  }
  const takesIssue =
    kind === 'fable' ||
    kind === 'implementation' ||
    WORK_ROLES.has(role) ||
    present('--near-merge') ||
    present('--issue')
  if (takesIssue && !present('--issue-number')) add('--issue-number', '--issue-number is missing')
  for (const [name, needed] of [
    ['--implementers', kind === 'implementation'],
    ['--total', kind !== 'milestone'],
    ['--milestone-slot', kind === 'milestone'],
  ]) {
    if (needed && !present(name)) add(name, `${name} is missing`)
  }
  const nearMerge = NEAR_MERGE.has(role) || present('--near-merge')
  const takesSlot = kind === 'implementation' && !nearMerge
  if (!present('--stability') && (takesSlot || role === 'planner')) {
    for (const name of ['--stability-running', '--stability-ready']) countNeeded(name)
  }
  return FAULT_ORDER.filter((key) => found.has(key)).map((key) => found.get(key))
}

/**
 * Returns `{ output, code }`. The overrides replace the clock, the log, the disk, the sheet, the state of main, the limits, and the shadow log switch.
 * The first line of a `DISPATCH` answer ends with the commit of the script and the path of `limits.json`.
 */
export const dispatch = (argv, overrides = {}) => {
  const deps = { ...defaults(), ...overrides }
  const result = decide(argv, deps)
  if (result.code === 2) return result
  const [first, ...rest] = result.output.split('\n')
  const stamp = `[script ${deps.scriptCommit()}, limits ${deps.limitsPath()}]`
  return { ...result, output: [`${first} ${stamp}`, ...rest].join('\n') }
}

const decide = (argv, deps) => {
  const invalid = argvFaults(argv)
  if (invalid.length > 0) return { output: `not valid: ${invalid.join('; ')}\n${USAGE}`, code: 2 }
  const { limits, faults } = deps.limits()
  const { caps, stops } = limits
  const option = (name) => {
    const index = argv.indexOf(name)
    return index === -1 ? undefined : argv[index + 1]
  }
  const count = (name) => (/^\d+$/.test(option(name) ?? '') ? Number(option(name)) : undefined)
  const forTokenUse = argv.includes('--for-token-use')
  const delegation = argv.includes('--delegation')
  const issue = option('--issue')
  const row = option('--row')
  const agent = option('--agent')
  const named = option('--role')
  const brief = named === undefined ? '' : `Role: ${named}`
  const role = agent === undefined ? named : dispatchRole({ agent, brief })
  const model = option('--model')
  const ownerRule = option('--owner-rule')
  const checks = []
  const kind = slotKind({ role, forTokenUse, delegation })
  const fableSlot = kind === 'fable'
  const issueNumber = option('--issue-number')
  const fableRunning = count('--fable-running')
  for (const [flag, name, cap, needed] of [
    ['--implementers', 'implementers', caps.implementers, kind === 'implementation'],
    ['--total', 'total', caps.total, kind !== 'milestone'],
    ['--milestone-slot', 'milestone slot', caps.milestoneSlot, kind === 'milestone'],
  ]) {
    const value = count(flag)
    if (needed && value !== undefined) checks.push([name, value, cap])
  }
  if (fableSlot && fableRunning !== undefined) checks.push(['fable slots', fableRunning, caps.fableSlots])
  const nearMerge = NEAR_MERGE.has(role) || argv.includes('--near-merge')
  const takesSlot = kind === 'implementation' && !nearMerge
  const split = !argv.includes('--stability') && (takesSlot || role === 'planner')
  const running = count('--stability-running')
  const ready = count('--stability-ready')
  const fault = (agent === undefined ? null : roleFault({ agent, brief })) ?? modelFault(role, model, ownerRule)
  if (fault !== null) return { output: `DISPATCH no: ${fault}`, code: 1 }
  const controlFolder = join(STATE_DIR, 'control')
  if (dirname(deps.limitsPath()) !== controlFolder) {
    return { output: `DISPATCH no: ${deps.limitsPath()} is not in the control folder ${controlFolder}`, code: 1 }
  }
  if (faults.length > 0)
    return {
      output: `DISPATCH no: control/limits.json: ${faults.join('; ')}. Send a request mail to the concierge.`,
      code: 1,
    }
  shadow(
    deps,
    limits,
    Object.fromEntries(
      [
        ['implementers', count('--implementers')],
        ['total', count('--total')],
        ['milestoneSlot', count('--milestone-slot')],
        ['fableRunning', fableRunning],
      ].filter(([, value]) => value !== undefined),
    ),
  )
  const heavy = !NO_HEAVY_ROLES.has(role)
  const reasons = heavy ? logReasons(deps.readLog(), deps.now(), stops) : []
  for (const [name, value, cap] of checks) {
    if (value >= cap) reasons.push(`${name} ${value} (cap ${cap})`)
  }
  if (heavy && deps.freeBytes() < stops.minFreeGb * 1024 ** 3)
    reasons.push(`less than ${stops.minFreeGb} GB free in /tmp (run cleanup.mjs: it lists, and --remove removes)`)
  let milestone
  const marks = []
  if (issueNumber !== undefined && (fableSlot || WORK_ROLES.has(role))) {
    try {
      let got
      try {
        got = deps.labels(issueNumber)
        if (!validLabels(got)) throw new Error('labels not valid')
        save(deps, `labels-${issueNumber}`, got)
      } catch {
        const known = lastKnown(deps, `labels-${issueNumber}`, validLabels)
        got = known?.value
        if (known !== undefined) marks.push(`(saved labels of #${issueNumber}, ${ageText(known.age)} old)`)
      }
      if (got === undefined) {
        reasons.push(`the labels of #${issueNumber} are not readable and none are saved`)
      } else {
        if (!Array.isArray(got) && Number.isInteger(got.milestone)) milestone = got.milestone
        const names = Array.isArray(got) ? got : got.labels
        const labelled = names.includes(FABLE_LABEL)
        if (labelled && !fableSlot) {
          reasons.push(
            `#${issueNumber} has the label ${FABLE_LABEL}: only a Fable slot (--role ${FABLE_ROLE}) takes it`,
          )
        }
        if (!labelled && fableSlot) {
          reasons.push(`#${issueNumber} has no label ${FABLE_LABEL}: a Fable slot takes only such an issue`)
        }
        if (names.includes(PLAN_LABEL) && WORK_ROLES.has(role) && !model.includes('opus')) {
          reasons.push(`#${issueNumber} has the label ${PLAN_LABEL}: only an opus planner or a Fable slot takes it`)
        }
      }
    } catch {
      reasons.push(`the labels of #${issueNumber} are not readable`)
    }
  }
  if (split) {
    reasons.push(
      ...splitReasons(deps, marks, {
        planner: role === 'planner',
        implementers: count('--implementers') ?? 0,
        running,
        ready,
        cap: caps.implementers,
      }),
    )
  }
  let commits = ''
  if (issueNumber !== undefined) {
    try {
      const onMain = deps.issueOnMain(issueNumber, option('--repo') ?? process.cwd())
      const plans = onMain.plans.join(', ')
      if (plans !== '' && IMPLEMENTING_ROLES.has(role) && !argv.includes('--change-line')) {
        reasons.push(`origin/main has ${plans} and the brief has no line Change: add the line "Change: ${plans}"`)
      }
      if (onMain.commits.length > 0) {
        const shown = onMain.commits.slice(0, MAX_COMMITS)
        const more = onMain.commits.length - shown.length
        if (more > 0) shown.push(`(+${more} more: git log --grep=#${issueNumber} origin/main)`)
        commits = [`\ncommits of origin/main that name #${issueNumber}:`, ...shown].join('\n  ')
      }
    } catch {
      marks.push('(origin/main not readable)')
    }
  }
  const found = milestone === undefined ? {} : { milestone }
  const mark = marks.map((text) => ` ${text}`).join('')
  if (reasons.length > 0) {
    return { output: `DISPATCH no: ${reasons.join('; ')}${mark}${commits}`, code: 1, ...found }
  }
  // A hand-off file of an earlier dispatch of the same issue and role does not reach this dispatch.
  if (issueNumber !== undefined) {
    try {
      deps.clearHandOff({ issue: Number(issueNumber), role })
    } catch {}
  }
  if (issue !== undefined) {
    const note = ` [${role} ${model}${ownerRule === undefined ? '' : `, owner rule ${ownerRule}`}]`
    const end = /\s*\|\s*$/.exec(row)?.index ?? row.length
    const text = row.includes(note.trim()) ? row : `${row.slice(0, end)}${note}${row.slice(end)}`
    try {
      deps.addRow(text)
    } catch (error) {
      const why = (error instanceof Error ? error.message : String(error)).replaceAll(/\s+/g, ' ')
      return { output: `DISPATCH error: sheet row not added: ${why}`, code: 1 }
    }
    // The hand-off file gives the row text as `next` to the hook line. A fault of the write does not change the answer.
    try {
      deps.handOff({ issue: Number(issueNumber), role, next: text })
    } catch {}
  }
  return { output: `DISPATCH yes${mark}${commits}`, code: 0, ...found }
}

if (isMain(import.meta.url)) {
  const { output, code } = dispatch(process.argv.slice(2))
  console[code === 2 ? 'error' : 'log'](output)
  process.exit(code)
}
