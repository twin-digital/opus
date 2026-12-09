// The file mailbox between the lead, the concierge, and the owner.
import { spawn } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { format, parse } from './frontmatter.mjs'
import { now, readLimits, STATE_DIR, writeAtomic } from './control-lib.mjs'

export const MAIL = join(STATE_DIR, 'mail')
export const READERS = ['lead', 'concierge']
export const SENDERS = ['lead', 'concierge', 'owner']
export const KINDS = ['rule', 'limit', 'request', 'question', 'answer', 'notice', 'hold', 'release']
export const PRIORITIES = ['now', 'next', 'info']
const MAX_LINES = 15
const box = (reader) => join(MAIL, `to-${reader}`)

/** Returns the mail of one reader that has no ack, the `now` messages first, then the oldest first. */
export const waiting = (reader) =>
  existsSync(box(reader)) ?
    readdirSync(box(reader))
      .filter((name) => name.endsWith('.md'))
      .sort()
      .map((name) => ({ file: join(box(reader), name), ...parse(readFileSync(join(box(reader), name), 'utf8')) }))
      .sort((a, b) => (b.meta.priority === 'now') - (a.meta.priority === 'now'))
  : []

/** Returns the age of a message in minutes. */
export const ageMinutes = (mail, at = Date.now()) => Math.round((at - Date.parse(mail.meta.sent)) / 60_000)

const notify = (count) => {
  if (process.env.WISHEM_NO_NOTIFY) return
  try {
    if (readLimits().notify?.mailToOwner === false) return
  } catch {}
  spawn(
    process.execPath,
    [
      join(STATE_DIR, 'notify.mjs'),
      `${count} ${count === 1 ? 'item waits' : 'items wait'} in the concierge`,
      'Wishem: mail for the owner',
    ],
    { detached: true, stdio: 'ignore' },
  )
    .on('error', () => {})
    .unref()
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
  mkdirSync(box(to), { recursive: true })
  const sent = now()
  const count = existsSync(join(MAIL, 'log.csv')) ? readFileSync(join(MAIL, 'log.csv'), 'utf8').split('\n').length : 1
  const id = `${sent.replaceAll(':', '-')}-${from[0]}${String(count).padStart(3, '0')}`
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
  writeAtomic(join(box(to), `${id}.md`), format(meta, text))
  appendFileSync(join(MAIL, 'log.csv'), `${sent},sent,${id},${from},${to},${kind},${priority}\n`)
  if (to === 'concierge') notify(waiting('concierge').length)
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

/** Returns one line for a hook, or an empty text when no mail waits. */
export const mailLine = (reader) => {
  const mail = waiting(reader)
  if (mail.length === 0) return ''
  const urgent = mail.filter((item) => item.meta.priority === 'now').length
  return `MAIL ${mail.length} for the ${reader}${urgent > 0 ? `, ${urgent} now` : ''} (oldest ${Math.max(...mail.map((item) => ageMinutes(item)))} min): run node ${join(import.meta.dirname, 'mail.mjs')} read --as ${reader}; apply each message, then ack it`
}
