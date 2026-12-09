// Records the utilization of the weekly limit that the owner reports, and compares it with the time of the week and the tokens.
// Usage:
//   node usage-report.mjs add <percent> [--at <ISO time>] [--note <text>] [--issue <number>]
//   node usage-report.mjs status [--json]
// The week starts on Saturday at 19:00 America/Chicago (the reset of the limit). The target is 100 % at the end of the week.
// `status` gives the weighted units of `token-log.mjs` for each report and the units per point between two reports.
// `status` ends with exit code 3 when no report exists, or the last report is more than 8 hours old.
// The environment variable WISHEM_UTILIZATION_FILE sets the path of the log (default /workspace/.agent/wishem/utilization.csv).
// The environment variable WISHEM_NOW (an ISO time) sets the time of `status`. Only tests set it.
import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { STATE_DIR, requireStateDir } from './state-dir.mjs'
import { nextSaturdayCt, weekStartCt } from './week.mjs'

if (!process.env.WISHEM_UTILIZATION_FILE) requireStateDir('usage-report')
const file = process.env.WISHEM_UTILIZATION_FILE ?? join(STATE_DIR, 'utilization.csv')
const dir = dirname(file)
const HOUR = 3600 * 1000
const DUE_HOURS = 8

const args = process.argv.slice(2)
const option = (name) => {
  const i = args.indexOf(`--${name}`)
  return i === -1 ? undefined : args[i + 1]
}

const reports = () =>
  existsSync(file) ?
    readFileSync(file, 'utf8')
      .split('\n')
      .slice(1)
      .filter(Boolean)
      .map((line) => {
        const [at, percent, issue, ...note] = line.split(',')
        return { at: Date.parse(at), percent: Number(percent), issue, note: note.join(',') }
      })
      .filter((r) => !Number.isNaN(r.at) && Number.isFinite(r.percent))
      .sort((a, b) => a.at - b.at)
  : []

/** The totals of `token-log.mjs` between two times, with the cumulative tokens up to each time of `upTo`. One scan. */
const tokens = (since, until, upTo) => {
  const script = join(dirname(fileURLToPath(import.meta.url)), 'token-log.mjs')
  const out = execFileSync(
    process.execPath,
    [
      script,
      '--by',
      'model',
      '--since',
      new Date(since).toISOString(),
      '--until',
      new Date(until).toISOString(),
      ...(upTo.length ? ['--cumulative-at', upTo.map((t) => new Date(t).toISOString()).join(',')] : []),
      '--json',
    ],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  )
  return JSON.parse(out)
}

const command = args[0]
if (command === 'add') {
  const percent = args[1]?.trim() ? Number(args[1]) : NaN
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
    console.error(
      'usage: node usage-report.mjs add <percent 0-100> [--at <ISO time>] [--note <text>] [--issue <number>]',
    )
    process.exit(2)
  }
  const atTime = option('at') === undefined ? Date.now() : Date.parse(option('at'))
  if (Number.isNaN(atTime)) {
    console.error(`invalid time for --at: ${option('at')}`)
    process.exit(2)
  }
  const at = new Date(atTime).toISOString()
  if (!existsSync(file)) {
    mkdirSync(dir, { recursive: true })
    appendFileSync(file, 'reported_at,percent,issue,note\n')
  }
  appendFileSync(
    file,
    `${at},${percent},${option('issue') ?? ''},${(option('note') ?? '').replaceAll(/[\n,]/g, ' ')}\n`,
  )
  console.log(`recorded ${percent} % at ${at}`)
} else if (command === 'status') {
  const now = process.env.WISHEM_NOW ? Date.parse(process.env.WISHEM_NOW) : Date.now()
  if (Number.isNaN(now)) {
    console.error(`invalid WISHEM_NOW: ${process.env.WISHEM_NOW}`)
    process.exit(2)
  }
  const start = weekStartCt(now)
  const end = nextSaturdayCt(now)
  const elapsed = ((now - start) / (end - start)) * 100
  const all = reports()
  const week = all.filter((r) => r.at >= start)
  const last = all.at(-1)
  const hoursSince = last ? (now - last.at) / HOUR : Infinity
  const due = hoursSince > DUE_HOURS
  const weekTokens = tokens(
    start,
    now,
    week.map((r) => r.at),
  )
  const points = week.map((r, i) => ({
    ...r,
    atIso: new Date(r.at).toISOString(),
    output: weekTokens.cumulative[i].output,
    cacheWrite: weekTokens.cumulative[i].cacheWrite,
    weighted: weekTokens.cumulative[i].weighted,
  }))
  // Units per point of utilization between two reports. A step of less than 2 points is too coarse (whole percents).
  const intervals = points.slice(1).map((p, i) => {
    const prev = points[i]
    const points_ = p.percent - prev.percent
    const units = p.weighted - prev.weighted
    return {
      from: prev.atIso,
      to: p.atIso,
      points: points_,
      units: Number(units.toFixed(1)),
      unitsPerPoint: points_ >= 2 ? Number((units / points_).toFixed(1)) : null,
    }
  })
  const latest = points.at(-1)
  const result = {
    now: new Date(now).toISOString(),
    weekStart: new Date(start).toISOString(),
    weekEnd: new Date(end).toISOString(),
    elapsedPercent: Number(elapsed.toFixed(1)),
    lastReport:
      last ?
        { at: new Date(last.at).toISOString(), percent: last.percent, hoursSince: Number(hoursSince.toFixed(1)) }
      : null,
    reportDue: due,
    pace: latest ? Number((latest.percent - ((latest.at - start) / (end - start)) * 100).toFixed(1)) : null,
    weekTokens: {
      byModel: weekTokens.rows.map((r) => ({
        model: r.key,
        output: r.output,
        cacheWrite: r.cacheWrite,
        cacheRead: r.cacheRead,
        weighted: Number(r.weighted.toFixed(1)),
      })),
      total: weekTokens.total,
    },
    reports: points,
    intervals,
  }
  if (args.includes('--json')) console.log(JSON.stringify(result, null, 2))
  else {
    const k = (n) => `${(n / 1e6).toFixed(1)}M`
    console.log(`week ${result.weekStart} .. ${result.weekEnd}, ${result.elapsedPercent} % of the week has passed`)
    console.log(
      last ?
        `last report: ${last.percent} % at ${result.lastReport.at} (${result.lastReport.hoursSince} h ago)${due ? ' — a report is due' : ''}`
      : 'no report yet — a report is due',
    )
    if (result.pace !== null)
      console.log(
        `pace at the last report: ${result.pace > 0 ? '+' : ''}${result.pace} points against an even use of the week`,
      )
    for (const m of result.weekTokens.byModel)
      console.log(
        `week ${m.model}: output ${k(m.output)}, cache write ${k(m.cacheWrite)}, cache read ${k(m.cacheRead)}, weighted ${m.weighted}`,
      )
    for (const p of points)
      console.log(
        `report ${p.atIso}: ${p.percent} %, output ${k(p.output)}, cache write ${k(p.cacheWrite)}, weighted ${p.weighted.toFixed(1)} since the week start`,
      )
    for (const v of intervals)
      console.log(
        `interval ${v.from} .. ${v.to}: +${v.points} points, ${v.units} units${v.unitsPerPoint === null ? ' (too few points for a rate)' : `, ${v.unitsPerPoint} units per point`}`,
      )
  }
  process.exit(due ? 3 : 0)
} else {
  console.error('usage: node usage-report.mjs add <percent> [...] | status [--json]')
  process.exit(2)
}
