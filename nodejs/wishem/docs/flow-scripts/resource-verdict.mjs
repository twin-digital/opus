// The resource verdicts: the one reader of the last row of `resources.csv`. `capacity.mjs` prints them and
// `dispatch-check.mjs` uses the stop reasons. No other reader picks a column of the resource log.

/** The CPU limit of a start of a gate run, in percent of `cpu_pct`. */
export const GATE_CPU_PCT = 75

const INVALID = 'resource log line not valid'
const MAX_FUTURE_MS = 5000
const finiteCell = (cell) => cell !== undefined && cell.trim() !== '' && Number.isFinite(Number(cell))

/**
 * Reads the last row of the resource log. Returns `{ fault }` with a text, or `{ ageMs, anonMb, maxMb, anonPct, cpuPct, psi }`.
 * `cpuPct` is `undefined` when the column or the cell is not valid.
 */
export const readRow = (csv, now) => {
  const lines = (csv ?? '').split('\n').filter((entry) => entry !== '')
  if (lines.length < 2) return { fault: 'resource log has no data' }
  const header = lines[0].split(',')
  const cells = lines.at(-1).split(',')
  if (cells.length !== header.length) return { fault: INVALID }
  const field = (name) => (header.includes(name) ? cells[header.indexOf(name)] : undefined)
  const ageMs = now - Date.parse(field('time') ?? '')
  if (!Number.isFinite(ageMs) || ageMs < -MAX_FUTURE_MS) return { fault: INVALID }
  const names = ['anon_mb', 'mem_max_mb', 'mem_psi_some60']
  if (!names.every((name) => finiteCell(field(name))) || Number(field('mem_max_mb')) <= 0) return { fault: INVALID }
  const anonMb = Number(field('anon_mb'))
  const maxMb = Number(field('mem_max_mb'))
  return {
    ageMs,
    anonMb,
    maxMb,
    anonPct: Math.round((1000 * anonMb) / maxMb) / 10,
    cpuPct: finiteCell(field('cpu_pct')) ? Number(field('cpu_pct')) : undefined,
    psi: Number(field('mem_psi_some60')),
  }
}

/** Returns the reasons that stop a dispatch of an agent: the log age, the anon memory, the memory pressure. */
export const logReasons = (csv, now, stops) => {
  const row = readRow(csv, now)
  if (row.fault !== undefined) return [row.fault]
  const reasons = []
  if (row.ageMs > stops.maxLogAgeMinutes * 60_000) reasons.push(`log is ${Math.floor(row.ageMs / 60_000)} min old`)
  if (row.anonPct >= stops.anonPct) reasons.push(`anon memory ${row.anonPct} %`)
  if (row.psi >= stops.memoryPsi) reasons.push(`memory pressure ${row.psi}`)
  return reasons
}

/**
 * Returns the lines of the report: the memory, the CPU, the UI containers, and a verdict for the UI start, the gate
 * start, and the agent start. `containers` is the count of `wishem-playwright*` containers, or `undefined` when unknown.
 */
export const resourceReport = ({ csv, now, limits, containers }) => {
  const { stops, caps } = limits
  const row = readRow(csv, now)
  const stale = row.fault === undefined && row.ageMs > stops.maxLogAgeMinutes * 60_000
  const logOk = row.fault === undefined && !stale
  const memoryOk = logOk && row.anonPct < stops.anonPct
  const cpuOk = logOk && row.cpuPct !== undefined && row.cpuPct <= GATE_CPU_PCT
  const uiOk = containers !== undefined && containers < caps.uiRuns
  const agentOk = logReasons(csv, now, stops).length === 0
  const yn = (ok) => (ok ? 'yes' : 'no')
  const ok = (value) => (value ? 'ok' : 'stop')
  const logNote = row.fault ?? (stale ? `log is ${Math.floor(row.ageMs / 60_000)} min old` : undefined)
  return [
    row.fault === undefined ?
      `MEMORY anon ${row.anonPct} % (${row.anonMb} of ${row.maxMb} MB), stop at ${stops.anonPct} %: ${ok(memoryOk)}`
    : `MEMORY unknown (${row.fault}): stop`,
    row.cpuPct === undefined ?
      'CPU unknown (no cpu_pct in the last row): stop'
    : `CPU ${row.cpuPct} %, gate limit ${GATE_CPU_PCT} %: ${ok(cpuOk)}`,
    containers === undefined ?
      `UI containers unknown (docker gives no answer), uiRuns ${caps.uiRuns}: stop`
    : `UI containers ${containers} of uiRuns ${caps.uiRuns}: ${ok(uiOk)}`,
    `UI START ${yn(uiOk && memoryOk)} (rule: containers below uiRuns, memory below stops.anonPct, log at most ${stops.maxLogAgeMinutes} min old)`,
    `GATE START ${yn(cpuOk && memoryOk)} (rule: CPU at or below ${GATE_CPU_PCT} %, memory below stops.anonPct, log at most ${stops.maxLogAgeMinutes} min old)`,
    `AGENT START ${yn(agentOk)} (rule: dispatch-check resource stop: memory below stops.anonPct, memory pressure below stops.memoryPsi, log at most ${stops.maxLogAgeMinutes} min old)`,
    ...(logNote === undefined ? [] : [`LOG ${logNote}`]),
  ]
}
