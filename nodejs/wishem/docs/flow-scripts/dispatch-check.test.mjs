// Usage: node --test dispatch-check.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fresh, mainRepo, run as runScript } from './control-fixture.mjs'
import { CAPS, argvFaults, dispatch as dispatchStamped, fileStore } from './dispatch-check.mjs'
import { DEFAULT_LIMITS } from './limits.mjs'
import { STATE_DIR } from './state-dir.mjs'
import { appendEvent, writeHandOff } from './work-events.mjs'

const HEADER =
  'time,mem_mb,mem_max_mb,mem_pct,anon_mb,file_mb,swap_mb,cpu_cores_used,cpu_quota_cores,cpu_pct,throttled_pct,mem_psi_some10,mem_psi_some60'
const NOW = Date.parse('2026-12-01T10:00:00Z')
const GB = 1024 ** 3
// `anon` is the anon memory in percent of the limit. `mem_pct` is 99 in each line: the check does not read it.
const line = (iso, anon, throttled, psi = 0) => `${iso},1,100,99,${anon},0,0,1,4,25,${throttled},0,${psi}`
const csv = (...rows) => `${HEADER}\n${rows.join('\n')}\n`
const good = csv(line('2026-12-01T09:50:00Z', 99, 99), line('2026-12-01T09:59:00Z', 50.5, 5))
const MAIN = (state, failed = 0) => ({ state, failed, total: 10 })

