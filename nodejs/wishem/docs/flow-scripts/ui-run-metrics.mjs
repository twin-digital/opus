// Purpose: data of the Metrics tab about the periodic UI runs of main, local and CI (runs, failure rate, fix cost, red windows, rework, main tile).
// Usage: node ui-run-metrics.mjs [--days <n>]
// The series functions are pure: they take `now` and never read the clock. `createCollector` reads the sources.
import { execFile } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { promisify, stripVTControlCharacters } from 'node:util'
import { isMain } from './main-guard.mjs'
import { STATE_DIR } from './state-dir.mjs'
import { parseRows, testsOfLog, testsOfPart } from './ui-sweep.mjs'

const DAY_MS = 86_400_000

/**
 * Returns the runs of the last `days` days, oldest first. `now` is in ms (`Date.now()`). `rows` come from `parseRows`
 * of `ui-sweep.mjs` or from the CI runs. A row with no `source` is local.
 */
export const runSeries = (rows, now, days = 14) => {
  const from = now - days * DAY_MS
  return rows
    .filter((row) => Date.parse(row.time) >= from)
    .map((row) => {
      const failing = [...new Set((row.failing_specs ?? '').split(';').filter((spec) => spec !== ''))]
      return {
        time: row.time,
        sha: row.sha,
        result: row.result,
        bug: row.bug ?? '',
        specs: failing.length,
        source: row.source ?? 'local',
        failing,
        parts: row.parts ?? [],
      }
    })
    .sort((a, b) => Date.parse(a.time) - Date.parse(b.time))
}

/** Returns one entry for each UTC day of `runs`. The rate is fail / (pass + fail), or null. */
export const dailyRates = (runs) => {
  const days = new Map()
  for (const run of runs) {
    const day = run.time.slice(0, 10)
    const entry = days.get(day) ?? { day, runs: 0, failed: 0, errors: 0, passed: 0 }
    entry.runs += 1
    if (run.result === 'fail') entry.failed += 1
    else if (run.result === 'error') entry.errors += 1
    else if (run.result === 'pass') entry.passed += 1
    days.set(day, entry)
  }
  return [...days.values()]
    .sort((a, b) => a.day.localeCompare(b.day))
    .map(({ day, runs: total, failed, errors, passed }) => {
      const decided = passed + failed
      return {
        day,
        runs: total,
        failed,
        errors,
        rate: decided === 0 ? null : Math.round((failed / decided) * 1000) / 1000,
      }
    })
}

const HOUR_MS = 3_600_000
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
/** Returns true for a spec file path; a part id is not one. */
const isSpecFile = (spec) => /\.[cm]?[jt]sx?$/.test(spec)
const oneDecimal = (value) => Math.round(value * 10) / 10

/** Returns the distinct bug numbers of the `fail` rows with a digits-only bug cell, in row order. */
export const bugNumbers = (rows) => [
  ...new Set(rows.filter((row) => row.result === 'fail' && /^\d+$/.test(row.bug ?? '')).map((row) => Number(row.bug))),
]

/** Returns true when `body` holds a closing keyword (Closes, Fixes, Resolves) for the issue `number`. */
const closesIssue = (body, number) =>
  typeof body === 'string' &&
  new RegExp(
    `\\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):?\\s+(?:(?:twin-digital/opus)?#|https://github\\.com/twin-digital/opus/issues/)${number}(?!\\d)`,
    'i',
  ).test(body)

/**
 * Returns the `Bug` of `GET issues/<n>` and `GET issues/<n>/timeline`. The fix is the latest merged pull request
 * at or after `created_at` that closes the bug with a closing keyword. With none, a bug closed as completed has
 * the latest merged pull request that names the bug and merged at or before `closed_at`. An open bug with no
 * closing pull request has no fix.
 */
