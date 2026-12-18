// Usage: node --test heavy.test.mjs
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import {
  utimesSync,
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { connect } from 'node:net'
import { availableParallelism, tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { heavyTimeoutMs, slotLockNames } from './limits.mjs'

const heavy = join(import.meta.dirname, 'heavy.mjs')
const base = mkdtempSync(join(tmpdir(), 'heavy-test-'))
const started = []
const pidFile = join(base, 'pids.txt')
// Each helper process appends its pid, so the cleanup ends it also when heavy.mjs fails.
const trackPid = `import { appendFileSync } from 'node:fs'
appendFileSync(${JSON.stringify(pidFile)}, process.pid + '\\n')
`

// The leader and its detached holder ignore SIGTERM. The holder opens a port and writes its pid and port.
const leaderFile = join(base, 'leader.mjs')
writeFileSync(
  leaderFile,
  `${trackPid}import { spawn } from 'node:child_process'
const [, , holderFile, infoFile, strayFile] = process.argv
process.on('SIGTERM', () => {})
spawn(process.execPath, [holderFile, infoFile], { detached: true, stdio: 'ignore' }).unref()
// A process of the group without the mark of the run.
if (strayFile) spawn(process.execPath, [strayFile, infoFile + '.stray'], { env: { PATH: process.env.PATH }, stdio: 'ignore' }).unref()
setInterval(() => {}, 1000)
`,
)
const holderFile = join(base, 'holder.mjs')
writeFileSync(
  holderFile,
  `${trackPid}import { createServer } from 'node:net'
import { writeFileSync } from 'node:fs'
process.on('SIGTERM', () => {})
const server = createServer()
server.listen(0, '127.0.0.1', () => {
  writeFileSync(process.argv[2], JSON.stringify({ pid: process.pid, port: server.address().port }))
})
`,
)

const strayFile = join(base, 'stray.mjs')
writeFileSync(
  strayFile,
  `${trackPid}import { writeFileSync } from 'node:fs'
process.on('SIGTERM', () => {})
writeFileSync(process.argv[2], String(process.pid))
setInterval(() => {}, 1000)
`,
)

const alive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

const waitFor = async (check, ms = 10_000) => {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (check()) return true
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  return check()
}

const portOpen = (port) =>
  new Promise((resolve) => {
    const socket = connect(port, '127.0.0.1')
    socket.on('connect', () => {
      socket.destroy()
      resolve(true)
    })
    socket.on('error', () => resolve(false))
  })

/** Runs heavy.mjs with its own lock and state folders. Gives the exit code and the output. */
const runHeavy = (command, env = {}, onStart = () => {}, [file, ...lead] = [process.execPath]) =>
  new Promise((resolve) => {
    const folder = mkdtempSync(join(base, 'run-'))
    const { WISHEM_UI_GATE: _gate, ...inherited } = process.env
    const { cwd, ...extra } = env
    const child = spawn(file, [...lead, heavy, ...command], {
      cwd,
      env: {
        ...inherited,
        WISHEM_LOCK_DIR: folder,
        WISHEM_STATE_DIR: join(folder, 'missing-state'),
        WISHEM_HEAVY_TIMEOUT_MS: '1500',
        WISHEM_HEAVY_KILL_MS: '500',
        ...extra,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let output = ''
    child.stdout.on('data', (data) => (output += data))
    child.stderr.on('data', (data) => (output += data))
    started.push(child.pid)
    onStart(child)
    child.on('exit', (code) => resolve({ code, output }))
  })

const readInfo = (file) => {
  const info = JSON.parse(readFileSync(file, 'utf8'))
  started.push(info.pid)
  return info
}

after(() => {
  const tracked = existsSync(pidFile) ? readFileSync(pidFile, 'utf8').split('\n').filter(Boolean).map(Number) : []
  for (const pid of [...started, ...tracked]) {
    try {
      process.kill(pid, 'SIGKILL')
    } catch {
      // The process has ended.
    }
  }
  rmSync(base, { recursive: true, force: true })
})

test('a run that the timeout ends leaves no process and no port', async () => {
  const infoFile = join(base, 'timeout-info.json')
  const result = await runHeavy([process.execPath, leaderFile, holderFile, infoFile])
  assert.equal(result.code, 124)
  assert.ok(existsSync(infoFile), 'the holder started')
  const { pid, port } = readInfo(infoFile)
  assert.ok(await waitFor(() => !alive(pid), 3000), 'the holder ended')
  assert.equal(await portOpen(port), false)
})

test('a run that ends by itself leaves no process and no port', async () => {
  const infoFile = join(base, 'exit-info.json')
  const script = join(base, 'exit.mjs')
  writeFileSync(
    script,
    `import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
spawn(process.execPath, [${JSON.stringify(holderFile)}, ${JSON.stringify(infoFile)}], { detached: true, stdio: 'ignore' }).unref()
while (!existsSync(${JSON.stringify(infoFile)})) await new Promise((resolve) => setTimeout(resolve, 20))
await new Promise((resolve) => setTimeout(resolve, 50))
process.exit(3)
`,
  )
  const result = await runHeavy([process.execPath, script], { WISHEM_HEAVY_TIMEOUT_MS: '20000' })
  assert.equal(result.code, 3)
  const { pid, port } = readInfo(infoFile)
  assert.ok(await waitFor(() => !alive(pid), 3000), 'the holder ended')
  assert.equal(await portOpen(port), false)
})

test('SIGTERM to heavy.mjs ends the run and its processes', async () => {
  const infoFile = join(base, 'signal-info.json')
  const result = await runHeavy(
    [process.execPath, leaderFile, holderFile, infoFile],
    { WISHEM_HEAVY_TIMEOUT_MS: '20000' },
    (child) => {
      waitFor(() => existsSync(infoFile)).then(() => child.kill('SIGTERM'))
    },
  )
  assert.notEqual(result.code, 0)
  const { pid, port } = readInfo(infoFile)
  assert.ok(await waitFor(() => !alive(pid), 3000), 'the holder ended')
  assert.equal(await portOpen(port), false)
})

test('the exit code of the command is the exit code of heavy.mjs', async () => {
  const result = await runHeavy([process.execPath, '-e', 'process.exit(7)'])
  assert.equal(result.code, 7)
})

const UI = ['echo', 'pnpm', 'exec', 'turbo', 'run', 'test:ui', '--filter', 'a']

test('a full test:ui run outside the gate is refused with exit code 2 and no run', async () => {
  const result = await runHeavy(UI)
  assert.equal(result.code, 2)
  assert.match(result.output, /test:ui/)
  assert.match(result.output, /only for check-change\.mjs \(the gate and the sweep\)/)
  assert.match(result.output, /spec file or --grep/)
  assert.doesNotMatch(result.output, /^pnpm exec turbo/m)
})

test('a test:ui run with a spec file, --grep, or --project runs', async () => {
  for (const selector of [
    ['--', 'e2e/a.spec.ts'],
    ['--', 'e2e/a.spec.ts:12'],
    ['--', 'tests/a.ui.test.ts'],
    ['--', '--grep', 'name'],
    ['--', '-g', 'name'],
    ['--', '--grep=name'],
    ['--', '--project=style-guide'],
  ]) {
    const result = await runHeavy([...UI, ...selector])
    assert.equal(result.code, 0, selector.join(' '))
  }
})

test('each other form of a full UI run outside the gate is refused', async () => {
  for (const form of [
    ['echo', 'pnpm', 'exec', 'turbo', 'run', '@x/y#test:ui'],
    ['echo', 'pnpm', '--filter', 'x', 'exec', 'playwright', 'test'],
    ['echo', 'npx', 'playwright', 'test'],
    ['echo', 'node', 'scripts/browser-server.ts', 'playwright', 'test'],
    ['echo', 'pnpm', '--filter', 'x', 'test:ui:update'],
    ['echo', 'pnpm', '--filter', 'x', 'test:ui'],
    ['sh', '-c', 'pnpm --filter x test:ui && echo done'],
    ['sh', '-c', 'pnpm --filter x test:ui --reporter=line'],
    ['sh', '-c', 'cd x && pnpm test:ui -- a.spec.ts'],
  ]) {
    const result = await runHeavy(form)
    assert.equal(result.code, 2, form.join(' '))
  }
  const narrow = await runHeavy(['echo', 'npx', 'playwright', 'test', 'a.spec.ts'])
  assert.equal(narrow.code, 0)
})

test('a refused call writes one line with the slot refused and takes no slot', async () => {
  const folder = mkdtempSync(join(base, 'state-'))
  const result = await runHeavy(UI, { WISHEM_STATE_DIR: folder })
  assert.equal(result.code, 2)
  const lines = readFileSync(join(folder, 'heavy-log.csv'), 'utf8').trim().split('\n')
  assert.equal(lines.length, 2)
  assert.match(lines[1], /^[^,]+,refused,0,0,2,0,"echo pnpm/)
})

test('a full test:ui run in the gate (WISHEM_UI_GATE=1) runs', async () => {
  const result = await runHeavy(UI, { WISHEM_UI_GATE: '1' })
  assert.equal(result.code, 0)
})

test('a command with no test:ui argument needs no selector', async () => {
  const result = await runHeavy(['echo', 'pnpm', 'exec', 'turbo', 'run', 'test'])
  assert.equal(result.code, 0)
})

/** Writes a command script that tracks its pid, runs `body`, and writes `ready`. */
const writeCommand = (name, body) => {
  const file = join(base, name)
  writeFileSync(
    file,
    `${trackPid}import { writeFileSync } from 'node:fs'
const [, , readyFile, markerFile] = process.argv
const t0 = Date.now()
${body}
writeFileSync(readyFile, 'ready')
setInterval(() => {}, 1000)
`,
  )
  return file
}

test('a command gets the full grace window after SIGTERM for its own cleanup', async () => {
  const readyFile = join(base, 'grace-ready')
  const markerFile = join(base, 'grace-marker')
  const script = writeCommand(
    'grace.mjs',
    `let ended = false
process.on('SIGTERM', () => {
  if (ended) return
  ended = true
  setTimeout(() => {
    writeFileSync(markerFile, 'cleaned after ' + (Date.now() - t0))
    process.exit(0)
  }, 6000)
})`,
  )
  const result = await runHeavy([process.execPath, script, readyFile, markerFile], {
    WISHEM_HEAVY_TIMEOUT_MS: '1000',
    WISHEM_HEAVY_KILL_MS: '10000',
  })
  assert.equal(result.code, 124)
  assert.ok(existsSync(markerFile), 'the command ended its cleanup before SIGKILL')
})

for (const [signal, code] of [
  ['SIGHUP', 129],
  ['SIGINT', 130],
  ['SIGTERM', 143],
]) {
  test(`${signal} to heavy.mjs reaches the command and gives exit code ${code}`, async () => {
    const readyFile = join(base, `${signal}-ready`)
    const markerFile = join(base, `${signal}-marker`)
    const script = writeCommand(
      `${signal}.mjs`,
      `for (const signal of ['SIGHUP', 'SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    writeFileSync(markerFile, signal)
    process.exit(0)
  })
}`,
    )
    const result = await runHeavy(
      [process.execPath, script, readyFile, markerFile],
      { WISHEM_HEAVY_TIMEOUT_MS: '20000' },
      (child) => {
        waitFor(() => existsSync(readyFile)).then(() => child.kill(signal))
      },
    )
    assert.equal(result.code, code)
    assert.equal(readFileSync(markerFile, 'utf8'), signal)
  })
}

/** Runs the leader with a holder and a stray. The stray is in the group, has no mark, and ignores SIGTERM. */
const runWithStray = async (name, env, onReady) => {
  const infoFile = join(base, `${name}-info.json`)
  const result = await runHeavy(
    [process.execPath, leaderFile, holderFile, infoFile, strayFile],
    env,
    onReady &&
      ((child) => {
        waitFor(() => existsSync(infoFile) && existsSync(`${infoFile}.stray`)).then(() => onReady(child))
      }),
  )
  assert.ok(existsSync(`${infoFile}.stray`), 'the stray started')
  const stray = Number(readFileSync(`${infoFile}.stray`, 'utf8'))
  started.push(stray)
  readInfo(infoFile)
  return { result, stray }
}

test('the SIGKILL timer of the time limit ends a process of the group that has no mark', async () => {
  const { result, stray } = await runWithStray('stray-timeout', {})
  assert.equal(result.code, 124)
  assert.ok(await waitFor(() => !alive(stray), 3000), 'the stray ended')
})

test('the SIGKILL timer of a received signal ends a process of the group that has no mark', async () => {
  const { result, stray } = await runWithStray('stray-signal', { WISHEM_HEAVY_TIMEOUT_MS: '20000' }, (child) =>
    child.kill('SIGTERM'),
  )
  assert.equal(result.code, 143)
  assert.ok(await waitFor(() => !alive(stray), 3000), 'the stray ended')
})

test('the sweep of an outer run ends the leftovers of an inner run that cannot sweep', async () => {
  const infoFile = join(base, 'nested-info.json')
  const outer = join(base, 'nested-outer.mjs')
  writeFileSync(
    outer,
    `import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
const inner = spawn(process.execPath, [${JSON.stringify(heavy)}, process.execPath, ${JSON.stringify(leaderFile)}, ${JSON.stringify(holderFile)}, ${JSON.stringify(infoFile)}], { stdio: 'ignore' })
while (!existsSync(${JSON.stringify(infoFile)})) await new Promise((resolve) => setTimeout(resolve, 20))
inner.kill('SIGKILL')
`,
  )
  const result = await runHeavy([process.execPath, outer], { WISHEM_HEAVY_TIMEOUT_MS: '20000' })
  assert.equal(result.code, 0)
  const { pid, port } = readInfo(infoFile)
  assert.ok(await waitFor(() => !alive(pid), 3000), 'the holder of the inner run ended')
  assert.equal(await portOpen(port), false)
})

test('the sweep of an inner run ends its own leftovers and leaves the outer command and an independent run alive', async () => {
  const releaseFile = join(base, 'isolation-release')
  const infoFile = join(base, 'isolation-info.json')
  const doneFile = join(base, 'isolation-done')
  const outerPidFile = join(base, 'isolation-outer-pid')
  const otherPidFile = join(base, 'isolation-other-pid')
  const waitRelease = `while (!existsSync(${JSON.stringify(releaseFile)})) await new Promise((resolve) => setTimeout(resolve, 20))`
  const other = join(base, 'isolation-other.mjs')
  writeFileSync(
    other,
    `${trackPid}import { existsSync, writeFileSync } from 'node:fs'
writeFileSync(${JSON.stringify(otherPidFile)}, String(process.pid))
${waitRelease}
`,
  )
  // The inner command leaves a holder that ignores SIGTERM, then ends.
  const innerCommand = join(base, 'isolation-inner.mjs')
  writeFileSync(
    innerCommand,
    `import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
spawn(process.execPath, [${JSON.stringify(holderFile)}, ${JSON.stringify(infoFile)}], { detached: true, stdio: 'ignore' }).unref()
while (!existsSync(${JSON.stringify(infoFile)})) await new Promise((resolve) => setTimeout(resolve, 20))
`,
  )
  const outer = join(base, 'isolation-outer.mjs')
  writeFileSync(
    outer,
    `${trackPid}import { spawn } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
writeFileSync(${JSON.stringify(outerPidFile)}, String(process.pid))
const inner = spawn(process.execPath, [${JSON.stringify(heavy)}, process.execPath, ${JSON.stringify(innerCommand)}], { stdio: 'ignore' })
await new Promise((resolve) => inner.on('exit', resolve))
writeFileSync(${JSON.stringify(doneFile)}, 'done')
${waitRelease}
`,
  )
  const env = { WISHEM_HEAVY_TIMEOUT_MS: '30000' }
  const otherRun = runHeavy([process.execPath, other], env)
  const outerRun = runHeavy([process.execPath, outer], env)
  try {
    assert.ok(await waitFor(() => existsSync(doneFile)), 'the inner run ended')
    const { pid, port } = readInfo(infoFile)
    assert.ok(await waitFor(() => !alive(pid), 3000), 'the holder of the inner run ended')
    assert.equal(await portOpen(port), false)
    assert.ok(await waitFor(() => existsSync(otherPidFile)), 'the independent run started')
    assert.ok(alive(Number(readFileSync(outerPidFile, 'utf8'))), 'the outer command is alive')
    assert.ok(alive(Number(readFileSync(otherPidFile, 'utf8'))), 'the independent run is alive')
  } finally {
    writeFileSync(releaseFile, 'release')
  }
  assert.equal((await outerRun).code, 0)
  assert.equal((await otherRun).code, 0)
})

/** Gives the worker limit that a command gets, with the given content of the heavy-slots file. */
const workerLimit = async (slots, { env = {}, args = [], prefix = [], strip = [] } = {}) => {
  const state = mkdtempSync(join(base, 'state-'))
  writeFileSync(join(state, 'heavy-slots'), `${slots}\n`)
  const print = 'console.log("limit=" + process.env.VITEST_MAX_WORKERS)'
  const result = await runHeavy(
    [...strip, process.execPath, '-e', print, '--', ...args],
    {
      WISHEM_STATE_DIR: state,
      WISHEM_HEAVY_TIMEOUT_MS: '20000',
      VITEST_MAX_WORKERS: undefined,
      NODE_OPTIONS: '',
      ...env,
    },
    () => {},
    [...prefix, process.execPath],
  )
  assert.equal(result.code, 0, result.output)
  return /limit=(\S+)/.exec(result.output)[1]
}

test('the worker limit is the CPU count divided by the number of heavy slots, rounded down', async () => {
  for (const slots of [1, 3, 4]) {
    assert.equal(await workerLimit(slots), String(Math.min(8, Math.max(1, Math.floor(availableParallelism() / slots)))))
  }
})

test('the worker limit is at most 8', async (t) => {
  const list = /Cpus_allowed_list:\s*(\S+)/.exec(readFileSync('/proc/self/status', 'utf8'))[1]
  const cpus = list.split(',').flatMap((range) => {
    const [from, to = from] = range.split('-').map(Number)
    return Array.from({ length: to - from + 1 }, (_, index) => from + index)
  })
  if (cpus.length < 24) return t.skip('needs 24 CPUs')
  const prefix = ['taskset', '-c', cpus.slice(0, 24).join(',')]
  assert.equal(await workerLimit(2, { prefix }), '8')
  assert.equal(await workerLimit(3, { prefix }), '8')
  assert.equal(await workerLimit(4, { prefix }), '6')
})

test('a division with a remainder rounds the worker limit down', async (t) => {
  const list = /Cpus_allowed_list:\s*(\S+)/.exec(readFileSync('/proc/self/status', 'utf8'))[1]
  const cpus = list.split(',').flatMap((range) => {
    const [from, to = from] = range.split('-').map(Number)
    return Array.from({ length: to - from + 1 }, (_, index) => from + index)
  })
  if (cpus.length < 5) return t.skip('needs 5 CPUs')
  assert.equal(await workerLimit(3, { prefix: ['taskset', '-c', cpus.slice(0, 5).join(',')] }), '1')
})

test('the worker limit is at least 1', async () => {
  const cpu = /Cpus_allowed_list:\s*(\d+)/.exec(readFileSync('/proc/self/status', 'utf8'))[1]
  assert.equal(await workerLimit(3, { prefix: ['taskset', '-c', cpu] }), '1')
})

test('a node process that loses the variable gets the limit again, as under the strict mode of turbo', async () => {
  const limit = String(Math.min(8, Math.max(1, Math.floor(availableParallelism() / 3))))
  const strip = ['env', '-u', 'VITEST_MAX_WORKERS']
  assert.equal(await workerLimit(3, { strip }), limit)
  assert.equal(await workerLimit(3, { strip, env: { VITEST_MAX_WORKERS: '2' } }), '2')
  assert.equal(await workerLimit(3, { strip, args: ['--maxWorkers=1'] }), 'undefined')
})

test('a node process keeps a worker limit that is set below heavy.mjs', async () => {
  assert.equal(await workerLimit(3, { strip: ['env', 'VITEST_MAX_WORKERS=97'] }), '97')
})

test('a worker limit of the caller stays', async () => {
  assert.equal(await workerLimit(3, { env: { VITEST_MAX_WORKERS: '2' } }), '2')
  for (const args of [['--maxWorkers=1'], ['--maxWorkers', '1'], ['--no-file-parallelism']]) {
    assert.equal(await workerLimit(3, { args }), 'undefined', args.join(' '))
  }
})

test('heavySlots of control/limits.json is the maximum of the number of slots', async () => {
  const slotsOf = async (owner, file) => {
    const state = mkdtempSync(join(base, 'state-'))
    mkdirSync(join(state, 'control'))
    writeFileSync(join(state, 'control/limits.json'), JSON.stringify({ heavySlots: owner }))
    if (file !== undefined) writeFileSync(join(state, 'heavy-slots'), `${file}\n`)
    const result = await runHeavy([process.execPath, '-e', '0'], { WISHEM_STATE_DIR: state })
    assert.equal(result.code, 0, result.output)
    return readFileSync(join(state, 'heavy-log.csv'), 'utf8').trimEnd().split('\n').at(-1).split(',')[5]
  }
  assert.equal(await slotsOf(3, 4), '3')
  assert.equal(await slotsOf(3, 1), '1')
  assert.equal(await slotsOf(4), '4')
})

// A fake `vitest` on the PATH prints its limit, or runs the leader of the leak test.
const fakeBin = mkdtempSync(join(base, 'bin-'))
const fakeVitest = join(fakeBin, 'vitest')
writeFileSync(
  fakeVitest,
  `#!/bin/sh
echo "limit=$VITEST_MAX_WORKERS"
if [ -n "$FAKE_LEADER" ]; then exec "${process.execPath}" "$FAKE_LEADER" "$FAKE_HOLDER" "$FAKE_INFO" ''; fi
`,
)
chmodSync(fakeVitest, 0o755)
// The other programs of the forms are the same fake, so that no form starts a real run.
for (const name of ['pnpm', 'npx', 'sh', 'bash', 'xargs', 'node', 'tsc']) symlinkSync(fakeVitest, join(fakeBin, name))
const testFile = join(fakeBin, 'a.test.ts')
writeFileSync(testFile, '')
writeFileSync(join(fakeBin, '.test.ts'), '')
const PATH = `${fakeBin}:${process.env.PATH}`

/** Runs the command with the fake vitest. Gives the slot of the log, the limit, and the output. */
const logged = async (words, { env = {}, code = 0 } = {}) => {
  const state = mkdtempSync(join(base, 'state-'))
  const result = await runHeavy(
    words,
    { PATH, WISHEM_STATE_DIR: state, WISHEM_HEAVY_TIMEOUT_MS: '20000', VITEST_MAX_WORKERS: undefined, ...env },
    () => {},
  )
  assert.equal(result.code, code, result.output)
  const cells = readFileSync(join(state, 'heavy-log.csv'), 'utf8').trimEnd().split('\n').at(-1).split(',')
  return { slot: cells[1], limit: /limit=(\S+)/.exec(result.output)?.[1], output: result.output }
}

test('a run of one test file with vitest takes the light lane, no slot', async () => {
  const f = testFile
  const forms = [
    ['vitest', 'run', f],
    ['pnpm', 'exec', 'vitest', 'run', f],
    ['npx', 'vitest', 'run', f],
    ['pnpm', '--filter', '@x/y', 'exec', 'vitest', 'run', f, '--coverage', '--silent'],
    ['env', 'A=1', 'timeout', '20', 'pnpm', 'exec', 'vitest', 'run', '--maxWorkers=2', '--bail=1', f],
    ['pnpm', 'exec', 'vitest', 'run', '--reporter', 'dot', '-t', 'a name', f],
    ['pnpm', 'exec', 'vitest', 'run', '--maxWorkers', '1', f],
  ]
  for (const words of forms) assert.equal((await logged(words)).slot, 'light', words.join(' '))
})

test('each other run takes a slot', async () => {
  const f = testFile
  const forms = [
    ['vitest', 'run'],
    ['vitest', 'run', fakeBin],
    ['vitest', 'run', f, join(fakeBin, 'b.test.ts')],
    ['vitest', f],
    // Not a real path, or not a real name of a test file: vitest reads it as a filter.
    ['vitest', 'run', join(fakeBin, 'missing.test.ts')],
    ['vitest', 'run', '.test.ts'],
    ['vitest', 'run', join(fakeBin, '.test.ts')],
    ['vitest', 'run', 'src/**/*.test.ts'],
    // Workers above 2, or not an integer.
    ['vitest', 'run', '--maxWorkers=4', f],
    ['vitest', 'run', '--maxWorkers', '8', f],
    ['vitest', 'run', '--maxWorkers=50%', f],
    ['vitest', 'run', '--max-workers=2.9', f],
    ['vitest', 'run', '--fileParallelism', f],
    // Options that are not in the list.
    ['vitest', 'run', '--browser', 'chromium', f],
    ['vitest', 'run', '--typecheck', f],
    ['vitest', 'run', '-c', 'vitest.ui.config.ts', f],
    ['vitest', 'run', '--config=playwright.config.ts', f],
    ['vitest', 'run', '--related', 'x', f],
    // The value word of an option starts with a dash: it is an option.
    ['vitest', 'run', '-t', '--typecheck', f],
    ['vitest', 'run', '--testNamePattern', '--browser.enabled', f],
    ['vitest', 'run', '--reporter', '--typecheck', f],
    // Prefixes that are not in the list.
    ['pnpm', '-r', 'exec', 'vitest', 'run', f],
    ['pnpm', '--recursive', 'exec', 'vitest', 'run', f],
    ['pnpm', '--filter', '@x/*', 'exec', 'vitest', 'run', f],
    ['pnpm', '--filter', '...', 'exec', 'vitest', 'run', f],
    ['pnpm', 'test', 'vitest', 'run', f],
    ['env', 'VITEST_MAX_WORKERS=50%', 'vitest', 'run', f],
  ]
  for (const words of forms) assert.equal((await logged(words)).slot, '1', words.join(' '))
  for (const words of [
    ['sh', '-c', 'pnpm -r test', 'vitest', 'run', f],
    ['bash', '-c', 'pnpm turbo run test', 'vitest', 'run', f],
    ['xargs', '-a', 'list', '-P', '8', 'pnpm', 'exec', 'vitest', 'run', f],
    ['pnpm', 'exec', 'turbo', 'run', 'test', '--', 'vitest', 'run', f],
    ['pnpm', 'exec', 'Playwright', 'test', 'vitest', 'run', f],
    ['node', 'under-load.mjs', 'vitest', 'run', f],
  ])
    assert.equal((await logged(words)).slot, '1', words.join(' '))
})

test('a light run takes at most 2 vitest workers', async () => {
  const one = ['vitest', 'run', testFile]
  assert.equal((await logged(one)).limit, '2')
  assert.equal((await logged(one, { env: { VITEST_MAX_WORKERS: '1' } })).limit, '1')
  assert.equal((await logged(one, { env: { VITEST_MAX_WORKERS: '6' } })).limit, '2')
  assert.equal((await logged(one, { env: { VITEST_MAX_WORKERS: '50%' } })).limit, '2')
  assert.equal((await logged(one, { env: { VITEST_MAX_WORKERS: 'abc' } })).limit, '2')
  assert.equal((await logged(['vitest', 'run', '--maxWorkers=1', testFile])).limit, '2')
})

/** Starts holders that hold the lock files by name. Gives a stop function. */
const holdLocks = async (lockDir, names) => {
  const holders = []
  for (const name of names) {
    const ready = join(lockDir, `${name}.ready`)
    const holder = spawn('flock', [join(lockDir, name), 'sh', '-c', `touch ${ready}; sleep 60`], {
      detached: true,
      stdio: 'ignore',
    })
    holders.push(holder)
    started.push(-holder.pid)
    assert.ok(await waitFor(() => existsSync(ready)), `${name} is held`)
  }
  return () => {
    for (const holder of holders) {
      try {
        process.kill(-holder.pid, 'SIGKILL')
      } catch {
        // The holder has ended.
      }
    }
  }
}

test('a light run needs no free heavy slot, and there are 3 light lanes', async () => {
  const lockDir = mkdtempSync(join(base, 'locks-'))
  const stop = await holdLocks(lockDir, ['wishem-heavy.lock', 'wishem-heavy-2.lock'])
  try {
    const state = mkdtempSync(join(base, 'state-'))
    const env = { PATH, WISHEM_LOCK_DIR: lockDir, WISHEM_STATE_DIR: state, VITEST_MAX_WORKERS: undefined }
    const light = await runHeavy(['vitest', 'run', testFile], env)
    assert.equal(light.code, 0, light.output)
    const heavyRun = await runHeavy(['vitest', 'run'], { ...env, WISHEM_HEAVY_WAIT_MS: '1000' })
    assert.equal(heavyRun.code, 75, heavyRun.output)
    const stopLanes = await holdLocks(lockDir, ['wishem-light-1.lock', 'wishem-light-2.lock', 'wishem-light-3.lock'])
    try {
      const fourth = await runHeavy(['vitest', 'run', testFile], { ...env, WISHEM_HEAVY_WAIT_MS: '1000' })
      assert.equal(fourth.code, 75, fourth.output)
      assert.match(fourth.output, /light lane is busy/)
      assert.match(readFileSync(join(state, 'heavy-log.csv'), 'utf8'), /,light-busy,/)
    } finally {
      stopLanes()
    }
    const after = await runHeavy(['vitest', 'run', testFile], env)
    assert.equal(after.code, 0, after.output)
  } finally {
    stop()
  }
})

test('a run above 80 percent of the memory of the cgroup takes a slot', async () => {
  const cgroup = mkdtempSync(join(base, 'cgroup-'))
  const share = async (current, max = '1000') => {
    writeFileSync(join(cgroup, 'memory.max'), `${max}\n`)
    writeFileSync(join(cgroup, 'memory.stat'), `anon ${current - 100}\nshmem 100\nfile 5000\n`)
    return (await logged(['vitest', 'run', testFile], { env: { WISHEM_CGROUP_DIR: cgroup } })).slot
  }
  assert.equal(await share(800), 'light')
  assert.equal(await share(801), '1')
  assert.equal(await share(999, 'max'), 'light')
})

test('a light run ends at the time limit with exit code 124 and leaves no process', async () => {
  const infoFile = join(base, 'light-info.json')
  const result = await runHeavy(['vitest', 'run', testFile], {
    PATH,
    FAKE_LEADER: leaderFile,
    FAKE_HOLDER: holderFile,
    FAKE_INFO: infoFile,
  })
  assert.equal(result.code, 124, result.output)
  const info = readInfo(infoFile)
  assert.ok(await waitFor(() => !alive(info.pid)), 'the holder ended')
})

const SLEEP = [process.execPath, '-e', 'setTimeout(() => {}, 30000)']
const logRows = (folder) =>
  readFileSync(join(folder, 'heavy-log.csv'), 'utf8')
    .trim()
    .split('\n')
    .slice(1)
    .map((line) => line.split(','))

test('a timer that fires late writes a stopped row and takes the stop out of the run time', async () => {
  const folder = mkdtempSync(join(base, 'state-'))
  const result = await runHeavy(SLEEP, { WISHEM_STATE_DIR: folder, WISHEM_HEAVY_TEST_JUMP_MS: '3600000' })
  assert.equal(result.code, 124)
  const [run, stopped, ...rest] = logRows(folder)
  assert.equal(rest.length, 0)
  assert.equal(run[4], '124')
  assert.ok(Number(run[3]) < 30_000, `run_ms ${run[3]}`)
  assert.equal(stopped[1], 'stopped')
  assert.ok(Number(stopped[3]) >= 3_500_000, `stopped run_ms ${stopped[3]}`)
})

const stoppedRows =
  (jump, env = {}) =>
  async () => {
    const folder = mkdtempSync(join(base, 'state-'))
    const result = await runHeavy(SLEEP, { WISHEM_STATE_DIR: folder, WISHEM_HEAVY_TEST_JUMP_MS: jump, ...env })
    assert.equal(result.code, 124)
    return logRows(folder).filter((row) => row[1] === 'stopped')
  }

test('a jump of 40 seconds gives a stopped row', async () => {
  assert.equal((await stoppedRows('40000')()).length, 1)
})

test('a jump of 20 seconds gives no stopped row', async () => {
  assert.equal((await stoppedRows('20000')()).length, 0)
})

test('WISHEM_HEAVY_LATE_MS sets the threshold of the stopped row', async () => {
  assert.equal((await stoppedRows('40000', { WISHEM_HEAVY_LATE_MS: '60000' })()).length, 0)
})

test('a timer that fires on time writes no stopped row', async () => {
  const folder = mkdtempSync(join(base, 'state-'))
  const result = await runHeavy(SLEEP, { WISHEM_STATE_DIR: folder })
  assert.equal(result.code, 124)
  const rows = logRows(folder)
  assert.equal(rows.length, 1)
  assert.ok(Number(rows[0][3]) >= 1_500)
})

/** Runs `echo <words>` through heavy.mjs with a limits.json. Gives the output and the exit code. */
const cgroupAt = (percent) => {
  const cgroup = mkdtempSync(join(base, 'cgroup-'))
  writeFileSync(join(cgroup, 'memory.max'), '1000\n')
  writeFileSync(join(cgroup, 'memory.stat'), `anon ${percent * 10}\nshmem 0\nfile 5000\n`)
  return cgroup
}

const withLimits = async (words, limits, env = {}, run = ['echo']) => {
  const state = mkdtempSync(join(base, 'state-'))
  if (limits !== undefined) {
    mkdirSync(join(state, 'control'))
    writeFileSync(join(state, 'control/limits.json'), JSON.stringify(limits))
  }
  const result = await runHeavy([...run, ...words], {
    WISHEM_STATE_DIR: state,
    WISHEM_CGROUP_DIR: cgroupAt(10),
    ...env,
  })
  return { ...result, state }
}

/** A folder with a root package.json and a fake `pnpm` that prints its arguments. */
const rootFolder = () => {
  const folder = mkdtempSync(join(base, 'root-'))
  const scripts = { lint: 'turbo run lint', test: 'turbo run test', plain: 'vitest run' }
  writeFileSync(join(folder, 'package.json'), JSON.stringify({ scripts }))
  mkdirSync(join(folder, 'bin'))
  writeFileSync(join(folder, 'bin/pnpm'), '#!/bin/sh\necho "$@"\n', { mode: 0o755 })
  return { cwd: folder, PATH: `${join(folder, 'bin')}:${process.env.PATH}` }
}

test('a turbo command gets --concurrency from testWorkers, and 1 for lint and typecheck', async () => {
  const limits = { testWorkers: 3 }
  const concurrency = async (task) => {
    const { code, output } = await withLimits(['pnpm', 'exec', 'turbo', 'run', task, '--filter', 'a'], limits)
    assert.equal(code, 0, output)
    return /--concurrency=(\d+)/.exec(output)?.[1]
  }
  assert.equal(await concurrency('test'), '3')
  assert.equal(await concurrency('build'), '3')
  assert.equal(await concurrency('lint'), '1')
  assert.equal(await concurrency('typecheck'), '1')
  assert.equal(await concurrency('@x/y#lint'), '1')
})

test('pnpm exec turbo, as the first words, gets --concurrency', async () => {
  const { cwd, PATH } = rootFolder()
  const run = (words) => withLimits(words, { testWorkers: 3 }, { cwd, PATH }, ['pnpm'])
  const lint = await run(['exec', 'turbo', 'run', 'lint', '--filter', 'a'])
  assert.equal(lint.code, 0, lint.output)
  assert.match(lint.output, /exec turbo run lint --filter a --concurrency=1/)
  const test = await run(['exec', 'turbo', 'run', 'test'])
  assert.match(test.output, /exec turbo run test --concurrency=3/)
})

test('a turbo command with its own --concurrency, and a command that is not turbo, get no flag', async () => {
  const limits = { testWorkers: 3 }
  const own = await withLimits(['turbo', 'run', 'test', '--concurrency=7'], limits)
  assert.equal(own.output.match(/--concurrency/g).length, 1)
  assert.match(own.output, /--concurrency=7/)
  const other = await withLimits(['vitest', 'run'], limits)
  assert.doesNotMatch(other.output, /--concurrency/)
  const none = await withLimits(['turbo', 'run', 'test'], undefined)
  assert.doesNotMatch(none.output, /--concurrency/)
})

test('the flag of a turbo command stands before --', async () => {
  const { output } = await withLimits(['turbo', 'run', 'test', '--', 'vitest', '--x'], { testWorkers: 2 })
  assert.match(output, /run test --concurrency=2 -- vitest --x/)
})

test('a slot run exits 75 while the anon memory is at or above stops.anonPct, and runs below it', async () => {
  const cgroup = mkdtempSync(join(base, 'cgroup-'))
  const attempt = async (anon, anonPct = 80) => {
    writeFileSync(join(cgroup, 'memory.max'), '1000\n')
    writeFileSync(join(cgroup, 'memory.stat'), `anon ${anon - 100}\nshmem 100\nfile 5000\n`)
    return withLimits(['ran'], { stops: { anonPct } }, { WISHEM_CGROUP_DIR: cgroup, WISHEM_HEAVY_WAIT_MS: '1000' })
  }
  const stopped = await attempt(800)
  assert.equal(stopped.code, 75, stopped.output)
  assert.match(stopped.output, /anon/)
  assert.doesNotMatch(stopped.output, /^ran$/m)
  assert.deepEqual(logRows(stopped.state).at(-1).slice(1, 2), ['busy'])
  assert.equal((await attempt(900)).code, 75)
  const below = await attempt(799)
  assert.equal(below.code, 0, below.output)
  assert.match(below.output, /^ran$/m)
  assert.equal((await attempt(850, 90)).code, 0)
})

test('a slot run waits for the anon memory to go below stops.anonPct, then runs', async () => {
  const cgroup = cgroupAt(90)
  const lower = setTimeout(() => {
    writeFileSync(join(cgroup, 'memory.stat'), 'anon 100\nshmem 0\nfile 5000\n')
  }, 1_000)
  try {
    const result = await withLimits(
      ['ran'],
      { stops: { anonPct: 80 } },
      { WISHEM_CGROUP_DIR: cgroup, WISHEM_HEAVY_WAIT_MS: '10000' },
    )
    assert.equal(result.code, 0, result.output)
    assert.match(result.output, /^ran$/m)
  } finally {
    clearTimeout(lower)
  }
})

test('a root pnpm script that starts turbo gets --concurrency, a package script gets none', async () => {
  const { cwd, PATH } = rootFolder()
  const run = (words) => withLimits(words, { testWorkers: 3 }, { cwd, PATH }, ['pnpm'])
  const lint = await run(['lint', '--filter', 'a', '--filter', 'b'])
  assert.equal(lint.code, 0, lint.output)
  assert.match(lint.output, /lint --filter a --filter b --concurrency=1/)
  const test = await run(['run', 'test'])
  assert.match(test.output, /run test --concurrency=3/)
  const filtered = await run(['--filter', 'a', 'lint'])
  assert.doesNotMatch(filtered.output, /--concurrency/)
  const plain = await run(['plain'])
  assert.doesNotMatch(plain.output, /--concurrency/)
})

const tickets = (lockDir) => readdirSync(lockDir).filter((name) => name.startsWith('wishem-queue-heavy-'))

test('five requests that find each slot busy run in the order of their arrival when one slot frees', async () => {
  const lockDir = mkdtempSync(join(base, 'locks-'))
  const order = join(lockDir, 'order.txt')
  const stopOne = await holdLocks(lockDir, ['wishem-heavy.lock'])
  const stopTwo = await holdLocks(lockDir, ['wishem-heavy-2.lock'])
  try {
    const env = { WISHEM_LOCK_DIR: lockDir, WISHEM_HEAVY_WAIT_MS: '30000', WISHEM_HEAVY_TIMEOUT_MS: '30000' }
    const waiters = []
    // Different run times move the next poll of the waiters away from the order of arrival.
    for (const [index, [name, seconds]] of [
      ['a', 0.65],
      ['b', 0.35],
      ['c', 0.8],
      ['d', 0.5],
      ['e', 0.3],
    ].entries()) {
      waiters.push(runHeavy(['sh', '-c', `echo ${name} >> ${order}; sleep ${seconds}`], env))
      assert.ok(await waitFor(() => tickets(lockDir).length === index + 1), `the request ${name} waits`)
    }
    assert.equal(existsSync(order), false, 'no request runs while each slot is busy')
    stopOne()
    const results = await Promise.all(waiters)
    assert.deepEqual(
      results.map((result) => result.code),
      [0, 0, 0, 0, 0],
      results.map((result) => result.output).join('\n'),
    )
    assert.equal(readFileSync(order, 'utf8'), 'a\nb\nc\nd\ne\n')
    assert.deepEqual(tickets(lockDir), [])
  } finally {
    stopOne()
    stopTwo()
  }
})

test('the queue wait defaults to 100 seconds', () => {
  assert.match(readFileSync(heavy, 'utf8'), /^export const QUEUE_WAIT_MS = 100_000$/m)
})

test('a request with a free slot exits 75 with the memory message while the anon memory is at the stop', async () => {
  const result = await withLimits(
    ['ran'],
    { stops: { anonPct: 80 } },
    { WISHEM_CGROUP_DIR: cgroupAt(90), WISHEM_HEAVY_WAIT_MS: '2000' },
  )
  assert.equal(result.code, 75, result.output)
  assert.match(result.output, /anon memory/)
  assert.doesNotMatch(result.output, /^ran$/m)
  assert.doesNotMatch(result.output, /slot is busy/)
})

test('a request waits for a slot that frees, and runs with exit code 0', async () => {
  const lockDir = mkdtempSync(join(base, 'locks-'))
  const stopOne = await holdLocks(lockDir, ['wishem-heavy.lock'])
  const stopTwo = await holdLocks(lockDir, ['wishem-heavy-2.lock'])
  try {
    const waiting = runHeavy(['echo', 'ran'], { WISHEM_LOCK_DIR: lockDir, WISHEM_HEAVY_WAIT_MS: '30000' })
    assert.ok(await waitFor(() => tickets(lockDir).length === 1), 'the request waits')
    stopTwo()
    const result = await waiting
    assert.equal(result.code, 0, result.output)
    assert.match(result.output, /ran/)
  } finally {
    stopOne()
    stopTwo()
  }
})

test('a request that waits for the limit exits 75 with a message and leaves no ticket', async () => {
  const lockDir = mkdtempSync(join(base, 'locks-'))
  const stop = await holdLocks(lockDir, ['wishem-heavy.lock', 'wishem-heavy-2.lock'])
  try {
    const began = Date.now()
    const result = await runHeavy(['echo', 'ran'], { WISHEM_LOCK_DIR: lockDir, WISHEM_HEAVY_WAIT_MS: '2500' })
    assert.equal(result.code, 75, result.output)
    assert.ok(Date.now() - began >= 2400, 'the request waited for the limit')
    assert.match(result.output, /queue.*slot is busy/s)
    assert.doesNotMatch(result.output, /^ran$/m)
    assert.deepEqual(tickets(lockDir), [])
  } finally {
    stop()
  }
})

test('with heavySlots 6, a run takes the sixth lock and waits when six locks are held', async () => {
  const lockDir = mkdtempSync(join(base, 'locks-'))
  const names = slotLockNames(6)
  const state = mkdtempSync(join(base, 'state-'))
  mkdirSync(join(state, 'control'))
  writeFileSync(join(state, 'control/limits.json'), JSON.stringify({ heavySlots: 6 }))
  const env = { WISHEM_LOCK_DIR: lockDir, WISHEM_STATE_DIR: state, WISHEM_HEAVY_WAIT_MS: '1500' }
  const stopFive = await holdLocks(lockDir, names.slice(0, 5))
  let stopSix = () => {}
  try {
    const free = await runHeavy(['echo', 'ran'], env)
    assert.equal(free.code, 0, free.output)
    assert.match(free.output, /^ran$/m)
    stopSix = await holdLocks(lockDir, names.slice(5))
    const busy = await runHeavy(['echo', 'ran'], env)
    assert.equal(busy.code, 75, busy.output)
    assert.doesNotMatch(busy.output, /^ran$/m)
  } finally {
    stopFive()
    stopSix()
  }
})

test('a ticket of a process that ended does not block the queue', async () => {
  const lockDir = mkdtempSync(join(base, 'locks-'))
  writeFileSync(join(lockDir, 'wishem-queue-heavy-000000000000001-00999999'), '')
  const result = await runHeavy(['echo', 'ran'], { WISHEM_LOCK_DIR: lockDir, WISHEM_HEAVY_WAIT_MS: '30000' })
  assert.equal(result.code, 0, result.output)
})

/** Writes resources.csv in the state folder with one row of the given age and cpu_pct. */
const writeCpu = (state, cpu, ageMs = 0) => {
  mkdirSync(state, { recursive: true })
  writeFileSync(
    join(state, 'resources.csv'),
    `time,mem_mb,cpu_pct,node_procs\n${new Date(Date.now() - ageMs).toISOString()},100,${cpu},3\n`,
  )
}

/** Runs the command with the fake programs and a CPU row. Gives the exit code and the output. */
const atCpu = async (words, cpu, ageMs = 0) => {
  const state = mkdtempSync(join(base, 'state-'))
  writeCpu(state, cpu, ageMs)
  return runHeavy(words, {
    PATH,
    WISHEM_STATE_DIR: state,
    WISHEM_HEAVY_WAIT_MS: '1000',
    WISHEM_HEAVY_TIMEOUT_MS: '20000',
    VITEST_MAX_WORKERS: undefined,
  })
}

test('a full test suite waits at 90 percent CPU, exits 75, and does not run', async () => {
  const result = await atCpu(['pnpm', 'test'], 90)
  assert.equal(result.code, 75, result.output)
  assert.match(result.output, /CPU of the container is above 85 %/)
  assert.doesNotMatch(result.output, /limit=/)
  assert.equal((await atCpu(['pnpm', 'exec', 'vitest', 'run'], 90)).code, 75)
})

test('a full test suite runs at 85 percent CPU, with an old row, or with no row', async () => {
  assert.equal((await atCpu(['pnpm', 'test'], 85)).code, 0)
  assert.equal((await atCpu(['pnpm', 'test'], 99, 600_000)).code, 0)
  const state = mkdtempSync(join(base, 'state-'))
  const result = await runHeavy(['pnpm', 'test'], { PATH, WISHEM_STATE_DIR: state })
  assert.equal(result.code, 0, result.output)
})

test('a run of one file or of named files starts at 90 percent CPU', async () => {
  const light = await atCpu(['pnpm', 'exec', 'vitest', 'run', testFile], 90)
  assert.equal(light.code, 0, light.output)
  assert.match(light.output, /limit=/)
  const named = await atCpu(['pnpm', 'exec', 'vitest', 'run', testFile, join(fakeBin, '.test.ts')], 90)
  assert.equal(named.code, 0, named.output)
  assert.match(named.output, /limit=/)
})

test('a command that is no test suite starts at 90 percent CPU', async () => {
  assert.equal((await atCpu(['pnpm', 'lint'], 90)).code, 0)
})

test('a waiting full test suite starts when the CPU falls', async () => {
  const state = mkdtempSync(join(base, 'state-'))
  const mark = join(state, 'cpu-wait.mark')
  writeCpu(state, 90)
  const run = runHeavy(['pnpm', 'test'], {
    PATH,
    WISHEM_STATE_DIR: state,
    WISHEM_HEAVY_WAIT_MS: '10000',
    WISHEM_HEAVY_TIMEOUT_MS: '20000',
    WISHEM_HEAVY_CPU_WAIT_MARK: mark,
  })
  try {
    // The hold point: heavy.mjs has read the 90 % row and waits.
    const end = Date.now() + 5000
    while (!existsSync(mark) && Date.now() < end) await new Promise((resolve) => setTimeout(resolve, 50))
    assert.ok(existsSync(mark), 'heavy.mjs did not wait at 90 percent CPU')
  } finally {
    writeCpu(state, 40)
  }
  const result = await run
  assert.equal(result.code, 0, result.output)
})

test('a run of a file with a line number or a narrow UI run starts at 90 percent CPU', async () => {
  for (const words of [
    ['pnpm', 'exec', 'vitest', 'run', `${testFile}:12`],
    ['pnpm', 'exec', 'vitest', 'run', 'b.test.ts:3', 'c.test.ts:4'],
    ['pnpm', 'test:ui', '--', '--grep', 'name'],
    ['pnpm', 'run', 'test:ui', '--', '--project=style-guide'],
    ['pnpm', 'exec', 'playwright', 'test', '--grep', 'name'],
  ]) {
    const result = await atCpu(words, 90)
    assert.equal(result.code, 0, `${words.join(' ')}: ${result.output}`)
  }
})

test('the CPU stop logs its own slot, and the error line has the CPU value', async () => {
  const state = mkdtempSync(join(base, 'state-'))
  writeCpu(state, 90)
  const result = await runHeavy(['pnpm', 'test'], {
    PATH,
    WISHEM_STATE_DIR: state,
    WISHEM_HEAVY_WAIT_MS: '1000',
  })
  assert.equal(result.code, 75, result.output)
  assert.match(result.output, /\(cpu_pct 90\)/)
  assert.match(readFileSync(join(state, 'heavy-log.csv'), 'utf8'), /,cpu-busy,\d+,0,75,/)
})

// A unit-test part: WISHEM_HEAVY_UNIT=1. Each run of one test shares a lock folder.
const holdFile = join(base, 'hold.mjs')
writeFileSync(
  holdFile,
  `${trackPid}import { existsSync, writeFileSync } from 'node:fs'
const [, , ready, release] = process.argv
writeFileSync(ready, String(process.pid))
const end = Date.now() + 30_000
setInterval(() => { if (existsSync(release) || Date.now() > end) process.exit(0) }, 20)
`,
)
const unitEnv = (locks, extra = {}) => ({
  WISHEM_LOCK_DIR: locks,
  WISHEM_HEAVY_UNIT: '1',
  WISHEM_HEAVY_TIMEOUT_MS: '30000',
  WISHEM_HEAVY_WAIT_MS: '1000',
  ...extra,
})
/** Starts a unit run that holds until `release` exists. Resolves when its command runs. */
const startHolder = async () => {
  const locks = mkdtempSync(join(base, 'locks-'))
  const ready = join(locks, 'ready')
  const release = join(locks, 'release')
  let wrapper
  const done = runHeavy([process.execPath, holdFile, ready, release], unitEnv(locks), (child) => (wrapper = child))
  assert.ok(await waitFor(() => existsSync(ready) && readFileSync(ready, 'utf8') !== ''), 'the holder did not start')
  const pid = Number(readFileSync(ready, 'utf8'))
  return { locks, release, done, wrapper, pid }
}
const quick = [process.execPath, '-e', 'process.stdout.write("ran " + process.env.WISHEM_HEAVY_UNIT)']

test('a second unit-test part waits for the first, and runs after it', async () => {
  const holder = await startHolder()
  const blocked = await runHeavy(quick, unitEnv(holder.locks))
  assert.equal(blocked.code, 75, blocked.output)
  assert.doesNotMatch(blocked.output, /ran /)
  assert.match(blocked.output, /wishem-unit\.lock is held/)
  writeFileSync(holder.release, '')
  assert.equal((await holder.done).code, 0)
  const after = await runHeavy(quick, unitEnv(holder.locks))
  assert.equal(after.code, 0, after.output)
  // The command and its own heavy.mjs calls are not unit-test parts.
  assert.match(after.output, /ran undefined/)
})

test('a waiting unit-test part does not stop a run of another kind', async () => {
  const holder = await startHolder()
  const waiter = runHeavy(quick, unitEnv(holder.locks, { WISHEM_HEAVY_WAIT_MS: '15000' }))
  assert.ok(await waitFor(() => readdirSync(holder.locks).some((name) => name.startsWith('wishem-queue-heavy-'))))
  const other = await runHeavy(quick, { WISHEM_LOCK_DIR: holder.locks, WISHEM_HEAVY_WAIT_MS: '3000' })
  assert.equal(other.code, 0, other.output)
  writeFileSync(holder.release, '')
  assert.equal((await holder.done).code, 0)
  const waited = await waiter
  assert.equal(waited.code, 0, waited.output)
})

test('the unit-test lock stays with a command whose heavy.mjs was killed, and ends with the command', async () => {
  const holder = await startHolder()
  const group = Number(
    readFileSync(`/proc/${holder.pid}/stat`, 'utf8')
      .replace(/^.*\) /, '')
      .split(' ')[2],
  )
  holder.wrapper.kill('SIGKILL')
  await holder.done
  const held = await runHeavy(quick, unitEnv(holder.locks))
  assert.equal(held.code, 75, held.output)
  process.kill(-group, 'SIGKILL')
  assert.ok(await waitFor(() => !alive(holder.pid)))
  const after = await runHeavy(quick, unitEnv(holder.locks))
  assert.equal(after.code, 0, after.output)
})

test('a unit-test part that waits across calls keeps its place: the earlier of two waiting changes runs first', async () => {
  const holder = await startHolder()
  const first = unitEnv(holder.locks, { WISHEM_HEAVY_PLACE: 'aaaaaaaaaaaaaaaa' })
  const second = unitEnv(holder.locks, { WISHEM_HEAVY_PLACE: 'bbbbbbbbbbbbbbbb' })
  assert.equal((await runHeavy(quick, first)).code, 75)
  assert.equal((await runHeavy(quick, second)).code, 75)
  writeFileSync(holder.release, '')
  assert.equal((await holder.done).code, 0)
  // Between the calls of the first change, the second change finds the lock free and does not take it.
  const late = await runHeavy(quick, second)
  assert.equal(late.code, 75, late.output)
  assert.doesNotMatch(late.output, /ran /)
  const firstRun = await runHeavy(quick, first)
  assert.equal(firstRun.code, 0, firstRun.output)
  const secondRun = await runHeavy(quick, second)
  assert.equal(secondRun.code, 0, secondRun.output)
  assert.deepEqual(
    readdirSync(holder.locks).filter((name) => name.startsWith('wishem-place-')),
    [],
  )
})

test('a place that no call renewed for 5 minutes does not hold a later unit-test part', async () => {
  const locks = mkdtempSync(join(base, 'locks-'))
  const place = join(locks, 'wishem-place-aaaaaaaaaaaaaaaa')
  writeFileSync(place, String(Date.now() - 1000).padStart(15, '0'))
  const old = new Date(Date.now() - 301_000)
  utimesSync(place, old, old)
  const run = await runHeavy(quick, unitEnv(locks, { WISHEM_HEAVY_PLACE: 'bbbbbbbbbbbbbbbb' }))
  assert.equal(run.code, 0, run.output)
})

test('a unit-test part has 9 minutes, each other command 140 seconds', () => {
  assert.equal(heavyTimeoutMs({}), 140_000)
  assert.equal(heavyTimeoutMs({ WISHEM_HEAVY_UNIT: '1' }), 540_000)
  assert.equal(heavyTimeoutMs({ WISHEM_HEAVY_UNIT: '1', WISHEM_HEAVY_TIMEOUT_MS: '2000' }), 2000)
})
