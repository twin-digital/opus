// @vitest-environment node
import { spawn, type ChildProcess } from 'node:child_process'
import { createServer, type Server } from 'node:http'
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { freshCopy } from '@thrashplay/wishem-trial-game'
import { afterEach, describe, expect, it } from 'vitest'
import { startGateway } from './gateway.js'
import { ensureOperatorToken, readModelRecord, runModelCommand } from './model-command.js'
import { startRun, type RunFacts } from './run.js'

// A call of the bin takes about 1 s (two starts of Node.js); each wait has 5 times that or more.
const TEST_TIMEOUT_MS = 40_000
const WAIT_MS = 10_000
const EXIT_MS = 15_000

const MINUTE = 60_000
const T0 = Date.now()
const TOKEN = 'fake-token-0123456789'

const here = dirname(fileURLToPath(import.meta.url))
const modelBin = join(here, '..', 'bin', 'wishem-image-trial-model.js')

const within = <T>(promise: Promise<T>, ms: number, label: string): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`timeout: ${label}`))
    }, ms)
  })
  return Promise.race([promise, limit]).finally(() => {
    clearTimeout(timer)
  })
}

interface Child {
  child: ChildProcess
  stdout: () => string
  stderr: () => string
  exit: Promise<number | null>
}

const children: Child[] = []
const folders: string[] = []
const servers: Server[] = []
const closers: (() => Promise<void>)[] = []

afterEach(async () => {
  for (const { child } of children) {
    try {
      if (child.pid !== undefined) {
        process.kill(-child.pid, 'SIGKILL')
      }
    } catch {
      // The process group is gone.
    }
  }
  await Promise.all(children.splice(0).map(({ exit }) => exit))
  await Promise.all(closers.splice(0).map((close) => close()))
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise<void>((resolve) => {
          server.closeAllConnections()
          server.close(() => {
            resolve()
          })
        }),
    ),
  )
  await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })))
})

const spawnBin = (args: string[], env: Record<string, string | undefined>, cwd: string, input?: string): Child => {
  const child = spawn(process.execPath, [modelBin, ...args], {
    detached: true,
    cwd,
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, ...env },
  })
  let out = ''
  let err = ''
  child.stdout.on('data', (chunk: Buffer) => (out += chunk.toString()))
  child.stderr.on('data', (chunk: Buffer) => (err += chunk.toString()))
  child.stdin.end(input ?? '')
  const exit = new Promise<number | null>((resolve) => {
    child.on('exit', (code) => {
      resolve(code)
    })
  })
  const result = { child, stdout: () => out, stderr: () => err, exit }
  children.push(result)
  return result
}

const LIMITS: { runUsd: number; slotUsd: number; minutes: number; modelCalls: number | null } = {
  runUsd: 10,
  slotUsd: 5,
  minutes: 180,
  modelCalls: 50,
}

interface World {
  base: string
  run: string
  work: string
  privateFolder: string
  fake: string
}

/**
 * A fake Claude command: a Node.js script. `behavior` is JSON in the environment variable of the script.
 */
const FAKE_CLAUDE = `#!/usr/bin/env node
const { readFileSync, writeFileSync } = require('node:fs')
const behavior = JSON.parse(process.env.FAKE_CLAUDE_BEHAVIOR ?? '{}')
const input = readFileSync(0, 'utf8')
if (behavior.record !== undefined) {
  writeFileSync(behavior.record, JSON.stringify({ args: process.argv.slice(2), input, cwd: process.cwd() }))
}
if (behavior.stderr !== undefined) process.stderr.write(behavior.stderr)
if (behavior.hold !== undefined) {
  process.stderr.write('holding\\n')
  setInterval(() => undefined, 1000)
} else {
  process.stdout.write(behavior.stdout ?? JSON.stringify({
    result: 'the answer',
    usage: { input_tokens: 10, cache_creation_input_tokens: 20, cache_read_input_tokens: 30, output_tokens: 7 },
  }))
  process.exitCode = behavior.code ?? 0
}
`

