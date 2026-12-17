// Usage: node --test sheet.test.mjs
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

const script = join(import.meta.dirname, 'sheet.mjs')
const sheet = '# Lead\nUpdated: 2026-01-01 00:00 UTC.\n\n| Agent id | Status |\n|---|---|\n| a1 | run |\n| b2 | run |\n'
const run = (...args) => runOn(sheet, ...args)
const runOn = (content, ...args) => {
  const folder = mkdtempSync(join(tmpdir(), 'sheet-test-'))
  try {
    const file = join(folder, 'lead.md')
    writeFileSync(file, content)
    const result = spawnSync(process.execPath, [script, ...args], {
      encoding: 'utf8',
      timeout: 10_000,
      env: { ...process.env, WISHEM_LEAD_SHEET: file },
    })
    return { status: result.status, text: readFileSync(file, 'utf8'), stdout: result.stdout, stderr: result.stderr }
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}

test('no-start writes the lines of the milestones and replaces the earlier ones', () => {
  const folder = mkdtempSync(join(tmpdir(), 'sheet-no-start-test-'))
  try {
    const file = join(folder, 'lead.md')
    writeFileSync(file, `${sheet}\n## Open promises\n\n- M45: 09:00Z wait\n`)
    const call = (...args) =>
      spawnSync(process.execPath, [script, 'no-start', ...args], {
        encoding: 'utf8',
        env: { ...process.env, WISHEM_LEAD_SHEET: file },
        timeout: 10_000,
      })
    assert.equal(call('M45', 'first', '51', 'other').status, 0)
    const second = call('45', 'second')
    assert.equal(second.status, 0, second.stderr)
    assert.match(second.stdout, /^- M45: \d\d:\d\dZ second\n$/)
    const lines = readFileSync(file, 'utf8')
      .split('\n')
      .filter((line) => line.startsWith('- M'))
    assert.deepEqual(
      lines.map((line) => line.replace(/ \d\d:\d\dZ/, '')),
      ['- M45: wait', '- M51: other', '- M45: second'],
    )
    assert.doesNotMatch(readFileSync(file, 'utf8'), /2026-01-01/)
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})
test('no-start writes no line for a paused milestone and shows the paused ones in one line', () => {
  const folder = mkdtempSync(join(tmpdir(), 'sheet-paused-test-'))
  try {
    const file = join(folder, 'lead.md')
    mkdirSync(join(folder, 'control'))
    writeFileSync(
      join(folder, 'control', 'milestones.json'),
      JSON.stringify({ released: [10, 23, 45], paused: { 23: {}, 10: {} } }),
    )
    writeFileSync(file, `${sheet}\n## Slot lines (no start)\n\n- M10: 09:00Z old\n`)
    const call = (...args) =>
      spawnSync(process.execPath, [script, 'no-start', ...args], {
        encoding: 'utf8',
        env: { ...process.env, WISHEM_LEAD_SHEET: file },
        timeout: 10_000,
      })
    for (let round = 0; round < 2; round += 1) {
      const result = call('10', 'paused by R-047', '23', 'paused by R-047', '45', 'held')
      assert.equal(result.status, 0, result.stderr)
      const lines = readFileSync(file, 'utf8')
        .split('\n')
        .filter((line) => /^- M|^Paused/.test(line))
      assert.deepEqual(
        lines.map((line) => line.replace(/ \d\d:\d\dZ/, '')),
        ['- M45: held', 'Paused (control/milestones.json): M10, M23'],
      )
    }
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})
test('no-start refuses a call that is not valid and changes no sheet', () => {
  for (const args of [[], ['45'], ['x', 'why'], ['45', ''], ['45', 'a\nb'], ['45', 'a', 'M45', 'b']]) {
    const result = run('no-start', ...args)
    assert.equal(result.status, 2, JSON.stringify(args))
    assert.equal(result.text, sheet)
    assert.match(result.stderr, /usage:/)
  }
})

const sections =
  '# Lead\nUpdated: 2026-01-01 00:00 UTC.\n\n## Open promises (R-026)\n- p1 wait\n- p2 wait\n\n## Waiting work\n- p1 other\n- w1 wait\n'
test('line replaces the line of the named section after lines moved above it', () => {
  for (const above of ['', 'new 1\nnew 2\nnew 3\n']) {
    const content = sections.replace('# Lead\n', `# Lead\n${above}`)
    const result = runOn(content, 'line', 'Open promises', 'p1', '- p1 done')
    assert.equal(result.status, 0, result.stderr)
    assert.equal(result.stdout, '- p1 done\n')
    assert.equal(
      result.text,
      content.replace('- p1 wait', '- p1 done').replace('2026-01-01 00:00', /Updated: (.*) UTC/.exec(result.text)[1]),
    )
  }
})
test('line fails when the section is not found and changes no sheet', () => {
  const result = runOn(sections, 'line', 'No such section', 'p1', '- x')
  assert.equal(result.status, 1)
  assert.match(result.stderr, /0 sections start with "No such section"/)
  assert.equal(result.text, sections)
})
test('line fails when the match is only in another section or in the heading', () => {
  for (const match of ['w1', 'R-026', 'zzz']) {
    const result = runOn(sections, 'line', 'Open promises', match, '- x')
    assert.equal(result.status, 1, match)
    assert.equal(result.text, sections)
  }
})
test('line fails when the match has two lines in the section or two sections have the name', () => {
  assert.equal(runOn(sections, 'line', 'Open promises', 'wait', '- x').status, 1)
  const twice = `${sections}\n## Open promises again\n- p1 x\n`
  const result = runOn(twice, 'line', 'Open promises', 'p1', '- x')
  assert.equal(result.status, 1)
  assert.equal(result.text, twice)
})
test('append adds a line at the end of the named section and fails when it is not found', () => {
  const result = runOn(sections, 'append', 'Open promises', '- p3 new')
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.text, /- p2 wait\n- p3 new\n\n## Waiting work/)
  const last = runOn(sections, 'append', 'Waiting work', '- w2')
  assert.match(last.text, /- w1 wait\n- w2\n$/)
  assert.equal(runOn(sections, 'append', 'Nothing', '- x').status, 1)
})
test('line and append refuse a call that is not valid and change no sheet', () => {
  for (const args of [
    ['line'],
    ['line', 'S', 'm'],
    ['line', 'S', 'm', 'a\nb'],
    ['line', 'S', 'm', '## H'],
    ['append', 'S'],
    ['append', 'S', ''],
  ]) {
    const result = runOn(sections, ...args)
    assert.equal(result.status, 2, JSON.stringify(args))
    assert.equal(result.text, sections)
  }
})
test('row does not match the header row', () => assert.equal(run('row', 'Agent id', 'x').status, 1))
test('drop does not match the header row', () => assert.equal(run('drop', 'Status').status, 1))
test('row changes a body row', () => assert.match(run('row', 'a1', 'a1 | done').text, /\| a1 \| done \|/))
test('drop removes a body row', () => assert.doesNotMatch(run('drop', 'b2').text, /b2/))
test('add does not add a row that the sheet holds and says so', () => {
  const result = run('add', 'a1 | run')
  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.stdout, 'sheet: the sheet holds this row: | a1 | run |\n')
  assert.equal(result.text.split('\n').filter((line) => line === '| a1 | run |').length, 1)
})
const table = '| Agent [role model] |\n| --- |\n| c3 |\n'
test('add makes the table under the heading of the running agents when the sheet has none', () => {
  const heading = '## Running agents (count)'
  const result = runOn(`# Lead\n\n${heading}\n\n## Open promises\n- p1\n`, 'add', 'c3')
  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.text, `# Lead\n\n${heading}\n\n${table}\n## Open promises\n- p1\n`)
})
test('add makes the heading and the table when the sheet has neither', () => {
  const result = runOn('# Lead\n', 'add', 'c3')
  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.text, `# Lead\n\n## Running agents\n\n${table}`)
})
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

