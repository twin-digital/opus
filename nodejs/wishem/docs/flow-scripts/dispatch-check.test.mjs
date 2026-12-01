// Usage: node --test dispatch-check.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CAPS, dispatch } from './dispatch-check.mjs'

const HEADER =
  'time,mem_mb,mem_max_mb,mem_pct,anon_mb,file_mb,swap_mb,cpu_cores_used,cpu_quota_cores,cpu_pct,throttled_pct'
const NOW = Date.parse('2026-12-01T10:00:00Z')
const GB = 1024 ** 3
const line = (iso, mem, throttled) => `${iso},1,2,${mem},0,0,0,1,4,25,${throttled}`
const csv = (...rows) => `${HEADER}\n${rows.join('\n')}\n`
const good = csv(line('2026-12-01T09:50:00Z', 99, 99), line('2026-12-01T09:59:00Z', 50.5, 5))

const make = (over = {}) => {
  const calls = []
  const deps = {
    now: () => NOW,
    readLog: () => good,
    freeBytes: () => 50 * GB,
    setBoard: (id, status) => calls.push(['board', id, status]),
    addRow: (row) => calls.push(['row', row]),
    ...over,
  }
  return { deps, calls }
}
const base = ['--implementers', '0', '--total', '3']
const run = (args = base, over) => {
  const { deps, calls } = make(over)
  return { ...dispatch(args, deps), calls }
}

