// @vitest-environment node
import { spawn, type ChildProcess } from 'node:child_process'
import { createServer, type Server } from 'node:http'
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createSecretStore } from '@thrashplay/wishem-host-nodejs/secret-store'
import { GENERATE_TYPE, PIPELINE_TYPE, SERVICES_FIELDS, SERVICES_TYPE } from '@thrashplay/wishem-image-pipeline'
import { PIPELINE_FIELDS } from '@thrashplay/wishem-image-pipeline/ids'
import { builtInDefinitions } from '@thrashplay/wishem-image-pipeline'
import { stagesFolder } from '@thrashplay/wishem-image-pipeline/node'
import { loadScripts } from '@thrashplay/wishem-scripts/node'
import { runTask } from '@thrashplay/wishem-update'
import type { Model } from '@thrashplay/wishem-core'
import { freshCopy } from '@thrashplay/wishem-trial-game'
import { afterEach, describe, expect, it } from 'vitest'
import { readGatewayRecord, startGateway, type GatewayLine } from './gateway.js'
import { readRun, startRun, type RunFacts } from './run.js'

// The expected time of a request is some milliseconds, of a start of a process 1 s; each wait has 5 times that or more.
const TEST_TIMEOUT_MS = 40_000
const WAIT_MS = 8000
const REQUEST_MS = 5000
const EXIT_MS = 6000

const TOKEN = 'fake-token-0123456789'
const REAL_KEY = 'fake-real-key-77aa31'
const MINUTE = 60_000
const T0 = Date.parse('2026-01-02T03:00:00.000Z')

const here = dirname(fileURLToPath(import.meta.url))
const fakeBin = join(here, '..', '..', 'fake-image-service', 'bin', 'wishem-fake-image-service.js')
const trialBin = join(here, '..', 'bin', 'wishem-image-trial.js')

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

const spawnBin = (bin: string, args: string[], env: Record<string, string | undefined>): Child => {
  const child = spawn(process.execPath, [bin, ...args], {
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, ...env },
  })
  let out = ''
  let err = ''
  child.stdout.on('data', (chunk: Buffer) => (out += chunk.toString()))
  child.stderr.on('data', (chunk: Buffer) => (err += chunk.toString()))
  const exit = new Promise<number | null>((resolve) => {
    child.on('exit', (code) => {
      resolve(code)
    })
  })
  const result = { child, stdout: () => out, stderr: () => err, exit }
  children.push(result)
  return result
}

const listeningUrl = (process_: Child, prefix: string): Promise<string> =>
  within(
    new Promise<string>((resolve) => {
      const check = () => {
        const match = new RegExp(`^${prefix}: listening at (http://127\\.0\\.0\\.1:\\d+)$`, 'm').exec(process_.stdout())
        if (match?.[1] !== undefined) {
          resolve(match[1])
        }
      }
      process_.child.stdout?.on('data', check)
      check()
    }),
    WAIT_MS,
    `the line of ${prefix}`,
  )

interface FakeLogEntry {
  method: string
  path: string
  auth: string
  status: number | null
}

/**
 * The fake image service bin on a free port. The log file holds one entry for each request.
 */
const startFake = async (args: string[] = []) => {
  const base = await mkdtemp(join(tmpdir(), 'image-trial-fake-'))
  folders.push(base)
  const logFile = join(base, 'fake.log')
  const process_ = spawnBin(fakeBin, ['--port', '0', '--log', logFile, ...args], { WISHEM_FAKE_IMAGE_KEY: REAL_KEY })
  const url = await listeningUrl(process_, 'fake-image-service')
  const requests = async (): Promise<FakeLogEntry[]> => {
    const text = await readFile(logFile, 'utf8').catch(() => '')
    return text
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as FakeLogEntry)
  }
  return { url, requests }
}

/**
 * A stub image service in this process. `answer` gives the status and the body of each request.
 */
const startStub = async (
  answer: (path: string) => { status: number; body: unknown },
): Promise<{ url: string; paths: string[] }> => {
  const paths: string[] = []
  const server = createServer((req, res) => {
    paths.push(req.url ?? '')
    req.resume()
    req.on('end', () => {
      const { status, body } = answer(req.url ?? '')
      res.writeHead(status, { 'content-type': 'application/json' })
      res.end(JSON.stringify(body))
    })
  })
  servers.push(server)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  const port = typeof address === 'object' && address !== null ? address.port : 0
  return { url: `http://127.0.0.1:${String(port)}`, paths }
}

const LIMITS: RunFacts['limits'] = { runUsd: 10, slotUsd: 5, minutes: 180, modelCalls: 50 }

interface World {
  base: string
  run: string
  project: string
  facts: RunFacts
  privateFolder: string
}

/**
 * A run folder of made-up facts, with a copy of the trial game and the token of the run.
 */
