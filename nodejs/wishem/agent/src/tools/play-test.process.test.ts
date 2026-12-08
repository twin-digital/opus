import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, realpathSync } from 'node:fs'
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { constructInputs, createConstructList } from '@thrashplay/wishem-construct-manager'
import {
  attachConstructManager,
  childProcessLauncher,
  inProcessLauncher,
} from '@thrashplay/wishem-construct-manager/node'
import type {
  ConstructManager,
  InProcessConstruct,
  LaunchedConstruct,
  ProductConstructLauncher,
} from '@thrashplay/wishem-construct-manager/node'
import { createByteIndex } from '@thrashplay/wishem-core'
import type { Model } from '@thrashplay/wishem-core'
import { startFakeImageService } from '@thrashplay/wishem-fake-image-service'
import type { FakeImageService } from '@thrashplay/wishem-fake-image-service'
import type { Hub, Input, RecordedInput } from '@thrashplay/wishem-hub'
import { loadScriptSet } from '@thrashplay/wishem-scripts/node'
import { afterEach, describe, expect, it } from 'vitest'
import { connect, COUNT_FIELD, COUNTER_COMPONENT, modelOf, startFixture, wishemPath, within } from '../test-support.js'
import type { Connection, Fixture } from '../test-support.js'
import { newWishId } from '../wish-id.js'
import type { PlayTestResult } from './types.js'

const TEST_MS = 120_000
/**
 * The limit of a start of a construct process.
 */
const START_MS = 15_000
/**
 * The limit of one call of `playTest`.
 */
const CALL_MS = 40_000
/**
 * The limit of each wait for an event.
 */
const WAIT_MS = 10_000
/**
 * The limit of one call of `checkScript`, and of one load of a script set.
 */
const CHECK_MS = 10_000
const HOOK_MS = 30_000
/**
 * The limit of each close in the hook.
 */
const CLOSE_MS = 5000

const HERO_BODY = 'c_bb2f95ae-c8c9-4a9d-89d2-5dd6cca0ce77'
const HERO_SWORD = 'c_e3d31698-b8ea-4c95-89fc-c4f5e320bfc6'
const HERO_BEACON = 'c_4e800f8a-5f48-4d1b-8597-08721d947d56'
const CREATURE_BODY = 'c_8f0f2a51-3b7e-4b6a-9a1d-6f0c2d7e5b18'
const X_FIELD = 'fld_cd8d12b4-40f4-4608-a4b0-bf554146819e'
const DEFEATED_FIELD = 'fld_ad0db88a-aba3-446c-b100-193f4cd7aaf0'
const MOOD_FIELD = 'fld_4d24387b-1a01-4f83-83c2-07e930327be8'
const RUNNER_COMPONENT = 'c_0ea59f3b-c758-4a76-b0e5-423f3c4d6195'
const RUNNER_X_FIELD = 'fld_94485246-271f-4586-9b0c-f6952f768e70'
const SERVICE_PLACEHOLDER = 'http://fake-image.invalid'
const KEY = 'fake-key-play-test'

/**
 * The fields of the part `time` of a construct that a test reads.
 */
interface TimePart {
  running: boolean
  ticks: number
  now: number
}

const advance = (ticks: number) => ({ advance: { ticks } })

const roots: string[] = []
const pids: number[] = []
const constructs: LaunchedConstruct[] = []
const services: FakeImageService[] = []
let manager: ConstructManager | undefined
let fixture: Fixture | undefined
let connection: Connection | undefined

const processesOf = (text: string): number[] => {
  try {
    return execFileSync('pgrep', ['-f', text], { encoding: 'utf8' }).split('\n').filter(Boolean).map(Number)
  } catch {
    return []
  }
}

const isAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

