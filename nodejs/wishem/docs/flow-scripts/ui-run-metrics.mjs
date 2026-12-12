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
