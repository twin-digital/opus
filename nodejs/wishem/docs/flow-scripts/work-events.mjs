// The writer of the work event lines (design: work-status-design.md, sections 3.2 and 3.4).
// File: `<state folder>/work/events-<UTC date>.jsonl`. Each event is one complete JSON line of at most 1 KB.
// One `appendFileSync` writes one line (the file opens with `O_APPEND`), so writers at one time do not mix lines.
// The date in the file name starts a new file each UTC day. There is no rotation by rename.
import { appendFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const MAX_LINE_BYTES = 1000
const REQUIRED = ['ev', 'by']
const OPTIONAL = [
  'issue',
  'pr',
  'milestone',
  'slot',
  'agent',
  'parent',
  'session',
  'tool_use_id',
  'role',
  'model',
  'next',
  'on',
  'why',
]
const ORDER = [
  't',
  'ev',
  'issue',
  'pr',
  'milestone',
  'slot',
  'agent',
  'parent',
  'session',
  'tool_use_id',
  'role',
  'model',
  'next',
  'on',
  'why',
  'by',
]
const NUMBERS = ['issue', 'pr', 'milestone']
export const SLOTS = ['implementation', 'fable', 'milestone', 'none']

/** Returns the path of the event file of the UTC day of `now` in the state folder `state`. */
export const eventFile = (state, now = new Date()) =>
  join(state, 'work', `events-${now.toISOString().slice(0, 10)}.jsonl`)

/** Returns the issue number of the line `Issue: #<n>` of a brief, or `undefined`. */
export const briefIssue = (brief) => {
  const found = /^[ \t]*Issue:[ \t]*#(\d+)[ \t]*$/m.exec(brief)
  return found === null ? undefined : Number(found[1])
}

const cut = (text, bytes) => {
  if (Buffer.byteLength(text) <= bytes) return text
  let out = text
  while (Buffer.byteLength(`${out}…`) > bytes)
    out = out.slice(0, -Math.max(1, Math.ceil((Buffer.byteLength(out) - bytes) / 4)))
  return `${out}…`
}

/**
 * Returns the event object for the fields. `t` comes from `now`, never from the fields.
 * Needs `ev` and `by`. Needs `issue`, except for `dispatched`, and for `returned`, which needs `agent` or `tool_use_id`.
 * `parent` is a string or null. `slot` is one of SLOTS. Cuts the `why` and `next` texts to fit 1 KB.
 */
export const eventLine = (fields, now = new Date()) => {
  for (const key of Object.keys(fields)) {
    if (!REQUIRED.includes(key) && !OPTIONAL.includes(key)) throw new Error(`event field "${key}" is not allowed`)
  }
  for (const key of REQUIRED) {
    if (typeof fields[key] !== 'string' || fields[key] === '') throw new Error(`event field "${key}" is missing`)
  }
  if (
    fields.ev === 'returned' ?
      fields.agent === undefined && fields.tool_use_id === undefined
    : fields.ev !== 'dispatched' && fields.issue === undefined
  )
    throw new Error(`event field "${fields.ev === 'returned' ? 'agent' : 'issue'}" is missing`)
  const entries = Object.entries(fields).filter(([, value]) => value !== undefined)
  for (const [key, value] of entries) {
    const bad =
      NUMBERS.includes(key) ? !Number.isInteger(value) || value < 1
      : key === 'parent' ? value !== null && typeof value !== 'string'
      : typeof value !== 'string' || (key === 'slot' && !SLOTS.includes(value)) || (key === 'session' && value === '')
    if (bad) throw new Error(`event field "${key}" has a wrong type`)
  }
  const line = { t: now.toISOString().replace(/\.\d+Z$/, 'Z'), ...Object.fromEntries(entries) }
  const ordered = () => Object.fromEntries(ORDER.filter((key) => key in line).map((key) => [key, line[key]]))
  for (const key of ['why', 'next', 'on']) {
    const over = Buffer.byteLength(JSON.stringify(ordered())) - MAX_LINE_BYTES
    if (over > 0 && typeof line[key] === 'string')
      line[key] = cut(line[key], Math.max(0, Buffer.byteLength(line[key]) - over - 8))
  }
  const result = ordered()
  if (Buffer.byteLength(JSON.stringify(result)) > MAX_LINE_BYTES) throw new Error('the event line is longer than 1 KB')
  return result
}

/** Appends one event line to the file of the day in the event folder `dir` (`<state folder>/work`). Returns the event object. */
export const appendEventTo = (dir, fields, now = new Date()) => {
  const line = eventLine(fields, now)
  mkdirSync(dir, { recursive: true })
  appendFileSync(join(dir, `events-${now.toISOString().slice(0, 10)}.jsonl`), `${JSON.stringify(line)}\n`)
  return line
}

/** Appends one event line to the file of the day in the state folder `state`. Returns the event object. */
export const appendEvent = (state, fields, now = new Date()) => appendEventTo(join(state, 'work'), fields, now)

export const HAND_OFF_MAX_AGE_MS = 15 * 60 * 1000
const handOffFile = (state, issue, role) => join(state, 'work', 'next', `${issue}-${role}.json`)

/** Writes the hand-off file `work/next/<issue>-<role>.json` (`{ t, next }`) for the `dispatched` line of the hook. */
export const writeHandOff = (state, { issue, role, next }, now = new Date()) => {
  mkdirSync(join(state, 'work', 'next'), { recursive: true })
  writeFileSync(handOffFile(state, issue, role), `${JSON.stringify({ t: now.toISOString(), next })}\n`)
}

/** Deletes the hand-off file of the issue and the role. */
export const clearHandOff = (state, { issue, role }) => rmSync(handOffFile(state, issue, role), { force: true })

/**
 * Reads the hand-off file of the issue and the role one time, and deletes it. Returns the `next` text,
 * or `undefined` when there is no file, or when the file is older than 15 minutes, or is not valid.
 */
export const takeHandOff = (state, issue, role, now = new Date()) => {
  const file = handOffFile(state, issue, role)
  let text
  try {
    text = readFileSync(file, 'utf8')
  } catch {
    return undefined
  }
  rmSync(file, { force: true })
  const { t, next } = JSON.parse(text)
  const age = now.getTime() - Date.parse(t)
  return typeof next === 'string' && next !== '' && age >= 0 && age <= HAND_OFF_MAX_AGE_MS ? next : undefined
}

/** Returns the number of the first `PR <n>` or `PR #<n>` of a text, or `undefined`. */
export const textPr = (text) => {
  const found = /\b(?:PRs?|pull request)[ \t:]*#?(\d+)\b/i.exec(text ?? '')
  return found === null ? undefined : Number(found[1])
}

/** Returns the first `#<n>` of a text that is not the number of a `PR <n>`, or `undefined`. */
export const textIssue = (text) => {
  const found = /(?<!\b(?:PRs?|pull request)[ \t:]*)#(\d+)\b/i.exec(text ?? '')
  return found === null ? undefined : Number(found[1])
}

export const TOKEN_USE_TITLE = '[WSH] Token use'

/**
 * Returns the milestone number of an issue from the cache `work/github.json`, or `undefined`.
 * With no issue (or an issue that has no milestone) and `tokenUse`, it returns the number of the milestone `[WSH] Token use`.
 */
export const cachedMilestone = (state, issue, tokenUse = false) => {
  let data
  try {
    data = JSON.parse(readFileSync(join(state, 'work', 'github.json'), 'utf8')).data
  } catch {
    return undefined
  }
  const list = (value) => (Array.isArray(value) ? value : [])
  const found = [...list(data?.openIssues), ...list(data?.closedIssues)].find((entry) => entry?.number === issue)
  const number = found?.milestone?.number
  if (Number.isInteger(number)) return number
  const title = list(data?.milestones).find((entry) => entry?.title === TOKEN_USE_TITLE)
  return tokenUse && Number.isInteger(title?.number) ? title.number : undefined
}