const makeWorld = async (
  limits: Partial<RunFacts['limits']> = {},
  slots: RunFacts['slots'] = 'all',
): Promise<World> => {
  const base = await mkdtemp(join(tmpdir(), 'image-trial-gateway-'))
  folders.push(base)
  const project = await freshCopy(join(base, 'copy'))
  const run = join(base, 'run')
  const privateFolder = join(run, 'private')
  await mkdir(privateFolder, { recursive: true, mode: 0o700 })
  const facts: RunFacts = {
    trial: 'asset-trial-1',
    run: 1,
    pin: 'pin-folder',
    gatewayPort: 40999,
    limits: { ...LIMITS, ...limits },
    slots,
    thresholds: { picture: null, animation: null, screenshot: null, set: null },
    gates: {},
    judge: { samples: 3, model: 'judge-model', checkModel: 'check-model' },
    designerModel: 'designer-model',
    agentModel: 'agent-model',
    project,
    briefSha256: 'b',
    criteriaSha256: 'c',
    criteriaMark: 'm',
    pinCommit: 'p',
    pinSha256: 's',
    createdAt: new Date(T0).toISOString(),
  }
  await writeFile(join(privateFolder, 'run.json'), JSON.stringify(facts))
  await writeFile(join(privateFolder, 'secrets.json'), JSON.stringify({ version: 1, secrets: { pixellab: TOKEN } }))
  return { base, run, project, facts, privateFolder }
}

/**
 * The component of the asset file of a slot in the product model of the copy.
 */
const targetOf = async (project: string, slot: string): Promise<{ component: string; asset: string }> => {
  const text = await readFile(join(project, 'product', 'model', 'asset-files.json'), 'utf8')
  const { files } = JSON.parse(text) as { files: { path: string; asset: string; component: string }[] }
  const found = files.find(({ path }) => path === `assets/${slot}.png`)
  if (found === undefined) {
    throw new Error(`no asset file for ${slot}`)
  }
  return { component: found.component, asset: found.asset }
}

const writeRecord = (world: World, lines: unknown[]) =>
  writeFile(join(world.privateFolder, 'gateway.jsonl'), lines.map((line) => `${JSON.stringify(line)}\n`).join(''))

const clockOf = (time: { now: number }) => () => time.now

interface Started {
  url: string
  close: () => Promise<void>
}

const begin = async (
  world: World,
  imageService: string,
  options: { time?: { now: number }; key?: string; timeoutMs?: number; started?: boolean } = {},
): Promise<{ gateway: Started; time: { now: number } }> => {
  const time = options.time ?? { now: T0 }
  if (options.started !== false) {
    await startRun(world.run, { clock: () => T0 })
  }
  const gateway = await startGateway({
    run: world.run,
    port: 0,
    imageService,
    key: options.key ?? REAL_KEY,
    clock: clockOf(time),
    ...(options.timeoutMs === undefined ? {} : { timeoutMs: options.timeoutMs }),
  })
  closers.push(() => gateway.close())
  return { gateway, time }
}

const SIZE_64 = { width: 64, height: 64 }

const post = (gateway: Started, endpoint: string, options: { token?: string; target?: string; body?: unknown } = {}) =>
  fetch(`${gateway.url}/v2/${endpoint}`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${options.token ?? TOKEN}`,
      'content-type': 'application/json',
      ...(options.target === undefined ? {} : { 'x-wishem-target': options.target }),
    },
    body: JSON.stringify(options.body ?? { description: 'a ship', image_size: SIZE_64, no_background: true }),
    signal: AbortSignal.timeout(REQUEST_MS),
  })

const detailOf = async (response: Response): Promise<string> => ((await response.json()) as { detail: string }).detail

const refs = [{ image: { type: 'base64', base64: 'AAAA', format: 'png' }, size: SIZE_64, usage_description: 'x' }]
const generateBody = { description: 'a ship', image_size: SIZE_64, no_background: true, reference_images: refs }

describe('the gateway forwards with the real image key', () => {
  it(
    'sends a request of the token to the service with the real key and gives its answer',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld()
      const fake = await startFake()
      const { gateway } = await begin(world, fake.url)
      const target = await targetOf(world.project, 'player-ship')

      const response = await post(gateway, 'create-image-pixen', { target: target.component })

      expect(response.status).toBe(200)
      const body = (await response.json()) as { usage: { usd: number }; image: { base64: string } }
      expect(body.usage.usd).toBe(0.08)
      expect(body.image.base64).toContain('base64,')
      expect(await fake.requests()).toEqual([
        expect.objectContaining({ method: 'POST', path: '/v2/create-image-pixen', auth: 'ok', status: 200 }),
      ])
      expect(new URL(gateway.url).hostname).toBe('127.0.0.1')
    },
  )

  it(
    'gives 401 for a wrong token and for the real key, and sends nothing on',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld()
      const fake = await startFake()
      const { gateway } = await begin(world, fake.url)

      for (const token of ['wrong-token-000000', REAL_KEY]) {
        const response = await post(gateway, 'create-image-pixen', { token })
        expect(response.status).toBe(401)
      }
      const bare = await fetch(`${gateway.url}/v2/create-image-pixen`, { method: 'POST', body: '{}' })
      expect(bare.status).toBe(401)

      expect(await fake.requests()).toEqual([])
    },
  )

  it('gives 404 for each path that is not under /v2/', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    const fake = await startFake()
    const { gateway } = await begin(world, fake.url)

    for (const path of ['/', '/v1/create-image-pixen', '/v2', '/health']) {
      const response = await fetch(`${gateway.url}${path}`, {
        headers: { authorization: `Bearer ${TOKEN}` },
        signal: AbortSignal.timeout(REQUEST_MS),
      })
      expect(response.status).toBe(404)
    }

    expect(await fake.requests()).toEqual([])
  })

  it('gives 405 for a method that is not GET or POST', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    const fake = await startFake()
    const { gateway } = await begin(world, fake.url)

    const response = await fetch(`${gateway.url}/v2/create-image-pixen`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${TOKEN}` },
    })

    expect(response.status).toBe(405)
    expect(await fake.requests()).toEqual([])
  })

  it('holds neither the real key nor the token in a record', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    const fake = await startFake()
    const { gateway } = await begin(world, fake.url)
    const target = await targetOf(world.project, 'player-ship')

    await post(gateway, 'create-image-pixen', { target: target.component })
    await post(gateway, 'create-image-pixen', { token: 'wrong-token-000000' })
    await post(gateway, 'create-image-pixen')

    const text = await readFile(join(world.privateFolder, 'gateway.jsonl'), 'utf8')
    expect(text).not.toContain(REAL_KEY)
    expect(text).not.toContain(TOKEN)
    expect(text).not.toContain('wrong-token')
  })

  it('gives the status of the service for a failed request', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    const fake = await startFake()
    const { gateway } = await begin(world, fake.url)
    const target = await targetOf(world.project, 'player-ship')

    const response = await post(gateway, 'create-image-pixen', {
      target: target.component,
      body: { description: '', image_size: SIZE_64 },
    })

    expect(response.status).toBe(422)
  })
})