export const fixOf = (issue, timeline) => {
  const created = Date.parse(issue.created_at)
  let closing = null
  let naming = null
  const closedDone = issue.state === 'closed' && issue.state_reason !== 'not_planned'
  const closedAt = Date.parse(issue.closed_at)
  const later = (best, mergedAt) => best === null || Date.parse(mergedAt) > Date.parse(best.mergedAt)
  for (const event of timeline) {
    if (!isObject(event) || event.event !== 'cross-referenced') continue
    const source = event.source?.issue
    const mergedAt = source?.pull_request?.merged_at
    if (!mergedAt || Date.parse(mergedAt) < created) continue
    const entry = { pr: source.number, mergedAt }
    if (closesIssue(source.body, issue.number) && later(closing, mergedAt)) closing = entry
    if (closedDone && Date.parse(mergedAt) <= closedAt && later(naming, mergedAt)) naming = entry
  }
  const fix = closing ?? naming
  return {
    bug: issue.number,
    createdAt: issue.created_at,
    state: issue.state,
    closedAt: issue.closed_at ?? null,
    pr: fix?.pr ?? null,
    mergedAt: fix?.mergedAt ?? null,
  }
}

/** Returns one `Fix` for each bug. `changeUnits` are the rows of `token-log.mjs --by change`. `now` is in ms. */
export const fixCosts = (bugs, changeUnits, now) =>
  bugs.map((bug) => {
    const created = bug.createdAt === null ? NaN : Date.parse(bug.createdAt)
    const hours =
      bug.mergedAt === null || Number.isNaN(created) ? null : oneDecimal((Date.parse(bug.mergedAt) - created) / HOUR_MS)
    const openHours =
      bug.state === 'open' && bug.mergedAt === null && !Number.isNaN(created) ?
        oneDecimal((now - created) / HOUR_MS)
      : null
    const row = changeUnits.find((unit) => isObject(unit) && unit.key === String(bug.bug))
    return {
      ...bug,
      hours,
      openHours,
      units: row && Number.isFinite(row.weighted) ? Math.round(row.weighted * 100) / 100 : 0,
    }
  })

const MIN_MS = 60_000
const twoDecimals = (value) => Math.round(value * 100) / 100

/** Returns one window for each bug of the `fail` rows. `now` is in ms. */
export const redWindows = (rows, bugs, now) => {
  const windows = []
  for (const number of bugNumbers(rows)) {
    const own = rows.filter((row) => row.result === 'fail' && row.bug === String(number))
    const bug = bugs.find((entry) => entry.bug === number)
    const end = bug?.mergedAt ?? (bug?.state === 'closed' ? bug.closedAt : null) ?? null
    const specs = [...new Set(own.flatMap((row) => (row.failing_specs ?? '').split(';').filter(isSpecFile)))]
    windows.push({
      bug: number,
      start: own[0].time,
      end: end ?? new Date(now).toISOString(),
      open: end === null,
      specs,
    })
  }
  return windows
}

const safeSpecs = (specsOfPart, part) => {
  try {
    return specsOfPart(part)
  } catch {
    return []
  }
}

/**
 * Returns the failed UI parts of the receipts that have a change number. `specsOfPart(part)` gives the spec files.
 * A part with a `durationMs` that is not a finite number has 0 minutes and adds a line to `errors`.
 */
export const partsOf = (receipts, specsOfPart, errors = []) =>
  receipts.filter(isObject).flatMap((receipt) =>
    (Array.isArray(receipt.parts) ? receipt.parts : []).flatMap((part) => {
      if (!isObject(part) || part.kind !== 'ui' || part.result !== 'failed') return []
      const match = /^(\d+)-/.exec(
        String(part.worktree ?? '')
          .split('/')
          .pop(),
      )
      if (!match) return []
      if (part.durationMs !== undefined && !Number.isFinite(part.durationMs))
        errors.push(`receipt part ${String(part.worktree)}: durationMs is not a number`)
      return [
        {
          change: Number(match[1]),
          start: part.start,
          minutes: Number.isFinite(part.durationMs) ? oneDecimal(part.durationMs / MIN_MS) : 0,
          specs: [...new Set(safeSpecs(specsOfPart, part).filter(isSpecFile))],
        },
      ]
    }),
  )

