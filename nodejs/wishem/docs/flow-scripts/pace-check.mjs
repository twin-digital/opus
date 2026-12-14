// The step rule of the pace check: two inputs give one step for the soft caps.

/** The step for each window band (row) and week band (column). */
export const STEPS = {
  high: { ahead: 'down', even: 'down', behind: 'none', unknown: 'down' },
  on: { ahead: 'down', even: 'none', behind: 'up', unknown: 'none' },
  low: { ahead: 'none', even: 'up', behind: 'up', unknown: 'up' },
}

const WEEK_BAND_POINTS = 3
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

/** { implementers, total } */
export const nextCaps = (earlier, hard, step) => {
  const next = (kind) => Math.min(hard[kind], Math.max(1, earlier[kind] + DELTAS[step]))
  return { implementers: next('implementers'), total: next('total') }
}

/** The soft caps of the last row, or null. */
export const lastSoftCaps = (text) => {
  const last = text
    .split('\n')
    .filter((line) => line.trim() !== '')
    .at(-1)
  const cells = last?.split(',') ?? []
  const [implementers, total] = [cells[4], cells[5]].map((cell) => (/^\d+$/.test(cell ?? '') ? Number(cell) : 0))
  return implementers >= 1 && total >= 1 ? { implementers, total } : null
}
