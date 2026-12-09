// Usage: node --test mail.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, run } from './control-fixture.mjs'

const here = import.meta.dirname
const mail = (dir, ...args) => run(dir, 'mail.mjs', args)
const TO_OWNER = ['send', '--from', 'lead', '--to', 'concierge']

test('a message waits until its reader acks it', () => {
  const dir = fresh()
  const said = ['--ref', 'R-001', '--owner-said', 'no port # 4771']
  const sent = mail(
    dir,
    'send',
    '--from',
    'concierge',
    '--to',
    'lead',
    '--kind',
    'rule',
    ...said,
    'Do: read rule R-001.',
  )
  const id = /^sent (\S+)$/.exec(sent.out)?.[1]
  assert.ok(id, sent.err)
  assert.match(id, /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\dZ-c001$/)
  assert.deepEqual(readdirSync(join(dir, 'mail/to-lead')), [`${id}.md`])
  const command = `node ${join(here, 'mail.mjs')} read --as lead`
  assert.equal(
    mail(dir, 'line', '--as', 'lead').out,
    `MAIL 1 for the lead (oldest 0 min): run ${command}; apply each message, then ack it`,
  )
  assert.equal(mail(dir, 'line', '--as', 'concierge').out, '')
  assert.equal(mail(dir, 'list').out, `to lead: ${id} rule next from concierge, 0 min: Do: read rule R-001.`)
  const read = mail(dir, 'read', '--as', 'lead').out
  assert.ok(read.startsWith(`--- ${id} | rule | next | from concierge | 0 min | ref R-001\n`), read)
  assert.match(read, /The owner said: "no port # 4771"\nDo: read rule R-001\./)
  assert.equal(mail(dir, 'ack', id, '--as', 'concierge').code, 1)
  assert.match(mail(dir, 'read', '--as', 'lead').out, /R-001/)
  assert.equal(mail(dir, 'ack', id, '--as', 'lead', '--note', 'applied').out, `acked ${id}`)
  assert.equal(mail(dir, 'read', '--as', 'lead').out, 'no mail')
  assert.ok(existsSync(join(dir, 'mail/done', `${id}.md`)))
  const log = readFileSync(join(dir, 'mail/log.csv'), 'utf8')
  assert.ok(log.includes(`,sent,${id},concierge,lead,rule,next\n`), log)
  assert.ok(log.includes(`,ack,${id},lead,,,"applied"\n`), log)
  assert.equal(mail(dir, 'ack', id, '--as', 'lead').code, 1)
})

test('the now messages come first, and a bad message is refused', () => {
  const dir = fresh()
  mail(dir, ...TO_OWNER, '--kind', 'notice', 'First.')
  mail(dir, ...TO_OWNER, '--kind', 'question', '--priority', 'now', 'Second.')
  assert.match(mail(dir, 'read', '--as', 'concierge').out, /Second\.[\s\S]*First\./)
  assert.match(mail(dir, 'line', '--as', 'concierge').out, /^MAIL 2 for the concierge, 1 now/)
  assert.equal(mail(dir, 'send', '--from', 'lead', '--to', 'lead', '--kind', 'notice', 'x').code, 1)
  assert.equal(mail(dir, 'send', '--from', 'lead', '--to', 'owner', '--kind', 'notice', 'x').code, 1)
  assert.equal(mail(dir, ...TO_OWNER, '--kind', 'chat', 'x').code, 1)
  assert.equal(mail(dir, ...TO_OWNER, '--kind', 'notice', '--priority', 'soon', 'x').code, 1)
  assert.equal(mail(dir, ...TO_OWNER, '--kind', 'notice', '').code, 1)
  assert.equal(mail(dir, ...TO_OWNER, '--kind', 'notice', Array(16).fill('line').join('\n')).code, 1)
  assert.equal(mail(dir, ...TO_OWNER, '--kind', 'notice', Array(15).fill('line').join('\n')).code, 0)
  assert.equal(mail(dir, 'read').code, 1)
  assert.equal(readdirSync(join(dir, 'mail/to-concierge')).length, 3)
})

test('the text of a message can come from stdin', () => {
  const dir = fresh()
  const args = ['send', '--from', 'owner', '--to', 'lead', '--kind', 'request', '-']
  assert.match(run(dir, 'mail.mjs', args, 'From stdin.\n').out, /^sent \S+-o001$/)
  assert.match(mail(dir, 'read', '--as', 'lead').out, /\| request \| next \| from owner \| 0 min\nFrom stdin\./)
})