/** Returns the gate-runner and fixer agents of the `--by agent` rows. The role and the change come from the `dispatched` events. */
export const agentsOf = (rows, events) => {
  const dispatched = new Map()
  for (const event of events) {
    if (
      isObject(event) &&
      event.ev === 'dispatched' &&
      (event.role === 'gate-runner' || event.role === 'fixer') &&
      event.agent !== undefined
    )
      dispatched.set(event.agent, event)
  }
  return rows.flatMap((row) => {
    if (!isObject(row) || typeof row.key !== 'string') return []
    const event = dispatched.get(row.key.split(' ')[1])
    if (!event) return []
    return [
      { change: event.issue, role: event.role, key: row.key, first: row.first, last: row.last, units: row.weighted },
    ]
  })
}

/** Returns one entry for each window and change. Each part and each agent counts in the window with the earliest start. */
export const reworkOf = (windows, parts, agents) => {
  const ordered = [...windows].sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
  const entries = new Map()
  for (const part of parts) {
    const at = Date.parse(part.start)
    const window = ordered.find(
      (candidate) =>
        at >= Date.parse(candidate.start) &&
        at < Date.parse(candidate.end) &&
        part.change !== candidate.bug &&
        part.specs.some((spec) => candidate.specs.includes(spec)),
    )
    if (!window) continue
    const id = `${window.bug}/${part.change}`
    const entry = entries.get(id) ?? { window, change: part.change, parts: [], agents: [] }
    entry.parts.push(part)
    entries.set(id, entry)
  }
  for (const agent of agents) {
    const first = Date.parse(agent.first)
    const last = Date.parse(agent.last)
    const entry = ordered
      .map((window) => entries.get(`${window.bug}/${agent.change}`))
      .find(
        (candidate) =>
          candidate && first < Date.parse(candidate.window.end) && last > Date.parse(candidate.window.start),
      )
    if (!entry) continue
    const from = Math.max(first, Date.parse(entry.window.start))
    const to = Math.min(last, Date.parse(entry.window.end))
    entry.agents.push({ ...agent, minutes: oneDecimal((to - from) / MIN_MS) })
  }
  return ordered.flatMap((window) =>
    [...entries.values()]
      .filter((entry) => entry.window === window)
      .map((entry) => ({
        bug: window.bug,
        change: entry.change,
        start: entry.parts.map((part) => part.start).sort()[0],
        uiParts: entry.parts.length,
        uiMinutes: oneDecimal(entry.parts.reduce((sum, part) => sum + part.minutes, 0)),
        agents: entry.agents,
        minutes: oneDecimal(entry.agents.reduce((sum, agent) => sum + agent.minutes, 0)),
        units: twoDecimals(entry.agents.reduce((sum, agent) => sum + agent.units, 0)),
      })),
  )
}

/** Returns the minutes and units of the rework for each UTC day of the first part of each entry. */
export const reworkDaily = (rework) => {
  const days = new Map()
  for (const entry of rework) {
    const day = entry.start.slice(0, 10)
    const total = days.get(day) ?? { day, minutes: 0, units: 0 }
    total.minutes += entry.minutes
    total.units += entry.units
    days.set(day, total)
  }
  return [...days.values()]
    .sort((a, b) => a.day.localeCompare(b.day))
    .map(({ day, minutes, units }) => ({ day, minutes: oneDecimal(minutes), units: twoDecimals(units) }))
}

/** Returns the main-red tile from the newest `pass` or `fail` row. `bugs` come from `fixOf`. */
export const mainTile = (rows, bugs) => {
  const decided = rows
    .filter((row) => row.result === 'pass' || row.result === 'fail')
    .sort((a, b) => Date.parse(a.time) - Date.parse(b.time))
  const newest = decided.at(-1)
  if (!newest) return { state: 'unknown', since: null, bug: null, sha: null }
  const source = newest.source === undefined ? {} : { source: newest.source }
  if (newest.result === 'pass') return { state: 'green', since: newest.time, bug: null, sha: newest.sha, ...source }
  let start = decided.length - 1
  while (start > 0 && decided[start - 1].result === 'fail') start -= 1
  const bug = newest.bug ?? ''
  const fixed = bugs.some((entry) => String(entry.bug) === bug && entry.mergedAt)
  return {
    state: fixed ? 'fix-merged' : 'red',
    since: decided[start].time,
    bug: bug === '' ? null : bug,
    sha: newest.sha,
    ...source,
  }
}

