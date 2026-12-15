// The files of the control folder: rules, due items, limits, switches, the change log, and the notes for #521.
import { spawnSync } from 'node:child_process'
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { basename, join } from 'node:path'
import { format, list, parse } from './frontmatter.mjs'
import { milestoneFaults, milestonesFile } from './milestone-control.mjs'
import { DEFAULT_LIMITS, loadLimits } from './limits.mjs'
import { STATE_DIR } from './state-dir.mjs'

export { STATE_DIR }
export const CONTROL = join(STATE_DIR, 'control')
export const RULES = join(CONTROL, 'rules')
export const DUE = join(CONTROL, 'due')
export const LIMITS = join(CONTROL, 'limits.json')
export const SWITCHES = ['hold', 'hook-off']
const NOTES_ISSUE = 'repos/twin-digital/opus/issues/521/comments'

export const now = () => new Date().toISOString().replace(/\.\d+Z$/, 'Z')

/** Writes a file through a temporary file and a rename, so that a reader never gets a part of it. */
export const writeAtomic = (path, text) => {
  const temp = `${path}.tmp-${process.pid}`
  writeFileSync(temp, text)
  renameSync(temp, path)
}

const TARGETS = ['brief', 'lead', 'both']
const time = (text) =>
  /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?Z$/.test(text) ? Date.parse(text.replace(/T(\d\d:\d\d)Z$/, 'T$1:00Z')) : NaN
export const parseTime = time

/** Reads each Markdown file of a folder. A file that does not parse gives `{ file, error }`. */
export const readDocs = (folder) =>
  existsSync(folder) ?
    readdirSync(folder)
      .filter((name) => name.endsWith('.md'))
      .sort()
      .map((name) => {
        const file = join(folder, name)
        try {
          return { file, ...parse(readFileSync(file, 'utf8')) }
        } catch (error) {
          return { file, error: error.message }
        }
      })
  : []

/** Returns the faults of one rule. */
export const ruleFaults = ({ file, meta, body, error }) => {
  if (error) return [error]
  const faults = []
  if (!/^R-\d{3}$/.test(meta.id ?? '')) faults.push('id is not R-<3 digits>')
  else if (!basename(file).startsWith(`${meta.id}-`) && basename(file) !== `${meta.id}.md`)
    faults.push('the file name does not start with the id')
  if (!meta.title) faults.push('no title')
  if (!TARGETS.includes(meta.to)) faults.push(`to is not one of ${TARGETS.join(', ')}`)
  if (meta.to !== 'lead' && list(meta.roles).length === 0) faults.push('no roles (use "all" or a list)')
  if (Number.isNaN(time(meta.since ?? ''))) faults.push('since is not a time such as 2026-12-08T20:10Z')
  if (!meta.source) faults.push('no source')
  if (meta.until !== 'none' && Number.isNaN(time(meta.until ?? ''))) faults.push('until is not "none" and not a time')
  if (!body) faults.push('no rule text in the body')
  return faults
}

const DURATION = /^(\d+)(m|h|d)$/
/** Returns the milliseconds of `30m`, `8h`, or `2d`, else NaN. */
export const duration = (text) => {
  const match = DURATION.exec(text ?? '')
  return match ? Number(match[1]) * { m: 60_000, h: 3_600_000, d: 86_400_000 }[match[2]] : NaN
}

/** Returns the faults of one due item. */
export const dueFaults = ({ file, meta, body, error }) => {
  if (error) return [error]
  const faults = []
  if (!/^[a-z][a-z0-9-]*$/.test(meta.id ?? '')) faults.push('id is not a lower-case name')
  else if (basename(file) !== `${meta.id}.md`) faults.push('the file name is not <id>.md')
  if ('every' in meta === 'at' in meta) faults.push('give one of "every" (30m, 8h, 2d) and "at" (a time)')
  if ('every' in meta && Number.isNaN(duration(meta.every))) faults.push('every is not such as 30m, 8h, or 2d')
  if ('at' in meta && Number.isNaN(time(meta.at))) faults.push('at is not a time such as 2026-12-13T00:00Z')
  if ('since' in meta && Number.isNaN(time(meta.since))) faults.push('since is not a time such as 2026-12-13T00:00:00Z')
  if (!['true', 'false'].includes(meta.on)) faults.push('on is not true or false')
  if (!body) faults.push('no text in the body')
  return faults
}

export const readRules = () => readDocs(RULES)
export const readDue = () => readDocs(DUE)
export const readLimits = () => JSON.parse(readFileSync(LIMITS, 'utf8'))

