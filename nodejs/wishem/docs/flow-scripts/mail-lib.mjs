// The file mailbox between the lead, the concierge, the owner, and the UI sweep.
import { spawn } from 'node:child_process'
import {
  appendFileSync,
  existsSync,
  linkSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { format, parse } from './frontmatter.mjs'
import { now, readLimits, STATE_DIR, writeAtomic } from './control-lib.mjs'

export const MAIL = join(STATE_DIR, 'mail')
export const READERS = ['lead', 'concierge']
export const SENDERS = ['lead', 'concierge', 'owner', 'sweep', 'outgoing']
export const KINDS = ['rule', 'limit', 'request', 'question', 'answer', 'notice', 'hold', 'release', 'handover']
const HANDOVER_LINES = ['Agent:', 'Result:', 'Report:', 'Change:', 'Next:']
const ID_LETTER = { outgoing: 'x' }
export const PRIORITIES = ['now', 'next', 'info']
const MAX_LINES = 15
const box = (reader) => join(MAIL, `to-${reader}`)

/** Returns the mail of one reader that has no ack and the count of the files that do not parse. */
const scan = (reader) => {
  let skipped = 0
  const items =
    existsSync(box(reader)) ?
      readdirSync(box(reader))
        .filter((name) => name.endsWith('.md'))
        .sort()
        .flatMap((name) => {
          const file = join(box(reader), name)
          try {
            return [{ file, ...parse(readFileSync(file, 'utf8')) }]
          } catch (error) {
            skipped += 1
            console.error(`mail: skipped ${file}: ${error.message}`)
            return []
          }
        })
        .sort((a, b) => (b.meta.priority === 'now') - (a.meta.priority === 'now'))
    : []
  return { items, skipped }
}

/** Returns the mail of one reader that has no ack, the `now` messages first, then the oldest first. A file that does not parse is skipped, with one line on stderr. */
export const waiting = (reader) => scan(reader).items

/** Writes a file through a temporary file and a hard link. Returns false, and writes nothing, when the file exists. */
const createExclusive = (path, text) => {
  const temp = `${path}.tmp-${process.pid}`
  writeFileSync(temp, text)
  try {
    linkSync(temp, path)
    return true
  } catch (error) {
    if (error.code === 'EEXIST') return false
    throw error
  } finally {
    unlinkSync(temp)
  }
}

/** Returns the age of a message in minutes. */
export const ageMinutes = (mail, at = Date.now()) => Math.round((at - Date.parse(mail.meta.sent)) / 60_000)

const NOTIFY_STATE = () => join(MAIL, 'notify-state.json')

const readNotifyState = () => {
  try {
    return JSON.parse(readFileSync(NOTIFY_STATE(), 'utf8'))
  } catch {
    return {}
  }
}

/** Returns the mail to the concierge after the id `afterId` (or sent in the last 24 hours), waiting or acked, the oldest first. */
const mailSince = (afterId) => {
  const after = afterId ? `${afterId}.md` : new Date(Date.now() - 24 * 3600_000).toISOString().replaceAll(':', '-')
  const read = (dir) =>
    existsSync(dir) ?
      readdirSync(dir)
        .filter((name) => name.endsWith('.md') && name > after)
        .flatMap((name) => {
          try {
            return [parse(readFileSync(join(dir, name), 'utf8'))]
          } catch {
            return []
          }
        })
        .filter((mail) => mail.meta.to === 'concierge')
    : []
  return [...read(box('concierge')), ...read(join(MAIL, 'done'))].sort((a, b) => a.meta.id.localeCompare(b.meta.id))
}

/** Returns the text of one notice: one line for each mail since the last notice. */
const noticeText = (mails, count) => {
  const each = Math.max(80, Math.floor(900 / mails.length))
  const lines = mails.map(
    (mail) => `- ${mail.meta.kind} from ${mail.meta.from}: ${mail.body.replace(/\s+/g, ' ').trim().slice(0, each)}`,
  )
  return `${lines.join('\n')}\n(${count} waiting in the concierge)`.slice(0, 1020)
}

/** Starts a detached process that runs `flushNotice` at the time `at`. */
const startTimer = (at) => {
  const code = `setTimeout(() => import(${JSON.stringify(import.meta.url)}).then((m) => m.flushNotice()), ${Math.max(at - Date.now(), 1000) + 2000})`
  const child = spawn(process.execPath, ['--input-type=module', '-e', code], { detached: true, stdio: 'ignore' })
  child.on('error', () => {})
  child.unref()
}

/**
 * Sends one notice to the phone of the owner, at most one for each `notify.minIntervalMinutes`. `force` skips the
 * interval. The notice lists each mail to the concierge since the last notice. A mail inside the interval sets a timer
 * that sends the notice at the end of the interval.
 */
const notify = (force) => {
  if (process.env.WISHEM_NO_NOTIFY) return
  let notifyLimits = {}
  try {
    notifyLimits = readLimits().notify ?? {}
  } catch {
    // no limits file: the notice goes out
  }
  if (notifyLimits.mailToOwner === false) return
  const interval = (Number(notifyLimits.minIntervalMinutes) || 0) * 60_000
  const state = readNotifyState()
  const last = Date.parse(state.last) || 0
  const mails = mailSince(state.lastId)
  if (mails.length === 0) return
  if (!force && interval > 0 && Date.now() - last < interval) {
    if (state.flushAt && Date.parse(state.flushAt) >= Date.now()) return
    const at = last + interval
    writeAtomic(NOTIFY_STATE(), JSON.stringify({ ...state, flushAt: new Date(at).toISOString() }))
    if (!process.env.WISHEM_NOTIFY_LOG) startTimer(at)
    return
  }
  const text = noticeText(mails, waiting('concierge').length)
  const title =
    mails.length === 1 ? `Wishem: ${mails[0].meta.kind} from ${mails[0].meta.from}` : `Wishem: ${mails.length} mails`
  if (process.env.WISHEM_NOTIFY_LOG) {
    appendFileSync(process.env.WISHEM_NOTIFY_LOG, `${JSON.stringify(text)}\n`)
  } else {
    const child = spawn(process.execPath, [join(STATE_DIR, 'notify.mjs'), text, title], {
      detached: true,
      stdio: 'ignore',
    })
    child.on('error', () => {})
    child.unref()
    if (child.pid === undefined) return
  }
  writeAtomic(NOTIFY_STATE(), JSON.stringify({ last: new Date().toISOString(), lastId: mails.at(-1).meta.id }))
}

const LOCK_STALE_MS = 60_000
const LOCK_WAIT_MS = 2000

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

/**
 * Takes the lock of the notice. Waits up to 2 seconds for another send to release it, then returns false. A lock that
 * is older than 60 seconds is removed. A lock that disappears while the send looks at it counts as no lock.
 */
const takeLock = (lock) => {
  const deadline = Date.now() + LOCK_WAIT_MS
  for (;;) {
    try {
      mkdirSync(lock)
      return true
    } catch (error) {
      if (error.code !== 'EEXIST') throw error
    }
    const stat = statSync(lock, { throwIfNoEntry: false })
    if (!stat) continue
    if (Date.now() - stat.mtimeMs >= LOCK_STALE_MS) {
      rmSync(lock, { recursive: true, force: true })
      continue
    }
    if (Date.now() >= deadline) return false
    sleep(10)
  }
}

/**
 * Sends the notice that is due, under the lock, so the interval test of one call sees the notice of the call before it.
 * `force` skips the interval.
 */
export const flushNotice = (force = false) => {
  mkdirSync(MAIL, { recursive: true })
  const lock = join(MAIL, 'notify.lock')
  if (!takeLock(lock)) return
  try {
    notify(force)
  } finally {
    rmSync(lock, { recursive: true, force: true })
  }
}

/** Runs `flushNotice` for one new mail. A `now` mail skips the interval when `notify.urgentBypass` is true. */
const notifyMail = (priority) => {
  let urgent = false
  try {
    urgent = priority === 'now' && readLimits().notify?.urgentBypass === true
  } catch {
    // no limits file: no bypass
  }
  flushNotice(urgent)
}

/**
 * Sends one message. Returns its id. Each mail to the concierge is mail for the owner, so it also sends a notice
 * to the phone of the owner.
 */
export const send = ({ from, to, kind, priority = 'next', ref = '', ownerSaid = '', body }) => {
  if (!SENDERS.includes(from)) throw new Error(`from is not one of ${SENDERS.join(', ')}`)
  if (!READERS.includes(to)) throw new Error(`to is not one of ${READERS.join(', ')}`)
  if (from === to) throw new Error('from and to are the same')
  if (!KINDS.includes(kind)) throw new Error(`kind is not one of ${KINDS.join(', ')}`)
  if (!PRIORITIES.includes(priority)) throw new Error(`priority is not one of ${PRIORITIES.join(', ')}`)
  const text = (body ?? '').trim()
  if (!text) throw new Error('the message has no text')
  if (text.split('\n').length > MAX_LINES)
    throw new Error(`the message has more than ${MAX_LINES} lines; put the detail in a file and give its path`)
  if (kind === 'handover' && from !== 'outgoing') throw new Error('only the sender outgoing sends a handover mail')
  if (from === 'outgoing' && !((to === 'lead' && kind === 'handover') || (to === 'concierge' && kind === 'notice')))
    throw new Error('the sender outgoing sends only a handover mail to lead and a notice to concierge')
  if (kind === 'handover') {
    const lines = text.split('\n').map((line) => line.trim())
    if (!lines.includes('Result: drain done')) {
      const missing = HANDOVER_LINES.filter((start) => !lines.some((line) => line.startsWith(start)))
      if (missing.length > 0) throw new Error(`the handover mail has no line that starts with ${missing.join(', ')}`)
    }
  }
  mkdirSync(box(to), { recursive: true })
  const sent = now()
  let count = existsSync(join(MAIL, 'log.csv')) ? readFileSync(join(MAIL, 'log.csv'), 'utf8').split('\n').length : 1
  let id
  for (;;) {
    id = `${sent.replaceAll(':', '-')}-${ID_LETTER[from] ?? from[0]}${String(count).padStart(3, '0')}`
    const meta = {
      id,
      from,
      to,
      kind,
      priority,
      sent,
      ...(ref && { ref }),
      ...(ownerSaid && { 'owner-said': ownerSaid }),
    }
    if (!existsSync(join(MAIL, 'done', `${id}.md`)) && createExclusive(join(box(to), `${id}.md`), format(meta, text)))
      break
    count += 1
  }
  appendFileSync(join(MAIL, 'log.csv'), `${sent},sent,${id},${from},${to},${kind},${priority}\n`)
  if (to === 'concierge') notifyMail(priority)
  return id
}

const ID_TOKEN = /#\d+|\b[clo]\d+\b/g
const PROMISE_WORDS = /\b(queued|applying|will|later|waits)\b/i

/** Returns the reason to refuse an ack note, or an empty text. A note that says work waits must name a line of the "Open promises" list of lead.md. */
export const ackRefusal = (note = '') => {
  const word = PROMISE_WORDS.exec(note)?.[1]
  if (!word) return ''
  const file = join(STATE_DIR, 'lead.md')
  const line =
    existsSync(file) ?
      readFileSync(file, 'utf8')
        .split('\n')
        .find((text) => text.includes('## Open promises'))
    : undefined
  const items =
    line ?
      line
        .slice(line.indexOf(':') + 1)
        .split('|')
        .map((item) => item.trim())
        .filter(Boolean)
    : []
  const names = note.match(ID_TOKEN) ?? []
  if (names.some((name) => items.some((item) => (item.match(ID_TOKEN) ?? []).includes(name)))) return ''
  return `ack refused: the note says "${word}" but names no line of the Open promises list of lead.md. Add the line first, then name its mail id or issue number (for example c089 or #1768) in the note.`
}

/** Moves one message to `mail/done/` and records the ack. `reader` must be the reader of the message. */
export const ack = (id, reader, note = '') => {
  const mail = waiting(reader).find((item) => item.meta.id === id)
  if (!mail) throw new Error(`no message ${id} waits for the ${reader}`)
  mkdirSync(join(MAIL, 'done'), { recursive: true })
  renameSync(mail.file, join(MAIL, 'done', `${id}.md`))
  appendFileSync(
    join(MAIL, 'log.csv'),
    `${now()},ack,${id},${reader},,,"${note.replaceAll('"', "'").replace(/\s*\n\s*/g, ' ')}"\n`,
  )
  return mail
}

/** Returns one line for a hook, or an empty text when no mail waits and no file is skipped. */
export const mailLine = (reader) => {
  const { items: mail, skipped } = scan(reader)
  if (mail.length === 0 && skipped === 0) return ''
  const urgent = mail.filter((item) => item.meta.priority === 'now').length
  const oldest = mail.length > 0 ? ` (oldest ${Math.max(...mail.map((item) => ageMinutes(item)))} min)` : ''
  return `MAIL ${mail.length} for the ${reader}${urgent > 0 ? `, ${urgent} now` : ''}${skipped > 0 ? `, ${skipped} not parsed` : ''}${oldest}: run node ${join(import.meta.dirname, 'mail.mjs')} read --as ${reader}; apply each message, then ack it`
}
