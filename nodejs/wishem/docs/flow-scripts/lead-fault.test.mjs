// Usage: node --test lead-fault.test.mjs
// No test starts the real `claude`: WISHEM_CLAUDE_BIN names a stub.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { renderEntry, slicesOf } from './lead-fault-lib.mjs'

const here = import.meta.dirname
const folders = []
after(() => {
  for (const folder of folders) rmSync(folder, { recursive: true, force: true })
})
const fresh = () => {
  const dir = mkdtempSync(join(tmpdir(), 'wishem-lead-fault-'))
  folders.push(dir)
  mkdirSync(join(dir, 'scan'))
  // The stub records its folder, its arguments, and its input. With STUB_FAIL_AT=<n>, call n fails.
  const stub = join(dir, 'claude-stub.mjs')
  writeFileSync(
    stub,
    `#!/usr/bin/env node
import { appendFileSync, readFileSync, existsSync } from 'node:fs'
const calls = ${JSON.stringify(join(dir, 'calls.jsonl'))}
const count = existsSync(calls) ? readFileSync(calls, 'utf8').split('\\n').filter(Boolean).length + 1 : 1
const input = readFileSync(0, 'utf8')
const file = /^(?:Slice|Pool) file: (.+)$/m.exec(input)?.[1]
appendFileSync(calls, JSON.stringify({ cwd: process.cwd(), args: process.argv.slice(2), input, file, text: file ? readFileSync(file, 'utf8') : null, mark: process.env.WISHEM_LEAD_FAULT_RUN }) + '\\n')
if (process.env.STUB_HOLD) for (let i = 0; i < 1200 && !existsSync(process.env.STUB_HOLD); i++) await new Promise((done) => setTimeout(done, 50))
if (Number(process.env.STUB_FAIL_AT) === count) process.exit(3)
process.stdout.write('- note of the stub\\n')
`,
  )
  chmodSync(stub, 0o755)
  return dir
}
const env = (dir, extra = {}) => ({
  ...process.env,
  WISHEM_STATE_DIR: dir,
  WISHEM_CLAUDE_BIN: join(dir, 'claude-stub.mjs'),
  WISHEM_FAULT_SCAN_DIR: join(dir, 'scan'),
  WISHEM_NO_NOTIFY: '1',
  ...extra,
})
const run = (dir, script, args, extra) => {
  const result = spawnSync(process.execPath, [join(here, script), ...args], {
    encoding: 'utf8',
    env: env(dir, extra),
    timeout: 30000,
  })
  return { code: result.status, out: result.stdout.trim(), err: result.stderr.trim() }
}
const pool = (dir) => join(dir, 'lead-faults/pool.jsonl')
const rows = (file) =>
  readFileSync(file, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))
const calls = (dir) => (existsSync(join(dir, 'calls.jsonl')) ? rows(join(dir, 'calls.jsonl')) : [])
const entry = (minute, text) =>
  JSON.stringify({
    type: 'assistant',
    timestamp: `2026-12-09T10:${String(minute).padStart(2, '0')}:00.000Z`,
    message: { role: 'assistant', content: [{ type: 'text', text }] },
  })

test('add: writes one line with the fixed fields', () => {
  const dir = fresh()
  const result = run(dir, 'lead-fault.mjs', [
    'add',
    '--source',
    'lead',
    '--kind',
    'ruling',
    '--quote',
    'I close  #12\nmyself',
    '--note',
    'no ruling agent',
    '--time',
    '2026-12-09T10:00:00Z',
  ])
  assert.equal(result.code, 0, result.err)
  assert.deepEqual(rows(pool(dir)), [
    {
      time: '2026-12-09T10:00:00Z',
      source: 'lead',
      quote: 'I close #12 myself',
      kind: 'ruling',
      note: 'no ruling agent',
    },
  ])
})

