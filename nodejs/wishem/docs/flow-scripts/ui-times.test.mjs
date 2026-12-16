// Usage: node --test ui-times.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { after, test } from 'node:test'

const script = join(import.meta.dirname, 'ui-times.mjs')
mkdirSync('.superpowers', { recursive: true })
const dir = resolve(mkdtempSync(join('.superpowers', 'ui-times-test-')))
after(() => rmSync(dir, { recursive: true, force: true }))
const receipts = join(dir, 'receipts')
const logs = join(dir, 'logs')
mkdirSync(logs, { recursive: true })

const ESC = String.fromCharCode(27)
const prefixed = (pkg, lines) => lines.map((line) => `${ESC}[2m${pkg}:test:ui: ${ESC}[22m${line}`).join('\n') + '\n'
const writeLog = (name, pkg, lines) => {
  const path = join(logs, `${name}.log`)
  writeFileSync(path, prefixed(pkg, lines))
  return path
}
const turbo = (pkg, ...rest) => ['pnpm', 'exec', 'turbo', 'run', 'test:ui', '--filter', pkg, '--only', ...rest]
const part = (pkg, id, start, durationMs, log, command = turbo(pkg)) => ({
  package: pkg,
  id,
  kind: 'ui',
  command,
  start,
  durationMs,
  log,
})
const playwright = (n, spec, title, time) => `${ESC}[32m  ✓${ESC}[39m  ${n} [p] › ${spec}:3:1 › ${title} (${time})`
const writeReceipt = (name, parts) =>
  writeFileSync(join(receipts, `${name}.json`), JSON.stringify({ format: 2, parts }))

mkdirSync(receipts)
const WB = '@thrashplay/wishem-workbench-app'
const sg = turbo(WB, '--', '--project=style-guide', '--fully-parallel', '--shard=1/12')
const other = turbo(WB, '--', '--shard=1/8')

// Receipt aaa111: a Playwright log (ANSI, prefix), a node --test log with nested subtests and a failed test.
writeReceipt('aaa111-tree', [
  part(
    '@t/a',
    'ui',
    '2026-12-01T10:00:00.000Z',
    10000,
    writeLog('a1', '@t/a', [
      playwright(1, 'tests/x.spec.ts', 'first', '2.0s'),
      playwright(2, 'tests/x.spec.ts', 'second', '500ms'),
      playwright(3, 'tests/y.spec.ts', 'third', '1.5s'),
      '✓ 572 modules transformed.',
    ]),
  ),
  part(
    '@t/b',
    'ui',
    '2026-12-01T10:01:00.000Z',
    30000,
    writeLog('b1', '@t/b', [
      '  ✔ inner a (1000.5ms)',
      '  ✔ inner b (2000ms)',
      '✔ suite one (5000ms)',
      '✔ top two (3000ms)',
      '✖ top three (1000ms)',
      'ℹ tests 3',
      '✖ failing tests:',
      '✖ top three (1000ms)',
    ]),
  ),
  { ...part('@t/b', 'test', '2026-12-01T10:02:00.000Z', 999000, join(logs, 'none.log')), kind: 'test' },
])

// Receipt bbb222: the same package again, a part with a gone log, two style-guide shards, one other shard.
writeReceipt('bbb222-tree', [
  part(
    '@t/b',
    'ui',
    '2026-12-05T10:00:00.000Z',
    40000,
    writeLog('b2', '@t/b', ['  ✔ inner a (1000ms)', '✔ suite one (7000ms)', '✔ top two (3000ms)']),
  ),
  part('@t/c', 'ui', '2026-12-05T10:01:00.000Z', 9000, join(logs, 'gone.log')),
  part(
    WB,
    'ui:g1of20',
    '2026-12-05T10:02:00.000Z',
    15000,
    writeLog('g1', WB, [
      playwright(1, 'tests/style-guide.spec.ts', 'a', '4.0s'),
      playwright(2, 'tests/style-guide.spec.ts', 'b', '2.0s'),
    ]),
    sg,
  ),
  part(
    WB,
    'ui:g2of20',
    '2026-12-05T10:03:00.000Z',
    11000,
    writeLog('g2', WB, [
      playwright(1, 'tests/style-guide.spec.ts', 'c', '2.0s'),
      playwright(2, 'tests/style-guide.spec.ts', 'd', '2.0s'),
    ]),
    sg,
  ),
  part(
    WB,
    'ui:g13of20',
    '2026-12-05T10:04:00.000Z',
    20000,
    writeLog('g13', WB, [
      playwright(1, 'tests/run.spec.ts', 'e', '10.0s'),
      playwright(2, 'tests/run.spec.ts', 'f', '2.0s'),
    ]),
    other,
  ),
])

const run = (...args) =>
  spawnSync(process.execPath, [script, '--receipts', receipts, ...args], { encoding: 'utf8', timeout: 30000 })
const block = (result, name) => {
  const lines = result.stdout.split('\n')
  const start = lines.indexOf(name)
  assert.notEqual(start, -1, `block ${name} in:\n${result.stdout}`)
  const rows = []
  for (const row of lines.slice(start + 1)) {
    if (!row.startsWith('  ')) break
    rows.push(row.trim().replace(/\s+/g, ' '))
  }
  return rows
}
const last = (result) => result.stdout.trimEnd().split('\n').at(-1)

