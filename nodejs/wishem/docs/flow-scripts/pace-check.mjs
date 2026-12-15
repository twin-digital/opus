// The hourly pace check: the window pace and the weekly pace give one step for the soft caps.
// Usage: node pace-check.mjs [--dry-run] [--note <text>]
// Each run adds one row to `<state>/pace-log.csv`. `--dry-run` prints the row and writes no file. Exit code 2: a fault.
// A live run less than 60 minutes after the last row changes nothing, prints the time of that row, and exits 0.
import { spawnSync } from 'node:child_process'
import { appendFileSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { limitsFile, loadLimits } from './limits.mjs'
import { isMain } from './main-guard.mjs'
import { STATE_DIR } from './state-dir.mjs'

export const OLD_HEADER =
  'time,units_per_hour,window_hours,target,soft_implementers,soft_total,cap_implementers,cap_total,note'
export const PACE_HEADER = OLD_HEADER.replace(/note$/, 'week_pace,window_band,week_band,step,note')

/** The step for each window band (row) and week band (column). */
export const STEPS = {
  high: { ahead: 'down', even: 'down', behind: 'none', unknown: 'down' },
  on: { ahead: 'down', even: 'none', behind: 'up', unknown: 'none' },
  low: { ahead: 'none', even: 'up', behind: 'up', unknown: 'up' },
}

const WEEK_BAND_POINTS = 3
// Slots that stay open while the window pace is low (owner rule R-051, until 2026-12-20T01:00Z).
const LOW_SLOTS = 2
const WINDOW_HOURS = 2
const HOUR = 3600 * 1000
const MIN_GAP = HOUR
const COMMAND_TIMEOUT = 120_000
const USAGE = 'usage: node pace-check.mjs [--dry-run] [--note <text>]'
const DELTAS = { down: -1, none: 0, up: 1 }

/** 'high' | 'on' | 'low' */
export const windowBand = (unitsPerHour, pace) => {
  if (unitsPerHour > pace.slotDownAbove) return 'high'
  return unitsPerHour < pace.slotUpBelow ? 'low' : 'on'
}

/** status: the JSON of usage-report.mjs status, or null. 'ahead' | 'even' | 'behind' | 'unknown' */
export const weekBand = (status, pace) => {
  if (!status || status.reportDue || !Number.isFinite(status.pace)) return 'unknown'
  const points = pace.weekBandPoints ?? WEEK_BAND_POINTS
  if (status.pace > points) return 'ahead'
  return status.pace < -points ? 'behind' : 'even'
}

/** 'down' | 'none' | 'up' */
export const stepOf = (windowBand, weekBand) => STEPS[windowBand][weekBand]

/** { implementers, total }. `floor` is the lowest soft cap. A hard cap has priority over `floor`. */
export const nextCaps = (earlier, hard, step, floor = 0) => {
  const next = (kind) => Math.min(hard[kind], Math.max(floor, earlier[kind] + DELTAS[step]))
  return { implementers: next('implementers'), total: next('total') }
}

/** The soft caps of the last row, or null. */
export const lastSoftCaps = (text) => {
  const last = text
    .split('\n')
    .filter((line) => line.trim() !== '')
    .at(-1)
  const cells = last?.split(',') ?? []
  const caps = [cells[4], cells[5]]
  if (!caps.every((cell) => /^\d+$/.test(cell ?? ''))) return null
  const [implementers, total] = caps.map(Number)
  return { implementers, total }
}

/** The time (ms) of the last row of the log, or null. */
export const lastRunTime = (text) => {
  const last = text
    .split('\n')
    .filter((line) => line.trim() !== '')
    .slice(1)
    .at(-1)
  const time = Date.parse(last?.split(',')[0] ?? '')
  return Number.isNaN(time) ? null : time
}

/** { text } with the new header, or { error } for a header that is not known. text '' gives the header only. */
export const migrate = (text) => {
  if (text === '') return { text: `${PACE_HEADER}\n` }
  const [header, ...rows] = text.split('\n')
  if (header === PACE_HEADER) return { text }
  if (header !== OLD_HEADER) return { error: `pace-log.csv has an unknown header: ${header}` }
  const widen = (line) => (line === '' ? line : line.split(',').toSpliced(8, 0, '', '', '', '').join(','))
  return { text: [PACE_HEADER, ...rows.map(widen)].join('\n') }
}

/** One CSV row, no line end. */
export const paceRow = (fields) =>
  PACE_HEADER.split(',')
    .map((column) => String(fields[column] ?? '').replaceAll(/[\r\n]/g, ' '))
    .join(',')

const finite = (value) => Number.isFinite(value)

/** The values of `pace` that are valid, in the order of the check. */
const PACE_RULES = {
  slotDownAbove: finite,
  slotUpBelow: (value, pace) => finite(value) && value <= pace.slotDownAbove,
  windowHours: (value) => value === undefined || (finite(value) && value > 0 && value <= 24),
  weekBandPoints: (value) => value === undefined || (finite(value) && value >= 0),
  targetUnitsPerHour: (value) => value === undefined || finite(value),
}

/** { pace } of `limits.json`, or { error }. */
const readPace = (text) => {
  let raw
  try {
    raw = JSON.parse(text)
  } catch {
    // The check below gives the error.
  }
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { error: 'limits.json is not a JSON object' }
  }
  const pace = raw.pace ?? {}
  const key = Object.keys(PACE_RULES).find((name) => !PACE_RULES[name](pace[name], pace))
  return key ? { error: `limits.json pace.${key} is not valid` } : { pace }
}

