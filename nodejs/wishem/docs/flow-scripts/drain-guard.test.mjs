// Usage: node --test drain-guard.test.mjs
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { after, test } from 'node:test'

mkdirSync('.superpowers', { recursive: true })
const state = resolve(mkdtempSync(join('.superpowers', 'drain-guard-test-')))
mkdirSync(join(state, 'control'), { recursive: true })
process.env.WISHEM_STATE_DIR = state
process.env.WISHEM_PROJECTS_DIR = join(state, 'projects')
const lib = await import('./drain-lib.mjs')
after(() => rmSync(state, { recursive: true, force: true }))

const SCRIPT = join(import.meta.dirname, 'drain-guard.mjs')
const FAULTS = join(state, 'hook-faults.csv')
const env = { ...process.env, WISHEM_STATE_DIR: state, WISHEM_PROJECTS_DIR: join(state, 'projects') }

/** Starts a live drain of session S1: the record names this test process. */
const liveDrain = (extra = {}) => {
  const started = lib.readStat('/proc', process.pid).started
  lib.writeDrain({
    session: 'S1',
    since: new Date().toISOString(),
    until: new Date(Date.now() + 3_600_000).toISOString(),
    by: 'owner',
    ...extra,
  })
  writeFileSync(lib.LEAD_PIDS_FILE, JSON.stringify({ S1: { pid: process.pid, started, at: 'x' } }))
  const transcript = lib.transcriptFile('S1')
  mkdirSync(join(transcript, '..'), { recursive: true })
  writeFileSync(transcript, '{}\n')
}
const noDrain = () => lib.writeDrain(null)
const run = (input, raw) => {
  const result = spawnSync('node', [SCRIPT], {
    input: raw ?? JSON.stringify(input),
    env,
    encoding: 'utf8',
    timeout: 5000,
  })
  return { status: result.status, out: result.stdout, err: result.stderr }
}
const bash = (command, session = 'S1') => ({ session_id: session, tool_name: 'Bash', tool_input: { command } })
const rows = () => {
  try {
    return readFileSync(FAULTS, 'utf8').trim().split('\n').slice(1)
  } catch {
    return []
  }
}
const denied = (result) => {
  assert.equal(result.status, 0)
  const body = JSON.parse(result.out).hookSpecificOutput
  assert.equal(body.hookEventName, 'PreToolUse')
  assert.equal(body.permissionDecision, 'deny')
  assert.match(
    body.permissionDecisionReason,
    /^drain-guard: refused: the outgoing lead .*Follow the drain card: .*drain-card\.md\.$/,
  )
}
const permitted = (result) => {
  assert.equal(result.status, 0)
  assert.equal(result.out, '')
}

const REFUSED = [
  'node /x/mail.mjs read --as lead',
  'node /x/mail.mjs --as lead read',
  'node /x/mail.mjs --as=lead read',
  'node /x/mail.mjs read --as=lead',
  'node /x/mail.mjs read --as "lead"',
  "node /x/mail.mjs ack --as 'lead' --id m1",
  'node /x/mail.mjs --id m1 --as lead ack',
  'node /x/mail.mjs ack --as lead --id m1',
  'node /x/due.mjs done 3',
  'node /x/land.mjs 12 --issue 7',
  'node /x/dispatch-check.mjs --issue 7',
  'node /x/sheet.mjs row 7 x',
  'node /x/sheet.mjs add x',
  'node /x/sheet.mjs drop 7',
  'node /x/sheet.mjs no-start 45 why',
  'node /x/sheet.mjs line "Open promises" p1 "- x"',
  'node /x/sheet.mjs append "Open promises" "- x"',
  'echo x > /w/state/lead.md',
  'echo x | tee lead.md',
  'sed -i s/a/b/ lead.md',
  'mv a lead.md',
  'cp a lead.md',
  'rm lead.md',
  'cd /tmp && node /x/land.mjs 12 --issue 7',
  `bash -c "node /x/mail.mjs read --as lead"`,
  "bash -c 'cd /x && node dispatch-check.mjs'",
]
const PERMITTED = [
  'node /x/mail.mjs send --from outgoing --to lead --kind handover --body x',
  'cat /w/state/lead.md',
  'node /x/control.mjs drain status',
  'node /x/mail.mjs read --as concierge',
  'node /x/sheet.mjs show',
]

test('a drain session is refused each pattern of D8', () => {
  liveDrain()
  for (const command of REFUSED) denied(run(bash(command)))
  assert.equal(rows().length, REFUSED.length)
  assert.match(rows()[0], /,drain-guard,correct,"drain-guard: refused: the outgoing lead /)
})

test('a drain session is refused an edit of the sheet, also through a symbolic link', () => {
  liveDrain()
  const link = join(state, 'link.md')
  writeFileSync(join(state, 'lead.md'), 'x')
  symlinkSync(join(state, 'lead.md'), link)
  for (const tool_name of ['Edit', 'Write', 'MultiEdit', 'NotebookEdit']) {
    denied(run({ session_id: 'S1', tool_name, tool_input: { file_path: join(state, 'lead.md') } }))
  }
  denied(run({ session_id: 'S1', tool_name: 'Edit', tool_input: { file_path: link } }))
  permitted(run({ session_id: 'S1', tool_name: 'Edit', tool_input: { file_path: join(state, 'other.md') } }))
})

test('a drain session may run the permitted commands', () => {
  liveDrain()
  for (const command of PERMITTED) permitted(run(bash(command)))
})

test('a different session is never refused', () => {
  liveDrain()
  for (const command of REFUSED) permitted(run(bash(command, 'S2')))
  permitted(run({ session_id: 'S2', tool_name: 'Edit', tool_input: { file_path: join(state, 'lead.md') } }))
})

test('no drain and a dead drain permit each command', () => {
  noDrain()
  for (const command of REFUSED) permitted(run(bash(command)))
  liveDrain()
  writeFileSync(lib.LEAD_PIDS_FILE, '{}')
  for (const command of REFUSED) permitted(run(bash(command)))
})

test('each fault gives exit 0 and no output', () => {
  liveDrain()
  permitted(run(null, '{not json'))
  permitted(run(null, ''))
  writeFileSync(join(state, 'control/drain.json'), '{bad')
  permitted(run(bash('node mail.mjs read --as lead')))
})

test('each refusal adds one row and a permit adds none', () => {
  rmSync(FAULTS, { force: true })
  liveDrain()
  permitted(run(bash('cat lead.md')))
  assert.equal(rows().length, 0)
  denied(run(bash('node land.mjs 1 --issue 2')))
  assert.equal(rows().length, 1)
})

/** Moves the drain of S1 to drain-done, as `drain end` does. */
const endDrain = () => {
  mkdirSync(join(state, 'control/drain-done'), { recursive: true })
  writeFileSync(join(state, 'control/drain-done/2026-12-12T00:00:00Z.json'), JSON.stringify({ session: 'S1' }))
  noDrain()
}

test('drain-guard: after drain end the outgoing session with a live process is still refused', () => {
  liveDrain()
  endDrain()
  for (const command of REFUSED) denied(run(bash(command)))
  permitted(run(bash('cat /w/state/lead.md')))
  permitted(run(bash('node /x/land.mjs 12 --issue 7', 'S2')))
})

test('drain-guard: after drain end the outgoing session with a dead process is permitted', () => {
  liveDrain()
  endDrain()
  writeFileSync(lib.LEAD_PIDS_FILE, '{}')
  for (const command of REFUSED) permitted(run(bash(command)))
})