const GH_LIMIT_MS = 30_000
const TOKEN_LOG_LIMIT_MS = 120_000
const CACHE_MS = 600_000
const REPO = 'twin-digital/opus'
const run = promisify(execFile)
const firstLine = (error) => String(error?.message ?? error).split('\n')[0]

const PAGE_SIZE = 100
const MAX_PAGES = 10
const CI_BATCH = 8
const CI_EVENTS = new Set(['schedule', 'workflow_dispatch'])
const FAILED_STEP = new Set(['failure', 'cancelled'])
const LOG_TIME = /^\uFEFF?\d{4}-\d\d-\d\dT[\d:.]+Z /
const BUG_LINE = /UI-SWEEP bug #(\d+)/
const partName = (job) => /\((.+)\)$/.exec(job.name)?.[1] ?? job.name

/** Returns the runs of `ui-sweep.yaml` on `main` that are complete and were created at or after the day of `from`. */
const listCiRuns = async (gh, from) => {
  const since = new Date(from).toISOString().slice(0, 10)
  const base = `repos/${REPO}/actions/workflows/ui-sweep.yaml/runs?branch=main&created=%3E%3D${since}&per_page=${PAGE_SIZE}`
  const runs = []
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const list = (await gh(`${base}&page=${page}`)).workflow_runs
    if (!Array.isArray(list)) throw new Error('no workflow_runs array')
    runs.push(...list)
    if (list.length < PAGE_SIZE) break
  }
  return runs.filter((entry) => entry.status === 'completed' && CI_EVENTS.has(entry.event))
}

/**
 * Returns the row of one completed CI run, or null for a run that skipped a passed commit. A run is `fail` when the
 * `Test` step of a UI part failed or was cancelled and the `report` job ran, `pass` on success, else `error`. A log that
 * is not read adds a line to `errors`.
 */
const ciRow = async (source, entry, errors) => {
  const { jobs } = await source.gh(`repos/${REPO}/actions/runs/${entry.id}/jobs?per_page=${PAGE_SIZE}`)
  const ui = jobs.filter((job) => job.name.startsWith('ui-part') && job.conclusion !== 'skipped')
  const passed = entry.conclusion === 'success'
  if (passed && ui.length === 0) return null
  const report = jobs.find((job) => job.name === 'report' && job.conclusion !== 'skipped')
  const failed = ui.filter((job) => job.steps?.some((step) => step.name === 'Test' && FAILED_STEP.has(step.conclusion)))
  const result =
    passed ? 'pass'
    : report && failed.length > 0 ? 'fail'
    : 'error'
  const logOf = async (job) => {
    const text = await source.ghText(`repos/${REPO}/actions/jobs/${job.id}/logs`)
    return stripVTControlCharacters(text)
      .split(/\r?\n/)
      .map((line) => line.replace(LOG_TIME, ''))
      .join('\n')
  }
  const parts = result === 'fail' ? failed.map(partName) : []
  const specs = []
  for (const job of result === 'fail' ? failed : []) {
    try {
      specs.push(...testsOfLog(partName(job), await logOf(job)).map((test) => test.file))
    } catch (error) {
      errors.push(`CI run ${entry.id} has no specs of ${partName(job)}: ${firstLine(error)}`)
      specs.push(partName(job))
    }
  }
  let bug = ''
  if (!passed && report) {
    try {
      bug = BUG_LINE.exec(await logOf(report))?.[1] ?? 'not-filed'
    } catch (error) {
      errors.push(`CI run ${entry.id} has no bug: ${firstLine(error)}`)
    }
  }
  return {
    time: entry.run_started_at ?? entry.created_at,
    sha: entry.head_sha,
    result,
    bug,
    failing_specs: [...new Set(specs)].join(';'),
    source: 'ci',
    parts,
  }
}

