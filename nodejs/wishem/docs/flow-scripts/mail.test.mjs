// Usage: node --test mail.test.mjs
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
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

test('the notice to the owner goes once for each interval, lists each mail since the last notice, and urgent mail skips the interval', () => {
  const dir = fresh()
  const limits = join(dir, 'control/limits.json')
  const setNotify = (notify) => writeFileSync(limits, JSON.stringify({ notify }))
  const { env, args, notices } = notifyEnv(dir)
  const send = (text, ...extra) => spawnSync(process.execPath, args(text, ...extra), { encoding: 'utf8', env })
  const flush = () => {
    const code = `import(${JSON.stringify(join(here, 'mail-lib.mjs'))}).then((m) => m.flushNotice())`
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', env })
    assert.equal(result.status, 0, result.stderr)
  }
  setNotify({ mailToOwner: true, minIntervalMinutes: 10, urgentBypass: true })
  send('One.')
  send('Two.')
  send('Three.')
  assert.deepEqual(notices(), ['- notice from lead: One.\n(1 waiting in the concierge)'])
  const state = JSON.parse(readFileSync(join(dir, 'mail/notify-state.json'), 'utf8'))
  assert.equal(Date.parse(state.flushAt), Date.parse(state.last) + 10 * 60_000)
  setNotify({ mailToOwner: true, minIntervalMinutes: 0.0001, urgentBypass: true })
  flush()
  setNotify({ mailToOwner: true, minIntervalMinutes: 10, urgentBypass: true })
  assert.equal(notices().length, 2)
  assert.equal(notices()[1], '- notice from lead: Two.\n- notice from lead: Three.\n(3 waiting in the concierge)')
  send('Four.')
  assert.equal(notices().length, 2)
  send('Urgent.', '--priority', 'now')
  assert.equal(notices().length, 3)
  assert.match(notices()[2], /Four\.[\s\S]*Urgent\./)
  flush()
  assert.equal(notices().length, 3, 'no mail since the last notice gives no notice')
  setNotify({ mailToOwner: true, minIntervalMinutes: 10, urgentBypass: false })
  send('Urgent two.', '--priority', 'now')
  assert.equal(notices().length, 3)
  setNotify({ mailToOwner: false, minIntervalMinutes: 10, urgentBypass: true })
  send('Urgent three.', '--priority', 'now')
  assert.equal(notices().length, 3)
})

