import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CONSTRUCT_MANAGER_ID, constructInputs, createConstructList } from '@thrashplay/wishem-construct-manager'
import type { ReportPayload } from '@thrashplay/wishem-construct-manager'
import { inProcessLauncher } from '@thrashplay/wishem-construct-manager/node'
import type { InProcessConstruct } from '@thrashplay/wishem-construct-manager/node'
import type { Model } from '@thrashplay/wishem-core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  connect,
  COUNT_FIELD,
  COUNTER_COMPONENT,
  sampleProductModel,
  startFixture,
  waitFor,
  wishemPath,
  within,
} from '../test-support.js'
import type { Connection, Fixture } from '../test-support.js'
import { newWishId } from '../wish-id.js'
import type { GameReader, PlayTestLauncher, ReadGameResult } from './types.js'

const TEST_MS = 30_000
/**
 * The limit of each wait of a test.
 */
const WAIT_MS = 5000

const COLOR_COMPONENT = 'c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94'
const COUNTER_TYPE = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
const ENTITY = 'e_99969ed3-f499-4dbb-bf6d-958db4542884'
const UNKNOWN = 'c_00000000-0000-4000-8000-000000000000'
const MISSING_FIELD = 'fld_00000000-0000-4000-8000-000000000001'

const CANNOT = 'This workbench cannot read the game.'
const NOT_RUNNING = 'The game does not run. Ask the designer to press Run, and then call readGame again.'

const COUNT_THROWS_AT_6 = `export default {
  'time/advance': ({ count }) => {
    if (count === 6) throw new Error('count is 6')
    return { count: Number(count) + 1 }
  },
}
`

let scripts: string
let model: Model
let fixture: Fixture | undefined
let connections: Connection[]
let constructs: InProcessConstruct[]

/**
 * The sample product with the authored `count` 5.
 */
const authored = async (): Promise<Model> => {
  const sample = await sampleProductModel()
  return {
    ...sample,
    entities: sample.entities.map((entity) => ({
      ...entity,
      components: entity.components.map((component) =>
        component.id === COUNTER_COMPONENT ? { ...component, fields: { [COUNT_FIELD]: 5 } } : component,
      ),
    })),
  }
}

beforeEach(async () => {
  scripts = await mkdtemp(join(tmpdir(), 'wishem-read-game-'))
  await cp(wishemPath('sample-product/scripts'), scripts, { recursive: true })
  model = await authored()
  connections = []
  constructs = []
})

afterEach(async () => {
  for (const connection of connections) {
    await connection.close().catch(() => undefined)
  }
  await fixture?.stop()
  fixture = undefined
  for (const construct of constructs) {
    await construct.close()
  }
  await rm(scripts, { recursive: true, force: true })
})

const launch = async (options: { running?: boolean; stepMs?: number } = {}): Promise<InProcessConstruct> => {
  const { running = false, stepMs } = options
  const launcher = inProcessLauncher({ productScripts: scripts, ...(stepMs === undefined ? {} : { stepMs }) })
  const construct = (await within(launcher({ id: 'play', model, running }), WAIT_MS)) as InProcessConstruct
  constructs.push(construct)
  return construct
}

const advance = async (construct: InProcessConstruct, ticks: number) => {
  for (let tick = 0; tick < ticks; tick += 1) {
    await within(construct.input.submit({ type: 'time/advance', payload: { ms: 50 } }), WAIT_MS)
  }
}

const readerOf = (construct: InProcessConstruct): GameReader => ({ read: () => construct.reader.read() })

const open = async (extra: Parameters<typeof startFixture>[0]) => {
  fixture = await startFixture({ product: model, subsystems: [createConstructList()], ...extra })
  const connection = await connect(fixture.server.openSession(newWishId()))
  connections.push(connection)
  return { connection, hub: fixture.hub }
}

const call = async (connection: Connection, name: string, args: Record<string, unknown>) => {
  const result = await within(connection.client.callTool({ name, arguments: args }), WAIT_MS)
  const text = (result.content as { text: string }[])[0]?.text ?? ''
  return { isError: result.isError === true, text }
}

const readGame = async (connection: Connection, read: string[] = [COUNTER_COMPONENT]) => {
  const { isError, text } = await call(connection, 'readGame', { read })
  if (isError) {
    throw new Error(text)
  }
  return JSON.parse(text) as ReadGameResult
}

