// Usage: node --test dispatch-check.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CAPS, dispatch } from './dispatch-check.mjs'

const HEADER =
  'time,mem_mb,mem_max_mb,mem_pct,anon_mb,file_mb,swap_mb,cpu_cores_used,cpu_quota_cores,cpu_pct,throttled_pct,mem_psi_some10'
const NOW = Date.parse('2026-12-01T10:00:00Z')
const GB = 1024 ** 3
// `anon` is the anon memory in percent of the limit. `mem_pct` is 99 in each line: the check does not read it.
const line = (iso, anon, throttled, psi = 0) => `${iso},1,100,99,${anon},0,0,1,4,25,${throttled},${psi}`
const csv = (...rows) => `${HEADER}\n${rows.join('\n')}\n`
const good = csv(line('2026-12-01T09:50:00Z', 99, 99), line('2026-12-01T09:59:00Z', 50.5, 5))
const RUNS = (failed) =>
  Array.from({ length: 10 }, (_, index) => ({ name: 'CI/CD', conclusion: index < failed ? 'failure' : 'success' }))

const make = (over = {}) => {
  const calls = []
  const deps = {
    now: () => NOW,
    readLog: () => good,
    freeBytes: () => 50 * GB,
    setBoard: (id, status) => calls.push(['board', id, status]),
    addRow: (row) => calls.push(['row', row]),
    mainRuns: () => RUNS(0),
    ...over,
  }
  return { deps, calls }
}
const who = ['--role', 'implementer', '--model', 'sonnet']
const base = ['--implementers', '0', '--total', '3']
// Adds the role and the model when the arguments name no role.
const run = (args = base, over) => {
  const { deps, calls } = make(over)
  return { ...dispatch(args.includes('--role') ? args : [...args, ...who], deps), calls }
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
test('refuses anon memory at 80 % of the limit', () => {
  const result = run(base, { readLog: () => csv(line('2026-12-01T09:59:00Z', 80, 5)) })
  assert.match(result.output, /anon memory 80 %/)
  assert.equal(run(base, { readLog: () => csv(line('2026-12-01T09:59:00Z', 79, 5)) }).code, 0)
})
test('refuses a memory pressure of 10', () => {
  const result = run(base, { readLog: () => csv(line('2026-12-01T09:59:00Z', 50, 5, 10)) })
  assert.match(result.output, /memory pressure 10/)
  assert.equal(run(base, { readLog: () => csv(line('2026-12-01T09:59:00Z', 50, 5, 9.9)) }).code, 0)
})
test('does not read mem_pct', () => {
  const log = `time,mem_pct,anon_mb,mem_max_mb,throttled_pct,mem_psi_some10\n2026-12-01T09:59:00Z,100,10,100,5,0\n`
  assert.equal(run(base, { readLog: () => log }).code, 0)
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
bad('too few cells', csv('2026-12-01T09:59:00Z,1,100,99,50,0,0,1,4,25,5'))
bad('too many cells', csv(`${line('2026-12-01T09:59:00Z', 50, 5)},7`))
bad('empty memory', csv(line('2026-12-01T09:59:00Z', '', 5)))
bad('empty throttling', csv(line('2026-12-01T09:59:00Z', 50, '')))
bad('empty pressure', csv(line('2026-12-01T09:59:00Z', 50, 5, '')))
bad('memory not a number', csv(line('2026-12-01T09:59:00Z', 'abc', 5)))
bad('throttling is NaN', csv(line('2026-12-01T09:59:00Z', 50, 'NaN')))
bad('memory is Infinity', csv(line('2026-12-01T09:59:00Z', 'Infinity', 5)))
bad('memory limit is 0', csv('2026-12-01T09:59:00Z,1,0,99,50,0,0,1,4,25,5,0'))
bad('memory limit is NaN', csv('2026-12-01T09:59:00Z,1,NaN,99,50,0,0,1,4,25,5,0'))
bad('time more than 5 s in the future', csv(line('2026-12-01T10:00:06Z', 50, 5)))
bad('time not a date', csv(line('soon', 50, 5)))
bad('header has no anon_mb', `${HEADER.replace('anon_mb', 'anon_x')}\n${line('2026-12-01T09:59:00Z', 50, 5)}\n`)
test('accepts a time up to 5 s in the future', () => {
  assert.equal(run(base, { readLog: () => csv(line('2026-12-01T10:00:05Z', 50, 5)) }).code, 0)
})
test('reads the cells by the names of the header', () => {
  const header = 'throttled_pct,time,anon_mb,mem_psi_some10,mem_max_mb'
  const log = `${header}\n5,2026-12-01T09:59:00Z,180,0,200\n`
  assert.match(run(base, { readLog: () => log }).output, /anon memory 90 %/)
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
    ['row', 'a1 | run [implementer sonnet]'],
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

const as = (role, model, ...more) => run([...base, '--role', role, '--model', model, ...more])
test('needs --role and --model', () => {
  const { deps } = make()
  assert.equal(dispatch(base, deps).code, 2)
  assert.equal(dispatch([...base, '--role', 'sublead'], deps).code, 2)
  assert.equal(dispatch([...base, '--model', 'sonnet'], deps).code, 2)
  assert.equal(as('captain', 'sonnet').code, 2)
})
test('refuses a model that the role does not permit', () => {
  const result = as('sublead', 'opus')
  assert.equal(result.code, 1)
  assert.equal(result.output, 'DISPATCH no: model opus is not permitted for the role sublead (permitted: sonnet)')
  assert.equal(as('sublead', 'claude-opus-5-5').code, 1)
  assert.equal(as('implementer', 'opus').code, 1)
  assert.equal(as('final-review', 'sonnet').code, 1)
  assert.equal(as('ruling', 'sonnet').code, 1)
  assert.equal(as('other', 'fable').code, 1)
  assert.equal(as('other', 'gpt').code, 1)
})
test('accepts the model of the role, as a short name or a full name', () => {
  assert.equal(as('sublead', 'sonnet').code, 0)
  assert.equal(as('sublead', 'claude-sonnet-5-5').code, 0)
  assert.equal(as('final-review', 'claude-opus-5-5').code, 0)
  assert.equal(as('ruling', 'opus').code, 0)
  assert.equal(as('plan-fix', 'opus').code, 0)
  assert.equal(as('plan-fix', 'sonnet').code, 0)
  assert.equal(as('scout', 'haiku').code, 0)
  assert.equal(as('scout-runner', 'sonnet').code, 0)
  assert.equal(as('ab-judge', 'claude-fable-5-2').code, 0)
})
test('--owner-rule with a date permits another model, and the row records it', () => {
  const args = ['--owner-rule', '2026-12-07', '--issue', 'PVTI_1', '--row', '| a1 | run |']
  const result = as('diagnosis', 'fable', ...args)
  assert.equal(result.code, 0)
  assert.deepEqual(result.calls[1], ['row', '| a1 | run [diagnosis fable, owner rule 2026-12-07] |'])
  assert.equal(as('sublead', 'opus', '--owner-rule', 'yes').code, 2)
})
test('refuses a planner and a sublead when 3 of the last 10 runs of main failed', () => {
  for (const [role, model] of [
    ['planner', 'opus'],
    ['sublead', 'sonnet'],
  ]) {
    const result = run([...base, '--role', role, '--model', model], { mainRuns: () => RUNS(3) })
    assert.equal(result.code, 1)
    assert.match(result.output, /main is not stable: 3 of the last 10 runs failed/)
    assert.equal(run([...base, '--role', role, '--model', model], { mainRuns: () => RUNS(2) }).code, 0)
  }
})
test('--not-feature starts a planner or a sublead while main is not stable', () => {
  const args = [...base, '--role', 'sublead', '--model', 'sonnet', '--not-feature']
  assert.equal(run(args, { mainRuns: () => RUNS(9) }).code, 0)
})
test('reads the runs of main only for a planner and a sublead of a feature', () => {
  const never = () => {
    throw new Error('read')
  }
  assert.equal(run(base, { mainRuns: never }).code, 0)
  const args = [...base, '--role', 'planner', '--model', 'opus']
  assert.match(run(args, { mainRuns: never }).output, /^DISPATCH no: the runs of main are not readable/)
  assert.equal(run([...args, '--not-feature'], { mainRuns: never }).code, 0)
})