describe('the gateway holds the limits of the image calls', () => {
  it('refuses with 402 before the start of the run', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    const fake = await startFake()
    const { gateway } = await begin(world, fake.url, { started: false })
    const target = await targetOf(world.project, 'player-ship')

    const response = await post(gateway, 'create-image-pixen', { target: target.component })

    expect(response.status).toBe(402)
    expect(await detailOf(response)).toBe('The run has not started.')
    expect(await fake.requests()).toEqual([])
    expect(await readGatewayRecord(world.run)).toEqual([
      expect.objectContaining({ status: 402, refused: 'The run has not started.' }),
    ])
  })

  it('sees a start that comes after the start of the gateway', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    const fake = await startFake()
    const { gateway } = await begin(world, fake.url, { started: false })
    const target = await targetOf(world.project, 'player-ship')
    expect((await post(gateway, 'create-image-pixen', { target: target.component })).status).toBe(402)

    await startRun(world.run, { clock: () => T0 })

    expect((await post(gateway, 'create-image-pixen', { target: target.component })).status).toBe(200)
  })

  it('refuses when the time from the start is more than the minutes', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ minutes: 30 })
    const fake = await startFake()
    const { gateway, time } = await begin(world, fake.url)
    const target = await targetOf(world.project, 'player-ship')

    time.now = T0 + 30 * MINUTE
    expect((await post(gateway, 'create-image-pixen', { target: target.component })).status).toBe(200)
    time.now = T0 + 30 * MINUTE + 1
    const late = await post(gateway, 'create-image-pixen', { target: target.component })

    expect(late.status).toBe(402)
    expect(await detailOf(late)).toBe('The time of the run ended.')
    expect(await fake.requests()).toHaveLength(1)
  })

  it('refuses a request whose price passes the limit of the run', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ runUsd: 0.085 })
    const fake = await startFake()
    const { gateway } = await begin(world, fake.url)
    const target = await targetOf(world.project, 'player-ship')

    expect((await post(gateway, 'create-image-pixen', { target: target.component })).status).toBe(200)
    const refused = await post(gateway, 'create-image-pixen', { target: target.component })

    expect(refused.status).toBe(402)
    expect(await detailOf(refused)).toBe(
      'The limit of the run is $0.085: $0.08 is spent, and this request can cost $0.00718.',
    )
    expect(await fake.requests()).toHaveLength(1)
  })

  it('refuses a request whose price passes the limit of its slot', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ slotUsd: 1.5 })
    await writeRecord(world, [
      { at: 'a', method: 'POST', path: '/v2/generate-image-v2', status: 200, slot: 'enemy-a', price: 1.45, cost: 1.45 },
    ])
    const fake = await startFake()
    const { gateway } = await begin(world, fake.url)
    const enemy = await targetOf(world.project, 'enemy-a')
    const other = await targetOf(world.project, 'enemy-b')

    const refused = await post(gateway, 'generate-image-v2', { target: enemy.component, body: generateBody })

    expect(refused.status).toBe(402)
    expect(await detailOf(refused)).toBe(
      'The limit of the slot enemy-a is $1.50: $1.45 is spent, and this request can cost $0.08.',
    )
    expect((await post(gateway, 'generate-image-v2', { target: other.component, body: generateBody })).status).toBe(200)
    expect(await fake.requests()).toHaveLength(1)
  })

  it('applies only the limit of the run to an asset that is not a slot', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ slotUsd: 0.001, runUsd: 0.15 })
    const stateFile = join(world.project, 'product', 'model', 'state.json')
    const state = JSON.parse(await readFile(stateFile, 'utf8')) as {
      assets: {
        id: string
        enabled: boolean
        components: { id: string; type: string; enabled: boolean; fields: object }[]
      }[]
    }
    state.assets.push({
      id: 'a_00000000-0000-4000-8000-000000000001',
      enabled: true,
      components: [
        {
          id: 'c_00000000-0000-4000-8000-000000000002',
          type: 'ct_00000000-0000-4000-8000-000000000003',
          enabled: true,
          fields: {},
        },
      ],
    })
    await writeFile(stateFile, JSON.stringify(state))
    const fake = await startFake()
    const { gateway } = await begin(world, fake.url)

    const response = await post(gateway, 'create-image-pixen', { target: 'c_00000000-0000-4000-8000-000000000002' })
    const second = await post(gateway, 'create-image-pixen', { target: 'c_00000000-0000-4000-8000-000000000002' })
    const third = await post(gateway, 'create-image-pixen', { target: 'c_00000000-0000-4000-8000-000000000002' })

    expect(response.status).toBe(200)
    expect(second.status).toBe(200)
    expect(third.status).toBe(402)
    expect(await detailOf(third)).toMatch(/^The limit of the run is \$0\.15: /)
    const [first] = await readGatewayRecord(world.run)
    expect(first).toMatchObject({ asset: 'a_00000000-0000-4000-8000-000000000001', status: 200 })
    expect(first).not.toHaveProperty('slot')
  })

  it('refuses a request that names no target', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    const fake = await startFake()
    const { gateway } = await begin(world, fake.url)

    const refused = await post(gateway, 'create-image-pixen')

    expect(refused.status).toBe(402)
    expect(await detailOf(refused)).toBe('The request names no target.')
    expect(await fake.requests()).toEqual([])
  })

  it('lets a read of a job pass with no limit', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ runUsd: 0.001, minutes: 1 })
    const fake = await startFake(['--job', '0'])
    const { gateway, time } = await begin(world, fake.url, { started: false })

    time.now = T0 + 500 * MINUTE
    const read = await fetch(`${gateway.url}/v2/background-jobs/job-1`, {
      headers: { authorization: `Bearer ${TOKEN}` },
      signal: AbortSignal.timeout(REQUEST_MS),
    })

    expect(read.status).toBe(404)
    expect(await fake.requests()).toEqual([
      expect.objectContaining({ method: 'GET', path: '/v2/background-jobs/job-1', auth: 'ok' }),
    ])
  })

  it('counts each request that arrives together at the price', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ slotUsd: 0.01 })
    const fake = await startFake()
    const { gateway } = await begin(world, fake.url)
    const target = await targetOf(world.project, 'player-ship')

    const responses = await Promise.all(
      Array.from({ length: 4 }, () => post(gateway, 'create-image-pixen', { target: target.component })),
    )

    expect(responses.map(({ status }) => status).sort()).toEqual([200, 402, 402, 402])
    expect(await fake.requests()).toHaveLength(1)
  })

  it('takes the highest price for a size with no price', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    const fake = await startFake()
    const { gateway } = await begin(world, fake.url)
    const target = await targetOf(world.project, 'player-ship')

    await post(gateway, 'create-image-pixen', {
      target: target.component,
      body: { description: 'x', image_size: { width: 256, height: 256 } },
    })
    await post(gateway, 'edit-images-v2', { target: target.component, body: { image_size: SIZE_64 } })
    await post(gateway, 'generate-image-v2', { target: target.component, body: generateBody })

    const lines = await readGatewayRecord(world.run)
    expect(lines.map(({ price }) => price)).toEqual([0.00793, 0.08, 0.08])
  })
})

