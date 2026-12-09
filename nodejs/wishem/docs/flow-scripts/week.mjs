// The week of the weekly usage limit: it starts each Saturday at 19:00 in America/Chicago (CST and CDT).
const HOUR = 3_600_000
const ZONE = 'America/Chicago'

const zoneParts = (ms) =>
  Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: ZONE,
      hourCycle: 'h23',
      weekday: 'short',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    })
      .formatToParts(ms)
      .map(({ type, value }) => [type, value]),
  )

const zoneOffset = (ms) => {
  const p = zoneParts(ms)
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000
}

/** The first Saturday 19:00 in America/Chicago after `now` (a time in ms). */
export const nextSaturdayCt = (now = Date.now()) => {
  for (let day = 0; day <= 7; day++) {
    const p = zoneParts(now + day * 24 * HOUR)
    if (p.weekday !== 'Sat') continue
    const local = Date.UTC(p.year, p.month - 1, p.day, 19)
    const target = local - zoneOffset(local - zoneOffset(local))
    if (target > now) return target
  }
}

/** The last Saturday 19:00 in America/Chicago at or before `now` (a time in ms). */
export const weekStartCt = (now = Date.now()) => {
  let start = nextSaturdayCt(now - 8 * 24 * HOUR)
  for (let next; (next = nextSaturdayCt(start)) <= now;) start = next
  return start
}
