// Usage: node --test heavy.test.mjs
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { connect } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'

const heavy = join(import.meta.dirname, 'heavy.mjs')
const base = mkdtempSync(join(tmpdir(), 'heavy-test-'))
const started = []

// The leader and its detached holder ignore SIGTERM. The holder opens a port and writes its pid and port.
const leaderFile = join(base, 'leader.mjs')
writeFileSync(
  leaderFile,
  `import { spawn } from 'node:child_process'
const [, , holderFile, infoFile] = process.argv
process.on('SIGTERM', () => {})
spawn(process.execPath, [holderFile, infoFile], { detached: true, stdio: 'ignore' }).unref()
setInterval(() => {}, 1000)
`,
)
const holderFile = join(base, 'holder.mjs')
writeFileSync(
  holderFile,
  `import { createServer } from 'node:net'
import { writeFileSync } from 'node:fs'
process.on('SIGTERM', () => {})
const server = createServer()
server.listen(0, '127.0.0.1', () => {
  writeFileSync(process.argv[2], JSON.stringify({ pid: process.pid, port: server.address().port }))
})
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
const runHeavy = (command, env = {}, onStart = () => {}) =>
  new Promise((resolve) => {
    const folder = mkdtempSync(join(base, 'run-'))
    const child = spawn(process.execPath, [heavy, ...command], {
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
    onStart(child)
    child.on('exit', (code) => resolve({ code, output }))
  })

const readInfo = (file) => {
  const info = JSON.parse(readFileSync(file, 'utf8'))
  started.push(info.pid)
  return info
}

after(() => {
  for (const pid of started) {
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