test('prints the three blocks with --top', () => {
  const result = run('--top', '2')
  assert.equal(result.status, 0, result.stderr)
  const parts = block(result, 'parts')
  const specs = block(result, 'specs')
  const tests = block(result, 'tests')
  assert.equal(parts.length, 2)
  assert.equal(specs.length, 2)
  assert.equal(tests.length, 2)
  assert.equal(last(result), 'ui-times: 2 receipts, 7 parts, 6 logs')
})

test('the parts block gives the runs, the medians, and the overhead, largest median first', () => {
  const parts = block(run('--top', '10'), 'parts')
  assert.deepEqual(parts, [
    '@t/b ui runs 2 median 35.0 s tests 9.5 s overhead 25.5 s',
    `${'@thrashplay/wishem-workbench-app'} ui:other runs 1 median 20.0 s tests 12.0 s overhead 8.0 s`,
    `@thrashplay/wishem-workbench-app ui:style-guide runs 2 median 13.0 s tests 5.0 s overhead 8.0 s`,
    '@t/a ui runs 1 median 10.0 s tests 4.0 s overhead 6.0 s',
  ])
})

test('the specs block sums the tests of a spec in one log, and a node test with no file name is in node', () => {
  const specs = block(run('--top', '10'), 'specs')
  assert.deepEqual(specs, [
    '@thrashplay/wishem-workbench-app tests/run.spec.ts 12.0 s',
    '@t/b node 9.5 s',
    '@thrashplay/wishem-workbench-app tests/style-guide.spec.ts 5.0 s',
    '@t/a tests/x.spec.ts 2.5 s',
    '@t/a tests/y.spec.ts 1.5 s',
  ])
})

test('only the top-level node tests count, the nested tests and the failure list do not', () => {
  const tests = block(run('--top', '20'), 'tests')
  assert.ok(tests.includes('@t/b node :: suite one 6.0 s'), tests.join('\n'))
  assert.ok(tests.includes('@t/b node :: top two 3.0 s'))
  assert.ok(tests.includes('@t/b node :: top three 1.0 s'))
  assert.ok(!tests.some((row) => row.includes('inner')))
})

test('a Playwright log gives each test, with its spec file', () => {
  const tests = block(run('--top', '20'), 'tests')
  assert.ok(tests.includes('@t/a tests/x.spec.ts :: first 2.0 s'), tests.join('\n'))
  assert.ok(tests.includes('@t/a tests/x.spec.ts :: second 0.5 s'))
  assert.ok(tests.includes('@thrashplay/wishem-workbench-app tests/run.spec.ts :: e 10.0 s'))
})

test('the shards of workbench-app have the keys ui:style-guide and ui:other', () => {
  const parts = block(run('--top', '10'), 'parts')
  assert.equal(parts.filter((row) => row.includes('ui:style-guide runs 2')).length, 1)
  assert.equal(parts.filter((row) => row.includes('ui:other runs 1')).length, 1)
  assert.ok(!parts.some((row) => row.includes('ui:g')))
})

test('--since keeps the parts that start at that time or later', () => {
  const result = run('--since', '2026-12-03T00:00:00Z')
  assert.equal(last(result), 'ui-times: 1 receipts, 5 parts, 4 logs')
  assert.ok(!block(result, 'parts').some((row) => row.startsWith('@t/a ')))
  assert.equal(last(run('--since', '2026-12-05T10:00:00.000Z')), 'ui-times: 1 receipts, 5 parts, 4 logs')
  assert.equal(last(run('--since', '2026-12-05T10:00:00.001Z')), 'ui-times: 1 receipts, 4 parts, 3 logs')
})

test('--receipt keeps the receipts whose file name starts with the prefix', () => {
  const result = run('--receipt', 'aaa')
  assert.equal(last(result), 'ui-times: 1 receipts, 2 parts, 2 logs')
  assert.deepEqual(
    block(result, 'parts').map((row) => row.split(' ')[0]),
    ['@t/b', '@t/a'],
  )
})

test('a part with a log that is gone counts in parts, not in logs, and has no row', () => {
  const result = run()
  assert.equal(last(result), 'ui-times: 2 receipts, 7 parts, 6 logs')
  assert.ok(!result.stdout.includes('@t/c'))
})

test('a part of another kind is not used', () => {
  assert.equal(last(run('--receipt', 'aaa')), 'ui-times: 1 receipts, 2 parts, 2 logs')
})

test('no part gives only the last line and exit code 0', () => {
  const result = run('--receipt', 'zzz')
  assert.equal(result.status, 0)
  assert.equal(result.stdout, 'ui-times: 0 receipts, 0 parts, 0 logs\n')
  const missing = spawnSync(process.execPath, [script, '--receipts', join(dir, 'no-folder')], {
    encoding: 'utf8',
    timeout: 30000,
  })
  assert.equal(missing.status, 0)
  assert.equal(missing.stdout, 'ui-times: 0 receipts, 0 parts, 0 logs\n')
})

test('an unknown option is a usage error', () => {
  const result = run('--bogus')
  assert.equal(result.status, 2)
  assert.match(result.stderr, /^usage: node ui-times\.mjs /)
})

test('an option with no value is a usage error', () => {
  for (const option of ['--top', '--since', '--receipt', '--receipts']) {
    const result = spawnSync(process.execPath, [script, option], { encoding: 'utf8', timeout: 30000 })
    assert.equal(result.status, 2, option)
    assert.match(result.stderr, /^usage: node ui-times\.mjs /)
  }
  assert.equal(run('--top', '--since', '2026-12-01').status, 2)
  assert.equal(run('--top', 'x').status, 2)
  assert.equal(run('--since', 'tomorrow').status, 2)
})