test('add: the time is now when no time is given, and the note is optional', () => {
  const dir = fresh()
  assert.equal(run(dir, 'lead-fault.mjs', ['add', '--source', 'scan', '--kind', 'other', '--quote', 'q']).code, 0)
  const [row] = rows(pool(dir))
  assert.deepEqual(Object.keys(row), ['time', 'source', 'quote', 'kind'])
  assert.ok(Math.abs(Date.now() - Date.parse(row.time)) < 60_000)
})

test('add: cuts the quote to 200 characters and the note to 300', () => {
  const dir = fresh()
  run(dir, 'lead-fault.mjs', [
    'add',
    '--source',
    'scan',
    '--kind',
    'brief',
    '--quote',
    'q'.repeat(500),
    '--note',
    'n'.repeat(500),
  ])
  const [row] = rows(pool(dir))
  assert.equal(row.quote.length, 200)
  assert.equal(row.note.length, 300)
})

test('add: refuses a bad source, a bad kind, no quote, a bad time, and an unknown option', () => {
  const dir = fresh()
  const good = { '--source': 'lead', '--kind': 'ruling', '--quote': 'q' }
  const attempt = (change) => run(dir, 'lead-fault.mjs', ['add', ...Object.entries({ ...good, ...change }).flat()])
  assert.match(attempt({ '--source': 'owner' }).err, /source/)
  assert.match(attempt({ '--kind': 'bad' }).err, /kind/)
  assert.match(attempt({ '--quote': '  ' }).err, /quote/)
  assert.match(attempt({ '--time': 'yesterday' }).err, /time/)
  assert.match(attempt({ '--extra': 'x' }).err, /--extra/)
  for (const change of [
    { '--source': 'owner' },
    { '--kind': 'bad' },
    { '--quote': ' ' },
    { '--time': 'x' },
    { '--extra': 'x' },
  ])
    assert.equal(attempt(change).code, 2)
  assert.equal(existsSync(pool(dir)), false)
})

test('add: two writers at the same time lose no line and mix no line', async () => {
  const dir = fresh()
  const each = 60
  const writer = (source, kind) =>
    new Promise((done, fail) => {
      const code = `import { addCandidate } from ${JSON.stringify(join(here, 'lead-fault-lib.mjs'))}
for (let i = 0; i < ${each}; i++) addCandidate({ source: '${source}', kind: '${kind}', quote: '${source} ' + i + ' ' + 'x'.repeat(150), note: 'y'.repeat(250) })`
      spawn(process.execPath, ['--input-type=module', '-e', code], { env: env(dir), stdio: 'inherit' }).on(
        'exit',
        (status) => (status === 0 ? done() : fail(new Error(`writer ${source}: ${status}`))),
      )
    })
  await Promise.all([writer('lead', 'ruling'), writer('scan', 'brief')])
  const all = rows(pool(dir)) // each line parses
  assert.equal(all.length, 2 * each)
  for (const source of ['lead', 'scan']) {
    const numbers = all.filter((row) => row.source === source).map((row) => Number(row.quote.split(' ')[1]))
    assert.deepEqual(
      numbers,
      Array.from({ length: each }, (_, i) => i),
    )
  }
})

test('rotate: moves the pool to done/, and the next add makes a new pool', () => {
  const dir = fresh()
  run(dir, 'lead-fault.mjs', ['add', '--source', 'lead', '--kind', 'other', '--quote', 'first'])
  const result = run(dir, 'lead-fault.mjs', ['rotate'])
  assert.equal(result.code, 0, result.err)
  assert.match(result.out, /lead-faults\/done\/pool-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\dZ\.jsonl$/)
  assert.equal(existsSync(pool(dir)), false)
  assert.deepEqual(
    rows(result.out).map((row) => row.quote),
    ['first'],
  )
  run(dir, 'lead-fault.mjs', ['add', '--source', 'lead', '--kind', 'other', '--quote', 'second'])
  assert.deepEqual(
    rows(pool(dir)).map((row) => row.quote),
    ['second'],
  )
  assert.deepEqual(
    rows(result.out).map((row) => row.quote),
    ['first'],
  )
})