afterEach(async () => {
  try {
    if (connection !== undefined) {
      await within(connection.close(), CLOSE_MS).catch(() => undefined)
    }
    if (fixture !== undefined) {
      await within(fixture.stop(), CLOSE_MS)
    }
    if (manager !== undefined) {
      await within(manager.close(), CLOSE_MS)
    }
    await within(Promise.all(constructs.splice(0).map((construct) => construct.close())), CLOSE_MS)
    expect(pids.filter((pid) => pid !== process.pid && isAlive(pid))).toEqual([])
    expect(roots.flatMap(processesOf)).toEqual([])
  } finally {
    connection = undefined
    fixture = undefined
    manager = undefined
    for (const pid of [...pids.splice(0), ...roots.flatMap(processesOf)]) {
      if (pid !== process.pid && isAlive(pid)) {
        process.kill(pid, 'SIGKILL')
      }
    }
    await within(Promise.all(services.splice(0).map((service) => service.close())), CLOSE_MS)
    for (const root of roots.splice(0)) {
      await rm(root, { recursive: true, force: true })
    }
  }
}, HOOK_MS)

/**
 * Copies the model folder and the scripts folder of a product to a new temporary folder.
 */
const copyProduct = async (
  source: 'sample-product' | 'sample-product/fixtures/input-map' | 'agent/fixtures/play-test',
) => {
  const root = realpathSync(await mkdtemp(join(tmpdir(), 'wishem-play-test-process-')))
  roots.push(root)
  const modelFolder = join(root, 'model')
  const scripts = join(root, 'scripts')
  await cp(wishemPath(`${source}/model`), modelFolder, { recursive: true })
  await cp(wishemPath(`${source}/scripts`), scripts, { recursive: true })
  return { root, modelFolder, scripts, blobs: join(modelFolder, '.wishem', 'blobs'), model: await modelOf(modelFolder) }
}

type Product = Awaited<ReturnType<typeof copyProduct>>

const hashOf = (data: Uint8Array): string => createHash('sha256').update(data).digest('hex')

/**
 * Writes bytes to the hidden store of a product copy, and gives the content hash.
 */
const writeBytesTo =
  ({ blobs }: Product) =>
  async (data: Uint8Array): Promise<string> => {
    const hash = `sha256-${hashOf(data)}`
    await mkdir(blobs, { recursive: true })
    await writeFile(join(blobs, hash), data)
    return hash
  }

const processLauncher = (product: Product): ProductConstructLauncher =>
  childProcessLauncher({
    productScripts: product.scripts,
    writeBytes: writeBytesTo(product),
    startMs: START_MS,
  })

/**
 * Keeps the process ID and the construct of each launch.
 */
const tracked =
  (inner: ProductConstructLauncher): ProductConstructLauncher =>
  async (start, hooks) => {
    const construct = await inner(start, {
      ...hooks,
      onProcess: (pid) => {
        pids.push(pid)
      },
    })
    constructs.push(construct)
    return construct
  }

/**
 * Holds the first submit of an input of a type until `hold` ends.
 */
const holding =
  (inner: ProductConstructLauncher, type: string, hold: (construct: LaunchedConstruct) => Promise<void>) =>
  async (...args: Parameters<ProductConstructLauncher>): Promise<LaunchedConstruct> => {
    const construct = await inner(...args)
    let held = false
    return {
      ...construct,
      input: {
        ...construct.input,
        submit: async (input: Input) => {
          if (!held && input.type === type) {
            held = true
            await hold(construct)
          }
          return construct.input.submit(input)
        },
      },
    }
  }

/**
 * Resolves at the first applied input of a construct for which `check` is true. Rejects after the limit.
 */
const untilApplied = (construct: LaunchedConstruct, check: (input: RecordedInput) => boolean): Promise<void> => {
  let unsubscribe: () => void = () => undefined
  const applied = new Promise<void>((resolve) => {
    unsubscribe = construct.reader.subscribe((event) => {
      if (event.type === 'applied' && check(event.input)) {
        resolve()
      }
    })
  })
  return within(applied, WAIT_MS).finally(() => {
    unsubscribe()
  })
}

const open = async (product: Product, launch: ProductConstructLauncher, extra: { hubParts?: boolean } = {}) => {
  const starting = startFixture({
    product: product.model,
    folders: { product: { scripts: product.scripts } },
    subsystems: [
      createByteIndex({ id: 'product-bytes', entries: {} }),
      ...(extra.hubParts === true ? [createConstructList()] : []),
    ],
    playTest: { launch },
  })
  fixture = await within(starting, WAIT_MS)
  connection = await within(connect(fixture.server.openSession(newWishId())), WAIT_MS)
  return { hub: fixture.hub, client: connection.client }
}

