// Purpose: data of the Metrics tab about the periodic UI runs of main (runs, failure rate).
// Usage: node ui-run-metrics.mjs [--days <n>]
// The functions are pure: they take `now` and never read the clock.
const DAY_MS = 86_400_000

/** Returns the runs of the last `days` days, oldest first. `now` is in ms (`Date.now()`). `rows` come from `parseRows` of `ui-sweep.mjs`. */
export const runSeries = (rows, now, days = 14) => {
  const from = now - days * DAY_MS
  return rows
    .filter((row) => Date.parse(row.time) >= from)
    .map((row) => ({
      time: row.time,
      sha: row.sha,
      result: row.result,
      bug: row.bug ?? '',
      specs: new Set((row.failing_specs ?? '').split(';').filter((spec) => spec !== '')).size,
    }))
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
const oneDecimal = (value) => Math.round(value * 10) / 10

/** Returns the distinct bug numbers of the `fail` rows with a digits-only bug cell, in row order. */
export const bugNumbers = (rows) => [
  ...new Set(rows.filter((row) => row.result === 'fail' && /^\d+$/.test(row.bug ?? '')).map((row) => Number(row.bug))),
]

/** Returns the `Bug` of `GET issues/<n>` and `GET issues/<n>/timeline`. The fix is the earliest merge at or after `created_at`. */
export const fixOf = (issue, timeline) => {
  const created = Date.parse(issue.created_at)
  let fix = null
  for (const event of timeline) {
    if (event.event !== 'cross-referenced') continue
    const source = event.source?.issue
    const mergedAt = source?.pull_request?.merged_at
    if (!mergedAt || Date.parse(mergedAt) < created) continue
    if (fix === null || Date.parse(mergedAt) < Date.parse(fix.mergedAt)) fix = { pr: source.number, mergedAt }
  }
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
    const row = changeUnits.find((unit) => unit.key === String(bug.bug))
    return { ...bug, hours, openHours, units: row ? Math.round(row.weighted * 100) / 100 : 0 }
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
    const specs = [...new Set(own.flatMap((row) => (row.failing_specs ?? '').split(';').filter((spec) => spec !== '')))]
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

/** Returns the failed UI parts of the receipts that have a change number. `specsOfPart(part)` gives the spec files. */
export const partsOf = (receipts, specsOfPart) =>
  receipts.flatMap((receipt) =>
    (receipt.parts ?? []).flatMap((part) => {
      if (part.kind !== 'ui' || part.result !== 'failed') return []
      const match = /^(\d+)-/.exec(
        String(part.worktree ?? '')
          .split('/')
          .pop(),
      )
      if (!match) return []
      return [
        {
          change: Number(match[1]),
          start: part.start,
          minutes: oneDecimal((part.durationMs ?? 0) / MIN_MS),
          specs: [...new Set(specsOfPart(part))],
        },
      ]
    }),
  )

/** Returns the gate-runner and fixer agents of the `--by agent` rows. The role and the change come from the `dispatched` events. */
export const agentsOf = (rows, events) => {
  const dispatched = new Map()
  for (const event of events) {
    if (
      event.ev === 'dispatched' &&
      (event.role === 'gate-runner' || event.role === 'fixer') &&
      event.agent !== undefined
    )
      dispatched.set(event.agent, event)
  }
  return rows.flatMap((row) => {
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
  if (newest.result === 'pass') return { state: 'green', since: newest.time, bug: null, sha: newest.sha }
  let start = decided.length - 1
  while (start > 0 && decided[start - 1].result === 'fail') start -= 1
  const bug = newest.bug ?? ''
  const fixed = bugs.some((entry) => String(entry.bug) === bug && entry.mergedAt)
  return {
    state: fixed ? 'fix-merged' : 'red',
    since: decided[start].time,
    bug: bug === '' ? null : bug,
    sha: newest.sha,
  }
}
