import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, test } from 'node:test'
import { setInterval } from 'node:timers/promises'
import {
  STEP_MS,
  TEST_MS,
  cleanTrials,
  containerOf,
  containersOf,
  envOf,
  isAlive,
  killGroup,
  makeTrial,
  processesOf,
  readSessionData,
  REAL_LAUNCHER,
  runDriver,
  skipPart,
  sessionPath,
  writeLauncher,
  type RunResult,
  type Trial,
} from './support.ts'

afterEach(cleanTrials)

const FORBIDDEN_RANGE = (port: number) => (port >= 4771 && port <= 4773) || (port >= 20000 && port <= 29999)

const assertNothingStays = (trial: Trial, pids: (number | undefined)[]) => {
  assert.deepEqual(containersOf(trial.copy), [], 'no browser container of the copy')
  assert.deepEqual(
    pids.filter((pid) => isAlive(pid)),
    [],
    'no live process of the session file',
  )
  assert.deepEqual(processesOf(trial.copy), [], 'no process with the path of the copy')
  assert.equal(existsSync(sessionPath(trial.copy)), false, 'no session file')
}

const waitFor = async (what: string, check: () => boolean, limitMs: number) => {
  const end = Date.now() + limitMs
  for await (const _tick of setInterval(250)) {
    if (check()) {
      return
    }
    assert.ok(Date.now() < end, `${what} did not happen in ${String(limitMs / 1000)} s`)
  }
}

await test('open, a second open, close, and the cleanup', { timeout: TEST_MS, skip: skipPart(1) }, async () => {
  const trial = await makeTrial()
  const env = envOf(trial)

  const opened = await runDriver(['open', trial.copy], { env })
  assert.equal(opened.timedOut, false, 'open ends in the limit')
  assert.equal(opened.code, 0, opened.err)
  const url = /^open: (http:\/\/127\.0\.0\.1:(\d+)\/?)\n$/.exec(opened.out)
  assert.ok(url, `open prints the URL: ${opened.out}`)
  assert.equal(FORBIDDEN_RANGE(Number(url[2])), false, 'the page port is not a forbidden port')

  const session = readSessionData(trial.copy)
  assert.ok(session)
  assert.equal(session.state, 'open')
  const pids = [session.sessionPid, session.pageHostPid, session.workbenchPid]
  assert.equal(
    pids.every((pid) => isAlive(pid)),
    true,
    'each process of the session is live',
  )
  assert.deepEqual(containersOf(trial.copy), [session.container], 'one browser container of the copy')

  const before = readFileSync(sessionPath(trial.copy), 'utf8')
  const second = await runDriver(['open', trial.copy], { env })
  assert.equal(second.code, 1)
  assert.equal(second.err, `open: ${realpathSync(trial.copy)} has an open session; run close first\n`)
  assert.equal(readFileSync(sessionPath(trial.copy), 'utf8'), before, 'the first session is not changed')
  assert.equal(isAlive(session.sessionPid), true, 'the first session is live')

  const closed = await runDriver(['close', '--project', trial.copy], { env })
  assert.equal(closed.code, 0, closed.err)
  assert.equal(closed.out, 'close: done\n')
  assertNothingStays(trial, pids)

  const state = await runDriver(['state', '--project', trial.copy], { env })
  assert.equal(state.code, 1)
  assert.equal(state.err, `state: no open session for ${realpathSync(trial.copy)}\n`)
})

await test(
  'open of an empty folder ends with exit code 1 and leaves nothing',
  { timeout: TEST_MS, skip: skipPart(1) },
  async () => {
    const trial = await makeTrial()
    const empty = realpathSync(mkdtempSync(join(tmpdir(), 'driver-empty-')))
    try {
      const result = await runDriver(['open', empty], { env: envOf(trial) })
      assert.equal(result.timedOut, false)
      assert.equal(result.code, 1)
      assert.match(result.err, /open: /)
      assert.deepEqual(containersOf(empty), [])
      assert.equal(existsSync(join(empty, '.wishem', 'driver', 'session.json')), false, 'no session file')
      const left = processesOf(empty)
      assert.deepEqual(left, [], 'no process with the path of the folder')
    } finally {
      rmSync(empty, { recursive: true, force: true })
    }
  },
)

