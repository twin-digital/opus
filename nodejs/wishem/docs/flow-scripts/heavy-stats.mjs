// Usage: node heavy-stats.mjs [<since, ISO time>] [--until <ISO time>]
// Summarizes /workspace/.agent/wishem/heavy-log.csv: calls, busy share, waits, time-limit failures, and the use of each slot.
// The light lane (`light` and `light-busy` rows) and the refusals (`refused` rows) have a line of their own and are not in the slot numbers.
// The CPU stops (`cpu-busy` rows) have the line `cpu stop`.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { STATE_DIR } from './state-dir.mjs'

const LOG = join(STATE_DIR, 'heavy-log.csv')
const TIME_LIMIT = 124
// A browser/UI run: the command runs a `test:ui` task or Playwright.
const BROWSER = /test:ui|playwright/i

const args = process.argv.slice(2)
const untilAt = args.indexOf('--until')
const until = untilAt === -1 ? Infinity : Date.parse(args[untilAt + 1] ?? '')
if (untilAt !== -1) args.splice(untilAt, 2)
const since = args[0] ? Date.parse(args[0]) : 0
if (Number.isNaN(since) || Number.isNaN(until)) {
  console.error('usage: node heavy-stats.mjs [<since, ISO time>] [--until <ISO time>]')
  process.exit(2)
}

if (!existsSync(LOG)) {
  console.log('no heavy log yet')
  process.exit(0)
}

const all = readFileSync(LOG, 'utf8')
  .split('\n')
  .slice(1)
  .filter(Boolean)
  .map((line) => {
    const [time, slot, wait, run, exit, slots, ...command] = line.split(',')
    return {
      at: Date.parse(time),
      slot,
      wait: Number(wait),
      run: Number(run),
      exit: Number(exit),
      slots: Number(slots),
      command: command.join(','),
    }
  })
  .filter((row) => row.at >= since && row.at < until)

// The light lane, the refusals (exit 2), and the CPU stops (`cpu-busy`, exit 75) have a line of their own. The slot numbers do not count their rows.
const isLight = (row) => row.slot === 'light' || row.slot === 'light-busy'
const isRefused = (row) => row.slot === 'refused'
const isStopped = (row) => row.slot === 'stopped'
const isCpuStop = (row) => row.slot === 'cpu-busy'
const rows = all.filter((row) => !isLight(row) && !isRefused(row) && !isStopped(row) && !isCpuStop(row))
const cpuRows = all.filter(isCpuStop)
const stoppedRows = all.filter(isStopped)
const lightRows = all.filter(isLight)
const refusedRows = all.filter(isRefused)

if (all.length === 0) {
  console.log('no heavy calls in the period')
  process.exit(0)
}

const quantile = (values, q) => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0
}
const sum = (list, key) => list.reduce((total, row) => total + row[key], 0)
const minutes = (ms) => (ms / 60000).toFixed(1)
const share = (part, all) => (all === 0 ? '-' : ((100 * part) / all).toFixed(1))
const limited = (list) => {
  const failed = list.filter((row) => row.exit === TIME_LIMIT).length
  return `${failed} of ${list.length} (${share(failed, list.length)} %)`
}

// The most light runs at one time. A row is written at the end of its run.
const peak = (list) => {
  const events = list.flatMap((row) => [
    [row.at - row.run, 1],
    [row.at, -1],
  ])
  events.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  let now = 0
  return events.reduce((top, [, step]) => Math.max(top, (now += step)), 0)
}

const printHeavy = () => {
  const ran = rows.filter((row) => row.slot !== 'busy')
  const busy = rows.filter((row) => row.slot === 'busy')
  const first = Math.min(...rows.map((row) => row.at))
  const last = Math.max(...rows.map((row) => row.at + row.run))
  const span = Math.max(last - first, 1)
  const waited = sum(rows, 'wait')
  const runTime = sum(ran, 'run')
  const browser = ran.filter((row) => BROWSER.test(row.command))
  const other = ran.filter((row) => !BROWSER.test(row.command))

  console.log(`period: ${new Date(first).toISOString()} to ${new Date(last).toISOString()}`)
  console.log(
    `calls: ${rows.length}, ran: ${ran.length}, busy (exit 75): ${busy.length} (${share(busy.length, rows.length)} %)`,
  )
  console.log(`slots now: ${rows.at(-1).slots}`)
  console.log(
    `wait before a run, seconds: median ${(
      quantile(
        ran.map((r) => r.wait),
        0.5,
      ) / 1000
    ).toFixed(1)}, p90 ${(
      quantile(
        ran.map((r) => r.wait),
        0.9,
      ) / 1000
    ).toFixed(1)}`,
  )
  // A busy call waited and ran nothing. Its wait is a part of the wait for a slot.
  console.log(
    `wait of all calls, minutes: ${minutes(waited)} (busy calls ${minutes(sum(busy, 'wait'))}), run: ${minutes(runTime)}, wait/run: ${runTime === 0 ? '-' : (waited / runTime).toFixed(2)}`,
  )
  console.log(
    `run time, seconds: median ${(
      quantile(
        ran.map((r) => r.run),
        0.5,
      ) / 1000
    ).toFixed(1)}, p90 ${(
      quantile(
        ran.map((r) => r.run),
        0.9,
      ) / 1000
    ).toFixed(1)}`,
  )
  console.log(
    `exit 124 (time limit): ${limited(ran)} of the runs; browser/UI: ${limited(browser)}; other: ${limited(other)}`,
  )
  for (const slot of [...new Set(ran.map((row) => row.slot))].sort()) {
    const used = ran.filter((row) => row.slot === slot).reduce((total, row) => total + row.run, 0)
    console.log(`slot ${slot}: in use ${share(used, span)} % of the period`)
  }
}

if (rows.length === 0) console.log('no heavy calls in the period')
else printHeavy()
if (lightRows.length > 0) {
  const lightRan = lightRows.filter((row) => row.slot === 'light')
  const lightBusy = lightRows.length - lightRan.length
  console.log(
    `light: ${lightRan.length} runs, busy (exit 75): ${lightBusy}, run time, seconds: median ${(
      quantile(
        lightRan.map((r) => r.run),
        0.5,
      ) / 1000
    ).toFixed(1)}, p90 ${(
      quantile(
        lightRan.map((r) => r.run),
        0.9,
      ) / 1000
    ).toFixed(1)}, exit 124: ${limited(lightRan)}, most at one time: ${peak(lightRan)}`,
  )
}
if (cpuRows.length > 0)
  console.log(`cpu stop (exit 75): ${cpuRows.length}, wait ${minutes(sum(cpuRows, 'wait'))} minutes`)
if (stoppedRows.length > 0)
  console.log(
    `stopped (late timer): ${stoppedRows.length} rows, ${minutes(sum(stoppedRows, 'run'))} minutes not counted`,
  )
if (refusedRows.length > 0) console.log(`refused (exit 2): ${refusedRows.length}`)
