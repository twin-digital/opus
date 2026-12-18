import { mkdtemp, readdir, readFile, rm, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { storeInputs, type ByteEntry, type FieldValue, type Id } from '@thrashplay/wishem-core'
import type { Input } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it } from 'vitest'
import { attachPipelineHistory, type PipelineHistory, type PipelineHistoryFile } from './history.js'
import { FILE_TYPE, GENERATE_TYPE as GENERATE_STAGE_TYPE, PIPELINE_TYPE } from './ids.js'
import type { PipelineSnapshot } from './snapshot.js'
import {
  BYTES_FIELD,
  createTestHub,
  fieldOf,
  FLIP_TYPE,
  heroIds,
  item,
  made,
  picture,
  pipelineComponent,
  shipIds,
  stageComponent,
  stageTypes,
  type TestHubOptions,
} from './test/hub.js'

const { asset, first, second, third, result } = shipIds

const folders: string[] = []
const histories: PipelineHistory[] = []

afterEach(async () => {
  histories.splice(0).forEach((history) => {
    history.close()
  })
  await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })))
})

const newFolder = async (): Promise<string> => {
  const folder = await mkdtemp(join(tmpdir(), 'wishem-history-'))
  folders.push(folder)
  return folder
}

const FILE_OF_HISTORY = ['.wishem', 'pipeline-history.json'] as const

const readFileOf = async (folder: string): Promise<PipelineHistoryFile> =>
  JSON.parse(await readFile(join(folder, ...FILE_OF_HISTORY), 'utf8')) as PipelineHistoryFile

const ENTRY: ByteEntry = { mediaType: 'image/png', size: 3 }

const set = (component: Id, type: Id, name: string, value: FieldValue): Input =>
  storeInputs().setField({ component, field: fieldOf(type, name), value })

const setFile = (name: string): Input => set(first, FILE_TYPE, 'file', picture(name))

/**
 * A pipeline of the stages `File`, `Flip`, and `Flip 2`, all current, for the picture `name`.
 */
const threeStages = (name: string) => {
  const items = [item(picture(name))]
  const flip = (id: Id, label: string) =>
    made(stageComponent(FLIP_TYPE, id, { name: label, axis: 'x', input: items, output: items, runs: items, run: 1 }))
  return [
    made(stageComponent(FILE_TYPE, first, { name: 'File', file: picture(name), output: items, runs: items, run: 1 })),
    flip(second, 'Flip'),
    flip(third, 'Flip 2'),
    made(
      pipelineComponent({ stages: [first, second, third], input: items, output: items, run: 1, pushed: picture(name) }),
    ),
  ]
}

const oneStage = (name: string) => {
  const items = [item(picture(name))]
  return [
    made(stageComponent(FILE_TYPE, first, { name: 'File', file: picture(name), output: items, runs: items, run: 1 })),
    made(pipelineComponent({ stages: [first], input: items, output: items, run: 1, pushed: picture(name) })),
  ]
}

const heroStages = (name: string) => {
  const items = [item(picture(name))]
  return [
    made(
      stageComponent(FILE_TYPE, heroIds.first, {
        name: 'File',
        file: picture(name),
        output: items,
        runs: items,
        run: 1,
      }),
    ),
    made({
      ...pipelineComponent({ stages: [heroIds.first], input: items, output: items, run: 1, pushed: picture(name) }),
      id: heroIds.result,
      fields: {
        ...pipelineComponent({}).fields,
        [fieldOf(PIPELINE_TYPE, 'target')]: heroIds.target,
        [fieldOf(PIPELINE_TYPE, 'stages')]: [heroIds.first],
        [fieldOf(PIPELINE_TYPE, 'input')]: items,
        [fieldOf(PIPELINE_TYPE, 'output')]: items,
        [fieldOf(PIPELINE_TYPE, 'run')]: 1,
        [fieldOf(PIPELINE_TYPE, 'pushed')]: picture(name),
      },
    }),
  ]
}

interface Started {
  readonly test: ReturnType<typeof createTestHub>
  readonly history: PipelineHistory
  readonly folder: string
  readonly logs: string[]
  readonly ensured: string[]
  readonly clock: { tick: number }
}

/**
 * A real hub with the reconciler and the history, a real temporary folder, a clock that gives one second more at each
 * call, and an `ensure` that knows the hashes of `known`.
 */
