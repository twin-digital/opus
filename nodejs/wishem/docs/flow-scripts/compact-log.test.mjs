// Usage: node --test compact-log.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

const script = join(import.meta.dirname, 'compact-log.mjs')
const MARK = 'WISHEM LEAD AGENT RESUME (from the SessionStart hook)'
const T0 = Date.parse('2026-11-30T10:00:00Z')
const at = (minutes) => new Date(T0 + minutes * 60000).toISOString()

const call = (id, minutes, usage, tools = [], model = 'claude-sonnet-5-5') =>
  JSON.stringify({
    type: 'assistant',
    timestamp: at(minutes),
    message: {
      id,
      model,
      usage: {
        input_tokens: 0,
        cache_creation_input_tokens: 0,
        cache_read_input_tokens: 0,
        output_tokens: 0,
        ...usage,
      },
      content: tools.map((t, i) => ({ type: 'tool_use', id: `${id}-t${i}`, name: t.name, input: t.input })),
    },
  })
const result = (id, text) =>
  JSON.stringify({
    type: 'user',
    timestamp: at(0),
    message: { content: [{ type: 'tool_result', tool_use_id: id, content: text }] },
  })
const boundary = (minutes, meta = {}) =>
  JSON.stringify({
    type: 'system',
    subtype: 'compact_boundary',
    timestamp: at(minutes),
    isSidechain: false,
    compactMetadata: { trigger: 'auto', preTokens: 52000, postTokens: 5000, durationMs: 7, precomputed: true, ...meta },
  })
const hook = (minutes) =>
  JSON.stringify({
    type: 'attachment',
    timestamp: at(minutes),
    attachment: { type: 'hook_additional_context', hookName: 'SessionStart', content: [MARK] },
  })

const read = (path) => ({ name: 'Read', input: { file_path: path } })
const bash = (command) => ({ name: 'Bash', input: { command } })

/** One session: 3 calls, a compact, then up to 4 calls. */
const session = ({ mark = true, afterCalls = 4 } = {}) => {
  const before = [
    call('b1', 0, { input_tokens: 10, cache_creation_input_tokens: 50000, output_tokens: 100 }),
    call(
      'b2',
      60,
      { input_tokens: 10, cache_creation_input_tokens: 1000, cache_read_input_tokens: 50000, output_tokens: 1000 },
      [read('/p/shared.ts'), bash('cat flow/autonomous-flow.md')],
    ),
    result('b2-t0', 'x'.repeat(10)),
    call('b3', 120, {
      input_tokens: 10,
      cache_creation_input_tokens: 1000,
      cache_read_input_tokens: 51000,
      output_tokens: 1020,
    }),
    boundary(121),
    ...(mark ? [hook(121)] : []),
  ]
  const after = [
    call('a1', 122, { input_tokens: 5, cache_creation_input_tokens: 10000 }, [bash('cat flow/autonomous-flow.md')]),
    call('a2', 123, { input_tokens: 5, cache_creation_input_tokens: 100, cache_read_input_tokens: 10005 }, [
      read('/p/shared.ts'),
      read('/p/new.ts'),
    ]),
    result('a2-t0', 'y'.repeat(400)),
    result('a2-t1', 'z'.repeat(400)),
    call('a3', 124, { input_tokens: 5, cache_creation_input_tokens: 100, cache_read_input_tokens: 10105 }, [
      { name: 'Edit', input: { file_path: '/p/x.ts' } },
    ]),
    call('a4', 125, { input_tokens: 5, cache_creation_input_tokens: 100, cache_read_input_tokens: 10205 }),
  ]
  const kept = []
  let calls = 0
  for (const l of after) {
    if (l.includes('"type":"assistant"')) calls += 1
    if (calls <= afterCalls) kept.push(l)
  }
  return `${[...before, ...kept].join('\n')}\n`
}

const workspace = () => mkdtempSync(join(tmpdir(), 'compact-log-test-'))
const run = (args, env = {}) => {
  const r = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', env: { ...process.env, ...env } })
  return { status: r.status, out: r.stdout, err: r.stderr }
}
const put = (dir, name, text) => {
  const path = join(dir, name)
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, text)
  return path
}
const rows = (log) => {
  const [head, ...body] = readFileSync(log, 'utf8').trim().split('\n')
  const keys = head.split(',')
  return body.map((l) => Object.fromEntries(l.split(',').map((v, i) => [keys[i], v])))
}
const near = (actual, expected) => assert.ok(Math.abs(Number(actual) - expected) < 1e-9, `${actual} != ${expected}`)

