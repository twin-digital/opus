// The gates of the flow: the list that `control.mjs gates` prints, and the files that the gates G1 to G4 read.
// G1 and G2 are in flow-hook.mjs and review-gate.mjs, G3 is in land.mjs, and G4 is in flow-hook.mjs.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { readControl } from './milestone-control.mjs'
import { heavySlotCount, limitsFile, loadLimits } from './limits.mjs'
import { STATE_DIR } from './state-dir.mjs'

const CONTROL = join(STATE_DIR, 'control')
export const SKIPS_FILE = join(CONTROL, 'ruling-skips.csv')
export const SKIPS_HEADER = 'time,change,by,findings,reason'
export const STABILITY_MILESTONE = '[WSH] CI Stability'

/** Returns the number of the first `#<number>` of a text, or `undefined`. */
export const changeNumber = (text) => /#(\d+)\b/.exec(text ?? '')?.[1]

/** Returns the report folder of a change: `reports/<number>` for the change `<number>` or `<number>-<name>`. */
export const reportFolder = (change) => join(STATE_DIR, 'reports', /^\d+/.exec(String(change))?.[0] ?? String(change))

/** Returns the path of the gate record of a change. */
export const gateRecordFile = (change) => join(reportFolder(change), 'gate.json')

/**
 * Returns the names of the rulings files of a change: the files `<change>-<step>-rulings.txt` of its report folder
 * that have a line that starts with `Ruling `. With `step`, only the file of that step counts.
 */
export const rulingsFiles = (change, step) => {
  const folder = reportFolder(change)
  if (!existsSync(folder)) return []
  const number = /^\d+/.exec(String(change))?.[0] ?? String(change)
  return readdirSync(folder).filter((name) => {
    if (!name.startsWith(`${number}-`) || !name.endsWith('-rulings.txt')) return false
    const named = name.slice(number.length + 1, -'-rulings.txt'.length)
    if (named === '' || (step !== undefined && named !== step)) return false
    return /^Ruling /m.test(readFileSync(join(folder, name), 'utf8'))
  })
}

const DAY = 86_400_000

/**
 * Returns the reason that a rulings file was not written by a ruling agent of the change, or `null`. The work events
 * (`work/events-<UTC date>.jsonl`) need a `dispatched` event of a `ruling` agent of the change at or before the mtime of the
 * file, and a `returned` event of that agent at or after it (1 s of slack before, 2 s after: `t` has 1 s precision).
 */
export const rulingFileFault = (change, name) => {
  const file = join(reportFolder(change), name)
  const number = /^\d+/.exec(String(change))?.[0] ?? String(change)
  const m = statSync(file).mtimeMs
  const events = []
  let read = false
  for (const ms of [m - DAY, m, m + DAY]) {
    let text
    try {
      text = readFileSync(join(STATE_DIR, 'work', `events-${new Date(ms).toISOString().slice(0, 10)}.jsonl`), 'utf8')
    } catch {
      continue
    }
    read = true
    for (const line of text.split('\n')) {
      try {
        const event = JSON.parse(line)
        if (event !== null && typeof event === 'object') events.push(event)
      } catch {}
    }
  }
  if (!read) return `gate G2 cannot decide: no file of work events can be read for ${name}`
  const agents = new Set(
    events
      .filter(
        (event) =>
          event.ev === 'dispatched' &&
          typeof event.agent === 'string' &&
          event.role === 'ruling' &&
          String(event.issue) === number &&
          Date.parse(event.t) <= m + 1000,
      )
      .map((event) => event.agent),
  )
  const returned = events.some(
    (event) => event.ev === 'returned' && agents.has(event.agent) && m <= Date.parse(event.t) + 2000,
  )
  return returned ? null : (
      `gate G2: ${name} was not written by a ruling agent of #${number} before it returned (work events). The mtime of the file must be inside the run of the ruling agent: the ruling agent writes the file during its run, and a copy fails (flow/rulings.md)`
    )
}

/** Returns the number of rows of `control/ruling-skips.csv`: the total, and the rows with `lead` and `subagent` in the column `by`. */
export const skipCounts = () => {
  const rows =
    existsSync(SKIPS_FILE) ?
      readFileSync(SKIPS_FILE, 'utf8')
        .split('\n')
        .filter((line) => line !== '' && line !== SKIPS_HEADER)
    : []
  const by = (who) => rows.filter((row) => row.split(',')[2] === who).length
  return { total: rows.length, lead: by('lead'), subagent: by('subagent') }
}