/** Returns the rules that apply: `target` is `brief` (for one role) or `lead`. A rule past its `until` time does not apply. */
export const rulesFor = (target, role, at = Date.now()) =>
  readRules().filter(
    (rule) =>
      !rule.error &&
      ruleFaults(rule).length === 0 &&
      (rule.meta.to === target || rule.meta.to === 'both') &&
      (rule.meta.until === 'none' || time(rule.meta.until) > at) &&
      (target === 'lead' || list(rule.meta.roles).includes('all') || list(rule.meta.roles).includes(role)),
  )

/** Returns the block that the hook adds to a brief of the role. */
export const briefBlock = (role) => {
  const rules = rulesFor('brief', role)
  return rules.length === 0 ?
      ''
    : `Rules of the owner (they apply to this task):\n${rules.map((rule) => `- ${rule.meta.id} ${rule.meta.title}: ${rule.body.replace(/\s*\n\s*/g, ' ')}`).join('\n')}`
}

/** Returns each fault of the control folder as `<file>: <fault>`. */
export const checkControl = () => {
  const faults = []
  const seen = new Map()
  for (const [docs, test] of [
    [readRules(), ruleFaults],
    [readDue(), dueFaults],
  ]) {
    for (const doc of docs) {
      for (const fault of test(doc)) faults.push(`${doc.file}: ${fault}`)
      const id = doc.meta?.id
      if (id && seen.has(id)) faults.push(`${doc.file}: the id ${id} is also in ${seen.get(id)}`)
      else if (id) seen.set(id, doc.file)
    }
  }
  try {
    const limits = readLimits()
    const numbers = (value, path) => {
      for (const [key, item] of Object.entries(value)) {
        if (item && typeof item === 'object') numbers(item, `${path}${key}.`)
        else if (typeof item === 'number' && !(item >= 0)) faults.push(`${LIMITS}: ${path}${key} is below 0`)
      }
    }
    // loadLimits checks the caps, the stops, the heavy slots, and the gate switches.
    const { caps: _caps, stops: _stops, heavySlots: _slots, gates: _gates, ...others } = limits
    for (const fault of loadLimits(LIMITS).faults) faults.push(`${LIMITS}: ${fault}`)
    numbers(others, '')
    for (const key of ['caps', 'stops', 'pace'])
      if (typeof limits[key] !== 'object') faults.push(`${LIMITS}: no object "${key}"`)
  } catch (error) {
    faults.push(`${LIMITS}: ${error.message}`)
  }
  for (const fault of milestoneFaults()) faults.push(`${milestonesFile()}: ${fault}`)
  return faults
}