const makeWorld = async (limits: Partial<typeof LIMITS> = {}, started = true): Promise<World> => {
  const base = await mkdtemp(join(tmpdir(), 'image-trial-model-'))
  folders.push(base)
  const run = join(base, 'run')
  const privateFolder = join(run, 'private')
  const work = join(base, 'work')
  await mkdir(privateFolder, { recursive: true, mode: 0o700 })
  await mkdir(work)
  const fake = join(base, 'fake-claude.cjs')
  await writeFile(fake, FAKE_CLAUDE, { mode: 0o755 })
  const facts: RunFacts = {
    trial: 'asset-trial-1',
    run: 1,
    pin: 'pin-folder',
    gatewayPort: 40999,
    limits: { ...LIMITS, ...limits },
    slots: 'all',
    thresholds: { picture: null, animation: null, screenshot: null, set: null },
    gates: {},
    judge: { samples: 3, model: 'judge-model', checkModel: 'check-model' },
    designerModel: 'designer-model',
    agentModel: 'agent-model',
    project: join(base, 'copy'),
    briefSha256: 'b',
    criteriaSha256: 'c',
    criteriaMark: 'm',
    pinCommit: 'p',
    pinSha256: 's',
    createdAt: new Date(T0).toISOString(),
  }
  await writeFile(join(privateFolder, 'run.json'), JSON.stringify(facts))
  await writeFile(join(privateFolder, 'secrets.json'), JSON.stringify({ version: 1, secrets: { pixellab: TOKEN } }))
  if (started) {
    await startRun(run, { clock: () => T0 })
  }
  return { base, run, work, privateFolder, fake }
}

const writeModelRecord = (world: World, lines: unknown[]) =>
  writeFile(join(world.privateFolder, 'model.jsonl'), lines.map((line) => `${JSON.stringify(line)}\n`).join(''))

const startedLine = { at: 'a', phase: 'run', model: 'm', images: 0, status: 'started' }

/**
 * Runs the bin of the model command with the fake Claude command.
 */
const callBin = (world: World, args: string[], behavior: unknown = {}, input?: string): Child =>
  spawnBin(
    args,
    {
      WISHEM_IMAGE_TRIAL_RUN: world.run,
      WISHEM_IMAGE_TRIAL_CLAUDE: world.fake,
      FAKE_CLAUDE_BEHAVIOR: JSON.stringify(behavior),
    },
    world.work,
    input,
  )

const callOnce = async (world: World, args: string[], behavior: unknown = {}, input?: string) => {
  const child = callBin(world, args, behavior, input)
  const code = await within(child.exit, EXIT_MS, 'the exit of the model command')
  return { code, stdout: child.stdout(), stderr: child.stderr() }
}

const SAFETY = 'The safety stop of the model calls is 3.'