await test(
  'open --wishem starts the command with the workbench arguments',
  { timeout: TEST_MS, skip: skipPart(1) },
  async () => {
    const trial = await makeTrial()
    const record = join(trial.root, 'arguments.json')
    const launcher = writeLauncher(
      trial,
      'launcher.mjs',
      `import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
writeFileSync(${JSON.stringify(record)}, JSON.stringify(process.argv.slice(2)))
const child = spawn(process.execPath, [${JSON.stringify(REAL_LAUNCHER)}, ...process.argv.slice(2)], { stdio: 'inherit' })
process.on('SIGTERM', () => child.kill('SIGTERM'))
child.on('exit', (code) => process.exit(code ?? 1))
`,
    )
    const opened = await runDriver(['open', trial.copy, '--wishem', launcher], { env: envOf(trial) })
    assert.equal(opened.code, 0, opened.err)
    const given = JSON.parse(readFileSync(record, 'utf8')) as string[]
    assert.deepEqual(given.slice(0, 2), ['workbench', realpathSync(trial.copy)])
    assert.equal(given[2], '--port')
    assert.equal(given[4], '--hub-port')
    assert.match(given[3] ?? '', /^\d+$/)
    assert.match(given[5] ?? '', /^\d+$/)
    assert.notEqual(given[3], given[5])
    assert.equal(FORBIDDEN_RANGE(Number(given[3])) || FORBIDDEN_RANGE(Number(given[5])), false)
    const closed = await runDriver(['close', '--project', trial.copy], { env: envOf(trial) })
    assert.equal(closed.code, 0, closed.err)
  },
)

await test('the start limit stops each started process', { timeout: TEST_MS, skip: skipPart(2) }, async () => {
  const trial = await makeTrial()
  const marker = join(trial.root, 'marker')
  // The hold point: the launcher writes its PID to the marker file, then waits for a signal.
  const launcher = writeLauncher(
    trial,
    'hold.mjs',
    `import { writeFileSync } from 'node:fs'
writeFileSync(${JSON.stringify(marker)}, String(process.pid))
setInterval(() => undefined, 1000)
process.on('SIGTERM', () => process.exit(0))
`,
  )
  mkdirSync(join(trial.root, 'x'), { recursive: true })
  const run: { result?: RunResult } = {}
  const started = runDriver(['open', trial.copy, '--wishem', launcher, '--start-limit', '40'], {
    env: envOf(trial),
  }).then((result) => {
    run.result = result
    return result
  })
  await waitFor('the launcher marker', () => existsSync(marker) || run.result !== undefined, STEP_MS)
  assert.ok(existsSync(marker), `the launcher started: ${run.result?.err ?? ''}`)
  const launcherPid = Number(readFileSync(marker, 'utf8'))
  const result = await started
  assert.equal(result.timedOut, false)
  assert.equal(result.code, 1)
  assert.match(result.err, /open: the session did not start in 40 s\n$/)
  assert.equal(isAlive(launcherPid), false, 'the launcher ended')
  assertNothingStays(trial, [])
})

await test(
  'a workbench that ends tells the next command, and close still works',
  { timeout: TEST_MS, skip: skipPart(1) },
  async () => {
    const trial = await makeTrial()
    const env = envOf(trial)
    const opened = await runDriver(['open', trial.copy], { env })
    assert.equal(opened.code, 0, opened.err)
    const session = readSessionData(trial.copy)
    assert.ok(session)
    const pids = [session.sessionPid, session.pageHostPid, session.workbenchPid]
    killGroup(session.workbenchPid)

    await waitFor('the failed state', () => readSessionData(trial.copy)?.state === 'failed', STEP_MS)
    const state = await runDriver(['state', '--project', trial.copy], { env })
    assert.equal(state.code, 1)
    assert.match(state.err, /^state: the session failed: the workbench ended with (signal SIGKILL|exit code \d+)\n$/)

    const closed = await runDriver(['close', '--project', trial.copy], { env })
    assert.equal(closed.code, 0, closed.err)
    assertNothingStays(trial, pids)
  },
)

const REPLY = 'The script Count adds 10 to the count at each tick.'

const wishesOf = (copy: string): { text: string; reply: string; timedOut: boolean; seconds: number }[] => {
  const file = join(copy, '.wishem', 'driver', 'wishes.jsonl')
  return existsSync(file) ?
      readFileSync(file, 'utf8')
        .split('\n')
        .filter((line) => line !== '')
        .map((line) => JSON.parse(line) as { text: string; reply: string; timedOut: boolean; seconds: number })
    : []
}