type Client = Connection['client']

const callTool = async (
  client: Client,
  name: string,
  args: Record<string, unknown>,
  limitMs = CALL_MS,
): Promise<unknown> => {
  const result = await within(client.callTool({ name, arguments: args }), limitMs)
  const text = (result.content as { text: string }[])[0]?.text ?? ''
  if (result.isError === true) {
    throw new Error(text)
  }
  return JSON.parse(text) as unknown
}

/**
 * Calls `playTest`, and checks that the process of its construct ended before the result.
 */
const run = async (client: Client, steps: unknown[], read: string[]): Promise<PlayTestResult> => {
  const before = pids.length
  const result = (await callTool(client, 'playTest', { steps, read })) as PlayTestResult
  const started = pids.slice(before)
  expect(started).not.toEqual([])
  expect(started.filter(isAlive)).toEqual([])
  return result
}

const fieldOf = (result: PlayTestResult, index: number, field: string): unknown => {
  const step = result.steps.at(index)
  if (step?.kind !== 'advance') {
    throw new Error(`The step ${index} is not an advance.`)
  }
  return step.values[0]?.fields.find((item) => item.id === field)?.value
}

const countIn = (hub: Hub): unknown =>
  (hub.read().store as Model).entities[0]?.components.find((component) => component.id === COUNTER_COMPONENT)?.fields[
    COUNT_FIELD
  ]

/**
 * The sha256 of each file below a folder, by its path.
 */
const hashesOf = async (folder: string): Promise<Record<string, string>> => {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true })
  const result: Record<string, string> = {}
  for (const entry of entries.filter((item) => item.isFile())) {
    const file = join(entry.parentPath, entry.name)
    result[file.slice(folder.length + 1)] = hashOf(await readFile(file))
  }
  return result
}

describe('the play-test fixture', { timeout: TEST_MS }, () => {
  it('has scripts that pass checkScript and load', async () => {
    const product = await copyProduct('agent/fixtures/play-test')
    const { client } = await open(product, tracked(processLauncher(product)))
    for (const name of ['Beacon', 'Body', 'Sword']) {
      const code = await readFile(join(product.scripts, `${name}.ts`), 'utf8')
      const result = await callTool(client, 'checkScript', { target: 'product', name, code }, CHECK_MS)
      expect(result).toMatchObject({ passes: true, problems: [], warnings: [] })
    }

    // The test runner resolves the packages of a script only from a folder of this package.
    const { scripts } = await within(loadScriptSet(wishemPath('agent/fixtures/play-test/scripts')), CHECK_MS)
    expect(scripts.map((script) => [script.name, Object.keys(script.handlers)])).toEqual([
      ['Beacon', ['ping']],
      ['Body', ['time/advance']],
      ['Sword', ['swing', 'time/advance']],
    ])
  })
})