const PRIVATE = [
  [/(^|[\s`'"(])\/(workspace|home|creds|tmp|usr|etc|var|root|mnt|opt)\//, 'a local path'],
  [/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/, 'an IP address'],
  [/\b[\w-]+\.(local|lan|internal|home|corp)\b/i, 'a host name'],
  [
    /\b(gh[pousr]_|github_pat_|sk-|xox[bap]-|AKIA)[\w-]{8,}|x-access-token|\b(?=[A-Za-z0-9]*\d)(?=[A-Za-z0-9]*[A-Za-z])[A-Za-z0-9]{32,}\b/,
    'a text that looks like a key',
  ],
]
/** Returns what makes a text not fit for a public issue, or `null`. */
export const scrub = (text) => PRIVATE.find(([pattern]) => pattern.test(text))?.[1] ?? null

/** Adds one line to `changes.log`. */
export const logChange = (who, what) => {
  mkdirSync(CONTROL, { recursive: true })
  appendFileSync(join(CONTROL, 'changes.log'), `${now()} ${who}: ${what.replace(/\s*\n\s*/g, ' ')}\n`)
}

const PENDING = join(CONTROL, 'pending-notes')
const post = (text) =>
  process.env.WISHEM_NO_GITHUB ?
    false
  : spawnSync('gh', ['api', '--method', 'POST', NOTES_ISSUE, '-f', `body=${text}`, '--silent'], {
      env: { ...process.env, GH_ORG: 'twin-digital' },
      timeout: 20_000,
    }).status === 0

/**
 * Posts a note on Process notes (#521). Returns `posted`, `queued` (GitHub did not answer; the note waits in
 * `pending-notes/`), or `refused: <cause>` (the text is not fit for a public issue).
 */
export const note = (text) => {
  const cause = scrub(text)
  if (cause) return `refused: the note holds ${cause}`
  if (post(text)) return 'posted'
  mkdirSync(PENDING, { recursive: true })
  writeAtomic(join(PENDING, `${now().replaceAll(':', '-')}-${process.pid}.txt`), text)
  return 'queued'
}

/** Posts the notes that wait. Returns `{ posted, left }`. */
export const flushNotes = () => {
  const files =
    existsSync(PENDING) ?
      readdirSync(PENDING)
        .filter((name) => name.endsWith('.txt'))
        .sort()
    : []
  let posted = 0
  for (const name of files) {
    if (!post(readFileSync(join(PENDING, name), 'utf8'))) break
    rmSync(join(PENDING, name))
    posted += 1
  }
  return { posted, left: files.length - posted }
}
export const pendingNotes = () =>
  existsSync(PENDING) ? readdirSync(PENDING).filter((name) => name.endsWith('.txt')).length : 0

/**
 * Records one change of the control folder: a line in `changes.log` and a note on #521. The note holds `detail`
 * only when the detail is fit for a public issue. Throws when the control folder has a fault.
 */
export const commit = (who, what, detail = '') => {
  const faults = checkControl()
  if (faults.length > 0) throw new Error(`the control folder has faults:\n${faults.join('\n')}`)
  logChange(who, detail ? `${what} | ${detail}` : what)
  const head = `Control change, ${now()} (${who}): ${what}`
  const full = detail && !scrub(detail) ? `${head}\n\n${detail}` : head
  return note(
    scrub(full) ?
      `Control change, ${now()} (${who}): a change that is not fit for a public note; see the local change log.`
    : full,
  )
}

const slug = (title) =>
  title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48)

/** Returns the next free rule id. */
export const nextRuleId = () => {
  const ids = [...readRules(), ...readDocs(join(RULES, 'expired'))].map((rule) =>
    Number(/^R-(\d{3})/.exec(basename(rule.file))?.[1] ?? 0),
  )
  return `R-${String(Math.max(0, ...ids) + 1).padStart(3, '0')}`
}

/** Writes one rule. It replaces the file of the same id. Throws when the rule has a fault. */
export const saveRule = (meta, body) => {
  const file = join(RULES, `${meta.id}-${slug(meta.title ?? '')}.md`)
  const faults = ruleFaults({ file, meta, body: body.trim() })
  if (faults.length > 0) throw new Error(faults.join('; '))
  mkdirSync(RULES, { recursive: true })
  for (const old of readRules()) if (old.meta?.id === meta.id && old.file !== file) rmSync(old.file)
  writeAtomic(file, format(meta, body))
  return file
}

/** Moves a rule to `rules/expired/`. */
export const expireRule = (id) => {
  const rule = readRules().find((item) => item.meta?.id === id)
  if (!rule) throw new Error(`no rule ${id}`)
  mkdirSync(join(RULES, 'expired'), { recursive: true })
  renameSync(rule.file, join(RULES, 'expired', basename(rule.file)))
  return rule
}

/** Writes one due item. A new item gets `since` (now); a changed item keeps its `since`, or gets its creation time when it has none. Throws when the item has a fault. */
export const saveDue = (input, body) => {
  const file = join(DUE, `${input.id}.md`)
  const old = readDue().find((item) => item.file === file && !item.error)
  const meta = {
    ...input,
    since:
      input.since ?? old?.meta.since ?? (old ? new Date(dueCreated(old)).toISOString().replace(/\.\d+Z$/, 'Z') : now()),
  }
  const faults = dueFaults({ file, meta, body: body.trim() })
  if (faults.length > 0) throw new Error(faults.join('; '))
  mkdirSync(DUE, { recursive: true })
  writeAtomic(file, format(meta, body))
  return file
}

const DUE_LOG = join(CONTROL, 'due-log.jsonl')
export const dueEvents = () =>
  existsSync(DUE_LOG) ?
    readFileSync(DUE_LOG, 'utf8')
      .split('\n')
      .filter(Boolean)
      .flatMap((line) => {
        try {
          return [JSON.parse(line)]
        } catch {
          return []
        }
      })
  : []

/** Adds one event of a due item. `since` is the `since` of the item; it ties the event to this item and not to an older item of the same id. `step2` is the step-2 result of `board-sync`; an empty value writes no field. */
export const dueEvent = (id, event, by, since, step2) =>
  appendFileSync(
    DUE_LOG,
    `${JSON.stringify({ id, event, at: now(), by, ...(since ? { since } : {}), ...(step2 ? { step2 } : {}) })}\n`,
  )

/** Records that a due item is done. A one-time item (`at`) moves to `due/done/`. An older file of the same name there stays: the new file gets the suffix `-<ms>`. `step2` goes into the stamp (see `dueEvent`). */
export const finishDue = (id, by, step2) => {
  const item = readDue().find((entry) => entry.meta?.id === id)
  dueEvent(id, 'done', by, item?.meta.since, step2)
  if (item && 'at' in item.meta) {
    mkdirSync(join(DUE, 'done'), { recursive: true })
    const target = join(DUE, 'done', basename(item.file))
    renameSync(item.file, existsSync(target) ? target.replace(/\.md$/, `-${Date.now()}.md`) : target)
  }
}

/** The creation time of a due item in ms: its `since`, else the birth time of its file (the change time when the file system has no birth time), to the second. */
export const dueCreated = (item) => {
  const since = time(item.meta?.since ?? '')
  if (!Number.isNaN(since)) return since
  const { birthtimeMs, ctimeMs } = statSync(item.file)
  return Math.floor((birthtimeMs || ctimeMs) / 1000) * 1000
}

/**
 * Tells if an event of the log is for this due item. An event with `since` is for the item with the same `since`.
 * An event with no `since` is for the item when the event is not older than the creation of the item.
 */
export const dueEventOf = (item, event) =>
  event.id === item.meta.id &&
  (event.since ? event.since === item.meta.since : Date.parse(event.at) >= dueCreated(item))

/**
 * Returns each due item with `done` (the last `done` time), `next`, `due`, `started` (the last `start` time), and `blocks`.
 * An item with no `done` line is due. Only the events of this item count (`dueEventOf`).
 * `blocks` is true for an item with `every` that is due, is late by more than its interval (counted from its last `done`, else from its creation), and has no `start` after its last `done`.
 * An item whose body starts with `For the concierge only` never blocks.
 */
export const dueStatus = (at = Date.now()) => {
  const events = dueEvents()
  return readDue()
    .filter((item) => !item.error && dueFaults(item).length === 0)
    .map((item) => {
      const last = (event) =>
        Math.max(0, ...events.filter((e) => e.event === event && dueEventOf(item, e)).map((e) => Date.parse(e.at)))
      const done = last('done')
      const next =
        'at' in item.meta ? time(item.meta.at)
        : done === 0 ? at
        : done + duration(item.meta.every)
      const on = item.meta.on === 'true'
      const due = on && at >= next && !('at' in item.meta && done >= next)
      const started = last('start')
      const interval = 'every' in item.meta ? duration(item.meta.every) : NaN
      const late = at - (done === 0 ? dueCreated(item) : next)
      const blocks = due && late > interval && started <= done && !/^For the concierge only/.test(item.body)
      return {
        id: item.meta.id,
        file: item.file,
        on,
        done,
        next,
        shown: last('shown'),
        started,
        blocks,
        due,
        body: item.body,
        meta: item.meta,
      }
    })
}

export const switchOn = (name) => existsSync(join(CONTROL, name))
/** Sets or removes a switch file (`hold`, `hook-off`). */
export const setSwitch = (name, on, who) => {
  if (!SWITCHES.includes(name)) throw new Error(`no switch ${name}`)
  if (on) writeFileSync(join(CONTROL, name), `${now()} ${who}\n`)
  else rmSync(join(CONTROL, name), { force: true })
}

/** Sets one value of `limits.json` by its path, such as `caps.total`. The value must have the type of the old value. */
export const setLimit = (path, raw) => {
  const limits = readLimits()
  const keys = path.split('.')
  let at = limits
  for (const key of keys.slice(0, -1)) at = at?.[key]
  const last = keys.at(-1)
  // A value that the file does not hold starts from the default of the code.
  const preset = keys.reduce((from, key) => from?.[key], DEFAULT_LIMITS)
  if ((at === undefined || at === null || !(last in at)) && preset !== undefined && typeof preset !== 'object') {
    at = limits
    for (const key of keys.slice(0, -1)) at = at[key] ??= {}
    at[last] = preset
  }
  if (at === undefined || at === null || typeof at !== 'object' || !(last in at) || typeof at[last] === 'object')
    throw new Error(`no value ${path} in limits.json`)
  const old = at[last]
  const next =
    typeof old === 'number' ? Number(raw)
    : typeof old === 'boolean' ? raw === true || raw === 'true'
    : String(raw)
  if (typeof old === 'number' && !(next >= 0)) throw new Error(`${path}: ${raw} is not a number of 0 or more`)
  if (typeof old === 'boolean' && !['true', 'false', true, false].includes(raw))
    throw new Error(`${path}: ${raw} is not true or false`)
  at[last] = next
  writeAtomic(LIMITS, `${JSON.stringify(limits, null, 2)}\n`)
  return { old, next }
}