const start = async (
  options: TestHubOptions,
  extra: { folder?: string; known?: ReadonlySet<string>; clock?: { tick: number }; settle?: false } = {},
): Promise<Started> => {
  const folder = extra.folder ?? (await newFolder())
  const test = createTestHub(options)
  test.hub.start()
  test.attach()
  await test.idle()
  const logs: string[] = []
  const ensured: string[] = []
  const clock = extra.clock ?? { tick: 0 }
  const history = attachPipelineHistory({
    reader: test.hub.attach({ id: `history-${folders.length}-${histories.length}`, kind: 'output' }),
    folder,
    stageTypes: () => stageTypes,
    ensure: (hash) => {
      ensured.push(hash)
      return Promise.resolve(extra.known === undefined || extra.known.has(hash) ? ENTRY : undefined)
    },
    now: () => new Date(Date.UTC(2026, 0, 1, 0, 0, (clock.tick += 1))),
    log: (line) => logs.push(line),
  })
  histories.push(history)
  if (extra.settle !== false) {
    await history.idle()
  }
  return { test, history, folder, logs, ensured, clock }
}

const plain = (name = 'h1', extra: { folder?: string; known?: ReadonlySet<string> } = {}) =>
  start({ ship: { stages: oneStage(name), bytes: picture(name) } }, extra)

/**
 * Sends the input, and waits for the runs of the reconciler and for the history.
 */
const change = async ({ test, history }: Started, ...inputs: Input[]) => {
  for (const input of inputs) {
    await test.submit(input)
  }
  await test.settled()
  await history.idle()
}

const actives = (started: Started, id: Id = asset) => started.history.list(id).map(({ active }) => active)

describe('The workbench keeps the earlier states of each image asset', () => {
  it('lists three states newest first', async () => {
    const started = await plain('h1')

    await change(started, setFile('h2'))
    await change(started, setFile('h3'))

    expect(actives(started)).toEqual([picture('h3'), picture('h2'), picture('h1')])
  })

  it('moves a state that comes back to the front with a new time', async () => {
    const started = await plain('h1')
    await change(started, setFile('h2'))
    await change(started, setFile('h3'))
    const before = started.history.list(asset).find(({ active }) => active === picture('h1'))?.at

    await change(started, setFile('h1'))

    const list = started.history.list(asset)
    expect(list.map(({ active }) => active)).toEqual([picture('h1'), picture('h3'), picture('h2')])
    expect(list[0].at > (before ?? '')).toBe(true)
  })

  it('keeps at most 50 states and removes the oldest', async () => {
    const folder = await newFolder()
    const probe = await plain('h1', { folder })
    const base = probe.history.list(asset)[0]
    probe.history.close()
    const states: PipelineSnapshot[] = Array.from({ length: 50 }, (_, index) => ({
      ...base,
      key: `old-${index}`,
      at: '2025-01-01T00:00:00.000Z',
    }))
    const file: PipelineHistoryFile = { version: 1, assets: { [asset]: states } }
    await writeFile(join(folder, ...FILE_OF_HISTORY), JSON.stringify(file))

    const started = await plain('h1', { folder })

    const list = started.history.list(asset)
    expect(list).toHaveLength(50)
    expect(list[0].key).toBe(base.key)
    expect(list.at(-1)?.key).toBe('old-48')
    expect((await readFileOf(folder)).assets[asset]).toHaveLength(50)
  })

  it('writes the file .wishem/pipeline-history.json in one step', async () => {
    const started = await plain('h1')

    await change(started, setFile('h2'))

    const file = await readFileOf(started.folder)
    expect(file.version).toBe(1)
    expect(file.assets[asset].map(({ key }) => key)).toEqual(started.history.list(asset).map(({ key }) => key))
    expect(await readdir(join(started.folder, '.wishem'))).toEqual(['pipeline-history.json'])
  })

  it('keeps the file correct for two changes in a short time', async () => {
    const started = await plain('h1')

    await started.test.submitAll([setFile('h2'), set(second, FLIP_TYPE, 'axis', 'y')])
    await started.test.settled()
    await started.history.idle()

    const file = await readFileOf(started.folder)
    expect(file.assets[asset]).toEqual(started.history.list(asset))
    expect(await readdir(join(started.folder, '.wishem'))).toEqual(['pipeline-history.json'])
  })
})

describe('What a state holds', () => {
  it('records a new state for a new size after the pipeline ran', async () => {
    const started = await plain('h1')

    await change(
      started,
      storeInputs().writeFields({
        writes: [
          { type: 'set-field', payload: { component: result, field: fieldOf(PIPELINE_TYPE, 'width'), value: 8 } },
          { type: 'set-field', payload: { component: result, field: fieldOf(PIPELINE_TYPE, 'height'), value: 6 } },
        ],
      }),
    )

    const list = started.history.list(asset)
    expect(list).toHaveLength(2)
    expect(list[0].size).toEqual({ width: 8, height: 6 })
    expect(list[1].size).toEqual({})
  })

  it('records no state for a run that only adds a picture to runs', async () => {
    const started = await plain('h1')

    await change(started, set(first, FILE_TYPE, 'runs', [item(picture('h1')), item(picture('more'))]))

    expect(started.history.list(asset)).toHaveLength(1)
  })
})

