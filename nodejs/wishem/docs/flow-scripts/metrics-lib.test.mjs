// Usage: node --test metrics-lib.test.mjs
import assert from 'node:assert/strict'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { mock, test } from 'node:test'
import {
  bucketMeans,
  category,
  DAYS,
  fileSeries,
  githubSeries,
  makeMetrics,
  parseCsv,
  scan,
  transcriptSeries,
  units,
} from './metrics-lib.mjs'

const folder = (name) => {
  mkdirSync('.superpowers', { recursive: true })
  return resolve(mkdtempSync(join('.superpowers', `${name}-`)))
}

test('metrics: units weigh the model and the kind of token', () => {
  assert.equal(units('sonnet', [10, 1, 0, 0]), 15)
  assert.equal(units('opus', [10, 1, 0, 0]), 75)
  assert.equal(units('other', [0, 0, 4, 10]), 6)
  assert.equal(units('haiku', [3, 0, 0, 0]), 1)
})

test('metrics: the category of a subagent comes from its description', () => {
  assert.equal(category('Fixer for #1804'), 'fixer')
  assert.equal(category('Implementer task 3'), 'implementer')
  assert.equal(category('Review of PR 5'), 'review')
  assert.equal(category('Break-test of x'), 'break-test')
  assert.equal(category('Sublead for M3'), 'sublead')
  assert.equal(category('Scout run'), 'scout')
  assert.equal(category(''), 'other')
  assert.equal(category(undefined), 'other')
})

test('metrics: the CSV parser reads quoted fields and takes a given header', () => {
  assert.deepEqual(parseCsv('a,b\n1,"x, ""y"""\n\n2,z\n'), [
    { a: '1', b: 'x, "y"' },
    { a: '2', b: 'z' },
  ])
  assert.deepEqual(parseCsv('1,2\n', ['p', 'q']), [{ p: '1', q: '2' }])
})

test('metrics: bucket means and maxima of numeric columns', () => {
  const since = Date.parse('2026-12-09T00:00:00Z')
  const rows = [
    { time: '2026-12-09T00:00:10Z', v: '2' },
    { time: '2026-12-09T00:01:00Z', v: '4' },
    { time: '2026-12-09T00:05:00Z', v: 'x' },
    { time: '2026-12-08T00:00:00Z', v: '100' },
  ]
  const result = bucketMeans(rows, ['v'], 120_000, since)
  assert.equal(result.length, 2)
  assert.deepEqual([result[0].count, result[0].v, result[0].max.v], [2, 3, 4])
  assert.deepEqual([result[1].count, result[1].v], [1, null])
})

