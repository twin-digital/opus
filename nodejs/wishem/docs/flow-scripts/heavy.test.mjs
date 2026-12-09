// Usage: node --test heavy.test.mjs
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { connect } from 'node:net'
import { availableParallelism, tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'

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
    const child = spawn(file, [...lead, heavy, ...command], {
      env: {
        ...process.env,
        WISHEM_LOCK_DIR: folder,
        WISHEM_STATE_DIR: join(folder, 'missing-state'),
        WISHEM_HEAVY_TIMEOUT_MS: '1500',
        WISHEM_HEAVY_KILL_MS: '500',
        ...env,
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

/** Runs a fake command that ends with the given words. Gives the log cells and the output. */
const logged = async (words, { env = {} } = {}) => {
  const state = mkdtempSync(join(base, 'state-'))
  const print = 'console.log("limit=" + process.env.VITEST_MAX_WORKERS)'
  const result = await runHeavy(
    [process.execPath, '-e', print, '--', ...words],
    { WISHEM_STATE_DIR: state, WISHEM_HEAVY_TIMEOUT_MS: '20000', VITEST_MAX_WORKERS: undefined, ...env },
    () => {},
  )
  assert.equal(result.code, 0, result.output)
  const cells = readFileSync(join(state, 'heavy-log.csv'), 'utf8').trimEnd().split('\n').at(-1).split(',')
  return { slot: cells[1], limit: /limit=(\S+)/.exec(result.output)[1], output: result.output }
}

test('a run of one test file with vitest takes the light lane, no slot', async () => {
  const forms = [
    ['vitest', 'run', 'src/a.test.ts'],
    ['pnpm', 'exec', 'vitest', 'run', 'src/a.test.ts'],
    ['pnpm', '--filter', '@x/y', 'exec', 'vitest', 'run', 'src/a.test.tsx', '--coverage'],
    ['env', 'A=1', 'timeout', '20', 'pnpm', 'exec', 'vitest', 'run', '--maxWorkers=2', '--bail=1', 'src/a.spec.ts'],
    ['pnpm', 'exec', 'vitest', 'run', '--reporter', 'dot', '-t', 'a name', 'src/a.test.ts'],
    ['pnpm', 'exec', 'vitest', 'run', '--maxWorkers', '1', 'src/a.test.ts'],
  ]
  for (const words of forms) assert.equal((await logged(words)).slot, 'light', words.join(' '))
})

test('each other run takes a slot', async () => {
  const forms = [
    ['pnpm', 'exec', 'vitest', 'run'],
    ['pnpm', 'exec', 'vitest', 'run', 'src/'],
    ['pnpm', 'exec', 'vitest', 'run', 'src/a.test.ts', 'src/b.test.ts'],
    ['pnpm', 'exec', 'vitest', 'src/a.test.ts'],
    ['pnpm', 'exec', 'vitest', 'run', '--maxWorkers=4', 'src/a.test.ts'],
    ['pnpm', 'exec', 'vitest', 'run', '--maxWorkers', '8', 'src/a.test.ts'],
    ['pnpm', 'exec', 'turbo', 'run', 'test', '--filter', '@x/y'],
    ['pnpm', 'exec', 'turbo', 'run', 'test', '--', 'vitest', 'run', 'src/a.test.ts'],
    ['pnpm', 'run', 'test:ui', 'vitest', 'run', 'src/a.test.ts'],
    ['pnpm', 'exec', 'playwright', 'test', 'a.test.ts', 'vitest', 'run'],
    ['node', '--test', 'a.test.mjs'],
    ['pnpm', 'exec', 'tsc', '--noEmit'],
  ]
  for (const words of forms) assert.equal((await logged(words)).slot, '1', words.join(' '))
})

test('a light run takes at most 2 vitest workers', async () => {
  const one = ['pnpm', 'exec', 'vitest', 'run', 'src/a.test.ts']
  assert.equal((await logged(one)).limit, '2')
  assert.equal((await logged(one, { env: { VITEST_MAX_WORKERS: '1' } })).limit, '1')
  assert.equal((await logged(one, { env: { VITEST_MAX_WORKERS: '6' } })).limit, '2')
})

test('a light run needs no free slot', async () => {
  const lockDir = mkdtempSync(join(base, 'locks-'))
  const holders = []
  for (const name of ['wishem-heavy.lock', 'wishem-heavy-2.lock']) {
    const holder = spawn('flock', [join(lockDir, name), 'sleep', '60'], { detached: true, stdio: 'ignore' })
    holders.push(holder)
    started.push(-holder.pid)
  }
  try {
    const lock = (path) => join(lockDir, path)
    assert.ok(await waitFor(() => existsSync(lock('wishem-heavy-2.lock')) && existsSync(lock('wishem-heavy.lock'))))
    const state = mkdtempSync(join(base, 'state-'))
    const env = { WISHEM_LOCK_DIR: lockDir, WISHEM_STATE_DIR: state, VITEST_MAX_WORKERS: undefined }
    const light = await runHeavy([process.execPath, '-e', '0', '--', 'vitest', 'run', 'src/a.test.ts'], env)
    assert.equal(light.code, 0, light.output)
    const heavyRun = await runHeavy([process.execPath, '-e', '0', '--', 'vitest', 'run'], {
      ...env,
      WISHEM_HEAVY_WAIT_MS: '1000',
    })
    assert.equal(heavyRun.code, 75, heavyRun.output)
  } finally {
    for (const holder of holders) {
      try {
        process.kill(-holder.pid, 'SIGKILL')
      } catch {
        // The holder has ended.
      }
    }
  }
})

test('a light run ends at the time limit with exit code 124 and leaves no process', async () => {
  const infoFile = join(base, 'light-info.json')
  const result = await runHeavy([
    process.execPath,
    leaderFile,
    holderFile,
    infoFile,
    '',
    '--',
    'vitest',
    'run',
    'src/a.test.ts',
  ])
  assert.equal(result.code, 124, result.output)
  const info = readInfo(infoFile)
  assert.ok(await waitFor(() => !alive(info.pid)), 'the holder ended')
})