describe('the model command holds the limits of the model calls', () => {
  it('refuses at the safety stop and does not run the Claude command', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ modelCalls: 3 })
    const marker = join(world.base, 'ran.json')
    await writeModelRecord(world, [startedLine, startedLine, startedLine])

    const result = await callOnce(world, ['-p', 'x'], { record: marker })

    expect(result.code).toBe(3)
    expect(result.stderr.trim()).toBe(SAFETY)
    expect(result.stdout).toBe('')
    await expect(readFile(marker, 'utf8')).rejects.toThrow()
    const record = await readModelRecord(world.run)
    expect(record).toHaveLength(4)
    expect(record[3]).toEqual(expect.objectContaining({ phase: 'run', status: 'refused', refused: SAFETY }))
  })

  it('runs the Claude command with modelCalls null and 500 model calls', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ modelCalls: null })
    await writeModelRecord(
      world,
      Array.from({ length: 500 }, () => startedLine),
    )

    const result = await callOnce(world, ['-p', 'x'], { stdout: 'ran', code: 5 })

    expect(result.code).toBe(5)
    expect(result.stdout).toBe('ran')
    expect(result.stderr).toBe('')
  })

  it('refuses with modelCalls null when the time of the run ended', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ modelCalls: null, minutes: 180 })
    await writeModelRecord(
      world,
      Array.from({ length: 500 }, () => startedLine),
    )
    const err: string[] = []

    const code = await runModelCommand({
      run: world.run,
      args: ['-p', 'x'],
      cwd: world.work,
      claude: [process.execPath, world.fake],
      clock: () => T0 + 181 * MINUTE,
      io: { out: () => undefined, err: (chunk) => err.push(chunk.toString()) },
      stdin: 'ignore',
    })

    expect(code).toBe(3)
    expect(err.join('').trim()).toBe('The time of the run ended.')
  })

  it('refuses again after a restart of the workbench', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ modelCalls: 3 })
    await writeModelRecord(world, [startedLine, { ...startedLine, status: 'done' }, startedLine, startedLine])

    const first = await callOnce(world, ['-p', 'x'])
    const second = await callOnce(world, ['-p', 'x'])

    expect([first.code, second.code]).toEqual([3, 3])
    expect(second.stderr.trim()).toBe(SAFETY)
  })

  it('refuses before the start', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({}, false)

    const result = await callOnce(world, ['-p', 'x'])

    expect(result.code).toBe(3)
    expect(result.stderr.trim()).toBe('The run has not started.')
    expect(await readModelRecord(world.run)).toEqual([
      expect.objectContaining({ phase: 'run', status: 'refused', refused: 'The run has not started.' }),
    ])
  })

  it('refuses after the time of the run, with the clock as the hold point', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ minutes: 180 })
    const io = { out: () => undefined, err: () => undefined }
    const call = (now: number) =>
      runModelCommand({
        run: world.run,
        args: ['-p', 'x'],
        cwd: world.work,
        claude: [process.execPath, world.fake],
        clock: () => now,
        io,
        stdin: 'ignore',
      })

    expect(await call(T0 + 181 * MINUTE)).toBe(3)
    expect(await readModelRecord(world.run)).toEqual([
      expect.objectContaining({ status: 'refused', refused: 'The time of the run ended.' }),
    ])
    expect(await call(T0 + 180 * MINUTE)).toBe(0)
  })

  it('does not count a refused call or a line of the host', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ modelCalls: 2 })
    await writeModelRecord(world, [
      startedLine,
      { at: 'h', phase: 'host', status: 'refused', refused: 'criteria-refused' },
      { at: 'r', phase: 'run', status: 'refused', refused: 'x' },
      { ...startedLine, phase: 'operator' },
      { ...startedLine, status: 'done', answer: 1 },
    ])

    const result = await callOnce(world, ['-p', 'x'])

    expect(result.code).toBe(0)
    expect(
      (await readModelRecord(world.run)).filter(({ phase, status }) => phase === 'run' && status === 'started'),
    ).toHaveLength(2)
    expect((await callOnce(world, ['-p', 'x'])).code).toBe(3)
  })

  it('applies no dollar limit to a model call', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ runUsd: 0.01, slotUsd: 0.01 })
    await writeFile(join(world.privateFolder, 'gateway.jsonl'), `${JSON.stringify({ cost: 5 })}\n`)

    expect((await callOnce(world, ['-p', 'x'])).code).toBe(0)
  })

  it('ends with 1 for a line of the record that is not correct', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    await writeFile(join(world.privateFolder, 'model.jsonl'), '{"at":"a"}\nnot json\n')

    const result = await callOnce(world, ['-p', 'x'])

    expect(result.code).toBe(1)
    expect(result.stderr).toContain('model.jsonl:2 is not correct.')
  })

  it(
    'ends with 1 for a missing run variable and a run that is not a run folder',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld()
      const bare = spawnBin(['-p', 'x'], { WISHEM_IMAGE_TRIAL_RUN: undefined }, world.work)
      expect(await within(bare.exit, EXIT_MS, 'exit')).toBe(1)
      expect(bare.stderr()).toContain('WISHEM_IMAGE_TRIAL_RUN')

      const wrong = spawnBin(['-p', 'x'], { WISHEM_IMAGE_TRIAL_RUN: world.base }, world.work)
      expect(await within(wrong.exit, EXIT_MS, 'exit')).toBe(1)
      expect(wrong.stderr()).toContain('is not a run folder')
    },
  )
})