test('the notice lists an acked mail, cuts a long text, and skips a file that does not parse', () => {
  const dir = fresh()
  const { env, args, notices } = notifyEnv(dir)
  const send = (text) => spawnSync(process.execPath, args(text), { encoding: 'utf8', env }).stdout.trim()
  writeFileSync(
    join(dir, 'control/limits.json'),
    JSON.stringify({ notify: { mailToOwner: true, minIntervalMinutes: 10 } }),
  )
  send('One.')
  const acked = /^sent (\S+)$/.exec(send('Acked\n  text.'))[1]
  assert.equal(mail(dir, 'ack', acked, '--as', 'concierge').code, 0)
  writeFileSync(join(dir, 'mail/to-concierge/broken.md'), 'no frontmatter here')
  writeFileSync(
    join(dir, 'control/limits.json'),
    JSON.stringify({ notify: { mailToOwner: true, minIntervalMinutes: 0 } }),
  )
  send('x'.repeat(2000))
  assert.equal(notices().length, 2)
  assert.match(notices()[1], /^- notice from lead: Acked text\.\n- notice from lead: x{450}\n\(2 waiting/)
})

test('two mails from one sender in the same second get two ids, and neither replaces the other', async (t) => {
  process.env.WISHEM_STATE_DIR ??= fresh()
  process.env.WISHEM_NO_NOTIFY = '1'
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-09T10:00:00Z') })
  const lib = await import('./mail-lib.mjs')
  const first = lib.send({ from: 'concierge', to: 'lead', kind: 'notice', body: 'One.' })
  rmSync(join(lib.MAIL, 'log.csv'))
  const second = lib.send({ from: 'concierge', to: 'lead', kind: 'notice', body: 'Two.' })
  assert.notEqual(first, second)
  assert.deepEqual(
    lib
      .waiting('lead')
      .map((item) => item.body)
      .sort(),
    ['One.', 'Two.'],
  )
})

test('a mail file that does not parse does not hide the other mail', async () => {
  process.env.WISHEM_STATE_DIR ??= fresh()
  process.env.WISHEM_NO_NOTIFY = '1'
  const lib = await import('./mail-lib.mjs')
  const id = lib.send({ from: 'concierge', to: 'lead', kind: 'notice', body: 'Good.' })
  writeFileSync(join(lib.MAIL, 'to-lead/broken.md'), 'no frontmatter here')
  assert.ok(lib.waiting('lead').some((item) => item.meta.id === id))
})

test('a notice that another send is sending now is not sent again, and an old lock does not stop the notice', () => {
  const dir = fresh()
  const env = { ...process.env, WISHEM_STATE_DIR: dir, WISHEM_NOTIFY_LOG: join(dir, 'notices.log') }
  delete env.WISHEM_NO_NOTIFY
  const send = (text) =>
    spawnSync(
      process.execPath,
      [join(here, 'mail.mjs'), 'send', '--from', 'lead', '--to', 'concierge', '--kind', 'notice', text],
      { encoding: 'utf8', env },
    )
  const lock = join(dir, 'mail/notify.lock')
  mkdirSync(lock, { recursive: true })
  assert.equal(send('Held.').status, 0)
  assert.equal(existsSync(env.WISHEM_NOTIFY_LOG), false)
  assert.equal(existsSync(join(dir, 'mail/notify-state.json')), false)
  const old = new Date(Date.now() - 5 * 60_000)
  utimesSync(lock, old, old)
  assert.equal(send('Free.').status, 0)
  const notice = JSON.parse(readFileSync(env.WISHEM_NOTIFY_LOG, 'utf8'))
  assert.equal(notice, '- notice from lead: Held.\n- notice from lead: Free.\n(2 waiting in the concierge)')
  assert.equal(existsSync(lock), false)
})

/** Starts a helper process, and stops it when the test ends. */
const helper = (t, code) => {
  const child = spawn(process.execPath, ['-e', code], { stdio: 'ignore' })
  t.after(() => child.kill('SIGKILL'))
  return child
}

const notifyEnv = (dir) => {
  const env = { ...process.env, WISHEM_STATE_DIR: dir, WISHEM_NOTIFY_LOG: join(dir, 'notices.log') }
  delete env.WISHEM_NO_NOTIFY
  const args = (text, ...extra) => [
    join(here, 'mail.mjs'),
    'send',
    '--from',
    'lead',
    '--to',
    'concierge',
    '--kind',
    'notice',
    ...extra,
    text,
  ]
  const notices = () =>
    existsSync(env.WISHEM_NOTIFY_LOG) ?
      readFileSync(env.WISHEM_NOTIFY_LOG, 'utf8')
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line))
    : []
  return { env, args, notices }
}

test('a send does not fail when the lock goes away while the send looks at it', { timeout: 120_000 }, (t) => {
  const dir = fresh()
  const { env, args } = notifyEnv(dir)
  mkdirSync(join(dir, 'mail'), { recursive: true })
  const lock = join(dir, 'mail/notify.lock')
  helper(
    t,
    `const { mkdirSync, rmSync } = require('node:fs'); for (;;) { try { mkdirSync(${JSON.stringify(lock)}) } catch {} ; rmSync(${JSON.stringify(lock)}, { recursive: true, force: true }) }`,
  )
  for (let round = 0; round < 40; round += 1) {
    const result = spawnSync(process.execPath, args(`Round ${round}.`), { encoding: 'utf8', env, timeout: 30_000 })
    assert.equal(result.status, 0, result.stderr)
  }
})

test('a send waits for the lock, and a now mail keeps its notice', { timeout: 60_000 }, (t) => {
  const dir = fresh()
  const { env, args, notices } = notifyEnv(dir)
  const limits = join(dir, 'control/limits.json')
  writeFileSync(limits, JSON.stringify({ notify: { mailToOwner: true, minIntervalMinutes: 60, urgentBypass: true } }))
  mkdirSync(join(dir, 'mail'), { recursive: true })
  writeFileSync(join(dir, 'mail/notify-state.json'), JSON.stringify({ last: new Date().toISOString() }))
  const lock = join(dir, 'mail/notify.lock')
  mkdirSync(lock)
  helper(t, `setTimeout(() => require('node:fs').rmdirSync(${JSON.stringify(lock)}), 400)`)
  const result = spawnSync(process.execPath, args('Urgent.', '--priority', 'now'), {
    encoding: 'utf8',
    env,
    timeout: 30_000,
  })
  assert.equal(result.status, 0, result.stderr)
  assert.deepEqual(notices(), ['- notice from lead: Urgent.\n(1 waiting in the concierge)'])
})