await test(
  'the page commands: wish, wait-reply, click, key, state, shot, and the wish log',
  { timeout: TEST_MS, skip: skipPart(3) },
  async () => {
    const trial = await makeTrial()
    const env = envOf(trial)
    const call = (args: string[], cwd?: string) =>
      runDriver(args, { env: { ...env, WISHEM_DRIVER_PROJECT: trial.copy }, ...(cwd === undefined ? {} : { cwd }) })

    const opened = await runDriver(['open', trial.copy], { env })
    assert.equal(opened.code, 0, opened.err)
    const session = readSessionData(trial.copy)
    assert.ok(session)
    const pids = [session.sessionPid, session.pageHostPid, session.workbenchPid]

    const sent = await call(['wish', 'Describe the product in one sentence'])
    assert.equal(sent.code, 0, sent.err)
    assert.equal(sent.out, 'wish: sent\n')

    const replied = await call(['wait-reply', '--timeout', '60'])
    assert.equal(replied.code, 0, replied.err)
    assert.ok(replied.out.includes(REPLY), `the reply holds the sentence: ${replied.out}`)
    assert.match(replied.out, /wait-reply: \d+ s\n$/)

    const clicked = await call(['click', 'Run'])
    assert.equal(clicked.code, 0, clicked.err)
    assert.equal(clicked.out, 'click: Run\n')

    const keyed = await call(['key', 'ArrowLeft', '--hold', '300'])
    assert.equal(keyed.code, 0, keyed.err)
    assert.equal(keyed.out, 'key: ArrowLeft\n')

    // The run area needs a moment to show the status.
    const end = Date.now() + 20_000
    let state = await call(['state'])
    for await (const _tick of setInterval(500)) {
      if (/^run: Running/m.test(state.out) || Date.now() >= end) {
        break
      }
      state = await call(['state'])
    }
    assert.equal(state.code, 0, state.err)
    assert.match(state.out, /^run: Running/m)
    assert.match(state.out, /^stage: /m)

    const shot = await call(['shot', 'run.png'], trial.root)
    assert.equal(shot.code, 0, shot.err)
    assert.equal(shot.out, `shot: ${join(trial.root, 'run.png')}\n`)
    assert.deepEqual([...readFileSync(join(trial.root, 'run.png')).subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10])

    const wishes = wishesOf(trial.copy)
    assert.equal(wishes.length, 1)
    assert.equal(wishes[0]?.text, 'Describe the product in one sentence')
    assert.ok(wishes[0]?.reply.includes(REPLY))
    assert.equal(wishes[0]?.timedOut, false)

    const closed = await call(['close'])
    assert.equal(closed.code, 0, closed.err)
    assertNothingStays(trial, pids)
  },
)

await test(
  'open --work makes the work folder, and shot saves a relative path in it',
  { timeout: TEST_MS, skip: skipPart(3) },
  async () => {
    const trial = await makeTrial()
    const env = { ...envOf(trial), WISHEM_DRIVER_PROJECT: trial.copy }
    const work = join(trial.root, 'run', 'work')
    const elsewhere = join(trial.root, 'elsewhere')
    mkdirSync(elsewhere, { recursive: true })

    const opened = await runDriver(['open', trial.copy, '--work', join('run', 'work')], { env, cwd: trial.root })
    assert.equal(opened.code, 0, opened.err)
    const session = readSessionData(trial.copy)
    assert.ok(session)
    assert.equal(session.work, work)
    assert.equal(existsSync(work), true, 'the work folder exists')

    const shot = await runDriver(['shot', 'shots/a.png'], { env, cwd: elsewhere })
    assert.equal(shot.code, 0, shot.err)
    assert.equal(shot.out, `shot: ${join(work, 'shots', 'a.png')}\n`)
    assert.deepEqual([...readFileSync(join(work, 'shots', 'a.png')).subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10])
    assert.equal(existsSync(join(elsewhere, 'shots')), false, 'nothing in the working folder')

    const closed = await runDriver(['close'], { env })
    assert.equal(closed.code, 0, closed.err)
  },
)

await test(
  'a second wish, a click with no match, and the limit of wait-reply',
  { timeout: TEST_MS, skip: skipPart(3) },
  async () => {
    const trial = await makeTrial({ fixture: 'success', hold: true })
    const env = { ...envOf(trial), WISHEM_DRIVER_PROJECT: trial.copy }
    const opened = await runDriver(['open', trial.copy], { env })
    assert.equal(opened.code, 0, opened.err)

    const first = await runDriver(['wish', 'First wish'], { env })
    assert.equal(first.code, 0, first.err)
    assert.equal(first.out, 'wish: sent\n')

    const second = await runDriver(['wish', 'Second wish'], { env })
    assert.equal(second.code, 1)
    assert.match(second.err, /^wish: .+/)

    const missing = await runDriver(['click', 'No such control'], { env })
    assert.equal(missing.code, 1)
    assert.equal(missing.err, 'click: no control has the name "No such control"\n')

    const limited = await runDriver(['wait-reply', '--timeout', '5'], { env })
    assert.equal(limited.code, 2, limited.err)
    assert.match(limited.out, /wait-reply: limit 5 s\n$/)
    const wishes = wishesOf(trial.copy)
    assert.equal(wishes.length, 1)
    assert.equal(wishes[0]?.timedOut, true)
    assert.equal(wishes[0]?.text, 'First wish')

    const closed = await runDriver(['close'], { env })
    assert.equal(closed.code, 0, closed.err)
  },
)