describe('the records of the gateway', () => {
  it(
    'appends a line for each request with the asset, the slot, the price, and the cost',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld()
      const fake = await startFake()
      const { gateway } = await begin(world, fake.url)
      const ship = await targetOf(world.project, 'player-ship')

      await post(gateway, 'create-image-pixen', { target: ship.component })
      await post(gateway, 'create-image-pixen')
      await post(gateway, 'create-image-pixen', { token: 'wrong-token-000000' })

      const lines: readonly GatewayLine[] = await readGatewayRecord(world.run)
      expect(lines).toHaveLength(2)
      expect(lines[0]).toEqual({
        at: new Date(T0).toISOString(),
        method: 'POST',
        path: '/v2/create-image-pixen',
        status: 200,
        asset: ship.asset,
        slot: 'player-ship',
        price: 0.00718,
        cost: 0.08,
      })
      expect(lines[1]).toMatchObject({ status: 402, refused: 'The request names no target.' })
    },
  )

  it('keeps the price as the cost of an answer with no usage', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    const stub = await startStub(() => ({ status: 200, body: { image: { base64: 'AAAA' } } }))
    const { gateway } = await begin(world, stub.url)
    const ship = await targetOf(world.project, 'player-ship')

    expect((await post(gateway, 'create-image-pixen', { target: ship.component })).status).toBe(200)

    expect(await readGatewayRecord(world.run)).toEqual([expect.objectContaining({ price: 0.00718, cost: 0.00718 })])
  })

  it(
    'gives the cost of a job with its answer and keeps the price until then',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld()
      const fake = await startFake(['--job', '0'])
      const { gateway } = await begin(world, fake.url)
      const ship = await targetOf(world.project, 'player-ship')

      const started = await post(gateway, 'create-image-pixen', { target: ship.component })
      expect(started.status).toBe(202)
      const { background_job_id: job } = (await started.json()) as { background_job_id: string }
      const read = await fetch(`${gateway.url}/v2/background-jobs/${job}`, {
        headers: { authorization: `Bearer ${TOKEN}` },
        signal: AbortSignal.timeout(REQUEST_MS),
      })
      expect(read.status).toBe(200)

      const lines = await readGatewayRecord(world.run)
      expect(lines).toHaveLength(2)
      expect(lines[0]).toMatchObject({
        method: 'POST',
        status: 202,
        price: 0.00718,
        cost: 0.00718,
        slot: 'player-ship',
      })
      expect(lines[1]).toMatchObject({ method: 'GET', status: 200, slot: 'player-ship' })
      const total = (lines[0]?.cost ?? 0) + (lines[1]?.cost ?? 0)
      expect(total).toBeCloseTo(0.08, 9)
    },
  )

  it(
    'answers 504 and keeps the price as the cost when the service does not answer',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld()
      const fake = await startFake(['--hold'])
      const { gateway } = await begin(world, fake.url, { timeoutMs: 400 })
      const ship = await targetOf(world.project, 'player-ship')

      const response = await post(gateway, 'create-image-pixen', { target: ship.component })

      expect(response.status).toBe(504)
      expect(await readGatewayRecord(world.run)).toEqual([
        expect.objectContaining({ status: 504, price: 0.00718, cost: 0.00718 }),
      ])
    },
  )

  it('answers 502 and counts no cost when the service is not reachable', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    const stub = await startStub(() => ({ status: 200, body: {} }))
    const server = servers[0]
    await new Promise<void>((resolve) => {
      server.closeAllConnections()
      server.close(() => {
        resolve()
      })
    })
    const { gateway } = await begin(world, stub.url)
    const ship = await targetOf(world.project, 'player-ship')

    const response = await post(gateway, 'create-image-pixen', { target: ship.component })

    expect(response.status).toBe(502)
    const [line] = await readGatewayRecord(world.run)
    expect(line).toMatchObject({ status: 502, price: 0.00718, cost: 0 })
  })

  it(
    'ends with the file and the line when a line of the record is not correct',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld()
      const file = join(world.privateFolder, 'gateway.jsonl')
      await writeFile(file, `${JSON.stringify({ at: 'a', method: 'POST', path: '/v2/x', status: 200 })}\n{broken\n`)

      await expect(startGateway({ run: world.run, port: 0, key: REAL_KEY })).rejects.toThrow(
        `${file}:2 is not correct.`,
      )
      await expect(readGatewayRecord(world.run)).rejects.toThrow(`${file}:2 is not correct.`)
    },
  )

  it('has no record before the first request', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()

    expect(await readGatewayRecord(world.run)).toEqual([])
  })
})