describe('The writer records a state when the pipeline is settled', () => {
  it('records one state for a run of three stages', async () => {
    const started = await start({ ship: { stages: threeStages('h1'), bytes: picture('h1') } })

    await change(started, setFile('h2'))

    expect(actives(started)).toEqual([picture('h2'), picture('h1')])
    expect(started.test.runs().length).toBeGreaterThanOrEqual(4)
  })

  it('records the state of each image asset at the start', async () => {
    const started = await start({
      ship: { stages: oneStage('h1'), bytes: picture('h1'), hero: { stages: heroStages('g1'), bytes: picture('g1') } },
    })

    expect(actives(started, asset)).toEqual([picture('h1')])
    expect(actives(started, heroIds.asset)).toEqual([picture('g1')])
  })

  it('records the picture that a person saved while no workbench ran as the newest state', async () => {
    const folder = await newFolder()
    const before = await plain('h1', { folder })
    before.history.close()

    const started = await plain('h2', { folder })

    expect(actives(started)).toEqual([picture('h2'), picture('h1')])
    expect((await readFileOf(folder)).assets[asset]).toHaveLength(2)
  })

  it('a hand edit records one state, after the File stage took it', async () => {
    const started = await plain('h1')

    await change(
      started,
      storeInputs('product').setField({ component: shipIds.target, field: BYTES_FIELD, value: picture('h2') }),
    )

    expect(actives(started)).toEqual([picture('h2'), picture('h1')])
  })

  it('records nothing at the start when the newest state is the current state', async () => {
    const folder = await newFolder()
    const before = await plain('h1', { folder })
    before.history.close()
    const time = before.history.list(asset)[0].at

    const started = await plain('h1', { folder })

    expect(started.history.list(asset)).toHaveLength(1)
    expect(started.history.list(asset)[0].at).toBe(time)
  })

  it('records nothing for a read', async () => {
    const started = await plain('h1')
    const file = await readFile(join(started.folder, ...FILE_OF_HISTORY), 'utf8')
    const ticks = started.clock.tick

    await started.history.listStates(asset)
    started.history.list(asset)
    started.history.hashes(asset)
    await started.history.idle()

    expect(await readFile(join(started.folder, ...FILE_OF_HISTORY), 'utf8')).toBe(file)
    expect(started.clock.tick).toBe(ticks)
  })

  it('records no state after close', async () => {
    const started = await plain('h1')
    started.history.close()

    await change(started, setFile('h2'))

    expect(started.history.list(asset)).toHaveLength(1)
  })
})

describe('A history file that is not correct', () => {
  it('logs one warning and records the current state of each asset for a file that is not JSON', async () => {
    const folder = await newFolder()
    await mkdir(join(folder, '.wishem'))
    await writeFile(join(folder, ...FILE_OF_HISTORY), '{')

    const started = await start(
      {
        ship: {
          stages: oneStage('h1'),
          bytes: picture('h1'),
          hero: { stages: heroStages('g1'), bytes: picture('g1') },
        },
      },
      { folder },
    )

    expect(started.logs).toHaveLength(1)
    const file = await readFileOf(folder)
    expect(Object.keys(file.assets).sort()).toEqual([asset, heroIds.asset].sort())
    expect(file.assets[asset]).toHaveLength(1)
  })

  it('logs one warning for a file that has the wrong form', async () => {
    const folder = await newFolder()
    await mkdir(join(folder, '.wishem'))
    await writeFile(join(folder, ...FILE_OF_HISTORY), JSON.stringify({ version: 1, assets: { [asset]: [{ key: 1 }] } }))

    const started = await plain('h1', { folder })

    expect(started.logs).toHaveLength(1)
    expect(started.history.list(asset)).toHaveLength(1)
  })

  it('logs no warning for a file that is not there', async () => {
    const started = await plain('h1')

    expect(started.logs).toEqual([])
  })

  it('logs one warning for a write that fails, and keeps the list in memory', async () => {
    const folder = await newFolder()
    await writeFile(join(folder, '.wishem'), 'a file, not a folder')

    const started = await plain('h1', { folder })

    expect(started.logs).toHaveLength(1)
    expect(started.history.list(asset)).toHaveLength(1)
    await change(started, setFile('h2'))
    expect(actives(started)).toEqual([picture('h2'), picture('h1')])
  })
})