test('says yes when each check passes', () => {
  const result = run()
  assert.equal(result.code, 0)
  assert.equal(result.output, 'DISPATCH yes')
})
test('uses the newest line of the log', () => {
  const result = run(base, {
    readLog: () => csv(line('2026-12-01T09:59:00Z', 50, 5), line('2026-12-01T09:50:00Z', 99, 99)),
  })
  assert.equal(result.code, 1)
  assert.match(result.output, /^DISPATCH no: .*log/)
})
test('refuses a log older than 3 minutes', () => {
  const result = run(base, { readLog: () => csv(line('2026-12-01T09:56:59Z', 50, 5)) })
  assert.match(result.output, /^DISPATCH no: .*log is 3 min/)
})
test('accepts a log of exactly 3 minutes', () => {
  assert.equal(run(base, { readLog: () => csv(line('2026-12-01T09:57:00Z', 50, 5)) }).code, 0)
})
test('refuses when the log is missing or empty', () => {
  assert.equal(run(base, { readLog: () => undefined }).code, 1)
  assert.equal(run(base, { readLog: () => `${HEADER}\n` }).code, 1)
})
test('refuses memory at 80 %', () => {
  const result = run(base, { readLog: () => csv(line('2026-12-01T09:59:00Z', 80, 5)) })
  assert.match(result.output, /memory 80/)
})
test('refuses throttling at 20 %', () => {
  const result = run(base, { readLog: () => csv(line('2026-12-01T09:59:00Z', 50, 20)) })
  assert.match(result.output, /throttling 20/)
})
test('refuses less than 10 GB free in /tmp', () => {
  const result = run(base, { freeBytes: () => 10 * GB - 1 })
  assert.match(result.output, /\/tmp/)
  assert.equal(run(base, { freeBytes: () => 10 * GB }).code, 0)
})
test('refuses at the cap of implementers', () => {
  assert.equal(CAPS.implementers, 1)
  const result = run(['--implementers', '1', '--total', '3'])
  assert.match(result.output, /implementers 1/)
})
test('refuses at the cap in total', () => {
  assert.equal(CAPS.total, 7)
  const result = run(['--implementers', '0', '--total', '7'])
  assert.match(result.output, /total 7/)
  assert.equal(run(['--implementers', '0', '--total', '6']).code, 0)
})
test('the slot of the milestone has the cap 1', () => {
  assert.equal(CAPS.milestoneSlot, 1)
  const slot = (n) => run([...base, '--for-token-use', '--milestone-slot', String(n)])
  assert.match(slot(1).output, /milestone slot 1 \(cap 1\)/)
  assert.equal(slot(0).code, 0)
})
test('with --for-token-use only the slot and the resources count', () => {
  const args = ['--for-token-use', '--milestone-slot', '0', '--implementers', '5', '--total', '9']
  assert.equal(run(args).code, 0)
  assert.equal(run(args, { freeBytes: () => 0 }).code, 1)
})
test('without the flag the slot count does not count', () => {
  assert.equal(run([...base, '--milestone-slot', '3']).code, 0)
})
test('--delegation checks only the total', () => {
  const args = ['--delegation', '--total', '3']
  assert.equal(run(args).code, 0)
  assert.equal(run(['--delegation', '--total', '7']).code, 1)
  assert.equal(run(['--delegation', '--total', '3', '--implementers', '4']).code, 0)
})
test('a count that the mode needs is a usage error', () => {
  assert.equal(run(['--for-token-use']).code, 2)
  assert.equal(run(['--for-token-use', '--milestone-slot', 'x']).code, 2)
  assert.equal(run(['--delegation']).code, 2)
  assert.equal(run([...base, '--milestone-slot', 'x']).code, 2)
  assert.equal(run(['--for-token-use', '--delegation', '--milestone-slot', '0', '--total', '1']).code, 2)
})
test('a flag value that starts with -- is a usage error', () => {
  assert.equal(run(['--implementers', '--total', '--total', '3']).code, 2)
  assert.equal(run([...base, '--issue', '--row', '--row', 'x']).code, 2)
})
test('names the board write when the sheet fails', () => {
  const args = [...base, '--issue', 'PVTI_1', '--row', 'a1 | run']
  const result = run(args, {
    addRow: () => {
      throw new Error('sheet broke\nmore')
    },
  })
  assert.equal(result.code, 1)
  assert.equal(result.output.split('\n').length, 1)
  assert.match(result.output, /PVTI_1.*progress.*sheet broke/)
  assert.deepEqual(result.calls, [['board', 'PVTI_1', 'progress']])
})
const bad = (name, log, now) => {
  test(`fails closed: ${name}`, () => {
    const result = run(base, { readLog: () => log, ...(now ? { now: () => now } : {}) })
    assert.equal(result.code, 1)
    assert.match(result.output, /resource log line not valid/)
  })
}
bad('too few cells', csv('2026-12-01T09:59:00Z,1,2,50,0,0,0,1,4,25'))
bad('too many cells', csv(`${line('2026-12-01T09:59:00Z', 50, 5)},7`))
bad('empty memory', csv(line('2026-12-01T09:59:00Z', '', 5)))
bad('empty throttling', csv(line('2026-12-01T09:59:00Z', 50, '')))
bad('memory not a number', csv(line('2026-12-01T09:59:00Z', 'abc', 5)))
bad('throttling is NaN', csv(line('2026-12-01T09:59:00Z', 50, 'NaN')))
bad('memory is Infinity', csv(line('2026-12-01T09:59:00Z', 'Infinity', 5)))
bad('time more than 5 s in the future', csv(line('2026-12-01T10:00:06Z', 50, 5)))
bad('time not a date', csv(line('soon', 50, 5)))
bad('header has no mem_pct', `${HEADER.replace('mem_pct', 'mem_x')}\n${line('2026-12-01T09:59:00Z', 50, 5)}\n`)
test('accepts a time up to 5 s in the future', () => {
  assert.equal(run(base, { readLog: () => csv(line('2026-12-01T10:00:05Z', 50, 5)) }).code, 0)
})
test('reads the cells by the names of the header', () => {
  const header = 'throttled_pct,time,mem_pct'
  const log = `${header}\n5,2026-12-01T09:59:00Z,90\n`
  assert.match(run(base, { readLog: () => log }).output, /memory 90/)
})
test('lists each reason on one line', () => {
  const result = run(['--implementers', '2', '--total', '9'], { freeBytes: () => 0 })
  assert.equal(result.output.split('\n').length, 1)
  assert.match(result.output, /implementers 2.*total 9.*\/tmp/)
})
test('writes the board and the sheet only on yes', () => {
  const args = [...base, '--issue', 'PVTI_1', '--row', 'a1 | run']
  assert.deepEqual(run(args).calls, [
    ['board', 'PVTI_1', 'progress'],
    ['row', 'a1 | run'],
  ])
  assert.deepEqual(run(args, { freeBytes: () => 0 }).calls, [])
})
test('needs --implementers and --total', () => {
  assert.equal(run(['--total', '3']).code, 2)
  assert.equal(run(['--implementers', 'x', '--total', '3']).code, 2)
})
test('needs --issue and --row together', () => {
  assert.equal(run([...base, '--issue', 'PVTI_1']).code, 2)
  assert.equal(run([...base, '--row', 'x']).code, 2)
})