/** Returns the CI rows since `from`. `cache` keeps each run that was read with no error. */
const ciRows = async (source, from, cache, errors) => {
  let runs
  try {
    runs = await listCiRuns(source.gh, from)
  } catch (error) {
    errors.push(`CI runs are missing: ${firstLine(error)}`)
    return []
  }
  const read = async (entry) => {
    const key = `${entry.id}/${entry.run_attempt}`
    if (cache.has(key)) return { row: cache.get(key), lines: [] }
    const lines = []
    try {
      const row = await ciRow(source, entry, lines)
      if (lines.length === 0) cache.set(key, row)
      return { row, lines }
    } catch (error) {
      return { row: null, lines: [`CI run ${entry.id} is missing: ${firstLine(error)}`] }
    }
  }
  const rows = []
  for (let at = 0; at < runs.length; at += CI_BATCH) {
    for (const { row, lines } of await Promise.all(runs.slice(at, at + CI_BATCH).map(read))) {
      errors.push(...lines)
      if (row) rows.push(row)
    }
  }
  return rows
}

/** Returns the default io: it reads the state folder, runs `token-log.mjs`, and runs `gh api`. */
const defaultIo = () => {
  const jsonFiles = (dir, prefix) =>
    existsSync(dir) ? readdirSync(dir).filter((name) => name.startsWith(prefix) && name.endsWith('.json')) : []
  const ghApi = async (path) => {
    if (process.env.WISHEM_NO_GITHUB) throw new Error('WISHEM_NO_GITHUB is set')
    const { stdout } = await run('gh', ['api', path], {
      env: { ...process.env, GH_ORG: 'twin-digital' },
      timeout: GH_LIMIT_MS,
      killSignal: 'SIGKILL',
      maxBuffer: 64 * 1024 * 1024,
    })
    return stdout
  }
  return {
    readSweep: async () => {
      const file = join(STATE_DIR, 'ui-sweep.csv')
      return existsSync(file) ? readFileSync(file, 'utf8') : ''
    },
    readReceipts: async () =>
      jsonFiles(join(STATE_DIR, 'receipts'), '').map((name) => {
        try {
          return JSON.parse(readFileSync(join(STATE_DIR, 'receipts', name), 'utf8'))
        } catch (error) {
          return Object.assign(error, { file: name })
        }
      }),
    readEvents: async () => {
      const dir = join(STATE_DIR, 'work')
      const names = existsSync(dir) ? readdirSync(dir).filter((n) => /^events-.*\.jsonl$/.test(n)) : []
      return names.flatMap((name) =>
        readFileSync(join(dir, name), 'utf8')
          .split('\n')
          .flatMap((line) => {
            try {
              return [JSON.parse(line)]
            } catch {
              return []
            }
          }),
      )
    },
    tokenLog: async (args) => {
      const script = process.env.WISHEM_TOKEN_LOG ?? join(import.meta.dirname, 'token-log.mjs')
      const { stdout } = await run(process.execPath, [script, ...args], {
        timeout: TOKEN_LOG_LIMIT_MS,
        killSignal: 'SIGKILL',
        maxBuffer: 64 * 1024 * 1024,
      })
      return JSON.parse(stdout)
    },
    gh: async (path) => JSON.parse(await ghApi(path)),
    ghText: ghApi,
  }
}

