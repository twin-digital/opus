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