describe('the gateway holds the limit of a slot group', () => {
  const GROUP_LIMITS = { slotUsd: 3, groupUsd: 3, groups: { 'enemy-a': ['enemy-a', 'enemy-a-2'] } }
  const GROUP_REFUSAL = 'The limit of the group enemy-a is $3.00: $2.95 is spent, and this request can cost $0.08.'
  const spentLines = [
    { at: 'a', method: 'POST', path: '/v2/generate-image-v2', status: 200, slot: 'enemy-a', price: 1.4, cost: 1.4 },
    { at: 'b', method: 'POST', path: '/v2/generate-image-v2', status: 200, slot: 'enemy-a-2', price: 1.55, cost: 1.55 },
  ]

  it('refuses a request whose price passes the limit of the group', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld(GROUP_LIMITS)
    await writeRecord(world, spentLines)
    const fake = await startFake()
    const { gateway } = await begin(world, fake.url)
    const second = await targetOf(world.project, 'enemy-a-2')

    const refused = await post(gateway, 'generate-image-v2', { target: second.component, body: generateBody })

    expect(refused.status).toBe(402)
    expect(await detailOf(refused)).toBe(GROUP_REFUSAL)
    expect(await fake.requests()).toEqual([])
    expect((await readGatewayRecord(world.run)).at(-1)).toMatchObject({
      status: 402,
      slot: 'enemy-a-2',
      price: 0.08,
      refused: GROUP_REFUSAL,
    })
  })

  it(
    'applies only the limits of the slot and of the run to a slot with no group',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld(GROUP_LIMITS)
      await writeRecord(world, [
        {
          at: 'a',
          method: 'POST',
          path: '/v2/create-image-pixen',
          status: 200,
          slot: 'player-ship',
          price: 2.95,
          cost: 2.95,
        },
      ])
      const fake = await startFake()
      const { gateway } = await begin(world, fake.url)
      const ship = await targetOf(world.project, 'player-ship')

      const passed = await post(gateway, 'create-image-pixen', { target: ship.component })
      const refused = await post(gateway, 'create-image-pixen', { target: ship.component })

      expect(passed.status).toBe(200)
      expect(refused.status).toBe(402)
      expect(await detailOf(refused)).toMatch(/^The limit of the slot player-ship is \$3\.00: /)
      expect(await fake.requests()).toHaveLength(1)
    },
  )

  it('checks no group for a run with no groups', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ slotUsd: 5 })
    await writeRecord(world, spentLines)
    const fake = await startFake()
    const { gateway } = await begin(world, fake.url)
    const second = await targetOf(world.project, 'enemy-a-2')

    const response = await post(gateway, 'generate-image-v2', { target: second.component, body: generateBody })

    expect(response.status).toBe(200)
  })

  it('gives the slot limit before the group limit', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ ...GROUP_LIMITS, slotUsd: 1.5 })
    await writeRecord(world, spentLines)
    const fake = await startFake()
    const { gateway } = await begin(world, fake.url)
    const second = await targetOf(world.project, 'enemy-a-2')

    const refused = await post(gateway, 'generate-image-v2', { target: second.component, body: generateBody })

    expect(await detailOf(refused)).toMatch(/^The limit of the slot enemy-a-2 is \$1\.50: /)
  })

  it('gives the group limit before the run limit', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ ...GROUP_LIMITS, runUsd: 3 })
    await writeRecord(world, spentLines)
    const fake = await startFake()
    const { gateway } = await begin(world, fake.url)
    const second = await targetOf(world.project, 'enemy-a-2')

    const refused = await post(gateway, 'generate-image-v2', { target: second.component, body: generateBody })

    expect(await detailOf(refused)).toBe(GROUP_REFUSAL)
  })

  it(
    'counts the reserved price of one slot for the next request of another slot of the group',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld({ ...GROUP_LIMITS, groupUsd: 0.15, slotUsd: 3 })
      const fake = await startFake()
      const { gateway } = await begin(world, fake.url)
      const first = await targetOf(world.project, 'enemy-a')
      const second = await targetOf(world.project, 'enemy-a-2')

      expect((await post(gateway, 'generate-image-v2', { target: first.component, body: generateBody })).status).toBe(
        200,
      )
      const refused = await post(gateway, 'generate-image-v2', { target: second.component, body: generateBody })

      expect(refused.status).toBe(402)
      expect(await detailOf(refused)).toBe(
        'The limit of the group enemy-a is $0.15: $0.08 is spent, and this request can cost $0.08.',
      )
      expect(await fake.requests()).toHaveLength(1)
    },
  )

  it('reads the cost of each slot of a group again after a restart', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld(GROUP_LIMITS)
    await writeRecord(world, spentLines)
    const fake = await startFake()
    const first = await begin(world, fake.url)
    await first.gateway.close()
    const { gateway } = await begin(world, fake.url, { started: false })
    const target = await targetOf(world.project, 'enemy-a')

    const refused = await post(gateway, 'generate-image-v2', { target: target.component, body: generateBody })

    expect(refused.status).toBe(402)
    expect(await detailOf(refused)).toBe(GROUP_REFUSAL)
    expect(await fake.requests()).toEqual([])
  })

  it(
    'refuses with the same group limit in each of two gateway processes in turn',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld(GROUP_LIMITS)
      await writeRecord(world, spentLines)
      await startRun(world.run)
      const fake = await startFake()
      const store = join(world.base, 'store', 'secrets.json')
      await createSecretStore({ file: store }).set('pixellab', REAL_KEY)
      const target = await targetOf(world.project, 'enemy-a')
      const args = ['gateway', world.run, '--port', '0', '--image-service', fake.url]
      const env = { WISHEM_SECRETS_FILE: store }

      for (const round of [1, 2]) {
        const process_ = spawnBin(trialBin, args, env)
        const url = await listeningUrl(process_, 'gateway')
        const refused = await within(
          fetch(`${url}/v2/generate-image-v2`, {
            method: 'POST',
            headers: {
              authorization: `Bearer ${TOKEN}`,
              'content-type': 'application/json',
              'x-wishem-target': target.component,
            },
            body: JSON.stringify(generateBody),
          }),
          REQUEST_MS,
          `the request of round ${String(round)}`,
        )
        expect(refused.status).toBe(402)
        expect(await detailOf(refused)).toBe(GROUP_REFUSAL)
        process_.child.kill('SIGTERM')
        await within(process_.exit, EXIT_MS, `the end of the gateway of round ${String(round)}`)
      }
      expect(await fake.requests()).toEqual([])
    },
  )
})