/** Returns `{ collect(now, days) }`. `collect` reads the sources and gives the `Output`. `io` members replace the default io. */
export const createCollector = (io = {}) => {
  const source = { ...defaultIo(), ...io }
  const cache = new Map()
  const ciCache = new Map()

  const readBug = async (number, now, errors) => {
    const cached = cache.get(number)
    if (cached && (cached.bug.state === 'closed' || now - cached.at < CACHE_MS)) return cached.bug
    try {
      const base = `repos/${REPO}/issues/${number}`
      const issue = await source.gh(base)
      const timeline = await source.gh(`${base}/timeline?per_page=100`)
      const bug = fixOf(issue, timeline)
      cache.set(number, { bug, at: now })
      return bug
    } catch (error) {
      errors.push(`github #${number}: ${firstLine(error)}`)
      return { bug: number, createdAt: null, state: 'unknown', closedAt: null, pr: null, mergedAt: null }
    }
  }

  const collect = async (now = Date.now(), days = 14) => {
    const errors = []
    let sweep = ''
    try {
      const text = await source.readSweep()
      if (typeof text === 'string') sweep = text
      else errors.push('sweep: not a string')
    } catch (error) {
      errors.push(`sweep: ${firstLine(error)}`)
    }
    const local = parseRows(sweep).map((row) => ({ ...row, source: 'local' }))
    const ci = await ciRows(source, now - days * DAY_MS, ciCache, errors)
    const rows = [...local, ...ci]
      .filter((row) => isObject(row) && Number.isFinite(Date.parse(row.time)))
      .sort((a, b) => Date.parse(a.time) - Date.parse(b.time))
    const runs = runSeries(rows, now, days)
    const inRange = rows.filter((row) => Date.parse(row.time) >= now - days * DAY_MS)
    const numbers = new Set(bugNumbers(inRange))
    const newest = rows.filter((row) => row.result === 'pass' || row.result === 'fail').at(-1)
    if (newest?.result === 'fail' && /^\d+$/.test(newest.bug ?? '')) numbers.add(Number(newest.bug))
    const bugs = []
    for (const number of numbers) bugs.push(await readBug(number, now, errors))
    const windows = redWindows(inRange, bugs, now)

    let changeUnits = []
    let agentRows = []
    let parts = []
    let events = []
    if (windows.length > 0) {
      const since = windows.map((window) => window.start).sort()[0]
      try {
        const [byChange, byAgent] = await Promise.all([
          source.tokenLog(['--json', '--since', since, '--by', 'change']),
          source.tokenLog(['--json', '--since', since, '--by', 'agent']),
        ])
        if (Array.isArray(byChange?.rows) && Array.isArray(byAgent?.rows)) {
          changeUnits = byChange.rows
          agentRows = byAgent.rows
        } else errors.push('token-log: no rows array')
      } catch (error) {
        errors.push(`token-log: ${firstLine(error)}`)
      }
      const receipts = []
      try {
        for (const receipt of await source.readReceipts()) {
          if (receipt instanceof Error) errors.push(`receipt ${receipt.file}: ${firstLine(receipt)}`)
          else if (receipt === null || typeof receipt !== 'object' || Array.isArray(receipt))
            errors.push('receipt: not a JSON object')
          else receipts.push(receipt)
        }
        parts = partsOf(receipts, (part) => testsOfPart(part).map((test) => test.file), errors)
      } catch (error) {
        errors.push(`receipts: ${firstLine(error)}`)
      }
      try {
        const read = await source.readEvents()
        if (Array.isArray(read)) events = read
        else errors.push('events: not an array')
      } catch (error) {
        errors.push(`events: ${firstLine(error)}`)
      }
    }
    const inRangeNumbers = new Set(bugNumbers(inRange))
    const rework = reworkOf(windows, parts, agentsOf(agentRows, events))
    return {
      generatedAt: new Date(now).toISOString(),
      days,
      runs,
      daily: dailyRates(runs),
      fixes: fixCosts(
        bugs.filter((bug) => inRangeNumbers.has(bug.bug)),
        changeUnits,
        now,
      ).map((fix) => ({
        ...fix,
        source: inRange.find((row) => row.result === 'fail' && row.bug === String(fix.bug))?.source,
      })),
      windows,
      rework,
      reworkDaily: reworkDaily(rework),
      tile: mainTile(rows, bugs),
      errors,
    }
  }
  return { collect }
}

const USAGE = 'usage: node ui-run-metrics.mjs [--days <n>]'

if (isMain(import.meta.url)) {
  const args = process.argv.slice(2)
  const valid = args.length === 0 || (args.length === 2 && args[0] === '--days' && /^[1-9]\d*$/.test(args[1]))
  if (!valid) {
    console.error(USAGE)
    process.exit(2)
  }
  const data = await createCollector().collect(Date.now(), args.length === 2 ? Number(args[1]) : 14)
  console.log(JSON.stringify(data, null, 2))
}