const pairs = (values, keys) => keys.map((key) => `${key} ${values[key]}`).join(', ')
const raw = (read) => {
  try {
    return read()
  } catch {
    return undefined
  }
}

const heldMilestoneLine = () => {
  const head = 'held-milestone (state.mjs, work-state.mjs): control/milestones.json'
  try {
    const { released, paused } = readControl()
    const list = (numbers) => (numbers.length ? [...numbers].sort((a, b) => a - b).join(', ') : 'none')
    return `${head} (released: ${list(released)}; paused: ${list(Object.keys(paused).map(Number))}); switch: the file, which only the owner changes`
  } catch (error) {
    return `${head}: FAULT ${error.message} (the lead starts no new work until the owner fixes the file); switch: the file`
  }
}

/** Returns the lines of `control.mjs gates`: one line for each gate, with its values and its switch. */
export const gateLines = () => {
  const { limits, faults } = loadLimits()
  const { caps, stops, gates } = limits
  const ownerSlots = raw(() => JSON.parse(readFileSync(limitsFile(), 'utf8')).heavySlots)
  const fileSlots = raw(() => readFileSync(join(STATE_DIR, 'heavy-slots'), 'utf8').trim())
  const file = (name) => (existsSync(join(CONTROL, name)) ? 'ON' : 'off')
  const skips = skipCounts()
  const gate = (id) => `switch gates.${id}: ${gates[id] ? 'on' : 'OFF'}`
  return [
    ...faults.map((fault) => `FAULT limits.json: ${fault} (the default of the code applies)`),
    `dispatch (dispatch-check.mjs): caps ${pairs(caps, ['implementers', 'total', 'fableSlots', 'milestoneSlot'])}; stops ${pairs(stops, ['anonPct', 'memoryPsi', 'minFreeGb', 'maxLogAgeMinutes'])}; switch: none`,
    `heavy-slot (heavy.mjs): ${heavySlotCount()} slots (heavySlots of limits.json: ${ownerSlots ?? 'not set'}; file heavy-slots: ${fileSlots ?? 'none'}); switch: none`,
    `ui-runs (ui-room.mjs: check-change.mjs UI parts, ui-sweep.mjs start): uiRuns ${caps.uiRuns}; stops ${pairs(stops, ['dockerMemPct', 'maxLogAgeMinutes'])}; switch: none`,
    'change-checks (check-change.mjs run, verify): the receipt is for the head commit, or only changesets differ since its commit; switch: none',
    'review-gate (review-gate.mjs): tasks, changesets, receipt, test guide, clean worktree; switch: none',
    'triage (triage-check.mjs): one disposition for each finding ID; switch: none',
    'push (ship.mjs, finish-check.mjs): install, sync, README, format, no token; switch: none',
    'finisher (finish-change.mjs): merge of main, archive, checks; switch: none',
    'merge (land.mjs, merge-when-green.mjs): the required checks of GitHub; switch: none',
    'main-state (main-health.mjs): the last 10 runs of main set the slot split of dispatch; switch: none',
    heldMilestoneLine(),
    `hold (flow-hook.mjs): refuses each dispatch; switch control/hold: ${file('hold')}`,
    `hook (flow-hook.mjs): the role, the model, and the rules of a dispatch, and G1, G2, and G4; switch control/hook-off: ${file('hook-off')}`,
    `hook-check (flow-hook.mjs): the hook runs dispatch-check.mjs with the line Check of the brief at each dispatch of the lead agent; ${gate('hookCheck')}`,
    `G1 (review-gate.mjs, flow-hook.mjs): a final-review dispatch needs a gate record "pass" for the head commit; ${gate('G1')}`,
    `G2 (flow-hook.mjs): a dispatch of a fixer, an implementer, or a plan-fix agent with a Critical or Important finding needs the line Ruling-report with the id of a rulings file of a ruling agent; old skips ${skips.total} (lead ${skips.lead}, subagent ${skips.subagent}); ${gate('G2')}`,
    `G3 (land.mjs): an --issue of the milestone ${STABILITY_MILESTONE} needs a rulings file for the close; ${gate('G3')}`,
    `G4 (flow-hook.mjs): refuses an Edit, a Write, a MultiEdit, or a NotebookEdit in the control folder; ${gate('G4')}`,
  ]
}