describe('the model command runs the Claude command', () => {
  it(
    'gives the arguments, the working folder, and the input, and writes the output unchanged',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld()
      const marker = join(world.base, 'ran.json')
      const stdout = '{"result":"R","usage":{"output_tokens":1}}\n'

      const result = await callOnce(
        world,
        ['-p', '--model', 'm-1', 'q'],
        { record: marker, stdout, stderr: 'warn\n' },
        'the input',
      )

      expect(result).toEqual({ code: 0, stdout, stderr: 'warn\n' })
      const seen = JSON.parse(await readFile(marker, 'utf8')) as { args: string[]; input: string; cwd: string }
      expect(seen.args).toEqual(['-p', '--model', 'm-1', 'q'])
      expect(seen.input).toBe('the input')
      expect(await realpathOf(seen.cwd)).toBe(await realpathOf(world.work))
    },
  )

  it('ends with the exit code of the Claude command and counts the call', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ modelCalls: 1 })

    const failed = await callOnce(world, ['-p', 'x'], { code: 4, stdout: 'broken' })

    expect(failed).toEqual({ code: 4, stdout: 'broken', stderr: '' })
    expect(await readModelRecord(world.run)).toEqual([
      expect.objectContaining({ status: 'started' }),
      expect.objectContaining({ status: 'failed' }),
    ])
    expect((await callOnce(world, ['-p', 'x'])).code).toBe(3)
  })

  it(
    'ends with 1 when the Claude command does not exist, and counts the call',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld()
      const result = await within(
        (async () => {
          const child = spawnBin(
            ['-p', 'x'],
            { WISHEM_IMAGE_TRIAL_RUN: world.run, WISHEM_IMAGE_TRIAL_CLAUDE: join(world.base, 'no-such-claude') },
            world.work,
          )
          return { code: await child.exit, stderr: child.stderr() }
        })(),
        EXIT_MS,
        'exit',
      )

      expect(result.code).toBe(1)
      expect(result.stderr).toContain('claude')
      expect((await readModelRecord(world.run)).map(({ status }) => status)).toEqual(['started', 'failed'])
    },
  )
})

const realpathOf = async (path: string): Promise<string> => (await import('node:fs/promises')).realpath(path)

describe('the records of the model calls', () => {
  it('writes a line with the tokens and an answer file', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    await writeFile(join(world.work, 'a.png'), 'x')
    await writeFile(join(world.work, 'b.png'), 'x')
    await writeFile(join(world.work, 'c.txt'), 'x')

    const result = await callOnce(world, ['-p', '--model', 'judge-1', 'a text'])

    expect(result.code).toBe(0)
    const record = await readModelRecord(world.run)
    expect(record).toEqual([
      expect.objectContaining({ phase: 'run', model: 'judge-1', images: 2, status: 'started' }),
      expect.objectContaining({
        phase: 'run',
        model: 'judge-1',
        images: 2,
        status: 'done',
        tokens: { input: 60, output: 7 },
        answer: 1,
      }),
    ])
    expect(JSON.parse(await readFile(join(world.privateFolder, 'model', '1.json'), 'utf8'))).toEqual({
      model: 'judge-1',
      images: 2,
      result: 'the answer',
    })
  })

  it('numbers the answers by the calls of the run', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()

    await callOnce(world, ['-p', 'x'], { stdout: JSON.stringify({ result: 'one', usage: {} }) })
    await callOnce(world, ['-p', 'x'], { stdout: JSON.stringify({ result: 'two', usage: {} }) })

    const second = JSON.parse(await readFile(join(world.privateFolder, 'model', '2.json'), 'utf8')) as {
      result: string
    }
    expect(second.result).toBe('two')
  })

  it('holds no argument, input, or answer text in a line', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    const secret = 'SYSTEM-TEXT-9d7f'

    await callOnce(world, ['-p', '--system-prompt', secret, '--model', 'm', secret], {}, secret)

    const record = await readFile(join(world.privateFolder, 'model.jsonl'), 'utf8')
    expect(record).not.toContain(secret)
    expect(await readFile(join(world.privateFolder, 'model', '1.json'), 'utf8')).not.toContain(secret)
  })

  it(
    'leaves one started line for a call that is killed, and the next call counts it',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld({ modelCalls: 1 })
      const child = callBin(world, ['-p', 'x'], { hold: true })
      await within(
        new Promise<void>((resolve) => {
          const check = () => {
            if (child.stderr().includes('holding')) {
              resolve()
            }
          }
          child.child.stderr?.on('data', check)
          check()
        }),
        WAIT_MS,
        'the hold point of the fake',
      )
      process.kill(-(child.child.pid ?? 0), 'SIGKILL')
      await within(child.exit, EXIT_MS, 'the exit of the killed command')

      expect(await readModelRecord(world.run)).toEqual([expect.objectContaining({ status: 'started' })])
      const next = await callOnce(world, ['-p', 'x'])
      expect(next.code).toBe(3)
      expect(next.stderr.trim()).toBe('The safety stop of the model calls is 1.')
    },
  )

  it('reads no record as an empty list', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()

    expect(await readModelRecord(world.run)).toEqual([])
  })
})