test('sends at one time do not put a mail in two notices when the interval is 0', { timeout: 60_000 }, async () => {
  const dir = fresh()
  const { env, args, notices } = notifyEnv(dir)
  writeFileSync(
    join(dir, 'control/limits.json'),
    JSON.stringify({ notify: { mailToOwner: true, minIntervalMinutes: 0 } }),
  )
  const codes = await Promise.all(
    [1, 2, 3, 4, 5, 6].map(
      (n) =>
        new Promise((resolve) => {
          const child = spawn(process.execPath, args(`Mail ${n}.`), { stdio: 'ignore', env })
          const timer = setTimeout(() => child.kill('SIGKILL'), 30_000)
          child.on('close', (code) => {
            clearTimeout(timer)
            resolve(code)
          })
        }),
    ),
  )
  assert.deepEqual(codes, [0, 0, 0, 0, 0, 0])
  const listed = notices().flatMap((notice) => notice.match(/Mail \d\./g))
  assert.ok(listed.length > 0)
  assert.equal(new Set(listed).size, listed.length)
})

test('a mail id that has a file in done/ is not used again', async (t) => {
  process.env.WISHEM_STATE_DIR = fresh()
  process.env.WISHEM_NO_NOTIFY = '1'
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-09T10:00:00Z') })
  const lib = await import('./mail-lib.mjs')
  const first = lib.send({ from: 'concierge', to: 'lead', kind: 'notice', body: 'One.' })
  lib.ack(first, 'lead')
  rmSync(join(lib.MAIL, 'log.csv'))
  const second = lib.send({ from: 'concierge', to: 'lead', kind: 'notice', body: 'Two.' })
  assert.notEqual(first, second)
})

test('the MAIL line counts the mail files that do not parse', () => {
  const dir = fresh()
  mail(dir, 'send', '--from', 'concierge', '--to', 'lead', '--kind', 'notice', 'Good.')
  writeFileSync(join(dir, 'mail/to-lead/broken.md'), 'no frontmatter here')
  assert.match(mail(dir, 'line', '--as', 'lead').out, /^MAIL 1 for the lead, 1 not parsed \(oldest 0 min\): /)
  mkdirSync(join(dir, 'mail/to-concierge'), { recursive: true })
  writeFileSync(join(dir, 'mail/to-concierge/broken.md'), 'no frontmatter here')
  assert.match(mail(dir, 'line', '--as', 'concierge').out, /^MAIL 0 for the concierge, 1 not parsed: /)
})

test(
  'a send that starts notify.mjs of the state folder writes mail/notify-state.json',
  { timeout: 60_000 },
  async () => {
    const dir = fresh()
    const marker = join(dir, 'spawned.txt')
    writeFileSync(
      join(dir, 'notify.mjs'),
      `import { writeFileSync } from 'node:fs'\nwriteFileSync(${JSON.stringify(marker)}, process.argv.slice(2).join('|'))\n`,
    )
    const { env, args } = notifyEnv(dir)
    delete env.WISHEM_NOTIFY_LOG
    const state = join(dir, 'mail/notify-state.json')
    const before = Date.now()
    const result = spawnSync(process.execPath, args('One.'), { encoding: 'utf8', env, timeout: 30_000 })
    assert.equal(result.status, 0, result.stderr)
    const deadline = Date.now() + 15_000
    while (!existsSync(marker) && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 50))
    assert.equal(
      readFileSync(marker, 'utf8'),
      '- notice from lead: One.\n(1 waiting in the concierge)|Wishem: notice from lead',
    )
    assert.ok(Date.parse(JSON.parse(readFileSync(state, 'utf8')).last) >= before - 1000)
  },
)