const make = (over = {}) => {
  const data = new Map()
  const calls = []
  const mismatches = []
  const deps = {
    now: () => NOW,
    readLog: () => good,
    freeBytes: () => 50 * GB,
    addRow: (row) => calls.push(['row', row]),
    handOff: (fields) => calls.push(['handOff', fields]),
    clearHandOff: () => {},
    mainHealth: () => MAIN('stable'),
    labels: () => [],
    issueOnMain: () => ({ plans: [], commits: [] }),
    loadSaved: (key) => data.get(key),
    storeSaved: (key, value) => data.set(key, value),
    limits: () => ({ limits: structuredClone(DEFAULT_LIMITS), faults: [] }),
    claims: () => [],
    currentSession: () => undefined,
    shadowLog: true,
    mismatchLog: (text) => mismatches.push(text),
    scriptCommit: () => 'abc123456',
    limitsPath: () => join(STATE_DIR, 'control', 'limits.json'),
    ...over,
  }
  return { deps, calls, mismatches }
}
const STAMP = ` [script abc123456, limits ${join(STATE_DIR, 'control', 'limits.json')}]`
// The stamp of the script has its own tests: each other test reads the answer with no stamp.
const bare = (text) => text.replace(/ \[script [^\]]*\]/, '')
const dispatch = (...args) => {
  const result = dispatchStamped(...args)
  return { ...result, output: bare(result.output) }
}
const who = [
  '--role',
  'implementer',
  '--model',
  'sonnet',
  '--stability-running',
  '1',
  '--stability-ready',
  '0',
  '--issue-number',
  '51',
]
const base = ['--implementers', '0', '--total', '3']
// Adds the role and the model when the arguments name no role, and an issue number when they have none.
const run = (args = base, over) => {
  const { deps, calls, mismatches } = make(over)
  const named = args.includes('--role') ? args : [...args, ...who]
  const numbered =
    named.includes('--issue-number') || named.includes('fable-slot') ? named : [...named, '--issue-number', '51']
  const result = dispatch(numbered, deps)
  return { ...result, calls, mismatches }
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
test('refuses anon memory at 87 % of the limit', () => {
  const result = run(base, { readLog: () => csv(line('2026-12-01T09:59:00Z', 87, 5)) })
  assert.match(result.output, /anon memory 87 %/)
  assert.equal(run(base, { readLog: () => csv(line('2026-12-01T09:59:00Z', 86, 5)) }).code, 0)
})
test('refuses a memory pressure of 10', () => {
  const result = run(base, { readLog: () => csv(line('2026-12-01T09:59:00Z', 50, 5, 10)) })
  assert.match(result.output, /memory pressure 10/)
  assert.equal(run(base, { readLog: () => csv(line('2026-12-01T09:59:00Z', 50, 5, 9.9)) }).code, 0)
})
test('reads the memory pressure from avg60, not from avg10', () => {
  const row = (some10, some60) => csv(`2026-12-01T09:59:00Z,1,100,99,50,0,0,1,4,25,0,${some10},${some60}`)
  assert.equal(run(base, { readLog: () => row(99, 0) }).code, 0)
  assert.match(run(base, { readLog: () => row(0, 12) }).output, /memory pressure 12/)
})
test('does not read mem_pct', () => {
  const log = `time,mem_pct,anon_mb,mem_max_mb,throttled_pct,mem_psi_some60\n2026-12-01T09:59:00Z,100,10,100,5,0\n`
  assert.equal(run(base, { readLog: () => log }).code, 0)
})
test('does not stop on CPU throttling and does not need its column', () => {
  assert.equal(run(base, { readLog: () => csv(line('2026-12-01T09:59:00Z', 50, 100)) }).code, 0)
  const log = 'time,anon_mb,mem_max_mb,mem_psi_some60\n2026-12-01T09:59:00Z,10,100,0\n'
  assert.equal(run(base, { readLog: () => log }).code, 0)
})
test('refuses less than 10 GB free in /tmp', () => {
  const result = run(base, { freeBytes: () => 10 * GB - 1 })
  assert.match(result.output, /\/tmp/)
  assert.equal(run(base, { freeBytes: () => 10 * GB }).code, 0)
})
// The caps of the owner rule of 2026-12-08 at 20:10 UTC.
const IMPLEMENTERS = CAPS.implementers
const TOTAL = CAPS.total
test('refuses at the cap of implementers', () => {
  assert.equal(IMPLEMENTERS, 3)
  const result = run(['--implementers', '3', '--total', '3'])
  assert.match(result.output, /implementers 3 \(cap 3\)/)
  assert.equal(run(['--implementers', '2', '--total', '3']).code, 0)
})
test('refuses at the cap in total', () => {
  assert.equal(TOTAL, 9)
  const result = run(['--implementers', '0', '--total', '9'])
  assert.match(result.output, /total 9 \(cap 9\)/)
  assert.equal(run(['--implementers', '0', '--total', '8']).code, 0)
})
test('the slot of the milestone has the cap 1', () => {
  assert.equal(CAPS.milestoneSlot, 1)
  const slot = (n) => run([...base, '--for-token-use', '--milestone-slot', String(n)])
  assert.match(slot(1).output, /milestone slot 1 \(cap 1\)/)
  assert.equal(slot(0).code, 0)
})
test('with --for-token-use only the slot and the resources count', () => {
  const args = [
    '--for-token-use',
    '--milestone-slot',
    '0',
    '--implementers',
    '5',
    '--total',
    '9',
    '--role',
    'other',
    '--model',
    'sonnet',
  ]
  assert.equal(run(args).code, 0)
  assert.equal(run(args, { freeBytes: () => 0 }).code, 1)
})
test('without the flag the slot count does not count', () => {
  assert.equal(run([...base, '--milestone-slot', '3']).code, 0)
})
test('--delegation checks only the total', () => {
  const other = ['--role', 'other', '--model', 'sonnet']
  assert.equal(run(['--delegation', '--total', '3', ...other]).code, 0)
  assert.equal(run(['--delegation', '--total', '18', ...other]).code, 1)
  assert.equal(run(['--delegation', '--total', '3', '--implementers', '9', ...other]).code, 0)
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
test('names the sheet when the row is not added', () => {
  const args = [...base, '--issue', '51', '--row', 'a1 | run']
  const result = run(args, {
    addRow: () => {
      throw new Error('sheet broke\nmore')
    },
  })
  assert.equal(result.code, 1)
  assert.equal(result.output.split('\n').length, 1)
  assert.match(result.output, /^DISPATCH error: sheet row not added: sheet broke more$/)
  assert.deepEqual(result.calls, [])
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
bad('empty pressure', csv(line('2026-12-01T09:59:00Z', 50, 5, '')))
bad('memory not a number', csv(line('2026-12-01T09:59:00Z', 'abc', 5)))
bad('pressure is NaN', csv(line('2026-12-01T09:59:00Z', 50, 5, 'NaN')))
bad('memory is Infinity', csv(line('2026-12-01T09:59:00Z', 'Infinity', 5)))
bad('memory limit is 0', csv('2026-12-01T09:59:00Z,1,0,99,50,0,0,1,4,25,5,0,0'))
bad('memory limit is NaN', csv('2026-12-01T09:59:00Z,1,NaN,99,50,0,0,1,4,25,5,0,0'))
bad('time more than 5 s in the future', csv(line('2026-12-01T10:00:06Z', 50, 5)))
bad('time not a date', csv(line('soon', 50, 5)))
bad('header has no anon_mb', `${HEADER.replace('anon_mb', 'anon_x')}\n${line('2026-12-01T09:59:00Z', 50, 5)}\n`)
test('accepts a time up to 5 s in the future', () => {
  assert.equal(run(base, { readLog: () => csv(line('2026-12-01T10:00:05Z', 50, 5)) }).code, 0)
})
test('reads the cells by the names of the header', () => {
  const header = 'throttled_pct,time,anon_mb,mem_psi_some60,mem_max_mb'
  const log = `${header}\n5,2026-12-01T09:59:00Z,180,0,200\n`
  assert.match(run(base, { readLog: () => log }).output, /anon memory 90 %/)
})
test('lists each reason on one line', () => {
  const result = run(['--implementers', '7', '--total', '19'], { freeBytes: () => 0 })
  assert.equal(result.output.split('\n').length, 1)
  assert.match(result.output, /implementers 7.*total 19.*\/tmp/)
})
test('writes the sheet row and makes no board write, only on yes', () => {
  const args = [...base, '--issue', '51', '--row', 'a1 | run']
  assert.deepEqual(
    run(args).calls.filter(([kind]) => kind === 'row'),
    [['row', 'a1 | run [implementer sonnet]']],
  )
  assert.deepEqual(run(args, { freeBytes: () => 0 }).calls, [])
})
test('does not add the note to a row that holds it', () => {
  const args = [...base, '--issue', '51', '--row', '| a1 | run [implementer sonnet] |']
  assert.deepEqual(run(args).calls[0], ['row', '| a1 | run [implementer sonnet] |'])
})
test('a check by hand and the check of the Agent call add one row', () => {
  const folder = mkdtempSync(join(tmpdir(), 'dispatch-check-test-'))
  const earlier = process.env.WISHEM_LEAD_SHEET
  try {
    const file = join(folder, 'lead.md')
    writeFileSync(file, '# Lead\n')
    process.env.WISHEM_LEAD_SHEET = file
    const { deps } = make()
    delete deps.addRow
    for (const row of ['a1 | run', 'a1 | run [implementer sonnet]']) {
      assert.equal(dispatch([...base, ...who, '--issue', '51', '--row', row], deps).output, 'DISPATCH yes')
    }
    assert.deepEqual(
      readFileSync(file, 'utf8')
        .split('\n')
        .filter((text) => text.includes('a1')),
      ['| a1 | run [implementer sonnet] |'],
    )
  } finally {
    if (earlier === undefined) delete process.env.WISHEM_LEAD_SHEET
    else process.env.WISHEM_LEAD_SHEET = earlier
    rmSync(folder, { recursive: true, force: true })
  }
})
test('hands the row text over for the next field of the hook line, only on yes', () => {
  const args = [...base, '--issue', '51', '--row', 'a1 | run']
  assert.deepEqual(run(args).calls, [
    ['row', 'a1 | run [implementer sonnet]'],
    ['handOff', { issue: 51, role: 'implementer', next: 'a1 | run [implementer sonnet]' }],
  ])
  assert.deepEqual(run(args, { freeBytes: () => 0 }).calls, [])
  assert.deepEqual(run(base).calls, [])
})
test('writes no hand-off when the row is not added', () => {
  const args = [...base, '--issue', '51', '--row', 'a1 | run']
  const result = run(args, {
    addRow: () => {
      throw new Error('no sheet')
    },
  })
  assert.equal(result.code, 1)
  assert.deepEqual(result.calls, [])
})
test('a fault of the hand-off write does not change the answer', () => {
  const args = [...base, '--issue', '51', '--row', 'a1 | run']
  const result = run(args, {
    handOff: () => {
      throw new Error('disk full')
    },
  })
  assert.deepEqual([result.code, result.output], [0, 'DISPATCH yes'])
})
test('a fault of the hand-off clear does not change the answer', () => {
  const args = [...base, '--issue', '51', '--row', 'a1 | run']
  const result = run(args, {
    clearHandOff: () => {
      throw new Error('disk full')
    },
  })
  assert.deepEqual([result.code, result.output], [0, 'DISPATCH yes'])
})
test('writes the hand-off file work/next/<issue>-<role>.json with the row text and a time', () => {
  const state = mkdtempSync(join(tmpdir(), 'dispatch-check-test-'))
  try {
    const args = [...base, '--issue', '51', '--row', 'a1 | run']
    const result = run(args, { handOff: (fields) => writeHandOff(state, fields) })
    assert.equal(result.code, 0)
    const written = JSON.parse(readFileSync(join(state, 'work/next/51-implementer.json'), 'utf8'))
    assert.equal(written.next, 'a1 | run [implementer sonnet]')
    assert.match(written.t, /^\d{4}-\d\d-\d\dT/)
    assert.deepEqual(readdirSync(join(state, 'work')), ['next'])
  } finally {
    rmSync(state, { recursive: true, force: true })
  }
})
test('the script has no board code', () => {
  const source = readFileSync(new URL('./dispatch-check.mjs', import.meta.url), 'utf8')
  assert.doesNotMatch(source, /board\.mjs|graphql|project item-edit|projectItems/i)
})
test('needs --implementers and --total', () => {
  assert.equal(run(['--total', '3']).code, 2)
  assert.equal(run(['--implementers', 'x', '--total', '3']).code, 2)
})
test('needs --issue and --row together', () => {
  assert.equal(run([...base, '--issue', '51']).code, 2)
  assert.equal(run([...base, '--row', 'x']).code, 2)
})

const counts = ['--stability-running', '1', '--stability-ready', '0', '--issue-number', '51']
const as = (role, model, ...more) => run([...base, '--role', role, '--model', model, ...counts, ...more])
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
  assert.equal(
    result.output,
    'DISPATCH no: the role sublead uses the model sonnet, not opus. Give model "sonnet" on the Agent call.',
  )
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
  assert.equal(as('sublead', 'opus', '--owner-rule', '2026-12-06').code, 2)
  const args = ['--owner-rule', '2026-12-07', '--issue', '51', '--row', '| a1 | run |']
  const result = as('diagnosis', 'fable', ...args)
  assert.equal(result.code, 0)
  assert.deepEqual(result.calls[0], ['row', '| a1 | run [diagnosis fable, owner rule 2026-12-07] |'])
  assert.equal(as('sublead', 'opus', '--owner-rule', 'yes').code, 2)
})
// The slot split of the owner rule of 2026-12-07. `ready` is the number of CI Stability issues that can start now.
const feature = (state, implementers, running, ready, role = 'sublead') =>
  run(
    [
      '--implementers',
      String(implementers),
      '--total',
      '3',
      '--role',
      role,
      '--model',
      role === 'final-review' ? 'opus' : 'sonnet',
      '--stability-running',
      String(running),
      '--stability-ready',
      String(ready),
    ],
    {
      mainHealth: () =>
        MAIN(
          state,
          state === 'stable' ? 1
          : state === 'unstable' ? 4
          : 7,
        ),
    },
  )
test('stable: feature work leaves 1 slot for CI Stability work that is ready', () => {
  assert.equal(feature('stable', IMPLEMENTERS - 2, 0, 1).code, 0)
  const result = feature('stable', IMPLEMENTERS - 1, 0, 1)
  assert.equal(result.code, 1)
  assert.equal(
    result.output,
    'DISPATCH no: main is stable (1 of the last 10 runs failed): 1 slot is reserved for CI Stability work that is ready',
  )
  assert.equal(feature('stable', IMPLEMENTERS - 1, 1, 1).code, 0)
})
test('unstable: feature work leaves 2 slots for CI Stability work that is ready', () => {
  assert.equal(feature('unstable', IMPLEMENTERS - 3, 0, 2).code, 0)
  assert.match(
    feature('unstable', IMPLEMENTERS - 2, 0, 2).output,
    /main is unstable \(4 of the last 10 runs failed\): 2 slots are reserved/,
  )
  assert.equal(feature('unstable', IMPLEMENTERS - 2, 1, 1).code, 0)
  assert.equal(feature('unstable', IMPLEMENTERS - 1, 1, 1).code, 1)
  assert.equal(feature('unstable', IMPLEMENTERS - 1, 2, 3).code, 0)
  assert.equal(feature('unstable', IMPLEMENTERS - 2, 2, 0).code, 0)
})
test('broken: no new feature work while CI Stability work is ready', () => {
  assert.equal(
    feature('broken', 0, 0, 1).output,
    'DISPATCH no: main is broken (7 of the last 10 runs failed): no new feature work while CI Stability work is ready',
  )
  assert.equal(feature('broken', 2, 2, 5).code, 1)
})
test('in each state the reserved slots go to features when no CI Stability issue is ready', () => {
  for (const state of ['stable', 'unstable', 'broken']) {
    assert.equal(feature(state, IMPLEMENTERS - 1, 0, 0).code, 0, state)
    assert.equal(feature(state, IMPLEMENTERS - 1, 2, 0).code, 0, state)
  }
})
test('work that is in the final review or later starts in each state', () => {
  for (const role of ['gate-runner', 'final-review', 'finisher'])
    assert.equal(feature('broken', IMPLEMENTERS - 1, 0, 4, role).code, 0, role)
})
test('--stability starts CI Stability work in each state, and needs no counts', () => {
  const args = [...base, '--role', 'sublead', '--model', 'sonnet', '--stability']
  assert.equal(run(args, { mainHealth: () => MAIN('broken', 7) }).code, 0)
  const never = () => {
    throw new Error('read')
  }
  assert.equal(run(args, { mainHealth: never }).code, 0)
})
test('a planner of a feature does not start while a reserved slot has no CI Stability work', () => {
  const planner = (state, running, ready, ...more) =>
    run(
      [
        '--delegation',
        '--total',
        '3',
        '--role',
        'planner',
        '--model',
        'opus',
        ...more,
        '--stability-running',
        String(running),
        '--stability-ready',
        String(ready),
      ],
      { mainHealth: () => MAIN(state, 4) },
    )
  assert.equal(planner('stable', 0, 1).code, 0)
  assert.equal(planner('unstable', 2, 1).code, 0)
  assert.equal(planner('unstable', 1, 0).code, 0)
  const result = planner('unstable', 1, 1)
  assert.equal(
    result.output,
    'DISPATCH no: main is unstable (4 of the last 10 runs failed): no new planner while a reserved slot has no CI Stability work',
  )
  assert.equal(planner('broken', 2, 1).code, 1)
  assert.equal(planner('broken', 2, 0).code, 0)
  assert.equal(planner('broken', 4, 3).code, 1)
})
test('feature work and a planner need the two counts of CI Stability work', () => {
  const { deps } = make()
  const args = [...base, '--role', 'sublead', '--model', 'sonnet']
  assert.equal(dispatch(args, deps).code, 2)
  assert.equal(dispatch([...args, '--stability-running', '1'], deps).code, 2)
  assert.equal(dispatch([...args, '--stability-running', 'x', '--stability-ready', '0'], deps).code, 2)
  assert.equal(dispatch(['--delegation', '--total', '1', '--role', 'planner', '--model', 'opus'], deps).code, 2)
  assert.equal(dispatch(['--delegation', '--total', '1', '--role', 'ruling', '--model', 'opus'], deps).code, 0)
})
test('fails closed when the state of main is not readable', () => {
  const never = () => {
    throw new Error('read')
  }
  assert.match(
    run(base, { mainHealth: never }).output,
    /^DISPATCH no: the state of main is not readable and none is saved/,
  )
  assert.equal(
    run(['--delegation', '--total', '1', '--role', 'ruling', '--model', 'opus'], { mainHealth: never }).code,
    0,
  )
})

test('--near-merge starts the work of a final fix wave in the state broken', () => {
  const args = ['--total', '3', '--implementers', String(IMPLEMENTERS - 1), '--role', 'fixer', '--model', 'sonnet']
  const broken = { mainHealth: () => MAIN('broken', 7) }
  assert.equal(run([...args, '--stability-running', '3', '--stability-ready', '1'], broken).code, 1)
  assert.equal(run([...args, '--near-merge'], broken).code, 0)
  const never = () => {
    throw new Error('read')
  }
  assert.equal(run([...args, '--near-merge'], { mainHealth: never }).code, 0)
  const full = [
    '--total',
    '3',
    '--implementers',
    String(IMPLEMENTERS),
    '--role',
    'fixer',
    '--model',
    'sonnet',
    '--near-merge',
  ]
  assert.equal(run(full, broken).code, 1)
})

// The Fable slots of the owner rule of 2026-12-07 16:05 UTC.
const fable = (running, ...more) =>
  run(['--total', '3', '--role', 'fable-slot', '--model', 'fable', '--fable-running', String(running), ...more], {
    labels: (issue) => (issue === '50' ? ['app:wishem', 'agent:fable'] : ['app:wishem']),
    mainHealth: () => MAIN('broken', 7),
  })
test('a Fable slot takes an issue with the label agent:fable, at most 2 at one time', () => {
  assert.equal(CAPS.fableSlots, 2)
  assert.equal(fable(0, '--issue-number', '50').code, 0)
  assert.equal(fable(1, '--issue-number', '50').code, 0)
  assert.equal(fable(2, '--issue-number', '50').output, 'DISPATCH no: fable slots 2 (cap 2)')
  assert.equal(fable(0, '--issue-number', '50', '--implementers', '9').code, 0)
})
test('a Fable slot refuses an issue with no label agent:fable, and another model', () => {
  assert.equal(
    fable(0, '--issue-number', '51').output,
    'DISPATCH no: #51 has no label agent:fable: a Fable slot takes only such an issue',
  )
  const sonnet = run([
    '--total',
    '3',
    '--role',
    'fable-slot',
    '--model',
    'sonnet',
    '--fable-running',
    '0',
    '--issue-number',
    '50',
  ])
  assert.match(sonnet.output, /the role fable-slot uses the model fable, not sonnet\./)
})
test('a Fable slot needs the issue number, the count, and the total', () => {
  assert.equal(fable(0).code, 2)
  assert.equal(run(['--total', '3', '--role', 'fable-slot', '--model', 'fable', '--issue-number', '50']).code, 2)
  assert.equal(
    run(['--role', 'fable-slot', '--model', 'fable', '--fable-running', '0', '--issue-number', '50']).code,
    2,
  )
  assert.equal(fable(0, '--issue-number', 'x').code, 2)
})
test('a normal role refuses an issue with the label agent:fable', () => {
  const labels = { labels: (issue) => (issue === '50' ? ['agent:fable'] : []) }
  const result = run([...base, ...who.slice(0, 8), '--issue-number', '50'], labels)
  assert.equal(
    result.output,
    'DISPATCH no: #50 has the label agent:fable: only a Fable slot (--role fable-slot) takes it',
  )
  assert.equal(run([...base, ...who.slice(0, 8), '--issue-number', '51'], labels).code, 0)
})
test('fails closed when the labels of the issue are not readable', () => {
  const never = {
    labels: () => {
      throw new Error('read')
    },
  }
  assert.match(
    run([...base, ...who.slice(0, 8), '--issue-number', '50'], never).output,
    /^DISPATCH no: the labels of #50 are not readable and none are saved/,
  )
  assert.equal(run(['--delegation', '--total', '1', '--role', 'diagnosis', '--model', 'sonnet'], never).code, 0)
})

// Issue #2170: GitHub gives no answer.
const down = () => {
  throw new Error('no answer')
}
const memoryStore = (seed = {}) => {
  const data = new Map(Object.entries(seed))
  return { data, load: (key) => data.get(key), store: (key, value) => data.set(key, value) }
}
const saved = (store) => ({ loadSaved: store.load, storeSaved: store.store })
const entry = (value, savedAt = new Date(NOW - 130 * 60_000).toISOString()) => ({ savedAt, value })
const issue50 = [...base, ...who.slice(0, 8), '--issue-number', '50']

test('saves the labels of an issue after a read, with the time', () => {
  const store = memoryStore()
  run(issue50, { ...saved(store), labels: () => ({ labels: ['x'], milestone: 3 }) })
  assert.deepEqual(store.data.get('labels-50'), entry({ labels: ['x'], milestone: 3 }, new Date(NOW).toISOString()))
})
test('uses the saved labels when GitHub gives no answer', () => {
  const store = memoryStore({ 'labels-50': entry({ labels: ['x'], milestone: 3 }) })
  const result = run(issue50, { ...saved(store), labels: down })
  assert.equal(result.code, 0)
  assert.equal(result.milestone, 3)
})
test('refuses a work role when the saved labels have agent:fable', () => {
  const store = memoryStore({ 'labels-50': entry({ labels: ['agent:fable'] }) })
  assert.match(run(issue50, { ...saved(store), labels: down }).output, /^DISPATCH no: #50 has the label agent:fable/)
})
test('refuses a work role when GitHub gives no answer and no labels are saved', () => {
  const result = run(issue50, { ...saved(memoryStore()), labels: down })
  assert.match(result.output, /^DISPATCH no: the labels of #50 are not readable and none are saved/)
})
test('a failed read does not change the saved labels', () => {
  const seed = entry({ labels: [] })
  const store = memoryStore({ 'labels-50': seed })
  run(issue50, { ...saved(store), labels: down })
  assert.deepEqual(store.data.get('labels-50'), seed)
})
test('a live label answer of the wrong shape is not saved', () => {
  for (const answer of [{ labels: 'x' }, {}, null, 'x']) {
    const store = memoryStore()
    const result = run(issue50, { ...saved(store), labels: () => answer })
    assert.equal(store.data.has('labels-50'), false, JSON.stringify(answer))
    assert.match(result.output, /^DISPATCH no: the labels of #50 are not readable and none are saved/)
  }
})
test('a saved label value with no valid time or the wrong shape counts as not saved', () => {
  for (const bad of [
    { value: { labels: [] } },
    { savedAt: 'x', value: { labels: [] } },
    { savedAt: 5, value: { labels: [] } },
    entry({ labels: 'x' }),
    entry(undefined),
    { labels: [] },
    null,
    'x',
  ]) {
    const result = run(issue50, { ...saved(memoryStore({ 'labels-50': bad })), labels: down })
    assert.match(
      result.output,
      /^DISPATCH no: the labels of #50 are not readable and none are saved/,
      JSON.stringify(bad),
    )
  }
})
test('a saved array of labels is valid', () => {
  const result = run(issue50, { ...saved(memoryStore({ 'labels-50': entry([]) })), labels: down })
  assert.equal(result.code, 0)
})
test('saves the state of main after a read, with the time', () => {
  const store = memoryStore()
  run(base, { ...saved(store), mainHealth: () => MAIN('broken', 3) })
  assert.deepEqual(store.data.get('main'), entry(MAIN('broken', 3), new Date(NOW).toISOString()))
})
test('uses the saved state of main when GitHub gives no answer', () => {
  const stable = memoryStore({ main: entry(MAIN('stable')) })
  assert.equal(run(base, { ...saved(stable), mainHealth: down }).code, 0)
  const broken = memoryStore({ main: entry(MAIN('broken', 5)) })
  const result = run([...base, ...who.slice(0, 7), '1'], { ...saved(broken), mainHealth: down })
  assert.match(result.output, /^DISPATCH no: main is broken/)
})
test('a failed read of the state of main does not change the saved state', () => {
  const seed = entry(MAIN('broken', 5))
  const store = memoryStore({ main: seed })
  run(base, { ...saved(store), mainHealth: down })
  assert.deepEqual(store.data.get('main'), seed)
})
test('a live state of main of the wrong shape is not saved', () => {
  for (const answer of [{}, null, { state: 5 }]) {
    const store = memoryStore()
    const result = run(base, { ...saved(store), mainHealth: () => answer })
    assert.equal(store.data.has('main'), false, JSON.stringify(answer))
    assert.match(result.output, /^DISPATCH no: the state of main is not readable and none is saved/)
  }
})
test('a saved state of main that is null, empty, untimed, or of the wrong shape counts as not saved', () => {
  for (const bad of [entry(null), entry({}), entry({ state: 5 }), { value: MAIN('stable') }, MAIN('stable'), null]) {
    const result = run(base, { ...saved(memoryStore({ main: bad })), mainHealth: down })
    assert.match(
      result.output,
      /^DISPATCH no: the state of main is not readable and none is saved/,
      JSON.stringify(bad),
    )
  }
})
test('refuses when GitHub gives no answer and no state of main is saved', () => {
  const result = run(base, { ...saved(memoryStore()), mainHealth: down })
  assert.match(result.output, /^DISPATCH no: the state of main is not readable and none is saved/)
})
test('the line marks a saved value with its age, on yes and on no', () => {
  const labels = memoryStore({ 'labels-50': entry({ labels: [] }) })
  assert.equal(run(issue50, { ...saved(labels), labels: down }).output, 'DISPATCH yes (saved labels of #50, 2h10m old)')
  const fable = memoryStore({
    'labels-50': entry({ labels: ['agent:fable'] }, new Date(NOW - 5 * 60_000).toISOString()),
  })
  assert.match(
    run(issue50, { ...saved(fable), labels: down }).output,
    /^DISPATCH no: #50 has the label agent:fable.* \(saved labels of #50, 5m old\)$/,
  )
  const main = memoryStore({ main: entry(MAIN('stable'), new Date(NOW - 26 * 3_600_000).toISOString()) })
  assert.equal(run(base, { ...saved(main), mainHealth: down }).output, 'DISPATCH yes (saved state of main, 26h0m old)')
})
test('the line has both marks, and no mark with live answers', () => {
  const both = memoryStore({ 'labels-50': entry({ labels: [] }), main: entry(MAIN('stable')) })
  assert.equal(
    run(issue50, { ...saved(both), labels: down, mainHealth: down }).output,
    'DISPATCH yes (saved labels of #50, 2h10m old) (saved state of main, 2h10m old)',
  )
  assert.equal(run(issue50, { ...saved(both) }).output, 'DISPATCH yes')
})
test('the file store keeps a value by key and gives undefined for a key that is missing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dispatch-store-'))
  try {
    const store = fileStore(join(dir, 'nested'))
    assert.equal(store.load('labels-1'), undefined)
    store.store('labels-1', { labels: ['a'] })
    assert.deepEqual(store.load('labels-1'), { labels: ['a'] })
    writeFileSync(join(dir, 'nested', 'main.json'), 'not json')
    assert.equal(store.load('main'), undefined)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// Re-review findings I-a, I-b, and M-a.
test('a role that takes a slot, a planner, a sublead, --near-merge, and --issue need --issue-number', () => {
  const { deps } = make()
  const split = ['--stability-running', '1', '--stability-ready', '0']
  const slot = (role, model, ...more) => dispatch([...base, '--role', role, '--model', model, ...more], deps).code
  for (const [role, model] of [
    ['implementer', 'sonnet'],
    ['fixer', 'sonnet'],
    ['sublead', 'sonnet'],
    ['task-review', 'sonnet'],
    ['finisher', 'sonnet'],
    ['final-review', 'opus'],
  ]) {
    assert.equal(slot(role, model, ...split), 2, role)
    assert.equal(slot(role, model, ...split, '--issue-number', '51'), 0, role)
  }
  assert.equal(slot('fixer', 'sonnet', '--near-merge'), 2)
  assert.equal(slot('sublead', 'sonnet', '--stability'), 2)
  const delegated = ['--delegation', '--total', '1']
  assert.equal(dispatch([...delegated, '--role', 'planner', '--model', 'opus', ...split], deps).code, 2)
  assert.equal(
    dispatch([...delegated, '--role', 'planner', '--model', 'opus', ...split, '--issue-number', '51'], deps).code,
    0,
  )
  assert.equal(dispatch([...delegated, '--role', 'sublead', '--model', 'sonnet'], deps).code, 2)
  assert.equal(dispatch([...delegated, '--role', 'fixer', '--model', 'sonnet', '--near-merge'], deps).code, 2)
  const row = ['--issue', '51', '--row', 'a1 | run']
  assert.equal(dispatch([...delegated, '--role', 'diagnosis', '--model', 'sonnet', ...row], deps).code, 2)
  assert.equal(
    dispatch([...delegated, '--role', 'diagnosis', '--model', 'sonnet', ...row, '--issue-number', '51'], deps).code,
    0,
  )
  for (const role of ['diagnosis', 'scout-runner', 'break-test']) {
    assert.equal(dispatch([...delegated, '--role', role, '--model', 'sonnet'], deps).code, 0, role)
  }
})
test('only the work roles refuse an issue with the label agent:fable', () => {
  const labels = { labels: () => ['agent:fable'] }
  const on = (role, model, ...mode) =>
    run(
      [
        ...(mode.length > 0 ? mode : base),
        '--role',
        role,
        '--model',
        model,
        ...counts.slice(0, 4),
        '--issue-number',
        '50',
      ],
      labels,
    )
  for (const [role, model] of [
    ['planner', 'opus'],
    ['sublead', 'sonnet'],
    ['implementer', 'sonnet'],
    ['fixer', 'sonnet'],
    ['plan-fix', 'sonnet'],
    ['finisher', 'sonnet'],
  ]) {
    assert.match(on(role, model).output, /^DISPATCH no: #50 has the label agent:fable/, role)
  }
  for (const [role, model] of [
    ['final-review', 'opus'],
    ['gate-runner', 'sonnet'],
    ['task-review', 'sonnet'],
    ['plan-review', 'opus'],
    ['ci-fix-review', 'opus'],
    ['flow-review', 'opus'],
  ]) {
    assert.equal(on(role, model).code, 0, role)
  }
  assert.equal(on('ruling', 'opus', '--delegation', '--total', '1').code, 0)
})
test('a role that the label does not stop does not read the labels', () => {
  const never = {
    labels: () => {
      throw new Error('read')
    },
  }
  assert.equal(run([...base, '--role', 'final-review', '--model', 'opus', '--issue-number', '50'], never).code, 0)
})
test('an owner rule permits only its roles and its models', () => {
  assert.equal(as('diagnosis', 'fable', '--owner-rule', '2026-12-07').code, 0)
  assert.equal(as('audit', 'claude-fable-5-2', '--owner-rule', '2026-12-07').code, 0)
  const role = as('sublead', 'opus', '--owner-rule', '2026-12-07')
  assert.equal(role.code, 1)
  assert.equal(
    role.output,
    'DISPATCH no: the owner rule 2026-12-07 does not permit the model opus for the role sublead (roles: diagnosis, audit, other; models: fable)',
  )
  assert.equal(as('diagnosis', 'opus', '--owner-rule', '2026-12-07').code, 1)
  assert.equal(as('sublead', 'fable', '--owner-rule', '2026-12-07').code, 1)
  assert.equal(as('sublead', 'sonnet', '--owner-rule', '2026-12-07').code, 0)
})

test('each work role needs --issue-number, also with --delegation and --for-token-use', () => {
  const { deps } = make()
  const split = ['--stability-running', '1', '--stability-ready', '0']
  for (const [role, model] of [
    ['planner', 'opus'],
    ['sublead', 'sonnet'],
    ['implementer', 'sonnet'],
    ['fixer', 'sonnet'],
    ['plan-fix', 'sonnet'],
    ['finisher', 'sonnet'],
  ]) {
    for (const mode of [
      ['--delegation', '--total', '1'],
      ['--for-token-use', '--milestone-slot', '0'],
    ]) {
      const args = [...mode, '--role', role, '--model', model, ...split]
      assert.equal(dispatch(args, deps).code, 2, role)
      assert.equal(dispatch([...args, '--issue-number', '51'], deps).code, 0, role)
    }
  }
})
test('the gate runner and the reviews of a Fable ticket take a place of the total only', () => {
  const labels = { labels: () => ['agent:fable'] }
  for (const [role, model] of [
    ['gate-runner', 'sonnet'],
    ['final-review', 'opus'],
    ['flow-review', 'opus'],
    ['plan-review', 'opus'],
    ['re-review', 'sonnet'],
  ]) {
    const args = [
      '--delegation',
      '--total',
      String(TOTAL - 1),
      '--implementers',
      String(IMPLEMENTERS),
      '--role',
      role,
      '--model',
      model,
    ]
    assert.equal(run([...args, '--issue-number', '50'], labels).code, 0, role)
  }
})
test('a role that runs no heavy command has no resource stop', () => {
  const stopped = { readLog: () => undefined, freeBytes: () => 0 }
  for (const [role, model] of [
    ['ruling', 'opus'],
    ['ab-judge', 'fable'],
    ['scout-runner', 'sonnet'],
    ['scout', 'haiku'],
  ]) {
    const args = ['--delegation', '--total', '3', '--role', role, '--model', model]
    assert.equal(run(args, stopped).output, 'DISPATCH yes', role)
  }
})
test('a role that runs no heavy command keeps the total cap', () => {
  const args = ['--delegation', '--total', String(CAPS.total), '--role', 'ruling', '--model', 'opus']
  assert.equal(run(args).output, `DISPATCH no: total ${CAPS.total} (cap ${CAPS.total})`)
})
test('a role that can run a heavy command keeps the resource stop', () => {
  const args = ['--delegation', '--total', '3', '--role', 'plan-review', '--model', 'opus']
  assert.match(
    run(args, { freeBytes: () => 0 }).output,
    /less than 10 GB free in \/tmp \(run cleanup\.mjs: it lists, and --remove removes\)/,
  )
})

// The role of a dispatch from the agent and the role (role.mjs).
const agentArgs = (...head) => [...head, '--model', 'sonnet', '--delegation', '--total', '3']
// The helper `run` adds a role, so these tests call `dispatch` with the exact arguments.
const exact = (args) => dispatch(args, make().deps)
test('--agent gives the role when the agent is a role, and --role is then optional', () => {
  assert.equal(exact(agentArgs('--agent', 'task-review')).output, 'DISPATCH yes')
  assert.equal(exact(agentArgs('--agent', 'task-review', '--role', 'task-review')).output, 'DISPATCH yes')
  const opus = exact(agentArgs('--agent', 'final-review'))
  assert.equal(
    opus.output,
    'DISPATCH no: the role final-review uses the model opus, not sonnet. Give model "opus" on the Agent call.',
  )
})
test('--agent and --role that are not permitted together refuse the dispatch', () => {
  assert.equal(
    exact(agentArgs('--agent', 'task-review', '--role', 're-review')).output,
    'DISPATCH no: the agent task-review and the line "Role: re-review" disagree',
  )
  assert.match(
    exact(agentArgs('--agent', 'general-purpose', '--role', 'task-review')).output,
    /^DISPATCH no: the role task-review has a custom agent: start the agent task-review/,
  )
  assert.equal(exact(agentArgs('--agent', 'general-purpose', '--role', 'diagnosis')).output, 'DISPATCH yes')
  assert.equal(exact(agentArgs('--agent', 'general-purpose')).output, 'DISPATCH yes')
  assert.equal(exact(agentArgs('--role', 'task-review')).output, 'DISPATCH yes')
})
test('--agent with a role that is not a role prints the usage', () => {
  assert.equal(exact(agentArgs('--agent', 'general-purpose', '--role', 'bogus')).code, 2)
  assert.equal(exact(['--agent', '--model', 'sonnet', '--delegation', '--total', '3']).code, 2)
})

/** The limits of the code with the given values of `caps` and `stops`. */
const limitsOf = ({ caps = {}, stops = {} }, faults = []) => ({
  limits: () => ({
    limits: {
      ...DEFAULT_LIMITS,
      caps: { ...DEFAULT_LIMITS.caps, ...caps },
      stops: { ...DEFAULT_LIMITS.stops, ...stops },
    },
    faults,
  }),
})
test('the caps of limits.json replace the caps of the code', () => {
  assert.equal(
    run(['--implementers', '1', '--total', '3'], limitsOf({ caps: { implementers: 1 } })).output,
    'DISPATCH no: implementers 1 (cap 1)',
  )
  assert.equal(
    run(['--implementers', '0', '--total', '4'], limitsOf({ caps: { total: 4 } })).output,
    'DISPATCH no: total 4 (cap 4)',
  )
  assert.equal(
    run(['--implementers', '3', '--total', '9'], limitsOf({ caps: { implementers: 4, total: 10 } })).output,
    'DISPATCH yes',
  )
  const token = ['--for-token-use', '--milestone-slot', '1', '--role', 'diagnosis', '--model', 'sonnet']
  assert.equal(run(token, limitsOf({ caps: { milestoneSlot: 2 } })).output, 'DISPATCH yes')
  const fable = [
    '--role',
    'fable-slot',
    '--model',
    'fable',
    '--total',
    '0',
    '--fable-running',
    '1',
    '--issue-number',
    '7',
  ]
  const labels = () => ['agent:fable']
  assert.equal(
    run(fable, { labels, ...limitsOf({ caps: { fableSlots: 1 } }) }).output,
    'DISPATCH no: fable slots 1 (cap 1)',
  )
})
test('the resource stops of limits.json replace the stops of the code', () => {
  assert.equal(run(base, limitsOf({ stops: { anonPct: 50 } })).output, 'DISPATCH no: anon memory 50.5 %')
  assert.equal(
    run(base, limitsOf({ stops: { minFreeGb: 60 } })).output,
    'DISPATCH no: less than 60 GB free in /tmp (run cleanup.mjs: it lists, and --remove removes)',
  )
  assert.equal(run(base, limitsOf({ stops: { maxLogAgeMinutes: 0.5 } })).output, 'DISPATCH no: log is 1 min old')
  const pressure = { readLog: () => csv(line('2026-12-01T09:59:00Z', 50, 5, 4)) }
  assert.equal(run(base, pressure).output, 'DISPATCH yes')
  assert.equal(
    run(base, { ...pressure, ...limitsOf({ stops: { memoryPsi: 4 } }) }).output,
    'DISPATCH no: memory pressure 4',
  )
})
test('the implementers cap of limits.json sets the slots of the slot split', () => {
  const args = ['--implementers', '1', '--total', '3', '--role', 'implementer', '--model', 'sonnet']
  const split = [...args, '--stability-running', '0', '--stability-ready', '1', '--issue-number', '51']
  const mainHealth = () => MAIN('stable')
  assert.match(run(split, { mainHealth, ...limitsOf({ caps: { implementers: 2 } }) }).output, /1 slot is reserved/)
  assert.equal(run(split, { mainHealth }).output, 'DISPATCH yes')
})
test('a limits.json with a fault refuses the dispatch', () => {
  const result = run(base, limitsOf({}, ['caps.total is not a number of 0 or more', 'gates.G1 is not true or false']))
  assert.equal(result.code, 1)
  assert.equal(
    result.output,
    'DISPATCH no: control/limits.json: caps.total is not a number of 0 or more; gates.G1 is not true or false. Send a request mail to the concierge.',
  )
})
test('the command reads control/limits.json of the state folder', () => {
  const dir = fresh()
  const args = ['--delegation', '--total', '1', '--role', 'ruling', '--model', 'opus']
  assert.equal(bare(runScript(dir, 'dispatch-check.mjs', args).out), 'DISPATCH yes')
  writeFileSync(join(dir, 'control/limits.json'), JSON.stringify({ caps: { total: 1 } }))
  assert.equal(bare(runScript(dir, 'dispatch-check.mjs', args).out), 'DISPATCH no: total 1 (cap 1)')
  writeFileSync(join(dir, 'control/limits.json'), '{')
  assert.match(
    bare(runScript(dir, 'dispatch-check.mjs', args).out),
    /^DISPATCH no: control\/limits\.json: the file is not a JSON object.*\. Send a request mail to the concierge\.$/,
  )
})

const stateWithLog = () => {
  const state = mkdtempSync(join(tmpdir(), 'dispatch-check-spawn-'))
  const stamp = new Date(Date.now() - 60_000).toISOString()
  writeFileSync(join(state, 'resources.csv'), csv(line(stamp, 10, 1)))
  writeFileSync(join(state, 'lead.md'), '# Lead\nUpdated: 2026-01-01 00:00 UTC.\n\n| Agent id | Status |\n|---|---|\n')
  mainRepo(join(state, 'repo'))
  return state
}
const spawnArgs = (...more) => [
  join(import.meta.dirname, 'dispatch-check.mjs'),
  '--role',
  'final-review',
  '--model',
  'opus',
  '--implementers',
  '0',
  '--total',
  '1',
  '--issue-number',
  '51',
  ...more,
]
const spawnCheck = (state, ...more) =>
  spawnSync(process.execPath, spawnArgs(...more), {
    encoding: 'utf8',
    timeout: 30_000,
    env: {
      ...process.env,
      GIT_DIR: join(state, 'repo/.git'),
      WISHEM_STATE_DIR: state,
      WISHEM_LEAD_SHEET: join(state, 'lead.md'),
    },
  })

test('the default wiring adds the sheet row and writes the hand-off file in the state folder', () => {
  const state = stateWithLog()
  try {
    const result = spawnCheck(state, '--issue', '51', '--row', 'a1 | run')
    assert.deepEqual([result.status, bare(result.stdout.trim())], [0, 'DISPATCH yes'])
    assert.match(readFileSync(join(state, 'lead.md'), 'utf8'), /\| a1 \| run \[final-review opus\] \|/)
    const written = JSON.parse(readFileSync(join(state, 'work/next/51-final-review.json'), 'utf8'))
    assert.equal(written.next, 'a1 | run [final-review opus]')
  } finally {
    rmSync(state, { recursive: true, force: true })
  }
})

test('a dispatch that gives yes removes the hand-off file of the same issue and role, and a refused dispatch keeps it', () => {
  const state = stateWithLog()
  try {
    writeHandOff(state, { issue: 51, role: 'final-review', next: 'old row' })
    writeHandOff(state, { issue: 52, role: 'final-review', next: 'other issue' })
    const result = spawnCheck(state)
    assert.equal(result.status, 0, result.stderr)
    assert.deepEqual(readdirSync(join(state, 'work/next')), ['52-final-review.json'])
    writeHandOff(state, { issue: 51, role: 'final-review', next: 'old row' })
    writeFileSync(join(state, 'resources.csv'), csv(line(new Date().toISOString(), 99, 1)))
    const refused = spawnCheck(state)
    assert.equal(refused.status, 1)
    assert.deepEqual(readdirSync(join(state, 'work/next')), ['51-final-review.json', '52-final-review.json'])
  } finally {
    rmSync(state, { recursive: true, force: true })
  }
})

const held = (slot, id) => ({ id, slot, issue: 1, since: '2026-12-01T09:59:00Z' })

test('shadow: no mismatch line when the counts of the lead equal the slot record', () => {
  const result = run(['--implementers', '1', '--total', '2'], {
    claims: () => [held('implementation', 'a'), held('none', 'b')],
  })
  assert.equal(result.code, 0)
  assert.equal(result.mismatches.length > 0, false)
})

test('shadow: one mismatch line with the time, both sets of counts, and the open claims', () => {
  const claims = [held('implementation', 'a'), held('fable', 'b')]
  const result = run(['--implementers', '0', '--total', '1'], { claims: () => claims })
  assert.equal(result.mismatches.length, 1)
  const text = result.mismatches[0]
  assert.equal(text.endsWith('\n'), true)
  const [time, lead, record, open] = text.trimEnd().split('\t')
  assert.equal(time, '2026-12-01T10:00:00.000Z')
  assert.deepEqual(JSON.parse(lead.replace('lead=', '')), { implementers: 0, total: 1 })
  assert.deepEqual(JSON.parse(record.replace('record=', '')), { implementers: 1, total: 2 })
  assert.deepEqual(
    JSON.parse(open.replace('claims=', '')).map((entry) => entry.id),
    ['a', 'b'],
  )
})

test('shadow: the decision and the output follow the counts of the lead', () => {
  const claims = [held('implementation', 'a'), held('implementation', 'b'), held('implementation', 'c')]
  const yes = run(['--implementers', '0', '--total', '3'], { claims: () => claims })
  assert.equal(yes.output, 'DISPATCH yes')
  const no = run(['--implementers', '3', '--total', '3'], { claims: () => [] })
  assert.equal(no.code, 1)
  assert.match(no.output, /^DISPATCH no: implementers 3 \(cap 3\)$/)
})

test('shadow: a phantom claim is not counted', () => {
  const old = { ...held('implementation', 'ghost'), since: '2026-12-01T05:00:00Z' }
  const result = run(['--implementers', '0', '--total', '0'], {
    claims: () => [old],
    facts: () => ({ found: false }),
  })
  assert.equal(result.mismatches.length > 0, false)
})

test('shadow: a claim of another session than the current session is not counted', () => {
  const other = { ...held('implementation', 'o'), since: '2026-12-01T05:00:00Z', session: 'S2' }
  const result = run(['--implementers', '0', '--total', '0'], {
    claims: () => [other],
    currentSession: () => 'S1',
    facts: () => ({ found: true, session: 'S2', mtimeMs: NOW, ended: false, unread: false }),
  })
  assert.equal(result.mismatches.length, 0)
})

test('shadow: a fault of the slot record or of the log write does not change the answer', () => {
  const unreadable = run(base, {
    claims: () => {
      throw new Error('no record')
    },
  })
  assert.equal(unreadable.output, 'DISPATCH yes')
  const unwritable = run(['--implementers', '0', '--total', '2'], {
    claims: () => [held('implementation', 'a'), held('none', 'b')].slice(0, 1),
    mismatchLog: () => {
      throw new Error('disk')
    },
  })
  assert.equal(unwritable.output, 'DISPATCH yes')
})

test('shadow: the milestone slot and the Fable count are compared when the lead gives them', () => {
  const claims = [held('milestone', 'm'), held('fable', 'f')]
  const token = run(['--for-token-use', '--milestone-slot', '0'], { claims: () => claims })
  assert.match(token.mismatches[0], /lead=\{"milestoneSlot":0\}/)
  const fable = run(
    ['--role', 'fable-slot', '--model', 'fable', '--total', '1', '--fable-running', '0', '--issue-number', '50'],
    {
      claims: () => claims,
      labels: () => ['agent:fable'],
    },
  )
  assert.match(fable.mismatches[0], /lead=\{"total":1,"fableRunning":0\}/)
})

test('shadow: dispatch writes no mismatch line unless shadowLog is on', () => {
  const { deps, mismatches } = make({ claims: () => [held('implementation', 'a')] })
  const { shadowLog: _on, ...defaultSwitch } = deps
  const args = ['--implementers', '0', '--total', '0', ...who]
  assert.equal(dispatch(args, defaultSwitch).code, 0)
  assert.equal(mismatches.length, 0)
  dispatch(args, { ...defaultSwitch, shadowLog: true })
  assert.equal(mismatches.length, 1)
})

test('shadow: the claims field of the line has only the id, the issue, the role, the slot, and the start', () => {
  const claim = { ...held('implementation', 'a'), role: 'implementer', model: 'sonnet', tool_use_id: 't1' }
  const result = run(['--implementers', '0', '--total', '1'], { claims: () => [claim] })
  const open = JSON.parse(result.mismatches[0].trimEnd().split('\t')[3].replace('claims=', ''))
  assert.deepEqual(open, [
    { id: 'a', issue: 1, role: 'implementer', slot: 'implementation', since: '2026-12-01T09:59:00Z' },
  ])
})

const spawnShadow = (state, projects, total) => {
  const args = spawnArgs().slice(1)
  args[args.indexOf('--total') + 1] = String(total)
  return spawnShadowWith(state, projects, args)
}
const spawnShadowWith = (state, projects, args) =>
  spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      'const { dispatch } = await import(process.argv[2]); console.log(dispatch(process.argv.slice(3), { shadowLog: true }).output)',
      'shadow',
      join(import.meta.dirname, 'dispatch-check.mjs'),
      ...args,
    ],
    {
      encoding: 'utf8',
      timeout: 30_000,
      env: {
        ...process.env,
        WISHEM_STATE_DIR: state,
        WISHEM_PROJECTS_DIR: projects,
        WISHEM_LEAD_SHEET: join(state, 'lead.md'),
      },
    },
  )

test('the default wiring of the shadow reads the claims and the transcripts and writes control/count-mismatch.log', () => {
  const state = stateWithLog()
  const projects = mkdtempSync(join(tmpdir(), 'dispatch-check-projects-'))
  try {
    const old = new Date(Date.now() - 30 * 60_000)
    appendEvent(
      state,
      {
        ev: 'dispatched',
        by: 'test',
        issue: 51,
        role: 'implementer',
        slot: 'implementation',
        agent: 'x1',
        tool_use_id: 't1',
      },
      old,
    )
    const none = spawnShadow(state, projects, 0)
    assert.equal(none.status, 0, none.stderr)
    assert.equal(existsSync(join(state, 'control/count-mismatch.log')), false)
    mkdirSync(join(projects, 'p/s/subagents'), { recursive: true })
    writeFileSync(join(projects, 'p/s/subagents/agent-x1.jsonl'), '{}\n')
    const result = spawnShadow(state, projects, 0)
    assert.equal(result.status, 0, result.stderr)
    const lines = readFileSync(join(state, 'control/count-mismatch.log'), 'utf8').trimEnd().split('\n')
    assert.equal(lines.length, 1)
    assert.match(lines[0], /\trecord=\{"implementers":1,"total":1\}\t/)
    assert.match(lines[0], /"id":"x1"/)
  } finally {
    rmSync(state, { recursive: true, force: true })
    rmSync(projects, { recursive: true, force: true })
  }
})

test('the command line run of dispatch-check.mjs writes no mismatch line', () => {
  const state = stateWithLog()
  try {
    appendEvent(
      state,
      { ev: 'dispatched', by: 'test', issue: 51, slot: 'implementation', agent: 'x1' },
      new Date(Date.now() - 60_000),
    )
    assert.equal(spawnCheck(state).status, 0)
    assert.equal(existsSync(join(state, 'control/count-mismatch.log')), false)
  } finally {
    rmSync(state, { recursive: true, force: true })
  }
})

test('argvFaults gives [] for a valid line', () => {
  const valid = ['--role', 'implementer', '--model', 'sonnet', '--issue-number', '5']
  const split = ['--stability-running', '0', '--stability-ready', '0']
  assert.deepEqual(argvFaults([...valid, '--implementers', '1', '--total', '3', ...split]), [])
  assert.deepEqual(argvFaults(['--delegation', '--total', '3', '--role', 'ruling', '--model', 'opus']), [])
})
test('argvFaults needs a number for --fable-running and the stability counts only where the line needs them', () => {
  const valid = [
    '--role',
    'implementer',
    '--model',
    'sonnet',
    '--issue-number',
    '5',
    '--implementers',
    '1',
    '--total',
    '3',
  ]
  assert.deepEqual(
    argvFaults([...valid, '--stability-running', '0', '--stability-ready', '0', '--fable-running', 'x']),
    [],
  )
  assert.deepEqual(argvFaults([...valid, '--stability', '--stability-running', 'x', '--stability-ready', 'y']), [])
  assert.deepEqual(argvFaults([...valid, '--stability-running', 'x', '--stability-ready', '0']), [
    '--stability-running needs a number',
  ])
  assert.deepEqual(
    argvFaults([
      '--role',
      'fable-slot',
      '--model',
      'fable',
      '--issue-number',
      '5',
      '--total',
      '3',
      '--fable-running',
      'x',
    ]),
    ['--fable-running needs a number'],
  )
})
test('argvFaults gives one text for each fault, in the order of the usage', () => {
  const valid = ['--role', 'implementer', '--model', 'sonnet', '--issue-number', '5']
  assert.deepEqual(argvFaults(['--total', 'x', ...valid]), [
    '--implementers is missing',
    '--total needs a number',
    '--stability-running is missing',
    '--stability-ready is missing',
  ])
  assert.deepEqual(argvFaults(['--implementers', '1', '--total', '3', '--stability', ...valid, '--issue', '5']), [
    '--issue and --row go together',
  ])
  assert.deepEqual(argvFaults(['--delegation', '--total', '3', '--role', 'bogus', '--model', 'opus']), [
    '--role names no role',
  ])
  assert.deepEqual(argvFaults(['--delegation', '--total', '3', '--role', 'ruling']), ['--model is missing'])
  assert.deepEqual(argvFaults(['--delegation', '--total', '3', '--role', 'ruling', '--model']), [
    '--model needs a value',
  ])
  assert.deepEqual(
    argvFaults(['--delegation', '--total', '3', '--role', 'ruling', '--model', 'opus', '--owner-rule', 'yes']),
    ['--owner-rule names no owner rule'],
  )
  assert.deepEqual(
    argvFaults([
      '--delegation',
      '--for-token-use',
      '--total',
      '3',
      '--milestone-slot',
      '1',
      '--role',
      'ruling',
      '--model',
      'opus',
    ]),
    ['--for-token-use and --delegation cannot go together'],
  )
  assert.deepEqual(argvFaults(['--delegation', '--total', '3', '--role', 'planner', '--model', 'opus']), [
    '--stability-running is missing',
    '--stability-ready is missing',
    '--issue-number is missing',
  ])
})
test('argvFaults reads no file and has no side effect', () => {
  const argv = ['--total', 'x']
  const before = structuredClone(argv)
  argvFaults(argv)
  assert.deepEqual(argv, before)
})
test('dispatch() with two faults gives both in the first line and exit code 2', () => {
  const result = run(['--total', 'x', '--role', 'bogus', '--model', 'opus', '--issue-number', '5'])
  assert.equal(result.code, 2)
  const first = result.output.split('\n')[0]
  assert.equal(
    first,
    'not valid: --role names no role; --implementers is missing; --total needs a number; --stability-running is missing; --stability-ready is missing',
  )
  assert.match(result.output, /\nusage: node dispatch-check\.mjs/)
})

// Issue #2331: the planning issue of a new milestone.
const PLAN_REFUSAL = 'DISPATCH no: #50 has the label plan:milestone: only an opus planner or a Fable slot takes it'
const planLabels = { labels: (issue) => (issue === '50' ? ['app:wishem', 'plan:milestone'] : []) }
const planRun = (role, model, over = planLabels) =>
  run(
    [
      ...base,
      '--role',
      role,
      '--model',
      model,
      '--stability-running',
      '1',
      '--stability-ready',
      '0',
      '--issue-number',
      '50',
    ],
    over,
  )
test('each work role with the model sonnet refuses an issue with the label plan:milestone', () => {
  for (const role of ['plan-fix', 'sublead', 'implementer', 'fixer', 'finisher']) {
    assert.equal(planRun(role, 'sonnet').output, PLAN_REFUSAL, role)
  }
  assert.equal(planRun('plan-fix', 'claude-sonnet-5-5').output, PLAN_REFUSAL)
})
test('an opus planner takes an issue with the label plan:milestone', () => {
  assert.equal(planRun('planner', 'opus').output, 'DISPATCH yes')
  assert.equal(planRun('planner', 'claude-opus-5-5').output, 'DISPATCH yes')
})
test('a Fable slot takes a planning issue that also has the label agent:fable', () => {
  const both = { labels: () => ['plan:milestone', 'agent:fable'] }
  const args = [
    '--total',
    '3',
    '--role',
    'fable-slot',
    '--model',
    'fable',
    '--fable-running',
    '0',
    '--issue-number',
    '50',
  ]
  assert.equal(run(args, both).output, 'DISPATCH yes')
})
test('a review role does not read the label plan:milestone', () => {
  const args = ['--delegation', '--total', '1', '--role', 're-review', '--model', 'sonnet', '--issue-number', '50']
  assert.equal(run(args, planLabels).output, 'DISPATCH yes')
})
test('refuses a sonnet work role when the saved labels have plan:milestone', () => {
  const store = memoryStore({ 'labels-50': entry({ labels: ['plan:milestone'] }) })
  assert.equal(
    planRun('fixer', 'sonnet', { ...saved(store), labels: down }).output,
    `${PLAN_REFUSAL} (saved labels of #50, 2h10m old)`,
  )
})

// Issue #2392: the check reads origin/main for the issue of the brief.
const onMain = (plans = [], commits = []) => ({ issueOnMain: () => ({ plans, commits }) })
const PLAN = 'openspec/changes/51-add-thing'

test('refuses an implementing role with a plan on origin/main and no line Change', () => {
  for (const role of ['sublead', 'implementer', 'fixer']) {
    const result = run([...base, '--role', role, '--model', 'sonnet', ...counts], onMain([PLAN]))
    assert.equal(result.code, 1, role)
    assert.equal(
      result.output,
      `DISPATCH no: origin/main has ${PLAN} and the brief has no line Change: add the line "Change: ${PLAN}"`,
    )
  }
})

test('a brief with the line Change, or of another role, is not refused for the plan', () => {
  assert.equal(run([...base, ...who, '--change-line'], onMain([PLAN])).output, 'DISPATCH yes')
  for (const [role, model] of [
    ['planner', 'opus'],
    ['plan-fix', 'sonnet'],
    ['task-review', 'sonnet'],
    ['finisher', 'sonnet'],
  ]) {
    assert.equal(as(role, model).code, 0, role)
    assert.equal(run([...base, '--role', role, '--model', model, ...counts], onMain([PLAN])).code, 0, role)
  }
})

test('prints the commits of origin/main that name the issue, on yes and on no', () => {
  const commits = ['abc1234 fix: one (#51)', 'def5678 feat: two #51']
  const block = `\ncommits of origin/main that name #51:\n  ${commits.join('\n  ')}`
  assert.equal(run(base, onMain([], commits)).output, `DISPATCH yes${block}`)
  const refused = run(['--implementers', '3', '--total', '3'], onMain([], commits))
  assert.equal(refused.output, `DISPATCH no: implementers 3 (cap 3)${block}`)
})

test('a read of origin/main that fails marks the line and does not refuse', () => {
  const result = run(base, {
    issueOnMain: () => {
      throw new Error('no ref')
    },
  })
  assert.deepEqual([result.code, result.output], [0, 'DISPATCH yes (origin/main not readable)'])
})

test('prints at most 5 commits, the newest, and the count of the others', () => {
  const commits = [7, 6, 5, 4, 3, 2, 1].map((n) => `abc${n} fix: ${n} (#51)`)
  const lines = run(base, onMain([], commits)).output.split('\n')
  assert.deepEqual(lines, [
    'DISPATCH yes',
    'commits of origin/main that name #51:',
    ...commits.slice(0, 5).map((text) => `  ${text}`),
    '  (+2 more: git log --grep=#51 origin/main)',
  ])
  assert.equal(run(base, onMain([], commits.slice(0, 5))).output.split('\n').length, 7)
})

test('a copy of the command outside a repository reads the repository of --repo or of its working directory', () => {
  const state = stateWithLog()
  try {
    mainRepo(join(state, 'repo'), {
      files: [`${PLAN}/tasks.md`, 'openspec/changes/5-other/tasks.md', 'openspec/changes/archive/51-old/tasks.md'],
      commits: ['fix: the thing (#51)', 'fix: another (#510)', 'feat: body\n\nRefs #51.'],
    })
    // A copy outside each repository, as flow-main is.
    const copy = join(state, 'copy')
    cpSync(import.meta.dirname, copy, { recursive: true })
    const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')))
    env.WISHEM_STATE_DIR = state
    // A fake gh: no call goes to GitHub.
    mkdirSync(join(state, 'bin'))
    writeFileSync(join(state, 'bin/gh'), `#!/bin/sh\necho '{"labels":[],"milestone":1}'\n`, { mode: 0o755 })
    env.PATH = `${join(state, 'bin')}:${env.PATH}`
    assert.notEqual(spawnSync('git', ['-C', copy, 'rev-parse'], { env, timeout: 10_000 }).status, 0)
    for (const [cwd, extra] of [
      [copy, ['--repo', join(state, 'repo')]],
      [join(state, 'repo'), []],
    ]) {
      const role = ['--role', 'implementer', '--model', 'sonnet', '--stability', '--issue-number', '51']
      const args = [join(copy, 'dispatch-check.mjs'), ...base, ...role, ...extra]
      const result = spawnSync(process.execPath, args, { cwd, encoding: 'utf8', timeout: 10_000, env })
      const [first, head, ...commits] = bare(result.stdout.trim()).split('\n')
      assert.equal(
        first,
        `DISPATCH no: origin/main has ${PLAN} and the brief has no line Change: add the line "Change: ${PLAN}"`,
        result.stderr,
      )
      assert.equal(head, 'commits of origin/main that name #51:')
      assert.deepEqual(
        commits.map((text) => text.replace(/^ {2}[0-9a-f]+ /, '')),
        ['feat: body', 'fix: the thing (#51)'],
      )
    }
  } finally {
    rmSync(state, { recursive: true, force: true })
  }
})

const raw = (over) => dispatchStamped([...base, ...who], make(over).deps)

test('each answer ends its first line with the commit of the script and the path of limits.json', () => {
  assert.equal(raw().output, `DISPATCH yes${STAMP}`)
  const refused = raw({ freeBytes: () => 0, issueOnMain: () => ({ plans: [], commits: ['abc fix (#51)'] }) })
  const [first, ...rest] = refused.output.split('\n')
  assert.match(first, /^DISPATCH no: less than 10 GB free/)
  assert.ok(first.endsWith(STAMP), first)
  assert.equal(rest.at(-1), '  abc fix (#51)')
  assert.ok(
    raw({ limits: () => ({ limits: structuredClone(DEFAULT_LIMITS), faults: ['bad'] }) }).output.endsWith(STAMP),
  )
})

test('refuses when limits.json is not in the control folder', () => {
  const result = raw({ limitsPath: () => '/old/copy/limits.json' })
  assert.equal(result.code, 1)
  assert.equal(
    result.output,
    `DISPATCH no: /old/copy/limits.json is not in the control folder ${join(STATE_DIR, 'control')} [script abc123456, limits /old/copy/limits.json]`,
  )
})

test('the command prints the commit of its copy, else of its checkout, and the limits.json of the state folder', () => {
  const state = mkdtempSync(join(tmpdir(), 'dispatch-stamp-'))
  try {
    const copy = join(state, 'copy')
    cpSync(import.meta.dirname, copy, { recursive: true, filter: (source) => !source.endsWith('commit.txt') })
    mkdirSync(join(state, 'bin'))
    writeFileSync(join(state, 'bin/gh'), `#!/bin/sh\necho '{"labels":[],"milestone":1}'\n`, { mode: 0o755 })
    const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')))
    env.WISHEM_STATE_DIR = state
    env.PATH = `${join(state, 'bin')}:${env.PATH}`
    const args = ['--role', 'ruling', '--model', 'opus', '--delegation', '--total', '0']
    const first = (folder) =>
      spawnSync(process.execPath, [join(folder, 'dispatch-check.mjs'), ...args], {
        cwd: state,
        encoding: 'utf8',
        timeout: 10_000,
        env,
      }).stdout.trim()
    const limits = join(state, 'control', 'limits.json')
    assert.equal(first(copy), `DISPATCH yes [script unknown, limits ${limits}]`)
    writeFileSync(join(copy, 'commit.txt'), 'fedcba987\n')
    assert.equal(first(copy), `DISPATCH yes [script fedcba987, limits ${limits}]`)
    const head = spawnSync('git', ['-C', import.meta.dirname, 'rev-parse', '--short=9', 'HEAD'], {
      encoding: 'utf8',
      timeout: 10_000,
      env,
    }).stdout.trim()
    assert.equal(first(import.meta.dirname), `DISPATCH yes [script ${head}, limits ${limits}]`)
  } finally {
    rmSync(state, { recursive: true, force: true })
  }
})