test('metrics: the series of the state files drop old rows', () => {
  const dir = folder('metrics-files')
  try {
    const now = Date.parse('2026-12-09T12:00:00Z')
    writeFileSync(
      join(dir, 'heavy-log.csv'),
      'time,exit,wait_ms,run_ms\n2026-12-09T11:10:00Z,1,2000,4000\n2026-12-09T11:20:00Z,0,0,2000\n',
    )
    writeFileSync(
      join(dir, 'utilization.csv'),
      'reported_at,percent,note\n2026-12-09T10:00:00Z,40,a\n2026-12-09T10:30:00Z,,b\n2026-11-01T10:00:00Z,50,old\n',
    )
    writeFileSync(join(dir, 'flakes.csv'), '2026-12-09T09:00:00Z,12,1,job,merged\n2026-11-01T09:00:00Z,1,1,job,old\n')
    const series = fileSeries(dir, now)
    assert.equal(series.heavy.length, 1)
    assert.deepEqual(
      [series.heavy[0].count, series.heavy[0].failed, series.heavy[0].wait_s, series.heavy[0].run_s],
      [2, 0.5, 1, 3],
    )
    assert.deepEqual(series.usage, [{ time: Date.parse('2026-12-09T10:00:00Z'), percent: 40, note: 'a' }])
    assert.deepEqual(series.flakes, [{ time: Date.parse('2026-12-09T09:00:00Z'), job: 'job', result: 'merged' }])
    assert.deepEqual(series.resources, [])
    assert.deepEqual(series.compacts, [])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('metrics: the series of the heavy log skip the rows with the slot stopped', () => {
  const dir = folder('metrics-stopped')
  try {
    const now = Date.parse('2026-12-09T12:00:00Z')
    writeFileSync(
      join(dir, 'heavy-log.csv'),
      'time,slot,wait_ms,run_ms,exit,slots,command\n' +
        '2026-12-09T11:10:00Z,1,0,60000,0,3,"x"\n' +
        '2026-12-09T11:20:00Z,stopped,0,2400000,0,3,"x"\n',
    )
    const { heavy } = fileSeries(dir, now)
    assert.equal(heavy.length, 1)
    assert.deepEqual([heavy[0].count, heavy[0].run_s], [1, 60])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('metrics: the scan reads transcripts step by step and the series count tokens, turns, and agents', () => {
  const dir = folder('metrics-scan')
  try {
    const now = Date.parse('2026-12-09T12:30:00Z')
    const project = join(dir, 'projects', '-workspace-opus')
    const subs = join(project, 'session1', 'subagents')
    mkdirSync(subs, { recursive: true })
    const assistant = (time, id, model, usage) =>
      JSON.stringify({ type: 'assistant', timestamp: time, message: { id, model, usage } })
    const user = (time) => JSON.stringify({ type: 'user', timestamp: time, message: { content: 'hi' } })
    const lead = join(project, 'lead.jsonl')
    writeFileSync(
      lead,
      [
        user('2026-12-09T11:05:00Z'),
        assistant('2026-12-09T11:06:00Z', 'm1', 'claude-sonnet-5', { input_tokens: 10, output_tokens: 2 }),
        assistant('2026-12-09T11:06:01Z', 'm1', 'claude-sonnet-5', { input_tokens: 99, output_tokens: 99 }),
        'not json "usage"',
      ].join('\n') + '\n',
    )
    writeFileSync(
      join(subs, 'a1.jsonl'),
      assistant('2026-12-09T11:10:00Z', 'm2', 'claude-opus-5', { input_tokens: 1, output_tokens: 1 }) + '\n',
    )
    writeFileSync(join(subs, 'a1.meta.json'), JSON.stringify({ description: 'Fixer for #1', finished: true }))
    const root = join(dir, 'projects')
    const first = scan({ stateDir: dir, root, now })
    assert.equal(first.files[lead].offset, readFileSync(lead).length)
    writeFileSync(
      lead,
      readFileSync(lead, 'utf8') +
        assistant('2026-12-09T11:07:00Z', 'm3', 'claude-sonnet-5', { output_tokens: 3 }) +
        '\n',
    )
    const second = scan({ stateDir: dir, root, now })
    const series = transcriptSeries(second, now)
    const hour = series.tokens.find((row) => row.time === Date.parse('2026-12-09T11:00:00Z'))
    assert.equal(hour.sonnet.input, 10)
    assert.equal(hour.sonnet.output, 5)
    assert.equal(hour.opus.units, 30)
    assert.deepEqual([hour._by.fixer, hour._by.lead], [30, 35])
    assert.equal(series.turns[0].lead, 1)
    assert.deepEqual(
      series.done.map((row) => row.fixer),
      [1],
    )
    assert.equal(series.agents.length, 14 * 24 * 6 + 1)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('metrics: GitHub is read with REST only, through search', async () => {
  const dir = folder('metrics-gh')
  const log = join(dir, 'calls.log')
  writeFileSync(
    join(dir, 'gh'),
    `#!/usr/bin/env node\nimport { appendFileSync } from 'node:fs'\nappendFileSync(${JSON.stringify(log)}, JSON.stringify(process.argv.slice(2)) + '\\n')\nconsole.log('2026-12-09T00:00:00Z\\t7\\tapp:wishem;x\\tTitle')\n`,
  )
  chmodSync(join(dir, 'gh'), 0o755)
  const saved = { PATH: process.env.PATH, WISHEM_NO_GITHUB: process.env.WISHEM_NO_GITHUB }
  delete process.env.WISHEM_NO_GITHUB
  process.env.PATH = `${dir}:${saved.PATH}`
  try {
    const series = await githubSeries(Date.parse('2026-12-09T12:00:00Z'))
    assert.deepEqual(series.closed, [
      { time: Date.parse('2026-12-09T00:00:00Z'), number: 7, labels: 'app:wishem;x', title: 'Title' },
    ])
    assert.equal(series.opened.length + series.merged.length, 2)
  } finally {
    process.env.PATH = saved.PATH
    if (saved.WISHEM_NO_GITHUB !== undefined) process.env.WISHEM_NO_GITHUB = saved.WISHEM_NO_GITHUB
  }
  const calls = readFileSync(log, 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
  rmSync(dir, { recursive: true, force: true })
  assert.equal(calls.length, 3)
  for (const args of calls) {
    assert.equal(args[0], 'api')
    assert.equal(args[args.indexOf('-X') + 1], 'GET')
    assert.ok(args.includes('search/issues'))
    assert.equal(
      args.some((arg) => /graphql/i.test(arg)),
      false,
    )
  }
})

test('metrics: GitHub is read each 10 minutes, and a read that is busy blocks the next one', async (t) => {
  const dir = folder('metrics-timer')
  mock.timers.enable({ apis: ['setInterval', 'setTimeout'] })
  t.after(() => {
    mock.timers.reset()
    rmSync(dir, { recursive: true, force: true })
  })
  let calls = 0
  makeMetrics(dir, {
    root: join(dir, 'no-transcripts'),
    fetchGithub: async () => {
      calls++
      return { closed: [], opened: [], merged: [] }
    },
  })
  mock.timers.tick(599_999)
  assert.equal(calls, 0)
  mock.timers.tick(1)
  assert.equal(calls, 1)
  await new Promise((done) => setImmediate(done))
  mock.timers.tick(600_000)
  assert.equal(calls, 2)
})