await test('two projects open at the same time', { timeout: TEST_MS, skip: skipPart(4) }, async () => {
  const one = await makeTrial()
  const two = await makeTrial()
  const first = await runDriver(['open', one.copy], { env: envOf(one) })
  assert.equal(first.code, 0, first.err)
  const second = await runDriver(['open', two.copy], { env: envOf(two) })
  assert.equal(second.code, 0, second.err)

  const urls = [first, second].map((run) => /^open: (http:\/\/127\.0\.0\.1:(\d+))\/?\n$/.exec(run.out))
  assert.ok(urls[0] && urls[1])
  assert.notEqual(urls[0][2], urls[1][2], 'two page ports')
  assert.notEqual(containerOf(one.copy), containerOf(two.copy))
  assert.deepEqual(containersOf(one.copy), [containerOf(one.copy)])
  assert.deepEqual(containersOf(two.copy), [containerOf(two.copy)])
  for (const trial of [one, two]) {
    const state = await runDriver(['state', '--project', trial.copy], { env: envOf(trial) })
    assert.equal(state.code, 0, state.err)
    assert.match(state.out, /^panel: none$|^entities: /m)
  }
  for (const trial of [one, two]) {
    const closed = await runDriver(['close', '--project', trial.copy], { env: envOf(trial) })
    assert.equal(closed.code, 0, closed.err)
  }
})

await test(
  'controls lists the fields of the panel, and fill sets a text field, a text area, a combobox, a number, and a select',
  { timeout: TEST_MS, skip: skipPart(3) },
  async () => {
    const trial = await makeTrial()
    const env = { ...envOf(trial), WISHEM_DRIVER_PROJECT: trial.copy }
    const opened = await runDriver(['open', trial.copy], { env })
    assert.equal(opened.code, 0, opened.err)
    const session = readSessionData(trial.copy)
    assert.ok(session)
    const pids = [session.sessionPid, session.pageHostPid, session.workbenchPid]
    const call = async (args: string[]) => {
      const result = await runDriver(args, { env })
      assert.equal(result.timedOut, false, `${args[0] ?? ''} ends in the limit`)
      return result
    }

    // The fields of the packages are in their own tab.
    const packages = await call(['click', 'Packages'])
    assert.equal(packages.code, 0, packages.err)

    const listed = await call(['controls'])
    assert.equal(listed.code, 0, listed.err)
    for (const line of ['Name [text] = ', 'Side [combobox] = Product', 'Wish [textarea] = ']) {
      assert.ok(listed.out.split('\n').includes(line), `${line} is in: ${listed.out}`)
    }

    const named = await call(['fill', 'Name', 'left-pad'])
    assert.equal(named.code, 0, named.err)
    assert.equal(named.out, 'fill: Name = left-pad\n')
    const wished = await call(['fill', 'Wish', 'a b'])
    assert.equal(wished.out, 'fill: Wish = a b\n')
    const side = await call(['fill', 'Side', 'Workbench'])
    assert.equal(side.code, 0, side.err)
    assert.equal(side.out, 'fill: Side = Workbench\n')
    const nothing = await call(['fill', 'Side', 'Nowhere'])
    assert.equal(nothing.code, 1)
    assert.equal(nothing.err, 'fill: the control "Side" does not accept "Nowhere"; it has "Workbench"\n')
    const missing = await call(['fill', 'No such field', 'x'])
    assert.equal(missing.code, 1)
    assert.equal(missing.err, 'fill: no control has the name "No such field"\n')

    const game = await call(['click', 'Game'])
    assert.equal(game.code, 0, game.err)
    const selected = await call(['click', 'Player e_de941f3e'])
    assert.equal(selected.code, 0, selected.err)
    const moved = await call(['fill', 'x', '321'])
    assert.equal(moved.code, 0, moved.err)
    assert.equal(moved.out, 'fill: x = 321\n')
    const image = await call(['fill', 'image', 'player-ship \u00b7 a_c23f2adb'])
    assert.equal(image.code, 0, image.err)
    assert.equal(image.out, 'fill: image = player-ship \u00b7 a_c23f2adb\n')
    const bytes = await call(['fill', 'image', 'no-such-image'])
    assert.equal(bytes.code, 1)
    assert.match(bytes.err, /^fill: the control "image" does not accept "no-such-image"; it has "player-ship/)
    const state = await call(['state'])
    assert.match(state.out, /^Player c_ab0147fe\.x = 321$/m)

    const closed = await call(['close'])
    assert.equal(closed.code, 0, closed.err)
    assertNothingStays(trial, pids)
  },
)