const bandText = {
  window: {
    high: (pace) => `above ${pace.slotDownAbove}`,
    on: (pace) => `${pace.slotUpBelow} to ${pace.slotDownAbove}`,
    low: (pace) => `below ${pace.slotUpBelow}`,
  },
  week: {
    ahead: (points) => `above ${points}`,
    even: (points) => `-${points} to ${points}`,
    behind: (points) => `below -${points}`,
  },
}

const fault = (message) => ({ code: 2, out: `pace-check: ${message}` })

/**
 * One pace check. options: { dryRun, note }. deps: { stateDir, now, runJson, readText, writeText, appendText }.
 * runJson(script, args) gives { code, json } (json null when the output is not JSON).
 * Returns { code, out, row }.
 */
export const paceCheck = async (options, deps) => {
  const { pace, error } = readPace(deps.readText(limitsFile(deps.stateDir)))
  if (error) return fault(error)

  const now = deps.now()
  // Guard: a live run less than 60 minutes after the last live run changes no cap.
  if (!options.dryRun) {
    const file = join(deps.stateDir, 'pace-log.csv')
    const last = lastRunTime(deps.readText(file))
    if (last !== null && now - last < MIN_GAP) {
      const at = (ms) => `${new Date(ms).toISOString().slice(0, 16)}Z`
      return {
        code: 0,
        out: `pace check skipped: the last live run was at ${at(last)}, less than 60 minutes before ${at(now)}; no cap changed`,
      }
    }
  }
  const windowHours = pace.windowHours ?? WINDOW_HOURS
  const since = new Date(now - windowHours * HOUR).toISOString()
  const tokens = deps.runJson('token-log.mjs', ['--since', since, '--by', 'model', '--json'])
  const weighted = tokens.code === 0 ? tokens.json?.total?.weighted : undefined
  if (!finite(weighted)) return fault('token-log.mjs gave no weighted units')

  const usage = deps.runJson('usage-report.mjs', ['status', '--json'])
  // Exit code 3 is a status with a report that is due.
  const status = usage.code === 0 || usage.code === 3 ? usage.json : null

  const file = join(deps.stateDir, 'pace-log.csv')
  const before = deps.readText(file)
  const log = migrate(before)
  if (log.error) return fault(log.error)

  const unitsPerHour = weighted / windowHours
  const inWindow = windowBand(unitsPerHour, pace)
  const inWeek = weekBand(status, pace)
  const step = stepOf(inWindow, inWeek)
  const hard = loadLimits(limitsFile(deps.stateDir)).limits.caps
  const earlier = lastSoftCaps(log.text) ?? hard
  const soft = nextCaps(earlier, hard, step, inWindow === 'low' ? LOW_SLOTS : 0)
  const time = `${new Date(now).toISOString().slice(0, 16)}Z`
  const weekPace = inWeek === 'unknown' ? undefined : status.pace

  const row = paceRow({
    time,
    units_per_hour: unitsPerHour.toFixed(1),
    window_hours: windowHours,
    target: pace.targetUnitsPerHour,
    soft_implementers: soft.implementers,
    soft_total: soft.total,
    cap_implementers: hard.implementers,
    cap_total: hard.total,
    week_pace: weekPace,
    window_band: inWindow,
    week_band: inWeek,
    step,
    note: options.note,
  })

  const points = pace.weekBandPoints ?? WEEK_BAND_POINTS
  const week =
    inWeek === 'unknown' ? '(unknown)' : (
      `${weekPace > 0 ? '+' : ''}${weekPace} points (${inWeek}: ${bandText.week[inWeek](points)})`
    )
  const line =
    `pace check ${time}: window ${unitsPerHour.toFixed(1)} u/h (${inWindow}: ${bandText.window[inWindow](pace)}), ` +
    `week ${week}, step ${step}; soft caps ${earlier.implementers}/${earlier.total} to ` +
    `${soft.implementers}/${soft.total} (hard ${hard.implementers}/${hard.total})`
  if (options.dryRun) return { code: 0, out: `${line}; dry run: no row written\n${row}`, row }

  if (log.text !== before) deps.writeText(file, `${log.text.replace(/\n?$/, '\n')}${row}\n`)
  else deps.appendText(file, `${before.endsWith('\n') ? '' : '\n'}${row}\n`)
  return { code: 0, out: line, row }
}

const runJson = (script, args) => {
  const run = spawnSync(process.execPath, [join(import.meta.dirname, script), ...args], {
    encoding: 'utf8',
    timeout: COMMAND_TIMEOUT,
    maxBuffer: 64 * 1024 * 1024,
  })
  let json = null
  try {
    json = JSON.parse(run.stdout)
  } catch {
    // Not JSON.
  }
  return { code: run.status, json }
}

/** The text of a file, or '' when the file does not exist. */
const readText = (file) => {
  try {
    return readFileSync(file, 'utf8')
  } catch (error) {
    if (error.code === 'ENOENT') return ''
    throw error
  }
}

/** Writes a temporary file beside `file` and renames it. */
const writeText = (file, text) => {
  const temporary = `${file}.${process.pid}.tmp`
  writeFileSync(temporary, text)
  renameSync(temporary, file)
}

export const defaultDeps = () => ({
  stateDir: STATE_DIR,
  now: () => Date.now(),
  runJson,
  readText,
  writeText,
  appendText: appendFileSync,
})

const main = async (argv) => {
  let values
  try {
    ;({ values } = parseArgs({ args: argv, options: { 'dry-run': { type: 'boolean' }, note: { type: 'string' } } }))
  } catch {
    console.error(USAGE)
    return 2
  }
  const { code, out } = await paceCheck({ dryRun: values['dry-run'], note: values.note }, defaultDeps())
  if (code === 0) console.log(out)
  else console.error(out)
  return code
}

if (isMain(import.meta.url)) process.exitCode = await main(process.argv.slice(2))