test('a mail inside the interval sends the notice at the end of the interval', { timeout: 120_000 }, async () => {
  const dir = fresh()
  const marker = join(dir, 'spawned.txt')
  writeFileSync(
    join(dir, 'notify.mjs'),
    `import { writeFileSync } from 'node:fs'\nwriteFileSync(${JSON.stringify(marker)}, process.argv.slice(2).join('|'))\n`,
  )
  writeFileSync(
    join(dir, 'control/limits.json'),
    JSON.stringify({ notify: { mailToOwner: true, minIntervalMinutes: 10 } }),
  )
  const { env, args } = notifyEnv(dir)
  delete env.WISHEM_NOTIFY_LOG
  mkdirSync(join(dir, 'mail'), { recursive: true })
  // The interval ends 12 seconds from now, so the timer of the send fires soon.
  const last = new Date(Date.now() - 10 * 60_000 + 12_000).toISOString()
  writeFileSync(join(dir, 'mail/notify-state.json'), JSON.stringify({ last }))
  const result = spawnSync(process.execPath, args('Later.'), { encoding: 'utf8', env, timeout: 10_000 })
  assert.equal(result.status, 0, result.stderr)
  assert.equal(existsSync(marker), false)
  const deadline = Date.now() + 60_000
  while (!existsSync(marker) && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 100))
  assert.equal(
    readFileSync(marker, 'utf8'),
    '- notice from lead: Later.\n(1 waiting in the concierge)|Wishem: notice from lead',
  )
})

test('the sender sweep sends a request to the lead and not to itself', () => {
  const dir = fresh()
  const sent = mail(dir, 'send', '--from', 'sweep', '--to', 'lead', '--kind', 'request', '--priority', 'now', 'Bug #1.')
  assert.match(sent.out, /^sent \d{4}-\d\d-\d\dT\d\d-\d\d-\d\dZ-s001$/, sent.err)
  assert.match(mail(dir, 'read', '--as', 'lead').out, /\| request \| now \| from sweep \|[^\n]*\nBug #1\./)
  assert.equal(mail(dir, 'send', '--from', 'sweep', '--to', 'sweep', '--kind', 'notice', 'x').code, 1)
})

const HANDOVER = [
  'Agent: sublead a1b2',
  'Result: done',
  'Report: /workspace/.agent/wishem/reports/2087/sublead.txt',
  'Change: .claude/worktrees/2087-x, #2110',
  'Next: gate runner',
]
const handover = (dir, body, from = 'outgoing', to = 'lead', kind = 'handover') =>
  mail(dir, 'send', '--from', from, '--to', to, '--kind', kind, body)

test('the sender outgoing sends a handover mail to the lead with the id letter x', () => {
  const dir = fresh()
  const sent = handover(dir, HANDOVER.join('\n'))
  assert.match(sent.out, /^sent \d{4}-\d\d-\d\dT\d\d-\d\d-\d\dZ-x001$/, sent.err)
  assert.match(
    mail(dir, 'read', '--as', 'lead').out,
    /\| handover \| next \| from outgoing \|[^\n]*\nAgent: sublead a1b2/,
  )
})

test('a handover mail without one of the five lines is refused and names the line', () => {
  const dir = fresh()
  for (const [index, line] of HANDOVER.entries()) {
    const name = line.slice(0, line.indexOf(':') + 1)
    const sent = handover(dir, HANDOVER.filter((_, at) => at !== index).join('\n'))
    assert.equal(sent.code, 1, name)
    assert.ok(sent.err.includes(name), sent.err)
  }
  const two = handover(dir, HANDOVER.slice(0, 3).join('\n'))
  assert.ok(two.err.includes('Change:') && two.err.includes('Next:'), two.err)
  assert.equal(existsSync(join(dir, 'mail/to-lead')) ? readdirSync(join(dir, 'mail/to-lead')).length : 0, 0)
})

test('a handover mail with the line Result: drain done needs no other line', () => {
  const dir = fresh()
  assert.equal(handover(dir, 'Result: drain done').code, 0)
  assert.equal(handover(dir, 'Result: drain done\nNote: all agents are gone.').code, 0)
})

test('the pairs of sender and kind that the handover rule does not allow are refused', () => {
  const dir = fresh()
  for (const from of ['lead', 'concierge', 'owner', 'sweep'])
    assert.equal(handover(dir, HANDOVER.join('\n'), from, from === 'lead' ? 'concierge' : 'lead').code, 1, from)
  for (const kind of ['rule', 'limit', 'request', 'question', 'answer', 'notice', 'hold', 'release'])
    assert.equal(handover(dir, 'Text.', 'outgoing', 'lead', kind).code, 1, `lead ${kind}`)
  for (const kind of ['handover', 'rule', 'request', 'question', 'answer', 'hold'])
    assert.equal(handover(dir, HANDOVER.join('\n'), 'outgoing', 'concierge', kind).code, 1, `concierge ${kind}`)
  assert.equal(handover(dir, 'The lead has a new session.', 'outgoing', 'concierge', 'notice').code, 0)
  assert.equal(existsSync(join(dir, 'mail/to-lead')) ? readdirSync(join(dir, 'mail/to-lead')).length : 0, 0)
})