describe('the restart and the lock of the gateway', () => {
  it('takes the cost and the start time again after a stop and a start', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ minutes: 180, runUsd: 0.3 })
    await writeRecord(world, [
      { at: 'a', method: 'POST', path: '/v2/generate-image-v2', status: 200, price: 0.24, cost: 0.24 },
    ])
    const fake = await startFake()
    const time = { now: T0 + 90 * MINUTE }
    await startRun(world.run, { clock: () => T0 })
    const ship = await targetOf(world.project, 'player-ship')

    const first = await begin(world, fake.url, { time, started: false })
    await first.gateway.close()
    const { gateway } = await begin(world, fake.url, { time, started: false })

    time.now = T0 + 91 * MINUTE
    expect((await post(gateway, 'create-image-pixen', { target: ship.component })).status).toBe(200)
    const spent = await post(gateway, 'create-image-pixen', { target: ship.component })
    expect(spent.status).toBe(402)
    expect(await detailOf(spent)).toBe(
      'The limit of the run is $0.30: $0.32 is spent, and this request can cost $0.00718.',
    )
    time.now = T0 + 181 * MINUTE
    const late = await post(gateway, 'create-image-pixen', { target: ship.component })
    expect(late.status).toBe(402)
    expect(await detailOf(late)).toBe('The time of the run ended.')
  })

  it(
    'refuses a second gateway for the run, and frees the lock at the close',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld()
      const fake = await startFake()
      const { gateway } = await begin(world, fake.url)
      const lock = join(world.privateFolder, 'gateway.lock')

      expect((await readFile(lock, 'utf8')).trim()).toBe(String(process.pid))
      await expect(startGateway({ run: world.run, port: 0, key: REAL_KEY })).rejects.toThrow(
        `the run has a gateway (process ${String(process.pid)}).`,
      )
      expect((await readFile(lock, 'utf8')).trim()).toBe(String(process.pid))

      await gateway.close()
      await expect(stat(lock)).rejects.toThrow()
      const again = await startGateway({ run: world.run, port: 0, key: REAL_KEY })
      await again.close()
    },
  )

  it('removes the lock of a process that is gone', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    const dead = spawn(process.execPath, ['-e', ''], { stdio: 'ignore' })
    const pid = dead.pid
    await within(new Promise((resolve) => dead.on('exit', resolve)), WAIT_MS, 'the end of the short process')
    await writeFile(join(world.privateFolder, 'gateway.lock'), `${String(pid)}\n`)

    const gateway = await startGateway({ run: world.run, port: 0, key: REAL_KEY })
    closers.push(() => gateway.close())

    expect((await readFile(join(world.privateFolder, 'gateway.lock'), 'utf8')).trim()).toBe(String(process.pid))
  })

  it('frees the lock when the start fails after it', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    await writeFile(join(world.privateFolder, 'gateway.jsonl'), '{broken\n')

    await expect(startGateway({ run: world.run, port: 0, key: REAL_KEY })).rejects.toThrow('is not correct.')

    await expect(stat(join(world.privateFolder, 'gateway.lock'))).rejects.toThrow()
  })

  it('refuses a folder that is not a run', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()

    await expect(startGateway({ run: join(world.base, 'none'), port: 0, key: REAL_KEY })).rejects.toThrow(
      'is not a run folder',
    )
  })
})

