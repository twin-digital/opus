// Usage: node --test ui-sweep.test.mjs
// No test starts a process, reads the real state folder, or calls GitHub: `io` is a fake.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { bugBody, HEADER, lastGreen, main, parseRows, prsInRange, sweepRow, testsOfPart } from './ui-sweep.mjs'

const SHA = 'abc1234def5678abc1234def5678abc1234def56'
const GREEN = 'def5678abc1234def5678abc1234def5678abc12'
const MIN = 60_000
const SPEC_LOG = (specs) =>
  specs.map((spec, n) => `  ${n + 1}) [chromium] › ${spec}:10:5 › title of ${n} ───────────`).join('\n')

const folder = () => {
  mkdirSync('.superpowers', { recursive: true })
  return resolve(mkdtempSync(join('.superpowers', 'ui-sweep-test-')))
}

/** Makes a fake `io`. `checks` is the list of results of check-change.mjs, one for each call. */
const setup = ({ checks = [], gh = {}, env = {}, rows, lock, worktree = false, git = {}, step = 10 * MIN } = {}) => {
  const dir = folder()
  const state = join(dir, 'state')
  mkdirSync(join(state, 'ui-sweep'), { recursive: true })
  if (rows) writeFileSync(join(state, 'ui-sweep.csv'), rows)
  if (lock) writeFileSync(join(state, 'ui-sweep/run.lock'), JSON.stringify(lock))
  if (worktree) mkdirSync(join(dir, 'wt'))
  const calls = []
  const mails = []
  const lines = []
  const clock = { t: Date.parse('2026-12-11T20:00:03Z') }
  const queue = [...checks]
  const io = {
    repo: join(dir, 'repo'),
    worktree: join(dir, 'wt'),
    stateDir: state,
    env,
    pid: 4242,
    now: () => clock.t,
    alive: (pid) => pid === 1111,
    packages: () => ['@thrashplay/wishem-pixi-page', '@thrashplay/wishem-bench'],
    git: (args) => {
      calls.push(`git ${args.join(' ')}`)
      if (args[0] === 'fetch') return { status: git.fetch ?? 0, stdout: '' }
      if (args[0] === 'rev-parse') return { status: 0, stdout: `${SHA}\n` }
      if (args[0] === 'log')
        return { status: 0, stdout: git.subjects ?? 'feat: a (#2080)\nfix: b (#2081)\nchore: no pr\n' }
      return { status: 0, stdout: '' }
    },
    pnpm: (args) => {
      calls.push(`pnpm ${args.join(' ')}`)
      return { status: git.install ?? 0, stdout: '' }
    },
    uiRoom: () => ({ ok: true }),
    check: (args) => {
      calls.push(`check ${args.join(' ')}`)
      const next = queue.shift()
      clock.t += next.advance ?? step
      return { status: next.status, stdout: next.stdout ?? '' }
    },
    gh: (args) => {
      calls.push(`gh ${args.join(' ')}`)
      if (gh.down) throw new Error('gh: no credentials')
      if (args.includes('--paginate')) return gh.open ?? ''
      if (args.includes('PATCH')) return ''
      return `${gh.created ?? 2100}\n`
    },
    send: (mail) => {
      mails.push(mail)
      if (env.MAIL_FAILS) throw new Error('mail down')
      return 'id'
    },
    spawn: (args, log) => {
      calls.push(`spawn ${args.join(' ')} > ${log}`)
      return 9999
    },
    out: (line) => lines.push(line),
  }
  /** Writes a receipt of failed parts and returns the stdout of check-change.mjs. */
  const receipt = (parts, name = 'r1') => {
    const file = join(dir, `${name}.json`)
    const made = parts.map((part, n) => {
      const log = join(dir, `${name}-${n}.log`)
      writeFileSync(log, part.text ?? '')
      return {
        package: part.package ?? '@thrashplay/wishem-pixi-page',
        id: part.id ?? 'ui',
        kind: 'ui',
        log,
        result: part.result,
      }
    })
    writeFileSync(file, JSON.stringify({ format: 3, parts: made }))
    return `CHECK FAILED: 1 of 2 parts failed\n${file}\n`
  }
  const csv = () => readFileSync(join(state, 'ui-sweep.csv'), 'utf8')
  return { io, dir, state, calls, mails, lines, receipt, csv, clock }
}