const countOf = (result: ReadGameResult) =>
  result.values.find((item) => item.id === COUNTER_COMPONENT)?.fields[0]?.value

/**
 * A promise with its resolve function.
 */
const deferred = () => {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

describe('readGame', { timeout: TEST_MS }, () => {
  it('gives the live count and time of play, and query gives the authored count', async () => {
    const construct = await launch()
    await advance(construct, 35)
    const { connection } = await open({ game: readerOf(construct) })

    expect(await readGame(connection)).toEqual({
      construct: 'play',
      time: { ticks: 35, now: 1750, running: false },
      values: [
        {
          id: COUNTER_COMPONENT,
          entity: ENTITY,
          type: COUNTER_TYPE,
          typeLabel: 'Counter',
          enabled: true,
          fields: [{ id: COUNT_FIELD, label: 'count', value: 40 }],
        },
      ],
      fault: null,
      waiting: [],
    })
    const query = await call(connection, 'query', { target: 'product' })
    expect(query.isError).toBe(false)
    expect(query.text).toContain(`"id":"${COUNT_FIELD}","label":"count","value":5`)
  })

  it('gives the values in the order of read', async () => {
    const construct = await launch()
    const { connection } = await open({ game: readerOf(construct) })
    const result = await readGame(connection, [COLOR_COMPONENT, COUNTER_COMPONENT])
    expect(result.values.map((item) => item.id)).toEqual([COLOR_COMPONENT, COUNTER_COMPONENT])
  })

  it('refuses 21 IDs, and reads nothing', async () => {
    const read = vi.fn(() => undefined)
    const { connection } = await open({ game: { read } })
    const result = await call(connection, 'readGame', { read: Array<string>(21).fill(COUNTER_COMPONENT) })
    expect(result.isError).toBe(true)
    expect(result.text).toContain('read')
    expect(result.text).toContain('20')
    expect(read).not.toHaveBeenCalled()
  })

  it('gives time, fault, and waiting for an empty list', async () => {
    const construct = await launch({ running: true })
    const { connection } = await open({ game: readerOf(construct) })
    const result = await readGame(connection, [])
    expect(result).toMatchObject({ construct: 'play', values: [], fault: null, waiting: [] })
    expect(result.time.running).toBe(true)
  })

  it('gives one state in each of 10 results while the clock runs', async () => {
    const construct = await launch({ running: true, stepMs: 10 })
    const { connection } = await open({ game: readerOf(construct) })
    const ticksOf = () => (construct.reader.read().time as { ticks: number }).ticks
    let last = 0
    for (let index = 0; index < 10; index += 1) {
      await waitFor(construct.reader, () => (ticksOf() > last ? true : undefined), WAIT_MS)
      const result = await readGame(connection)
      expect(result.time.running).toBe(true)
      expect(result.time.ticks).toBeGreaterThan(last)
      expect(countOf(result)).toBe(5 + result.time.ticks)
      last = result.time.ticks
    }
  })

  it('gives the held fault of a script that throws', async () => {
    await writeFile(join(scripts, 'Count.ts'), COUNT_THROWS_AT_6)
    const construct = await launch()
    await advance(construct, 2)
    const { connection } = await open({ game: readerOf(construct) })
    expect((await readGame(connection)).fault).toStrictEqual({
      script: 'Count',
      event: 'time/advance',
      entity: ENTITY,
      component: COUNTER_COMPONENT,
      message: 'count is 6',
    })
  })

  it('gives the scripts that wait for a missing field', async () => {
    const file = join(scripts, 'Count.script.json')
    const sidecar = JSON.parse(await readFile(file, 'utf8')) as { props: Record<string, string> }
    await writeFile(file, JSON.stringify({ ...sidecar, props: { ...sidecar.props, step: MISSING_FIELD } }))
    const construct = await launch()
    await advance(construct, 3)
    const { connection } = await open({ game: readerOf(construct) })

    const result = await readGame(connection)

    expect(result.waiting).toStrictEqual([
      { script: 'Count', componentType: COUNTER_TYPE, missing: [{ prop: 'step', field: MISSING_FIELD }] },
    ])
    expect(result.fault).toBeNull()
    expect(result.time.ticks).toBe(3)
    expect(countOf(result)).toBe(5)
  })

  it('sends no input, and two reads of a paused game are equal', async () => {
    const construct = await launch()
    await advance(construct, 35)
    const { connection, hub } = await open({ game: readerOf(construct) })
    const workbench = hub.record().length
    const play = construct.hub.record().length

    const first = await readGame(connection)
    const second = await readGame(connection)

    expect(second).toEqual(first)
    expect(second.time.running).toBe(false)
    expect(hub.record()).toHaveLength(workbench)
    expect(construct.hub.record()).toHaveLength(play)
    expect((construct.reader.read().time as { running: boolean }).running).toBe(false)
  })

  it.each<[string, Omit<ReportPayload, 'construct'> | undefined, string]>([
    ['no entry', undefined, NOT_RUNNING],
    ['the status stopped', { status: 'stopped' }, NOT_RUNNING],
    [
      'the status failed',
      { status: 'failed', message: 'The process of the construct ended with the exit code 3.' },
      'The game stopped with the error: The process of the construct ended with the exit code 3. Ask the designer to press Run, and then call readGame again.',
    ],
    ['the status failed with an empty message', { status: 'failed', message: '' }, NOT_RUNNING],
  ])('gives an error and starts no construct when play is not live: %s', async (_name, report, error) => {
    const launcher = vi.fn<PlayTestLauncher>()
    const { connection, hub } = await open({ game: { read: () => undefined }, playTest: { launch: launcher } })
    if (report !== undefined) {
      const manager = hub.attach({ id: CONSTRUCT_MANAGER_ID, kind: 'input' })
      await manager.submit(constructInputs.start('play'))
      await manager.submit(constructInputs.report({ construct: 'play', ...report }))
    }
    const list = hub.read().constructs
    const inputs = hub.record().length

    expect(await call(connection, 'readGame', { read: [] })).toEqual({ isError: true, text: error })
    expect(hub.read().constructs).toBe(list)
    expect(hub.record()).toHaveLength(inputs)
    expect(launcher).not.toHaveBeenCalled()
  })

  it('gives the "does not run" error for a pending entry', async () => {
    const { connection, hub } = await open({ game: { read: () => undefined } })
    await hub.attach({ id: 'page', kind: 'input' }).submit(constructInputs.start('play'))
    expect(await call(connection, 'readGame', { read: [] })).toEqual({ isError: true, text: NOT_RUNNING })
  })

  it('gives an error with no option game', async () => {
    const { connection } = await open({})
    expect(await call(connection, 'readGame', { read: [] })).toEqual({ isError: true, text: CANNOT })
  })

  it('names the first ID that the game does not have', async () => {
    const construct = await launch()
    const { connection } = await open({ game: readerOf(construct) })
    const second = 'c_00000000-0000-4000-8000-000000000002'
    expect(await call(connection, 'readGame', { read: [COUNTER_COMPONENT, UNKNOWN, second] })).toEqual({
      isError: true,
      text: `The game has no component of an entity with the ID ${UNKNOWN}.`,
    })
  })

  it('is not changed by a play-test that runs', async () => {
    const construct = await launch()
    await advance(construct, 35)
    const started = deferred()
    const release = deferred()
    const inner = inProcessLauncher({ productScripts: scripts })
    const held: PlayTestLauncher = async (start, hooks) => {
      const launched = (await inner(start, hooks)) as InProcessConstruct
      constructs.push(launched)
      started.resolve()
      await release.promise
      return launched
    }
    const { connection } = await open({ game: readerOf(construct), playTest: { launch: held } })
    const playTest = connection.client.callTool({
      name: 'playTest',
      arguments: { steps: [{ advance: { ticks: 1000 } }, { advance: { ticks: 1000 } }], read: [COUNTER_COMPONENT] },
    })
    try {
      await within(started.promise, WAIT_MS)

      const result = await readGame(connection)

      expect(result.construct).toBe('play')
      expect(result.time.ticks).toBe(35)
      expect(countOf(result)).toBe(40)
    } finally {
      release.resolve()
    }
    const ended = await within(playTest, WAIT_MS)
    expect((ended.content as { text: string }[])[0]?.text).toContain('"ticks":2000')
    expect(countOf(await readGame(connection))).toBe(40)
  })
})
