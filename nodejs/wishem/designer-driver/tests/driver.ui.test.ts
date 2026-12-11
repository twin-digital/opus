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
  containersOf,
  envOf,
  isAlive,
  killGroup,
  makeTrial,
  processesOf,
  readSessionData,
  REAL_LAUNCHER,
  runDriver,
  sessionPath,
  writeLauncher,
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

await test('open, a second open, close, and the cleanup', { timeout: TEST_MS }, async () => {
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

await test('open of an empty folder ends with exit code 1 and leaves nothing', { timeout: TEST_MS }, async () => {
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
})

await test('open --wishem starts the command with the workbench arguments', { timeout: TEST_MS }, async () => {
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
})

await test('the start limit stops each started process', { timeout: TEST_MS }, async () => {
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
  const started = runDriver(['open', trial.copy, '--wishem', launcher, '--start-limit', '40'], {
    env: envOf(trial),
  })
  await waitFor('the launcher marker', () => existsSync(marker), STEP_MS)
  const launcherPid = Number(readFileSync(marker, 'utf8'))
  const result = await started
  assert.equal(result.timedOut, false)
  assert.equal(result.code, 1)
  assert.match(result.err, /open: the session did not start in 40 s\n$/)
  assert.equal(isAlive(launcherPid), false, 'the launcher ended')
  assertNothingStays(trial, [])
})

await test('a workbench that ends tells the next command, and close still works', { timeout: TEST_MS }, async () => {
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
})