test('sweepRow quotes the cells with a comma, a quote, or a semicolon and leaves empty cells empty', () => {
  const row = {
    time: '2026-12-11T20:00:03Z',
    sha: SHA,
    result: 'fail',
    bug: '2100',
    failing_specs: 'a.spec.ts;b.spec.ts',
    last_green: '',
    run_min: '41.2',
    reason: 'say "no", then go',
  }
  assert.equal(sweepRow(row), `2026-12-11T20:00:03Z,${SHA},fail,2100,"a.spec.ts;b.spec.ts",,41.2,"say ""no"", then go"`)
  assert.deepEqual(parseRows(`${HEADER}\n${sweepRow(row)}\n`), [row])
  assert.equal(HEADER, 'time,sha,result,bug,failing_specs,last_green,run_min,reason')
})

test('lastGreen is the SHA of the newest pass row, or undefined', () => {
  const rows = [
    { sha: 'one', result: 'pass' },
    { sha: 'two', result: 'pass' },
    { sha: 'three', result: 'fail' },
    { sha: 'four', result: 'error' },
  ]
  assert.equal(lastGreen(rows), 'two')
  assert.equal(lastGreen(rows.slice(2)), undefined)
  assert.equal(lastGreen([]), undefined)
})

test('prsInRange takes the number at the end of each subject', () => {
  assert.deepEqual(
    prsInRange(['feat(x): a (#2080)', 'no pr', 'fix: (#12) in the middle', 'fix: b (#2081)']),
    [2080, 2081],
  )
})