test('an ack whose note says work waits is refused unless the note names an open promise', () => {
  const dir = fresh()
  writeFileSync(
    join(dir, 'lead.md'),
    '| ## Open promises (R-026): c090 S5b pool #1768 running | c089 ack refusal not started | #1791/#1792 landing, minors #1793 | o001 owner mail | l095 decisions | c1000 later id |\n',
  )
  const send = (text) =>
    /^sent (\S+)$/.exec(mail(dir, 'send', '--from', 'concierge', '--to', 'lead', '--kind', 'request', text).out)?.[1]
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(send)
  const ack = (id, note) => mail(dir, 'ack', id, '--as', 'lead', '--note', note)
  const refused = ack(ids[0], 'Queued for the next return')
  assert.equal(refused.code, 1)
  assert.match(refused.err, /refused.*queued.*Open promises/i)
  assert.equal(ack(ids[1], 'applying later; see c999').code, 1)
  assert.equal(ack(ids[2], 'applying, listed as c089').out, `acked ${ids[2]}`)
  assert.equal(ack(ids[3], 'applied').out, `acked ${ids[3]}`)
  assert.equal(ack(ids[4], 'willing, unwilling, laterally, queues').out, `acked ${ids[4]}`)
  assert.equal(ack(ids[5], 'landing later, #1792').out, `acked ${ids[5]}`)
  assert.equal(ack(ids[6], 'will do o001, l095 and c1000').out, `acked ${ids[6]}`)
  const waiting = mail(dir, 'read', '--as', 'lead').out
  assert.ok(waiting.includes(ids[0]) && waiting.includes(ids[1]))
  assert.ok(!waiting.includes(ids[2]) && !waiting.includes(ids[3]) && !waiting.includes(ids[4]))
})

test('the notice to the owner goes once for each interval, and a now mail starts a new interval', () => {
  const dir = fresh()
  const limits = join(dir, 'control/limits.json')
  const setNotify = (notify) => writeFileSync(limits, JSON.stringify({ notify }))
  const env = { ...process.env, WISHEM_STATE_DIR: dir, WISHEM_NOTIFY_LOG: join(dir, 'notices.log') }
  delete env.WISHEM_NO_NOTIFY
  const send = (text, ...extra) =>
    spawnSync(
      process.execPath,
      [join(here, 'mail.mjs'), 'send', '--from', 'lead', '--to', 'concierge', '--kind', 'notice', ...extra, text],
      { encoding: 'utf8', env },
    )
  const notices = () =>
    existsSync(env.WISHEM_NOTIFY_LOG) ? readFileSync(env.WISHEM_NOTIFY_LOG, 'utf8').trim().split('\n') : []
  const state = join(dir, 'mail/notify-state.json')
  const ago = (minutes) => JSON.stringify({ last: new Date(Date.now() - minutes * 60_000).toISOString() })
  const last = () => Date.parse(JSON.parse(readFileSync(state, 'utf8')).last)
  setNotify({ mailToOwner: true, minIntervalMinutes: 60, urgentBypass: true })
  send('One.')
  send('Two.')
  send('Three.')
  assert.deepEqual(notices(), ['1 item waits in the concierge'])
  writeFileSync(state, ago(61))
  send('Four.')
  assert.deepEqual(notices(), ['1 item waits in the concierge', '4 items wait in the concierge'])
  send('Five.')
  assert.equal(notices().length, 2)
  writeFileSync(state, ago(59))
  const before = last()
  send('Urgent.', '--priority', 'now')
  assert.equal(notices().length, 3)
  assert.equal(notices()[2], '6 items wait in the concierge')
  assert.ok(last() > before + 30 * 60_000, 'the notice starts a new interval')
  send('Six.')
  assert.equal(notices().length, 3)
  setNotify({ mailToOwner: true, minIntervalMinutes: 60, urgentBypass: false })
  send('Urgent two.', '--priority', 'now')
  assert.equal(notices().length, 3)
  setNotify({ mailToOwner: false, minIntervalMinutes: 60, urgentBypass: true })
  send('Urgent three.', '--priority', 'now')
  assert.equal(notices().length, 3)
  setNotify({ mailToOwner: true, minIntervalMinutes: 0 })
  send('Seven.')
  send('Eight.')
  assert.equal(notices().length, 5)
})