test('record writes one row for a compact with the measured columns', () => {
  const dir = workspace()
  const t = put(dir, 'sess-1.jsonl', session())
  const log = join(dir, 'compacts.csv')
  assert.equal(run(['record', '--transcript', t, '--log', log]).status, 0)
  const [r] = rows(log)
  assert.equal(rows(log).length, 1)
  assert.equal(r.session, 'sess-1')
  assert.equal(r.time, at(121))
  assert.equal(r.trigger, 'auto')
  assert.equal(r.precomputed, 'true')
  assert.equal(r.durationMs, '7')
  assert.equal(r.preTokens, '52000')
  assert.equal(r.postTokens, '5000')
  assert.equal(r.beforeCalls, '3')
  near(r.beforeHours, 2)
  assert.equal(r.beforeFirstCtx, '50010')
  assert.equal(r.beforeLastCtx, '52010')
  near(r.beforeUnits, 0.07051 + 0.00741 + 0.00753)
  assert.equal(r.firstInput, '5')
  assert.equal(r.firstCacheWrite, '10000')
  assert.equal(r.firstCacheRead, '0')
  assert.equal(r.afterCalls, '4')
  assert.equal(r.afterFirstCtx, '10005')
})

test('the summary is an estimate, the saving and the break-even follow the counterfactual', () => {
  const dir = workspace()
  const t = put(dir, 's.jsonl', session())
  const log = join(dir, 'c.csv')
  run(['record', '--transcript', t, '--log', log])
  const [r] = rows(log)
  assert.equal(r.summaryEstimated, '1')
  near(r.summaryUnits, 0.02604)
  near(r.firstUnits, 0.014005)
  assert.equal(r.resumeCalls, '1')
  assert.equal(r.resumeGrowth, '105')
  near(r.resumeUnits, 0.0003451)
  near(r.savingUnits, 0.0033604)
  near(r.netUnits, 0.0033604 - (0.02604 + 0.014005 + 0.0003451))
  assert.equal(Number(r.breakEvenCalls).toFixed(1), '48.1')
})

test('model weights apply to the units', () => {
  const dir = workspace()
  const t = put(dir, 's.jsonl', session().replaceAll('claude-sonnet-5-5', 'claude-opus-5-5'))
  const log = join(dir, 'c.csv')
  run(['record', '--transcript', t, '--log', log])
  near(rows(log)[0].firstUnits, 0.014005 * 1.4)
})

test('repeated work counts results of reads that also occur before, without the flow file', () => {
  const dir = workspace()
  const t = put(dir, 's.jsonl', session())
  const log = join(dir, 'c.csv')
  run(['record', '--transcript', t, '--log', log])
  const [r] = rows(log)
  assert.equal(r.repeatedCount, '1')
  assert.equal(r.repeatedTokens, '100')
})

test('a cache loss in the segment before is counted', () => {
  const dir = workspace()
  const text = [
    call('b1', 0, { cache_creation_input_tokens: 50000 }),
    call('b2', 400, { cache_creation_input_tokens: 52000, cache_read_input_tokens: 100 }),
    call('b3', 401, { cache_creation_input_tokens: 100, cache_read_input_tokens: 52000 }),
    boundary(402),
    call('a1', 403, { cache_creation_input_tokens: 10000 }),
  ].join('\n')
  const t = put(dir, 's.jsonl', `${text}\n`)
  const log = join(dir, 'c.csv')
  run(['record', '--transcript', t, '--log', log])
  const [r] = rows(log)
  assert.equal(r.cacheLossCalls, '1')
  near(r.cacheLossUnits, (52000 * (1.4 - 0.02)) / 1e6)
})

test('record is idempotent', () => {
  const dir = workspace()
  const t = put(dir, 's.jsonl', session())
  const log = join(dir, 'c.csv')
  run(['record', '--transcript', t, '--log', log])
  const first = readFileSync(log, 'utf8')
  run(['record', '--transcript', t, '--log', log])
  assert.equal(readFileSync(log, 'utf8'), first)
})

test('record updates a row while the segment after it grows', () => {
  const dir = workspace()
  const t = put(dir, 's.jsonl', session({ afterCalls: 2 }))
  const log = join(dir, 'c.csv')
  run(['record', '--transcript', t, '--log', log])
  assert.equal(rows(log)[0].afterCalls, '2')
  writeFileSync(t, session())
  run(['record', '--transcript', t, '--log', log])
  assert.equal(rows(log).length, 1)
  assert.equal(rows(log)[0].afterCalls, '4')
})

