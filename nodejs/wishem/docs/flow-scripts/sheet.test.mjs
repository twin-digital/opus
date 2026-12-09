// Usage: node --test sheet.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

const script = join(import.meta.dirname, 'sheet.mjs')
const sheet = '# Lead\nUpdated: 2026-01-01 00:00 UTC.\n\n| Agent id | Status |\n|---|---|\n| a1 | run |\n| b2 | run |\n'
const run = (...args) => {
  const folder = mkdtempSync(join(tmpdir(), 'sheet-test-'))
  try {
    const file = join(folder, 'lead.md')
    writeFileSync(file, sheet)
    const result = spawnSync(process.execPath, [script, ...args], {
      encoding: 'utf8',
      env: { ...process.env, WISHEM_LEAD_SHEET: file },
    })
    return { status: result.status, text: readFileSync(file, 'utf8'), stderr: result.stderr }
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}

test('row does not match the header row', () => assert.equal(run('row', 'Agent id', 'x').status, 1))
test('drop does not match the header row', () => assert.equal(run('drop', 'Status').status, 1))
test('row changes a body row', () => assert.match(run('row', 'a1', 'a1 | done').text, /\| a1 \| done \|/))
test('drop removes a body row', () => assert.doesNotMatch(run('drop', 'b2').text, /b2/))
test('warns when the sheet is above 6000 bytes', () => {
  assert.equal(run('add', 'c3 | run').stderr, '')
  assert.match(
    run('add', `c3 | ${'x'.repeat(6000)}`).stderr,
    /^sheet: 6\d\d\d bytes \(target 5000\): move the done rows to the archive/,
  )
})

// The verbs that write one work event. They read and change no sheet.
const runEvent = (...args) => {
  const state = mkdtempSync(join(tmpdir(), 'sheet-event-test-'))
  try {
    const env = { ...process.env, WISHEM_STATE_DIR: state }
    delete env.WISHEM_LEAD_SHEET
    const result = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', env })
    const folder = join(state, 'work')
    const files = existsSync(folder) ? readdirSync(folder) : []
    const events = files.flatMap((name) =>
      readFileSync(join(folder, name), 'utf8')
        .split('\n')
        .filter((line) => line !== '')
        .map((line) => JSON.parse(line)),
    )
    return { status: result.status, out: result.stdout.trim(), err: result.stderr.trim(), events }
  } finally {
    rmSync(state, { recursive: true, force: true })
  }
}

test('wait writes one waiting event with the blocker and the reason', () => {
  const result = runEvent('wait', '1556', '--on', '1636', 'UI run slot')
  assert.equal(result.status, 0, result.err)
  assert.equal(result.events.length, 1)
  const { t, ...event } = result.events[0]
  assert.match(t, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/)
  assert.deepEqual(event, { ev: 'waiting', issue: 1556, on: '#1636', why: 'UI run slot', by: 'lead' })
  assert.equal(result.out, 'waiting #1556 on #1636: UI run slot')
})
test('each verb writes its own event kind', () => {
  const kinds = { pause: 'paused', resume: 'resumed', block: 'blocked', abandon: 'abandoned' }
  for (const [verb, ev] of Object.entries(kinds)) {
    const result = runEvent(verb, '77', 'the reason')
    assert.equal(result.status, 0, `${verb}: ${result.err}`)
    assert.deepEqual(
      result.events.map(({ t: _t, ...rest }) => rest),
      [{ ev, issue: 77, why: 'the reason', by: 'lead' }],
    )
  }
})
test('block takes --on, resume needs no reason, and --by names the writer', () => {
  const blocked = runEvent('block', '77', '--on', '#5', '--by', 'concierge', 'owner decision')
  assert.deepEqual(
    blocked.events.map(({ t: _t, ...rest }) => rest),
    [{ ev: 'blocked', issue: 77, on: '#5', why: 'owner decision', by: 'concierge' }],
  )
  const resumed = runEvent('resume', '77')
  assert.equal(resumed.status, 0, resumed.err)
  assert.deepEqual(
    resumed.events.map(({ t: _t, ...rest }) => rest),
    [{ ev: 'resumed', issue: 77, by: 'lead' }],
  )
})
test('refuses a call that is not valid with exit 2 and writes no event', () => {
  const calls = [
    ['wait', '1556', 'no blocker'],
    ['wait', '1556', '--on', '1636'],
    ['pause', '1556'],
    ['abandon', 'x', 'reason'],
    ['pause', 'reason'],
    ['pause', '1556', '--by', 'owner', 'reason'],
    ['pause', '1556', '--bogus', 'reason'],
    ['pause', '1556', 'reason', 'extra'],
    ['resume', '1556', '--on', '1'],
    ['resume', '1556', '--by', 'owner'],
    ['pause', '0', 'reason'],
    ['wait', '5', '--on', '0', 'reason'],
  ]
  for (const call of calls) {
    const result = runEvent(...call)
    assert.equal(result.status, 2, call.join(' '))
    assert.deepEqual(result.events, [], call.join(' '))
    assert.match(result.err, /^usage: /)
    assert.match(result.err, /resume <issue> \[--by <lead\|concierge>\]/)
  }
})
test('a write fault gives one line and exit 1, with no stack trace', () => {
  const state = mkdtempSync(join(tmpdir(), 'sheet-event-test-'))
  try {
    writeFileSync(join(state, 'work'), 'a file, not a folder')
    const result = spawnSync(process.execPath, [script, 'pause', '5', 'x'], {
      encoding: 'utf8',
      env: { ...process.env, WISHEM_STATE_DIR: state },
    })
    assert.equal(result.status, 1)
    assert.match(result.stderr, /^sheet: event not written: /)
    assert.equal(result.stderr.trim().split('\n').length, 1)
  } finally {
    rmSync(state, { recursive: true, force: true })
  }
})
test('an event verb needs the state folder', () => {
  const result = spawnSync(process.execPath, [script, 'pause', '1', 'x'], {
    encoding: 'utf8',
    env: { ...process.env, WISHEM_STATE_DIR: join(tmpdir(), 'wishem-no-such-state-folder') },
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /does not exist/)
})
