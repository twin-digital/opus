// Records the utilization of the weekly limit that the owner reports, and compares it with the time of the week and the tokens.
// Usage:
//   node usage-report.mjs add <percent> [--at <ISO time>] [--note <text>] [--issue <number>]
//   node usage-report.mjs status [--json]
// The week starts on Sunday at 01:00 UTC (the reset of the limit). The target is 100 % at the end of the week.
// `status` ends with exit code 3 when the last report is more than 8 hours old.
import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = join(homedir(), '.local', 'state', 'wishem')
const file = join(dir, 'utilization.csv')
const HOUR = 3600 * 1000
const WEEK = 7 * 24 * HOUR
const DUE_HOURS = 8

const args = process.argv.slice(2)
const option = (name) => {
  const i = args.indexOf(`--${name}`)
  return i === -1 ? undefined : args[i + 1]
}

/** The start of the week of the limit that holds `t`: the last Sunday 01:00 UTC at or before `t`. */
const weekStart = (t) => {
  const d = new Date(t)
  const start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - d.getUTCDay(), 1)
  return start > t ? start - WEEK : start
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
  : []

/** The totals of `token-log.mjs` between two times. */
const tokens = (since, until) => {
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
      '--json',
    ],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  )
  return JSON.parse(out)
}

const command = args[0]
if (command === 'add') {
  const percent = Number(args[1])
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
    console.error(
      'usage: node usage-report.mjs add <percent 0-100> [--at <ISO time>] [--note <text>] [--issue <number>]',
    )
    process.exit(2)
  }
  const at = option('at') ? new Date(option('at')).toISOString() : new Date().toISOString()
  if (!existsSync(file)) {
    mkdirSync(dir, { recursive: true })
    appendFileSync(file, 'reported_at,percent,issue,note\n')
  }
  appendFileSync(file, `${at},${percent},${option('issue') ?? ''},${(option('note') ?? '').replaceAll('\n', ' ')}\n`)
  console.log(`recorded ${percent} % at ${at}`)
} else if (command === 'status') {
  const now = Date.now()
  const start = weekStart(now)
  const elapsed = ((now - start) / WEEK) * 100
  const week = reports().filter((r) => r.at >= start)
  const last = reports().at(-1)
  const hoursSince = last ? (now - last.at) / HOUR : Infinity
  const due = hoursSince > DUE_HOURS
  const weekTokens = tokens(start, now)
  const points = week.map((r) => {
    const t = tokens(start, r.at).total
    return { ...r, atIso: new Date(r.at).toISOString(), output: t.output, cacheWrite: t.cacheWrite }
  })
  const latest = points.at(-1)
  const result = {
    now: new Date(now).toISOString(),
    weekStart: new Date(start).toISOString(),
    weekEnd: new Date(start + WEEK).toISOString(),
    elapsedPercent: Number(elapsed.toFixed(1)),
    lastReport:
      last ?
        { at: new Date(last.at).toISOString(), percent: last.percent, hoursSince: Number(hoursSince.toFixed(1)) }
      : null,
    reportDue: due,
    pace: latest ? Number((latest.percent - ((latest.at - start) / WEEK) * 100).toFixed(1)) : null,
    weekTokens: {
      byModel: weekTokens.rows.map((r) => ({
        model: r.key,
        output: r.output,
        cacheWrite: r.cacheWrite,
        cacheRead: r.cacheRead,
      })),
      total: weekTokens.total,
    },
    reports: points,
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
        `week ${m.model}: output ${k(m.output)}, cache write ${k(m.cacheWrite)}, cache read ${k(m.cacheRead)}`,
      )
    for (const p of points)
      console.log(
        `report ${p.atIso}: ${p.percent} %, output ${k(p.output)}, cache write ${k(p.cacheWrite)} since the week start`,
      )
  }
  process.exit(due ? 3 : 0)
} else {
  console.error('usage: node usage-report.mjs add <percent> [...] | status [--json]')
  process.exit(2)
}