test('record keeps a row of a transcript that is gone and leaves no temporary file', () => {
  const dir = workspace()
  const log = join(dir, 'state', 'c.csv')
  run(['record', '--transcript', put(dir, 'a.jsonl', session()), '--log', log])
  run(['record', '--transcript', put(dir, 'b.jsonl', session()), '--log', log])
  assert.deepEqual(
    rows(log)
      .map((r) => r.session)
      .sort(),
    ['a', 'b'],
  )
  assert.deepEqual(readdirSync(join(dir, 'state')), ['c.csv'])
})

test('a transcript without a compact adds no row', () => {
  const dir = workspace()
  const t = put(dir, 's.jsonl', `${call('x', 0, { input_tokens: 1 })}\n`)
  const log = join(dir, 'c.csv')
  assert.equal(run(['record', '--transcript', t, '--log', log]).status, 0)
  assert.equal(existsSync(log) ? rows(log).length : 0, 0)
})

test('a message ID counts once and a sidechain call counts never', () => {
  const dir = workspace()
  const b2 = session()
    .split('\n')
    .find((l) => l.includes('"id":"b2"'))
  const side = b2
    .replace('"type":"assistant"', '"type":"assistant","isSidechain":true')
    .replace('"id":"b2"', '"id":"side"')
  const text = session().replace(b2, `${b2}\n${b2}\n${side}`)
  const t = put(dir, 's.jsonl', text)
  const log = join(dir, 'c.csv')
  run(['record', '--transcript', t, '--log', log])
  assert.equal(rows(log)[0].beforeCalls, '3')
})

test('the default scan reads only lead sessions with the resume mark, and never subagents', () => {
  const home = workspace()
  const proj = join(home, '.claude', 'projects', '-workspace-opus-x')
  put(proj, 'lead.jsonl', session())
  put(proj, 'other.jsonl', session({ mark: false }))
  put(proj, join('lead', 'subagents', 'agent-1.jsonl'), session())
  const log = join(home, 'c.csv')
  assert.equal(run(['record', '--log', log], { HOME: home }).status, 0)
  assert.deepEqual(
    rows(log).map((r) => r.session),
    ['lead'],
  )
})

test('the CSV holds numbers, times, and IDs only', () => {
  const dir = workspace()
  const t = put(dir, 'sess-1.jsonl', session())
  const log = join(dir, 'c.csv')
  run(['record', '--transcript', t, '--log', log])
  const [r] = rows(log)
  for (const [k, v] of Object.entries(r))
    if (!['time', 'session', 'trigger', 'precomputed', 'model'].includes(k))
      assert.match(v, /^-?\d+(\.\d+)?(e-\d+)?$|^$/, k)
  assert.doesNotMatch(readFileSync(log, 'utf8'), /shared\.ts|autonomous/)
})

test('report gives one short line for each compact, and totals', () => {
  const dir = workspace()
  const log = join(dir, 'c.csv')
  run(['record', '--transcript', put(dir, 'a.jsonl', session()), '--log', log])
  const { status, out } = run(['report', '--log', log])
  assert.equal(status, 0)
  const lines = out.split('\n').filter(Boolean)
  assert.ok(lines.length >= 3)
  for (const l of lines) assert.ok(l.length <= 120, l)
  assert.match(out, /total/)
})

test('report --json and --since', () => {
  const dir = workspace()
  const log = join(dir, 'c.csv')
  run(['record', '--transcript', put(dir, 'a.jsonl', session()), '--log', log])
  const all = JSON.parse(run(['report', '--log', log, '--json']).out)
  assert.equal(all.rows.length, 1)
  near(all.totals.saving, 0.0033604)
  near(all.totals.cost, 0.02604 + 0.014005 + 0.0003451)
  assert.equal(JSON.parse(run(['report', '--log', log, '--json', '--since', '2026-12-01']).out).rows.length, 0)
})

test('arguments are checked with exit code 2', () => {
  const log = join(workspace(), 'c.csv')
  assert.equal(run([]).status, 2)
  assert.equal(run(['frob']).status, 2)
  assert.equal(run(['record', '--bogus']).status, 2)
  assert.equal(run(['record', '--transcript']).status, 2)
  assert.equal(run(['record', '--transcript', join(workspace(), 'none.jsonl'), '--log', log]).status, 2)
  assert.equal(run(['report', '--since', 'never', '--log', log]).status, 2)
  assert.equal(run(['report', '--log', log]).status, 2)
})