describe('A list of the states gives back the byte index entries', () => {
  it('gives each state with current, the entry of its active picture, and the changes', async () => {
    const started = await start({ ship: { stages: threeStages('h1'), bytes: picture('h1') } })
    await change(started, setFile('h2'))
    await change(started, set(second, FLIP_TYPE, 'axis', 'y'))
    await change(started, storeInputs().setComponentEnabled({ component: third, enabled: false }))

    const states = await started.history.listStates(asset)

    expect(states.map(({ current }) => current)).toEqual([true, false, false, false])
    expect(states.every(({ entry }) => entry?.size === 3)).toBe(true)
    expect(states.map(({ changes }) => changes)).toEqual([
      ['Flip 2 turned off'],
      ['axis of Flip'],
      ['Picture changed', 'file of File'],
      [],
    ])
    expect(started.ensured).toContain(picture('h2'))
  })

  it('names a change of the width of a Generate stage', async () => {
    const items = [item(picture('h1'))]
    const stages = [
      ...oneStage('h1').slice(0, 1),
      made(
        stageComponent(
          GENERATE_STAGE_TYPE,
          second,
          { name: 'Generate', width: 512, output: items, runs: items, run: 1 },
          false,
        ),
      ),
      made(pipelineComponent({ stages: [first, second], input: items, output: items, run: 1, pushed: picture('h1') })),
    ]
    const started = await start({ ship: { stages, bytes: picture('h1') } })
    await change(started, set(second, GENERATE_STAGE_TYPE, 'width', 1024))

    const states = await started.history.listStates(asset)

    expect(states.map(({ changes }) => changes)).toEqual([['width of Generate'], []])
  })

  it('names a change of the pick or of the blank color of the pipeline', async () => {
    const started = await plain('h1')
    await change(started, set(result, PIPELINE_TYPE, 'blank', '#00ff00'))
    await change(started, set(result, PIPELINE_TYPE, 'pick', picture('h1')))

    const states = await started.history.listStates(asset)

    expect(states.map(({ changes }) => changes)).toEqual([['pick of Result'], ['blank of Result'], []])
  })

  it('gives missing true for a hash with no bytes', async () => {
    const started = await plain('h1', { known: new Set([picture('h2')]) })
    await change(started, setFile('h2'))

    const states = await started.history.listStates(asset)

    expect(states.map(({ missing }) => missing)).toEqual([undefined, true])
    expect(states[1].entry).toBeUndefined()
  })

  it('gives an entry for each active picture after a restart', async () => {
    const folder = await newFolder()
    const before = await plain('h1', { folder })
    await change(before, setFile('h2'))
    before.history.close()

    const started = await plain('h2', { folder })
    const states = await started.history.listStates(asset)

    expect(states.map(({ entry }) => entry)).toEqual([ENTRY, ENTRY])
    expect(started.ensured.sort()).toEqual([picture('h1'), picture('h2')].sort())
  })

  it('names the hashes of each state in hashes', async () => {
    const started = await plain('h1')
    await change(started, setFile('h2'))

    const hashes = started.history.hashes(asset)

    expect([...hashes]).toEqual(expect.arrayContaining([picture('h1'), picture('h2')]) as unknown)
    expect(hashes.has(picture('other'))).toBe(false)
    expect(started.history.hashes(heroIds.asset).size).toBe(0)
  })

  it('gives the states of the file in listStates before the first load ends', async () => {
    const folder = await newFolder()
    const before = await plain('h1', { folder })
    await change(before, setFile('h2'))
    before.history.close()

    const started = await start({ ship: { stages: oneStage('h2'), bytes: picture('h2') } }, { folder, settle: false })
    const states = await started.history.listStates(asset)

    expect(states).toHaveLength(2)
  })

  it('gives the hashes of the file after ready, before the first load ends', async () => {
    const folder = await newFolder()
    const before = await plain('h1', { folder })
    await change(before, setFile('h2'))
    before.history.close()

    const started = await start({ ship: { stages: oneStage('h2'), bytes: picture('h2') } }, { folder, settle: false })
    await started.history.ready()

    expect([...started.history.hashes(asset)]).toEqual(
      expect.arrayContaining([picture('h1'), picture('h2')]) as unknown,
    )
    expect(started.history.list(asset)).toHaveLength(2)
  })

  it('resolves ready after a load of a file that is not there', async () => {
    const started = await start({ ship: { stages: oneStage('h1'), bytes: picture('h1') } }, { settle: false })

    await expect(started.history.ready()).resolves.toBeUndefined()
  })

  it('gives no states for an asset with no state', async () => {
    const started = await plain('h1')

    expect(await started.history.listStates('a_unknown')).toEqual([])
  })
})