describe('the bin gateway', () => {
  const storeOf = async (world: World, key: string | undefined): Promise<string> => {
    const file = join(world.base, 'store', 'secrets.json')
    const store = createSecretStore({ file })
    if (key !== undefined) {
      await store.set('pixellab', key)
    }
    return file
  }

  it(
    'listens, forwards with the key of the store, and stops with 0 on SIGTERM',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld()
      const fake = await startFake()
      await startRun(world.run)
      const ship = await targetOf(world.project, 'player-ship')
      const store = await storeOf(world, REAL_KEY)
      const bin = spawnBin(trialBin, ['gateway', world.run, '--port', '0', '--image-service', fake.url], {
        WISHEM_SECRETS_FILE: store,
      })

      const url = await listeningUrl(bin, 'gateway')
      const response = await post({ url, close: () => Promise.resolve() }, 'create-image-pixen', {
        target: ship.component,
      })
      bin.child.kill('SIGTERM')

      expect(response.status).toBe(200)
      expect(await within(bin.exit, EXIT_MS, 'the exit of the gateway')).toBe(0)
      expect(bin.stdout()).toBe(`gateway: listening at ${url}\n`)
      expect(bin.stdout() + bin.stderr()).not.toContain(REAL_KEY)
      expect(bin.stdout() + bin.stderr()).not.toContain(TOKEN)
      await expect(stat(join(world.privateFolder, 'gateway.lock'))).rejects.toThrow()
    },
  )

  it('stops with 0 on SIGINT', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    const fake = await startFake()
    const store = await storeOf(world, REAL_KEY)
    const bin = spawnBin(trialBin, ['gateway', world.run, '--port', '0', '--image-service', fake.url], {
      WISHEM_SECRETS_FILE: store,
    })
    await listeningUrl(bin, 'gateway')

    bin.child.kill('SIGINT')

    expect(await within(bin.exit, EXIT_MS, 'the exit of the gateway')).toBe(0)
  })

  it('ends with 1 when the store has no secret pixellab', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    const store = await storeOf(world, undefined)
    const bin = spawnBin(trialBin, ['gateway', world.run, '--port', '0'], { WISHEM_SECRETS_FILE: store })

    expect(await within(bin.exit, EXIT_MS, 'the exit of the gateway')).toBe(1)

    expect(bin.stderr()).toBe(`gateway: the secret "pixellab" is not in the secret store ${store}.\n`)
    expect(bin.stdout()).toBe('')
    await expect(stat(join(world.privateFolder, 'gateway.lock'))).rejects.toThrow()
  })

  it('ends with 1 for a second gateway of the run', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    const fake = await startFake()
    const store = await storeOf(world, REAL_KEY)
    const args = ['gateway', world.run, '--port', '0', '--image-service', fake.url]
    const first = spawnBin(trialBin, args, { WISHEM_SECRETS_FILE: store })
    await listeningUrl(first, 'gateway')

    const second = spawnBin(trialBin, args, { WISHEM_SECRETS_FILE: store })

    expect(await within(second.exit, EXIT_MS, 'the exit of the second gateway')).toBe(1)
    expect(second.stderr()).toBe(`gateway: the run has a gateway (process ${String(first.child.pid)}).\n`)
  })

  it('ends with 2 and the usage for a wrong command line', { timeout: TEST_TIMEOUT_MS }, async () => {
    const bin = spawnBin(trialBin, ['gateway'], {})

    expect(await within(bin.exit, EXIT_MS, 'the exit of the usage')).toBe(2)
    expect(bin.stderr()).toContain('wishem-image-trial gateway <run>')
  })
})