test('rotate: two rotates in one second keep the two files, and no pool gives no file', () => {
  const dir = fresh()
  const none = run(dir, 'lead-fault.mjs', ['rotate'])
  assert.equal(none.code, 0)
  assert.match(none.out, /no pool/)
  assert.equal(existsSync(join(dir, 'lead-faults/done')), false)
  const moved = []
  for (const quote of ['a', 'b']) {
    run(dir, 'lead-fault.mjs', ['add', '--source', 'lead', '--kind', 'other', '--quote', quote])
    moved.push(run(dir, 'lead-fault.mjs', ['rotate']).out)
  }
  assert.notEqual(moved[0], moved[1])
  assert.deepEqual(
    moved.map((file) => rows(file)[0].quote),
    ['a', 'b'],
  )
})

test('render: text, tool calls, tool results, and no marker lines', () => {
  const at = '2026-12-09T10:00:00.000Z'
  assert.deepEqual(
    renderEntry({
      type: 'assistant',
      timestamp: at,
      message: {
        role: 'assistant',
        content: [
          { type: 'text', text: 'I decide.' },
          { type: 'tool_use', name: 'Bash', input: { command: 'ls' } },
          { type: 'thinking', thinking: 'hm' },
        ],
      },
    }),
    [
      `[${at}] assistant TEXT: I decide.`,
      `[${at}] assistant TOOL_USE Bash: {"command":"ls"}`,
      `[${at}] assistant THINKING: hm`,
    ],
  )
  assert.deepEqual(
    renderEntry({
      type: 'user',
      timestamp: at,
      message: { role: 'user', content: [{ type: 'tool_result', content: [{ type: 'text', text: 'r'.repeat(700) }] }] },
    }),
    [`[${at}] user TOOL_RESULT: ${'r'.repeat(600)} ...[+100]`],
  )
  assert.deepEqual(renderEntry({ type: 'user', timestamp: at, message: { role: 'user', content: 'owner text' } }), [
    `[${at}] user: owner text`,
  ])
  assert.deepEqual(renderEntry({ type: 'queue-operation', operation: 'enqueue', timestamp: at, content: 'note' }), [
    `[${at}] queue enqueue: note`,
  ])
  assert.deepEqual(renderEntry({ type: 'pr-link', timestamp: at }), [])
  assert.deepEqual(renderEntry({ type: 'api-request', timestamp: at }), [])
})

test('slices: cuts at an entry, counts the lines of a text, and gives the byte offset of each end', () => {
  const lines = [entry(0, 'a\nb\nc'), 'not json', entry(1, 'd'), entry(2, 'e\nf'), entry(3, 'g')]
  const text = `${lines.join('\n')}\n${entry(4, 'not complete')}`
  const { slices, errors } = slicesOf(Buffer.from(text), 100, 3)
  assert.equal(errors, 1)
  assert.deepEqual(
    slices.map((slice) => slice.text.split('\n').length),
    [3, 3, 1],
  )
  const size = (count) => Buffer.byteLength(`${lines.slice(0, count).join('\n')}\n`)
  assert.deepEqual(
    slices.map((slice) => slice.end),
    [100 + size(1), 100 + size(4), 100 + size(5)],
  )
  assert.match(slices[2].text, /TEXT: g$/)
})

const logOf = (dir, count) => {
  const log = join(dir, 'lead.jsonl')
  writeFileSync(log, `${Array.from({ length: count }, (_, i) => entry(i, `line ${i}`)).join('\n')}\n`)
  return log
}
const state = (dir) => JSON.parse(readFileSync(join(dir, 'lead-faults/state.json'), 'utf8'))