const OPERATOR = 'a1b2c3d4e5f60718293a4b5c6d7e8f90'
const NOT_CORRECT = 'The operator token is not correct.'

/**
 * Runs the bin with the operator variable.
 */
const callOperator = async (world: World, token: string | undefined, behavior: unknown = {}) => {
  const child = spawnBin(
    ['-p', 'x'],
    {
      WISHEM_IMAGE_TRIAL_RUN: world.run,
      WISHEM_IMAGE_TRIAL_CLAUDE: world.fake,
      WISHEM_IMAGE_TRIAL_OPERATOR: token,
      FAKE_CLAUDE_BEHAVIOR: JSON.stringify(behavior),
    },
    world.work,
  )
  const code = await within(child.exit, EXIT_MS, 'the exit of the model command')
  return { code, stdout: child.stdout(), stderr: child.stderr() }
}

// The run started in 2020: the time of the run has ended.
const endTime = (world: World) =>
  writeFile(join(world.privateFolder, 'state.json'), JSON.stringify({ startedAt: '2020-01-01T00:00:00.000Z' }))

const phases = async (world: World) =>
  (await readModelRecord(world.run)).map(({ phase, status }) => `${phase} ${status}`)

describe('the operator token of the model command', () => {
  it('passes the time limit and records the phase operator', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    await endTime(world)
    await writeFile(join(world.privateFolder, 'operator-token'), OPERATOR)

    const result = await callOperator(world, OPERATOR)

    expect(result.code).toBe(0)
    expect(result.stdout).toContain('the answer')
    expect(await phases(world)).toEqual(['operator started', 'operator done'])
  })

  it('passes the start check and records the phase operator', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({}, false)
    await writeFile(join(world.privateFolder, 'operator-token'), OPERATOR)

    const result = await callOperator(world, OPERATOR)

    expect(result.code).toBe(0)
    expect(result.stdout).toContain('the answer')
    expect(await phases(world)).toEqual(['operator started', 'operator done'])
  })

  it('refuses a call of the run that has not started when it has no token', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({}, false)
    await writeFile(join(world.privateFolder, 'operator-token'), OPERATOR)

    const result = await callOperator(world, undefined)

    expect(result.code).toBe(3)
    expect(result.stderr.trim()).toBe('The run has not started.')
  })

  it('refuses a call of the run after the time when it has no token', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    await endTime(world)
    await writeFile(join(world.privateFolder, 'operator-token'), OPERATOR)

    const result = await callOperator(world, undefined)

    expect(result.code).toBe(3)
    expect(result.stderr.trim()).toBe('The time of the run ended.')
  })

  it('does not count against the safety stop', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ modelCalls: 3 })
    await writeFile(join(world.privateFolder, 'operator-token'), OPERATOR)
    await writeModelRecord(world, [startedLine, startedLine, startedLine])

    const result = await callOperator(world, OPERATOR)

    expect(result.code).toBe(0)
    const record = await readModelRecord(world.run)
    expect(record.filter(({ phase, status }) => phase === 'run' && status === 'started')).toHaveLength(3)
    expect(record.filter(({ phase }) => phase === 'operator')).toHaveLength(2)
    expect((await callOnce(world, ['-p', 'x'])).code).toBe(3)
  })

  it('refuses a wrong token and a missing token file with 3', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    const marker = join(world.base, 'ran.json')

    const missing = await callOperator(world, OPERATOR, { record: marker })
    await writeFile(join(world.privateFolder, 'operator-token'), OPERATOR)
    const wrong = await callOperator(world, `${OPERATOR.slice(0, -1)}1`, { record: marker })

    expect([missing.code, wrong.code]).toEqual([3, 3])
    expect([missing.stderr.trim(), wrong.stderr.trim()]).toEqual([NOT_CORRECT, NOT_CORRECT])
    await expect(readFile(marker, 'utf8')).rejects.toThrow()
    expect(await phases(world)).toEqual(['operator refused', 'operator refused'])
  })

  it('writes a token of 32 hexadecimal characters once, with mode 0600', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    const secrets = await readFile(join(world.privateFolder, 'secrets.json'), 'utf8')

    const first = await ensureOperatorToken(world.run)
    const second = await ensureOperatorToken(world.run)

    expect(first).toMatch(/^[0-9a-f]{32}$/)
    expect(second).toBe(first)
    expect(await readFile(join(world.privateFolder, 'operator-token'), 'utf8')).toBe(first)
    expect((await stat(join(world.privateFolder, 'operator-token'))).mode & 0o777).toBe(0o600)
    expect(await readFile(join(world.privateFolder, 'secrets.json'), 'utf8')).toBe(secrets)
    expect(secrets).not.toContain(first)
  })
})