describe('a stage Generate with the gateway as its service (test guide, step 3)', () => {
  const STAGE = 'c_11111111-1111-4111-8111-111111111111'
  const PIPE = 'c_22222222-2222-4222-8222-222222222222'
  const SVC = 'c_33333333-3333-4333-8333-333333333333'

  it(
    'makes one picture, and the second request gives the limit of the slot',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld({ runUsd: 0.02, slotUsd: 0.01 })
      const fake = await startFake()
      const { gateway } = await begin(world, fake.url)
      const ship = await targetOf(world.project, 'player-ship')
      const scripts = await loadScripts(stagesFolder)
      const script = scripts.find(({ name }) => name === 'Generate')
      if (script === undefined) {
        throw new Error('no script Generate')
      }
      const generateField = (name: string) =>
        builtInDefinitions.find(({ id }) => id === GENERATE_TYPE)?.fields.find(({ label }) => label === name)
          ?.id as string
      const model: Model = {
        assets: [],
        definitions: [...builtInDefinitions],
        entities: [
          {
            id: 'e_11111111-1111-4111-8111-111111111111',
            enabled: true,
            components: [
              { id: SVC, type: SERVICES_TYPE, enabled: true, fields: { [SERVICES_FIELDS.image]: `${gateway.url}/v2` } },
              {
                id: PIPE,
                type: PIPELINE_TYPE,
                enabled: true,
                fields: { [PIPELINE_FIELDS.stages]: [STAGE], [PIPELINE_FIELDS.target]: ship.component },
              },
              {
                id: STAGE,
                type: GENERATE_TYPE,
                enabled: true,
                fields: { [generateField('prompt')]: 'a red ship', [generateField('count')]: 2 },
              },
            ],
          },
        ],
      }
      const held = new Map<string, Uint8Array>()

      const outcome = await runTask(
        script,
        {
          component: STAGE,
          mark: {
            entity: 'e_11111111-1111-4111-8111-111111111111',
            script: 'Generate',
            event: { type: 'run', values: {} },
            props: { name: 'Generate', prompt: 'a red ship', count: 2 },
            version: 1,
            digest: 'd1',
            timeLimit: 900,
            seq: 1,
            path: [STAGE],
            pending: [],
            cycle: null,
            status: 'working',
            error: null,
            progress: null,
            made: null,
            outOfDate: false,
          },
          state: { store: model, product: { assets: [], definitions: [], entities: [] } },
        },
        {
          bytes: {
            put: (data: Uint8Array) => {
              const hash = `sha256-${String(held.size).padStart(64, '0')}`
              held.set(hash, data)
              return Promise.resolve(hash)
            },
            get: (hash: string) => Promise.resolve(held.get(hash)),
          },
          fetch,
          signal: new AbortController().signal,
          progress: () => undefined,
          secrets: { pixellab: TOKEN },
        },
        { propMapOf: (type) => scripts.find(({ componentType }) => componentType === type)?.props },
      )

      expect(outcome).not.toHaveProperty('error')
      const result = (outcome as { result: { output: unknown[]; problem: string } }).result
      expect(result.output).toHaveLength(1)
      expect(result.problem).toContain(
        'The limit of the slot player-ship is $0.01: $0.08 is spent, and this request can cost $0.00718.',
      )
      expect(await fake.requests()).toHaveLength(1)
      const lines = await readGatewayRecord(world.run)
      expect(lines.map(({ status, slot }) => [status, slot])).toEqual([
        [200, 'player-ship'],
        [402, 'player-ship'],
      ])
    },
  )
})

it('reads the facts of the run for the limits', async () => {
  const world = await makeWorld({ runUsd: 3 })

  expect((await readRun(world.run)).limits.runUsd).toBe(3)
})