test('run: one scanner for each slice, in the dedicated folder, with a saved session, and the offset is saved', () => {
  const dir = fresh()
  const log = logOf(dir, 5)
  const result = run(dir, 'lead-fault-run.mjs', ['--log', log, '--slice-lines', '2'])
  assert.equal(result.code, 0, result.err)
  const made = calls(dir)
  assert.equal(made.length, 3)
  for (const call of made) {
    assert.equal(call.cwd, join(dir, 'scan'))
    assert.equal(call.mark, '1')
    assert.ok(!call.args.includes('--no-session-persistence'))
    assert.equal(call.args[call.args.indexOf('--model') + 1], 'haiku')
    assert.equal(call.args[call.args.indexOf('--tools') + 1], 'Read,Bash')
    assert.equal(
      call.args[call.args.indexOf('--allowedTools') + 1],
      `Read,Bash(node ${join(here, 'lead-fault.mjs')} add *)`,
    )
    assert.ok(call.file.startsWith(join(dir, 'scan')))
    assert.match(call.input, /--source scan/)
  }
  assert.deepEqual(
    made.map((call) => call.text.trim().split('\n').length),
    [2, 2, 1],
  )
  assert.match(made[2].text, /TEXT: line 4\n$/)
  assert.equal(state(dir).logs[log], readFileSync(log).length)
  assert.deepEqual(readdirSync(join(dir, 'scan')), []) // the slice files are gone
  assert.equal(existsSync(join(dir, 'lead-faults/run.lock')), false)
})

test('run: the second run reads only the new bytes, and no new bytes start no scanner', () => {
  const dir = fresh()
  const log = logOf(dir, 2)
  run(dir, 'lead-fault-run.mjs', ['--log', log])
  run(dir, 'lead-fault-run.mjs', ['--log', log])
  assert.equal(calls(dir).length, 1)
  writeFileSync(log, `${readFileSync(log, 'utf8')}${entry(7, 'new text')}\n`)
  run(dir, 'lead-fault-run.mjs', ['--log', log])
  const made = calls(dir)
  assert.equal(made.length, 2)
  assert.doesNotMatch(made[1].text, /line 0/)
  assert.match(made[1].text, /new text/)
})

test('run: --max-slices stops the run, and the next run continues at the saved offset', () => {
  const dir = fresh()
  const log = logOf(dir, 6)
  run(dir, 'lead-fault-run.mjs', ['--log', log, '--slice-lines', '2', '--max-slices', '2'])
  assert.equal(calls(dir).length, 2)
  assert.ok(state(dir).logs[log] < readFileSync(log).length)
  run(dir, 'lead-fault-run.mjs', ['--log', log, '--slice-lines', '2', '--max-slices', '2'])
  const made = calls(dir)
  assert.equal(made.length, 3)
  assert.match(made[2].text, /line 4[^]*line 5/)
})

test('run: a scanner that fails stops the run and keeps the offset of the last good slice', () => {
  const dir = fresh()
  const log = logOf(dir, 6)
  const result = run(dir, 'lead-fault-run.mjs', ['--log', log, '--slice-lines', '2'], { STUB_FAIL_AT: '2' })
  assert.equal(result.code, 1)
  assert.equal(calls(dir).length, 2)
  const first = Buffer.byteLength(`${entry(0, 'line 0')}\n${entry(1, 'line 1')}\n`)
  assert.equal(state(dir).logs[log], first)
  assert.match(readFileSync(join(dir, 'lead-faults/run.log'), 'utf8'), /scanner failed/)
  assert.equal(existsSync(join(dir, 'lead-faults/run.lock')), false)
})

test('run: one run at a time, and the lock of a dead process is taken', { timeout: 120000 }, async () => {
  const dir = fresh()
  const log = logOf(dir, 2)
  const hold = join(dir, 'hold')
  const slow = spawn(process.execPath, [join(here, 'lead-fault-run.mjs'), '--log', log], {
    env: env(dir, { STUB_HOLD: hold }),
    stdio: 'ignore',
  })
  try {
    const ended = new Promise((done) => slow.on('exit', done))
    for (let i = 0; i < 400 && !existsSync(join(dir, 'calls.jsonl')); i++)
      await new Promise((done) => setTimeout(done, 50))
    assert.ok(existsSync(join(dir, 'calls.jsonl')), 'the first run did not start its scanner')
    const second = run(dir, 'lead-fault-run.mjs', ['--log', log])
    assert.equal(second.code, 0)
    assert.match(second.out, /a run is active/)
    writeFileSync(hold, '')
    await ended
    assert.equal(calls(dir).length, 1)
  } finally {
    writeFileSync(hold, '')
    slow.kill('SIGKILL')
  }

  const other = fresh()
  const otherLog = logOf(other, 2)
  mkdirSync(join(other, 'lead-faults'))
  writeFileSync(join(other, 'lead-faults/run.lock'), '999999999')
  assert.equal(run(other, 'lead-fault-run.mjs', ['--log', otherLog]).code, 0)
  assert.equal(calls(other).length, 1)
})