test('bugBody names the specs, the range with a compare link, and the pull requests', () => {
  const failing = [{ file: 'tests/run.guide.spec.ts', title: 'the guide runs' }]
  const body = bugBody({ sha: SHA, lastGreen: GREEN, failing, prs: [2080, 2081] })
  assert.match(body, /## Failing specs\n[\s\S]*tests\/run\.guide\.spec\.ts[\s\S]*the guide runs/)
  assert.match(body, new RegExp(`## Commit range\\n[\\s\\S]*${GREEN.slice(0, 7)}\\.\\.${SHA.slice(0, 7)}`))
  assert.ok(body.includes(`https://github.com/twin-digital/opus/compare/${GREEN}...${SHA}`))
  assert.match(body, /## Pull requests in the range\n[\s\S]*#2080[\s\S]*#2081/)
})

test('bugBody without a last green run says so and lists no pull request', () => {
  const body = bugBody({ sha: SHA, lastGreen: undefined, failing: [{ file: 'a.spec.ts', title: 't' }], prs: [2080] })
  assert.match(body, /No earlier green run/)
  assert.ok(!body.includes('#2080'))
  assert.ok(!body.includes('compare'))
})

test('bugBody shows 30 of 40 failing tests', () => {
  const failing = Array.from({ length: 40 }, (_, n) => ({ file: `s${n}.spec.ts`, title: `t${n}` }))
  const body = bugBody({ sha: SHA, lastGreen: GREEN, failing, prs: [] })
  assert.ok(body.includes('s29.spec.ts'))
  assert.ok(!body.includes('s30.spec.ts'))
  assert.match(body, /10 more/)
})

test('start with no lock spawns a run, takes the lock, and prints one line', async () => {
  const { io, calls, lines, state } = setup()
  assert.equal(await main(['start', '--packages', '@thrashplay/wishem-pixi-page'], io), 0)
  const spawned = calls.filter((call) => call.startsWith('spawn'))
  assert.equal(spawned.length, 1)
  assert.match(spawned[0], /run --packages @thrashplay\/wishem-pixi-page > .*2026-12-11T20-00-03Z\.log$/)
  assert.match(lines[0], new RegExp(`^UI-SWEEP started ${SHA.slice(0, 8)} log .*2026-12-11T20-00-03Z\\.log$`))
  assert.equal(JSON.parse(readFileSync(join(state, 'ui-sweep/run.lock'), 'utf8')).pid, 9999)
})

test('start with a live lock starts no run and names the time and the SHA', async () => {
  const { io, calls, lines } = setup({ lock: { pid: 1111, time: '2026-12-11T18:00:01Z', sha: SHA } })
  io.uiRoom = () => assert.fail('start asked for room during an active run')
  assert.equal(await main(['start'], io), 0)
  assert.ok(!calls.some((call) => call.startsWith('spawn')))
  assert.deepEqual(lines, [`UI-SWEEP running since 2026-12-11T18:00:01Z (${SHA.slice(0, 8)})`])
})

test('start with a lock of a dead process removes it and starts a run', async () => {
  const { io, calls, lines } = setup({ lock: { pid: 2222, time: '2026-12-11T18:00:01Z', sha: GREEN } })
  assert.equal(await main(['start'], io), 0)
  assert.equal(calls.filter((call) => call.startsWith('spawn')).length, 1)
  assert.match(lines[0], /^UI-SWEEP started /)
})

const refused = () => ({ ok: false, reasons: ['4 Playwright containers run (cap 4)', 'docker-host.csv has no row'] })
const NO_ROOM = 'UI-SWEEP no room: 4 Playwright containers run (cap 4); docker-host.csv has no row'

test('start with no room prints the reasons, takes no lock, starts no run, and exits 75', async () => {
  const { io, calls, lines, state } = setup()
  io.uiRoom = refused
  assert.equal(await main(['start'], io), 75)
  assert.deepEqual(lines, [NO_ROOM])
  assert.ok(!existsSync(join(state, 'ui-sweep/run.lock')))
  assert.deepEqual(calls, [])
})

test('start with no room removes the lock of a dead process and starts no run', async () => {
  const { io, calls, lines, state } = setup({ lock: { pid: 2222, time: '2026-12-11T18:00:01Z', sha: GREEN } })
  io.uiRoom = refused
  assert.equal(await main(['start'], io), 75)
  assert.deepEqual(lines, [NO_ROOM])
  assert.ok(!existsSync(join(state, 'ui-sweep/run.lock')))
  assert.deepEqual(calls, [])
})

test('run for a passed run sets the worktree, installs, adds one row with a header, and sends no mail', async () => {
  const { io, calls, csv, mails, state } = setup({ checks: [{ status: 0, stdout: 'CHECK passed: 3 parts\n' }] })
  assert.equal(await main(['run'], io), 0)
  const kinds = ['git fetch', 'git rev-parse', 'git worktree add', 'pnpm install --frozen-lockfile', 'check run']
  const at = kinds.map((kind) => calls.findIndex((call) => call.startsWith(kind)))
  assert.ok(at.every((n) => n >= 0) && at.every((n, i) => i === 0 || n > at[i - 1]), calls.join('\n'))
  assert.ok(calls.some((call) => /^git worktree add --detach .*wt abc1234/.test(call)))
  const check = calls.find((call) => call.startsWith('check'))
  assert.equal(check, 'check run --ui-only --ui-all --packages @thrashplay/wishem-pixi-page,@thrashplay/wishem-bench')
  assert.equal(csv(), `${HEADER}\n2026-12-11T20:00:03Z,${SHA},pass,,,,10.0,\n`)
  assert.deepEqual(mails, [])
  assert.ok(!existsSync(join(state, 'ui-sweep/run.lock')))
  assert.ok(!calls.some((call) => call.startsWith('gh')))
})

test('run with an existing worktree resets it to the commit', async () => {
  const { io, calls } = setup({ worktree: true, checks: [{ status: 0 }] })
  await main(['run'], io)
  const git = calls.filter((call) => call.startsWith('git ')).map((call) => call.replace(/ \/\S+/g, ''))
  assert.ok(git.includes(`git checkout --detach --force ${SHA}`), git.join('\n'))
  assert.ok(git.includes(`git reset --hard ${SHA}`))
  assert.ok(git.includes('git clean -fd'))
  assert.ok(!git.some((call) => call.startsWith('git worktree add')))
})

test('run honors --packages', async () => {
  const { io, calls } = setup({ checks: [{ status: 0 }] })
  await main(['run', '--packages', '@thrashplay/wishem-bench'], io)
  assert.ok(calls.some((call) => call.endsWith('--packages @thrashplay/wishem-bench')))
})

test('run for a failed run files the bug, writes the row, and mails the lead agent', async () => {
  const text = SPEC_LOG(['tests/run.guide.spec.ts', 'tests/other.spec.ts'])
  const rows = `${HEADER}\n2026-12-11T18:00:01Z,${GREEN},pass,,,,38.0,\n`
  const fixture = setup({ rows })
  const out = fixture.receipt([
    { result: 'failed', text },
    { result: 'passed', id: 'ok' },
  ])
  fixture.io.check = (args) => {
    fixture.calls.push(`check ${args.join(' ')}`)
    fixture.clock.t += 41.2 * MIN
    return { status: 1, stdout: out }
  }
  assert.equal(await main(['run'], fixture.io), 0)
  const create = fixture.calls.find((call) => call.includes('title=UI sweep fails on main at abc1234'))
  assert.ok(create, fixture.calls.join('\n'))
  assert.ok(create.includes('labels[]=app:wishem'))
  assert.ok(create.includes(`${GREEN}...${SHA}`))
  assert.ok(create.includes('#2080') && create.includes('#2081'))
  assert.ok(
    fixture.calls.some((call) => call.includes('PATCH') && call.includes('issues/2100') && call.includes('type=Bug')),
  )
  assert.ok(
    fixture.calls.includes(
      'gh api --method POST orgs/twin-digital/projectsV2/6/items -f type=Issue -f owner=twin-digital -f repo=opus -F number=2100 --jq .node_id',
    ),
    fixture.calls.join('\n'),
  )
  assert.ok(!fixture.calls.some((call) => call.startsWith('gh project ')))
  assert.ok(fixture.calls.includes(`git log --first-parent --format=%s ${GREEN}..${SHA}`))
  assert.equal(
    fixture.csv().split('\n')[2],
    `2026-12-11T20:00:03Z,${SHA},fail,2100,"tests/run.guide.spec.ts;tests/other.spec.ts",${GREEN},41.2,`,
  )
  assert.equal(fixture.mails.length, 1)
  const { from, to, kind, priority, body } = fixture.mails[0]
  assert.deepEqual({ from, to, kind, priority }, { from: 'sweep', to: 'lead', kind: 'request', priority: 'now' })
  assert.equal(
    body,
    'UI sweep fail at abc1234: bug #2100, 2 specs (tests/run.guide.spec.ts). Put the bug first and start a fixer now.',
  )
})

test('run for a failed run with an open issue of the same title files no second bug', async () => {
  const fixture = setup({ gh: { open: '2099\n' } })
  const out = fixture.receipt([{ result: 'failed', text: SPEC_LOG(['tests/a.spec.ts']) }])
  fixture.io.check = () => ({ status: 1, stdout: out })
  await main(['run'], fixture.io)
  assert.ok(!fixture.calls.some((call) => call.includes('title=')))
  assert.match(fixture.csv(), /,fail,2099,tests\/a\.spec\.ts,,/)
  assert.match(fixture.mails[0].body, /bug #2099/)
})

test('run for a failed run with a failed creation writes not-filed and tells the lead agent to run bug', async () => {
  const fixture = setup({ gh: { down: true } })
  const out = fixture.receipt([{ result: 'failed', text: SPEC_LOG(['tests/a.spec.ts']) }])
  fixture.io.check = () => ({ status: 1, stdout: out })
  assert.equal(await main(['run'], fixture.io), 0)
  assert.match(fixture.csv(), /,fail,not-filed,tests\/a\.spec\.ts,,/)
  assert.match(fixture.mails[0].body, /ui-sweep\.mjs bug/)
  assert.equal(fixture.mails[0].kind, 'request')
})

test('run with WISHEM_SWEEP_NO_GITHUB makes no gh call and writes not-filed', async () => {
  const fixture = setup({ env: { WISHEM_SWEEP_NO_GITHUB: '1' } })
  const out = fixture.receipt([{ result: 'failed', text: SPEC_LOG(['tests/a.spec.ts']) }])
  fixture.io.check = () => ({ status: 1, stdout: out })
  await main(['run'], fixture.io)
  assert.ok(!fixture.calls.some((call) => call.startsWith('gh')))
  assert.match(fixture.csv(), /,fail,not-filed,/)
})

test('a failed part with no test name gives its part id, and a node --test part gives its not ok lines', async () => {
  const fixture = setup()
  const out = fixture.receipt([
    { result: 'failed', id: 'ui', package: '@thrashplay/wishem-pixi-page', text: 'crash' },
    {
      result: 'failed',
      id: 'test:ui',
      package: '@thrashplay/wishem-bench',
      text: 'ok 1 - a\nnot ok 2 - the bench reports\n',
    },
  ])
  fixture.io.check = () => ({ status: 1, stdout: out })
  await main(['run'], fixture.io)
  const row = parseRows(fixture.csv())[0]
  assert.equal(row.failing_specs, 'ui;test:ui')
  const body = fixture.calls.find((call) => call.includes('title='))
  assert.ok(body.includes('the bench reports'))
})

test('exit code 2 is an error, with a notice mail and no bug', async () => {
  const { io, calls, csv, mails } = setup({ checks: [{ status: 2, stdout: 'CHECK: the worktree is not clean\n' }] })
  assert.equal(await main(['run'], io), 0)
  assert.match(csv(), /,error,,,,[0-9.]+,exit code 2/)
  assert.deepEqual([mails[0].kind, mails[0].priority, mails[0].from, mails[0].to], ['notice', 'next', 'sweep', 'lead'])
  assert.ok(!calls.some((call) => call.startsWith('gh')))
})

test('a part with the result noslot and no failed part is an error', async () => {
  const fixture = setup()
  const out = fixture.receipt([{ result: 'noslot' }])
  fixture.io.check = () => ({ status: 1, stdout: out })
  await main(['run'], fixture.io)
  assert.match(fixture.csv(), /,error,,,,[0-9.]+,.*noslot/)
  assert.ok(!fixture.calls.some((call) => call.startsWith('gh')))
  assert.equal(fixture.mails[0].kind, 'notice')
})

test('a failed fetch and a failed install are errors, and check-change does not run', async () => {
  for (const [git, reason] of [{ fetch: 1 }, { install: 1 }].map((git) => [git, Object.keys(git)[0]])) {
    const { io, calls, csv, mails, state } = setup({ git })
    assert.equal(await main(['run'], io), 0)
    assert.ok(!calls.some((call) => call.startsWith('check')))
    assert.match(csv(), new RegExp(`,error,,,,[0-9.]+,${reason}`))
    assert.equal(mails[0].kind, 'notice')
    assert.ok(!existsSync(join(state, 'ui-sweep/run.lock')))
  }
})

test('exit code 3 two times then 0 runs the command three times and passes', async () => {
  const { io, calls, csv } = setup({ checks: [{ status: 3 }, { status: 3 }, { status: 0 }] })
  await main(['run'], io)
  assert.equal(calls.filter((call) => call.startsWith('check')).length, 3)
  assert.match(csv(), /,pass,,,,30\.0,/)
})

test('exit code 3 after 3 hours is an error', async () => {
  const { io, calls, csv } = setup({
    checks: [{ status: 3, advance: 100 * MIN }, { status: 3, advance: 100 * MIN }, { status: 0 }],
  })
  await main(['run'], io)
  assert.equal(calls.filter((call) => call.startsWith('check')).length, 2)
  assert.match(csv(), /,error,,,,200\.0,3 hours/)
})

test('run does not ask for room', async () => {
  const { io, csv } = setup({ checks: [{ status: 0 }] })
  io.uiRoom = () => assert.fail('run asked for room')
  assert.equal(await main(['run'], io), 0)
  assert.match(csv(), /,pass,/)
})

test('a run that cannot take the lock ends with one line and writes no row', async () => {
  const { io, calls, lines, state } = setup({ lock: { pid: 1111, time: '2026-12-11T18:00:01Z', sha: SHA } })
  assert.equal(await main(['run'], io), 0)
  assert.equal(lines.length, 1)
  assert.ok(!calls.some((call) => call.startsWith('git') || call.startsWith('check')))
  assert.ok(!existsSync(join(state, 'ui-sweep.csv')))
  assert.equal(JSON.parse(readFileSync(join(state, 'ui-sweep/run.lock'), 'utf8')).pid, 1111)
})

test('a run whose mail fails still has its row and bug, with one line', async () => {
  const fixture = setup({ env: { MAIL_FAILS: '1' } })
  const out = fixture.receipt([{ result: 'failed', text: SPEC_LOG(['tests/a.spec.ts']) }])
  fixture.io.check = () => ({ status: 1, stdout: out })
  assert.equal(await main(['run'], fixture.io), 0)
  assert.match(fixture.csv(), /,fail,2100,/)
  assert.ok(fixture.lines.some((line) => /mail/.test(line)))
})

test('bug files the bug of the newest not-filed row and writes its number in that row', async () => {
  const rows = [
    HEADER,
    `2026-12-11T14:00:00Z,${GREEN},pass,,,,38.0,`,
    `2026-12-11T18:00:01Z,${SHA},fail,not-filed,"tests/a.spec.ts;tests/b.spec.ts",${GREEN},41.2,`,
    `2026-12-11T20:00:03Z,${SHA},pass,,,,38.0,`,
    '',
  ].join('\n')
  const { io, calls, csv, lines } = setup({ rows, gh: { created: 2101 } })
  assert.equal(await main(['bug'], io), 0)
  assert.ok(calls.some((call) => call.includes('title=UI sweep fails on main at abc1234')))
  assert.ok(calls.some((call) => call.includes(`${GREEN}..${SHA}`) && call.startsWith('git log')))
  assert.equal(csv().split('\n')[2].split(',')[3], '2101')
  assert.equal(csv().split('\n')[1].split(',')[3], '')
  assert.deepEqual(lines, ['UI-SWEEP bug #2101 filed for abc1234'])
})

test('bug with no not-filed row says so and exits 1', async () => {
  const { io, lines } = setup({ rows: `${HEADER}\n2026-12-11T14:00:00Z,${GREEN},pass,,,,38.0,\n` })
  assert.equal(await main(['bug'], io), 1)
  assert.deepEqual(lines, ['UI-SWEEP no row has a bug that is not filed'])
})

test('status prints idle or the active run, and the last 5 rows with the newest first', async () => {
  const rows = [
    HEADER,
    ...Array.from({ length: 6 }, (_, n) => `2026-12-11T1${n}:00:00Z,${GREEN},pass,,,,38.0,`),
    `2026-12-11T20:00:03Z,${SHA},fail,2101,tests/run.guide.spec.ts,${GREEN},41.2,`,
    '',
  ].join('\n')
  const idle = setup({ rows })
  assert.equal(await main(['status'], idle.io), 0)
  assert.equal(idle.lines[0], 'UI-SWEEP idle')
  assert.equal(idle.lines[1], `2026-12-11T20:00:03Z ${SHA.slice(0, 8)} fail bug #2101 tests/run.guide.spec.ts 41.2 min`)
  assert.equal(idle.lines[2], `2026-12-11T15:00:00Z ${GREEN.slice(0, 8)} pass 38.0 min`)
  assert.equal(idle.lines.length, 6)
  const active = setup({ rows, lock: { pid: 1111, time: '2026-12-11T22:00:00Z', sha: SHA } })
  await main(['status'], active.io)
  assert.equal(active.lines[0], `UI-SWEEP running since 2026-12-11T22:00:00Z (${SHA.slice(0, 8)})`)
})

test('an unknown command exits 2 with a usage line', async () => {
  const { io, lines } = setup()
  assert.equal(await main(['nope'], io), 2)
  assert.match(lines[0], /^usage: /)
})

const partLog = (text) => {
  const file = join(folder(), 'part.log')
  writeFileSync(file, text)
  return { id: 'ui-part', log: file }
}

test('testsOfPart reads a Playwright line with the turbo prefix', () => {
  const part = partLog(
    '@thrashplay/wishem-workbench-app:test:ui:   1) [tasks] › tests/tasks.motion.guide.spec.ts:83:1 › steps 2 to 7: all ───\n',
  )
  assert.deepEqual(testsOfPart(part), [{ file: 'tests/tasks.motion.guide.spec.ts', title: 'steps 2 to 7: all' }])
})

test('testsOfPart reads a vitest FAIL line with the turbo prefix', () => {
  const part = partLog('@thrashplay/wishem-hub:test:ui:  FAIL  src/a.test.ts > suite > case\n')
  assert.deepEqual(testsOfPart(part), [{ file: 'src/a.test.ts', title: 'suite › case' }])
})

test('testsOfPart reads a TAP not ok line with the turbo prefix', () => {
  const part = partLog('@thrashplay/wishem-bench:test:ui: not ok 3 - the bench case\n')
  assert.deepEqual(testsOfPart(part), [{ file: 'ui-part', title: 'the bench case' }])
})

test('testsOfPart reads a node --test "test at" line with the turbo prefix', () => {
  const part = partLog(
    '@thrashplay/wishem:test:ui: test at tests/project.guide.test.ts:442:11\n@thrashplay/wishem:test:ui: test at tests/project.guide.test.ts:90:3\n',
  )
  assert.deepEqual(testsOfPart(part), [{ file: 'tests/project.guide.test.ts', title: '' }])
})

test('testsOfPart gives the part id when the log is missing', () => {
  assert.deepEqual(testsOfPart({ id: 'ui-part', log: join(folder(), 'none.log') }), [{ file: 'ui-part', title: '' }])
})

/** A fake of the workflow run: `passed` are the successful runs of the workflow, newest first. */
const ci = ({ passed = [], open = '', logs = {} } = {}) => {
  const made = setup({ env: { GITHUB_SHA: SHA } })
  const outputs = []
  made.io.output = (line) => outputs.push(line)
  made.io.gh = (args) => {
    made.calls.push(`gh ${args.join(' ')}`)
    if (args.some((arg) => arg.includes('ui-sweep.yaml/runs')))
      return `${JSON.stringify(passed.filter((sha) => !args.includes(`head_sha=${SHA}`) || sha === SHA))}\n`
    if (args.includes('--paginate')) return open
    return args.includes('PATCH') ? '' : '2100\n'
  }
  const dir = join(made.dir, 'logs')
  mkdirSync(dir)
  for (const [name, text] of Object.entries(logs)) writeFileSync(join(dir, name), text)
  return { ...made, outputs, logs: dir }
}

test('ci-check skips a commit that already passed the workflow', async () => {
  const made = ci({ passed: [SHA] })
  assert.equal(await main(['ci-check'], made.io), 0)
  assert.deepEqual(made.outputs, ['skip=true'])
})

test('ci-check runs a commit that did not pass yet', async () => {
  const made = ci({ passed: [GREEN] })
  assert.equal(await main(['ci-check'], made.io), 0)
  assert.deepEqual(made.outputs, ['skip=false'])
})

test('ci-report files the bug with the failed specs of each log and the range from the last green run', async () => {
  const made = ci({
    passed: [GREEN],
    logs: { 'a.log': SPEC_LOG(['tests/a.spec.ts']), 'b.log': SPEC_LOG(['tests/b.spec.ts']) },
  })
  assert.equal(await main(['ci-report', '--logs', made.logs], made.io), 0)
  const create = made.calls.find((call) => call.includes('title=UI sweep fails on main at abc1234'))
  assert.match(create, /tests\/a\.spec\.ts/)
  assert.match(create, /tests\/b\.spec\.ts/)
  assert.match(create, /def5678\.\.abc1234/)
  assert.match(create, /labels\[\]=app:wishem/)
})

test('ci-report uses the open bug of the commit and creates no second one', async () => {
  const made = ci({ open: '2090\n' })
  assert.equal(await main(['ci-report', '--logs', made.logs], made.io), 0)
  assert.equal(made.calls.filter((call) => call.includes('title=')).length, 0)
  assert.ok(made.lines.some((line) => line.includes('#2090')))
})

test('ci-report exits 1 when the bug is not filed, with no log folder too', async () => {
  const made = ci()
  made.io.gh = () => {
    throw new Error('gh: 403')
  }
  assert.equal(await main(['ci-report', '--logs', join(made.dir, 'none')], made.io), 1)
})

test('the process of ui-sweep.mjs exits with the code of the command', { timeout: 30_000 }, () => {
  const script = join(import.meta.dirname, 'ui-sweep.mjs')
  const made = spawnSync(process.execPath, [script, 'ci-report'], {
    env: { PATH: process.env.PATH, WISHEM_SWEEP_NO_GITHUB: '1' },
    encoding: 'utf8',
    timeout: 20_000,
  })
  assert.equal(made.status, 2, made.stderr)
})