// The lock: `<sheet>.lock` (D10). `WISHEM_SHEET_HOLD=<file>` holds each writer after its read until <file> exists.
const spawnAdd = (file, text, extra = {}) => {
  const child = spawn(process.execPath, [script, 'add', text], {
    env: { ...process.env, WISHEM_LEAD_SHEET: file, ...extra },
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 10_000,
    killSignal: 'SIGKILL',
  })
  child.result = new Promise((resolve) => {
    let err = ''
    child.stderr.on('data', (chunk) => (err += chunk))
    child.on('close', (status) => resolve({ status, err }))
  })
  return child
}
const waitFor = async (check, what) => {
  const end = Date.now() + 10_000
  while (Date.now() < end) {
    if (check()) return
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  assert.fail(`timeout: ${what}`)
}
const rowsOf = (file) =>
  readFileSync(file, 'utf8')
    .split('\n')
    .filter((line) => /^\| w\d+ \|/.test(line))
const clean = (folder) => readdirSync(folder).filter((name) => name.includes('.tmp-') || name.endsWith('.lock'))

test('10 writers at the same time leave 10 rows, one at a time', { timeout: 30_000 }, async () => {
  const folder = mkdtempSync(join(tmpdir(), 'sheet-lock-test-'))
  const children = []
  try {
    const file = join(folder, 'lead.md')
    const hold = join(folder, 'hold')
    writeFileSync(file, sheet)
    for (let at = 0; at < 10; at += 1) children.push(spawnAdd(file, `w${at} | run`, { WISHEM_SHEET_HOLD: hold }))
    await waitFor(() => readdirSync(folder).some((name) => name.startsWith('hold.read-')), 'a first reader')
    await new Promise((resolve) => setTimeout(resolve, 500))
    assert.equal(readdirSync(folder).filter((name) => name.startsWith('hold.read-')).length, 1, 'one reader at a time')
    assert.equal(rowsOf(file).length, 0)
    assert.ok(
      children.every((child) => child.exitCode === null),
      'each child waits',
    )
    writeFileSync(hold, '')
    const results = await Promise.all(children.map((child) => child.result))
    assert.deepEqual(
      results.map((result) => result.status),
      Array(10).fill(0),
    )
    assert.equal(rowsOf(file).length, 10)
    assert.equal(new Set(rowsOf(file)).size, 10)
    assert.deepEqual(clean(folder), [])
  } finally {
    for (const child of children) child.kill('SIGKILL')
    rmSync(folder, { recursive: true, force: true })
  }
})
test('a held lock gives exit 1 after the wait and the sheet stays', () => {
  const folder = mkdtempSync(join(tmpdir(), 'sheet-lock-test-'))
  try {
    const file = join(folder, 'lead.md')
    writeFileSync(file, sheet)
    writeFileSync(`${file}.lock`, '')
    const result = spawnSync(process.execPath, [script, 'add', 'w1 | run'], {
      encoding: 'utf8',
      timeout: 10_000,
      env: { ...process.env, WISHEM_LEAD_SHEET: file, WISHEM_SHEET_LOCK_WAIT_MS: '300' },
    })
    assert.equal(result.status, 1)
    assert.equal(result.stderr.trim(), `sheet: the lock ${file}.lock is held`)
    assert.equal(readFileSync(file, 'utf8'), sheet)
    assert.ok(existsSync(`${file}.lock`), 'the lock of another writer stays')
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})
test('a stale lock is removed and the write goes on', () => {
  const folder = mkdtempSync(join(tmpdir(), 'sheet-lock-test-'))
  try {
    const file = join(folder, 'lead.md')
    writeFileSync(file, sheet)
    writeFileSync(`${file}.lock`, '')
    const old = new Date(Date.now() - 60_000)
    utimesSync(`${file}.lock`, old, old)
    const result = spawnSync(process.execPath, [script, 'add', 'w1 | run'], {
      encoding: 'utf8',
      timeout: 10_000,
      env: { ...process.env, WISHEM_LEAD_SHEET: file },
    })
    assert.equal(result.status, 0, result.stderr)
    assert.equal(rowsOf(file).length, 1)
    assert.deepEqual(clean(folder), [])
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})
test('a failed command leaves no lock and no temporary file', () => {
  const folder = mkdtempSync(join(tmpdir(), 'sheet-lock-test-'))
  try {
    const file = join(folder, 'lead.md')
    writeFileSync(file, sheet)
    const result = spawnSync(process.execPath, [script, 'drop', 'nothing-here'], {
      encoding: 'utf8',
      timeout: 10_000,
      env: { ...process.env, WISHEM_LEAD_SHEET: file },
    })
    assert.equal(result.status, 1)
    assert.deepEqual(clean(folder), [])
    assert.equal(readFileSync(file, 'utf8'), sheet)
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})