test('run: a log that is not readable gives an error and starts no scanner', () => {
  const dir = fresh()
  const result = run(dir, 'lead-fault-run.mjs', ['--log', dir])
  assert.equal(result.code, 2)
  assert.match(result.err, /ERROR/)
  assert.equal(calls(dir).length, 0)
})

test('run: a log that does not exist yet (a new session) is no error, and a later run scans it from the start', () => {
  const dir = fresh()
  const log = join(dir, 'new-session.jsonl')
  const first = run(dir, 'lead-fault-run.mjs', ['--log', log])
  assert.equal(first.code, 0, first.err)
  assert.equal(calls(dir).length, 0)
  assert.match(readFileSync(join(dir, 'lead-faults/run.log'), 'utf8'), /not written yet/)
  assert.equal(existsSync(join(dir, 'lead-faults/run.lock')), false)
  writeFileSync(log, `${entry(0, 'line 0')}\n`)
  assert.equal(run(dir, 'lead-fault-run.mjs', ['--log', log]).code, 0)
  assert.equal(calls(dir).length, 1)
  assert.match(calls(dir)[0].text, /line 0/)
})

test('run: a log that is empty or has one line is read', () => {
  const dir = fresh()
  const log = join(dir, 'short.jsonl')
  writeFileSync(log, '')
  assert.equal(run(dir, 'lead-fault-run.mjs', ['--log', log]).code, 0)
  assert.equal(calls(dir).length, 0)
  assert.equal(state(dir).logs[log], 0)
  const line = `${entry(0, 'only line')}\n`
  writeFileSync(log, line)
  assert.equal(run(dir, 'lead-fault-run.mjs', ['--log', log]).code, 0)
  assert.equal(calls(dir).length, 1)
  assert.match(calls(dir)[0].text, /only line/)
  assert.equal(state(dir).logs[log], Buffer.byteLength(line))
})

test('review: one sonnet reviewer in the dedicated folder reads a copy of the moved file, and its notes are saved', () => {
  const dir = fresh()
  run(dir, 'lead-fault.mjs', ['add', '--source', 'lead', '--kind', 'other', '--quote', 'first'])
  const moved = run(dir, 'lead-fault.mjs', ['rotate']).out
  const result = run(dir, 'lead-fault-review.mjs', [moved])
  assert.equal(result.code, 0, result.err)
  const [call, ...more] = calls(dir)
  assert.equal(more.length, 0)
  assert.equal(call.cwd, join(dir, 'scan'))
  assert.ok(!call.args.includes('--no-session-persistence'))
  assert.equal(call.args[call.args.indexOf('--model') + 1], 'sonnet')
  assert.equal(call.args[call.args.indexOf('--tools') + 1], 'Read')
  assert.ok(call.args.includes('--strict-mcp-config'))
  assert.ok(call.args.includes('--disable-slash-commands'))
  assert.equal(call.args[call.args.indexOf('--setting-sources') + 1], 'user')
  assert.match(call.text, /"quote":"first"/)
  const notes = result.out.split('\n').at(-1)
  assert.match(notes, /lead-faults\/done\/notes-.*\.md$/)
  assert.equal(readFileSync(notes, 'utf8').trim(), '- note of the stub')
  assert.deepEqual(readdirSync(join(dir, 'scan')), [])
  assert.equal(run(dir, 'lead-fault-review.mjs', [join(dir, 'none.jsonl')]).code, 2)
})