describe('playTest with product construct processes', { timeout: TEST_MS }, () => {
  it('adds 3 to the count of the sample product in 3 ticks', async () => {
    const product = await copyProduct('sample-product')
    const { client } = await open(product, tracked(processLauncher(product)))
    const result = await run(client, [advance(3)], [COUNTER_COMPONENT])

    expect(result.start[0]?.fields[0]?.value).toBe(0)
    expect(fieldOf(result, 0, COUNT_FIELD)).toBe(3)
  })

  it('gives the values of a send step to the handler', async () => {
    const product = await copyProduct('sample-product')
    const code = 'export default { add: ({ count }, { event }) => ({ count: count + event.values.by }) }\n'
    await writeFile(join(product.scripts, 'Count.ts'), code)
    const { client } = await open(product, tracked(processLauncher(product)))
    const add = { send: { component: COUNTER_COMPONENT, name: 'add', values: { by: 5 } } }
    const result = await run(client, [add, advance(1)], [COUNTER_COMPONENT])

    expect(result.stopped).toBeUndefined()
    expect(result.faults).toEqual([])
    expect(fieldOf(result, -1, COUNT_FIELD)).toBe(5)
  })

  it('moves the runner of the input map fixture with the values of a key', async () => {
    const product = await copyProduct('sample-product/fixtures/input-map')
    const { client } = await open(product, tracked(processLauncher(product)))
    const send = (moveX: number) => ({
      send: { component: RUNNER_COMPONENT, name: 'player-input', values: { moveX, moveY: 0, sword: false } },
    })
    const result = await run(client, [send(1), advance(18), send(0), advance(1)], [RUNNER_COMPONENT])

    expect(result.stopped).toBeUndefined()
    expect(result.faults).toEqual([])
    expect(fieldOf(result, 1, RUNNER_X_FIELD)).toBe(63)
    expect(fieldOf(result, -1, RUNNER_X_FIELD)).toBe(63)
  })

  it.each([
    ['from x 4', [{ set: { component: HERO_BODY, field: X_FIELD, value: 4 } }], true],
    ['from x 0', [], false],
  ])('swings the sword %s', async (_name, setup, defeated) => {
    const product = await copyProduct('agent/fixtures/play-test')
    const { client } = await open(product, tracked(processLauncher(product)))
    const steps = [...setup, { send: { component: HERO_SWORD, name: 'swing' } }, advance(1)]
    const result = await run(client, steps, [CREATURE_BODY])

    expect(result.stopped).toBeUndefined()
    expect(result.faults).toEqual([])
    expect(result.start[0]?.fields.find((item) => item.id === DEFEATED_FIELD)?.value).toBe(false)
    expect(fieldOf(result, -1, DEFEATED_FIELD)).toBe(defeated)
  })

  it('gives the same result for the same steps, also with random()', async () => {
    const product = await copyProduct('agent/fixtures/play-test')
    const { client } = await open(product, tracked(processLauncher(product)))
    const steps = Array.from({ length: 5 }, () => advance(1))
    const { construct: first, ...one } = await run(client, steps, [CREATURE_BODY])
    const { construct: second, ...two } = await run(client, steps, [CREATURE_BODY])

    expect([first, second]).toEqual(['play-test-1', 'play-test-2'])
    expect(two).toEqual(one)
    expect(one.faults).toEqual([])
    const moods = steps.map((_step, index) => fieldOf({ construct: first, ...one }, index, MOOD_FIELD))
    expect(new Set(moods).size).toBeGreaterThan(1)
  })

  it('changes no file, no input of the workbench, and nothing of play', async () => {
    const product = await copyProduct('sample-product')
    const writeBytes = writeBytesTo(product)
    await writeBytes(new Uint8Array([7, 7, 7]))
    const { hub, client } = await open(product, tracked(processLauncher(product)), { hubParts: true })
    const inner = inProcessLauncher({ productScripts: product.scripts })
    let play: InProcessConstruct | undefined
    manager = attachConstructManager({
      hub,
      log: () => undefined,
      launch: async (start, hooks) => {
        play = (await inner(start, hooks)) as InProcessConstruct
        return play
      },
    })
    const reported = new Promise<void>((resolve) => {
      hub.attach({ id: 'watcher', kind: 'output' }).subscribe((event) => {
        if (event.type === 'applied' && event.input.type === 'constructs/report') {
          resolve()
        }
      })
    })
    const tester = hub.attach({ id: 'tester', kind: 'input' })
    await within(tester.submit(constructInputs.start('play', { running: false })), WAIT_MS)
    await within(reported, WAIT_MS)
    const playHub = play!.hub
    const set = { component: COUNTER_COMPONENT, field: COUNT_FIELD, value: 7 }
    const player = playHub.attach({ id: 'tester', kind: 'input' })
    await within(player.submit({ type: 'store/set-field', payload: set }), WAIT_MS)
    expect(countIn(playHub)).toBe(7)
    const files = await hashesOf(product.root)
    const playRecord = playHub.record()
    const record = hub.record()

    const result = await run(client, [advance(10)], [COUNTER_COMPONENT])

    expect(fieldOf(result, 0, COUNT_FIELD)).toBe(10)
    expect(Object.keys(files).filter((file) => file.includes('.wishem/blobs/'))).toHaveLength(1)
    expect(await hashesOf(product.root)).toEqual(files)
    expect(playHub.record()).toEqual(playRecord)
    expect(countIn(playHub)).toBe(7)
    expect((playHub.read().time as TimePart).ticks).toBe(0)
    expect(hub.record()).toEqual(record)
  })

  it('runs no task', async () => {
    const withService = async () => {
      const product = await copyProduct('agent/fixtures/play-test')
      const service = await within(startFakeImageService({ key: KEY }), WAIT_MS)
      services.push(service)
      const file = join(product.scripts, 'Beacon.ts')
      const code = await readFile(file, 'utf8')
      expect(code).toContain(SERVICE_PLACEHOLDER)
      await writeFile(file, code.replace(SERVICE_PLACEHOLDER, service.url))
      return { product, service }
    }
    const { product, service } = await withService()
    const control = await withService()
    const applied: string[] = []
    let processes: number[] = []
    // The control runs the same task while the run of the play-test is held.
    const runControl = async () => {
      const construct = await tracked(processLauncher(control.product))({
        id: 'play',
        model: control.product.model,
        running: false,
        bytes: {},
      })
      const done = untilApplied(construct, (input) => input.type === 'tasks/result')
      const ping = { type: 'update/send', payload: { component: HERO_BEACON, name: 'ping' } }
      await within(construct.input.submit(ping), WAIT_MS)
      await done
      processes = processesOf(product.root)
      await within(construct.close(), WAIT_MS)
    }
    const inner = tracked(processLauncher(product))
    const launch = holding(
      async (...args) => {
        const construct = await inner(...args)
        construct.reader.subscribe((event) => {
          if (event.type === 'applied') {
            applied.push(event.input.type)
          }
        })
        return construct
      },
      'time/advance',
      runControl,
    )
    const { client } = await open(product, launch)

    const result = await run(client, [{ send: { component: HERO_BEACON, name: 'ping' } }, advance(2)], [HERO_BEACON])

    expect(result.tasks).toEqual([{ step: 1, component: HERO_BEACON, script: 'Beacon', event: 'ping' }])
    expect(control.service.requests()).toHaveLength(1)
    expect(await readdir(control.product.blobs)).toHaveLength(1)
    expect(processes).toEqual([pids[0]])
    expect(service.requests()).toEqual([])
    expect(existsSync(product.blobs)).toBe(false)
    expect(applied).toEqual(['update/send', 'time/advance', 'time/advance'])
  })

  it('gets no tick from a clock in a run of more than 1 second', async () => {
    const product = await copyProduct('sample-product')
    let time: TimePart | undefined
    // The clock of the control passes 1 second while the first tick of the play-test is held.
    const runControl = async (held: LaunchedConstruct) => {
      // A clock ticks only while `running` is true.
      const start = { type: 'time/set-running', payload: { running: true } }
      await within(held.input.submit(start), WAIT_MS)
      const control = await tracked(processLauncher(product))({
        id: 'play',
        model: product.model,
        running: false,
        bytes: {},
      })
      const passed = untilApplied(control, () => (control.reader.read().time as TimePart).now >= 1000)
      await within(control.input.submit(start), WAIT_MS)
      await passed
      await within(control.close(), WAIT_MS)
    }
    const inner = tracked(processLauncher(product))
    const launch = holding(
      async (...args) => {
        const construct = await inner(...args)
        construct.reader.subscribe(() => {
          time = construct.reader.read().time as TimePart
        })
        return construct
      },
      'time/advance',
      runControl,
    )
    const { client } = await open(product, launch)

    const result = await run(client, [advance(3)], [COUNTER_COMPONENT])

    expect(result.steps[0]).toMatchObject({ time: { ticks: 3, now: 150 } })
    expect(time).toMatchObject({ running: true, ticks: 3, now: 150 })
    expect(fieldOf(result, 0, COUNT_FIELD)).toBe(3)
  })
})