describe('the test guide step 4', () => {
  it('keeps the stop and the time limit after a restart of the gateway', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ modelCalls: 3, minutes: 180, runUsd: 0.3 }, false)
    await startRun(world.run, { clock: () => T0 })
    await writeModelRecord(world, [startedLine, startedLine, startedLine])
    await writeFile(
      join(world.privateFolder, 'gateway.jsonl'),
      `${JSON.stringify({ at: 'a', method: 'POST', path: '/v2/x', status: 200, price: 0.24, cost: 0.24 })}\n`,
    )
    const project = await freshCopy(join(world.base, 'copy'))
    const files = JSON.parse(await readFile(join(project, 'product', 'model', 'asset-files.json'), 'utf8')) as {
      files: { path: string; component: string }[]
    }
    const target = files.files.find(({ path }) => path === 'assets/player-ship.png')?.component ?? ''
    const stub = createServer((req, res) => {
      req.resume()
      req.on('end', () => {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ usage: { usd: 0.001 }, image: { base64: 'AAAA' } }))
      })
    })
    servers.push(stub)
    await new Promise<void>((resolve) => stub.listen(0, '127.0.0.1', resolve))
    const address = stub.address()
    const imageService = `http://127.0.0.1:${String(typeof address === 'object' && address !== null ? address.port : 0)}`
    const facts = JSON.parse(await readFile(join(world.privateFolder, 'run.json'), 'utf8')) as RunFacts
    await writeFile(join(world.privateFolder, 'run.json'), JSON.stringify({ ...facts, project }))
    const time = { now: T0 + 90 * MINUTE }
    const open = async () => {
      const gateway = await startGateway({ run: world.run, port: 0, imageService, key: 'real', clock: () => time.now })
      closers.push(() => gateway.close())
      return gateway
    }
    await (await open()).close()
    const gateway = await open()
    const post = () =>
      fetch(`${gateway.url}/v2/create-image-pixen`, {
        method: 'POST',
        headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json', 'x-wishem-target': target },
        body: JSON.stringify({ description: 'a ship', image_size: { width: 64, height: 64 }, no_background: true }),
        signal: AbortSignal.timeout(WAIT_MS),
      })

    const refused = await callOnce(world, ['-p', 'x'])
    time.now = T0 + 91 * MINUTE
    const accepted = await post()
    time.now = T0 + 181 * MINUTE
    const late = await post()

    expect(refused.code).toBe(3)
    expect(refused.stderr.trim()).toBe(SAFETY)
    expect(accepted.status).toBe(200)
    expect(late.status).toBe(402)
    expect(((await late.json()) as { detail: string }).detail).toBe('The time of the run ended.')
  })
})
