import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { storeInputs, type ByteEntry, type Component, type Id, type ImageItem } from '@thrashplay/wishem-core'
import { afterEach, describe, expect, it } from 'vitest'
import { actions } from './actions.js'
import { attachPipelineHistory, type PipelineHistory } from './history.js'
import { FILE_TYPE, PIPELINE_TYPE } from './ids.js'
import type { PipelineState } from './read.js'
import { runPlan, type PipelineHost, type Plan } from './run-plan.js'
import { snapshotOf, type PipelineSnapshot } from './snapshot.js'
import {
  createTestHub,
  fieldOf,
  FLIP_TYPE,
  item,
  made,
  OVERLAY_TYPE,
  picture,
  pipelineComponent,
  shipIds,
  stageComponent,
  stageTypes,
  uid,
} from './test/hub.js'

const { asset, first, second, third } = shipIds

const SIZED = (name: string) => picture(`${picture(name)} at 8x8`)

interface Layout {
  readonly name?: string
  readonly stages?: readonly ('flip' | 'overlay')[]
  readonly sized?: boolean
}

const stagesOf = ({ name = 'h1', stages = [], sized = false }: Layout) => {
  const items = [item(picture(name))]
  const ids = [second, third]
  const types = { flip: [FLIP_TYPE, 'Flip'], overlay: [OVERLAY_TYPE, 'Overlay'] } as const
  const pushed = sized ? SIZED(name) : picture(name)
  const components: Component[] = [
    made(stageComponent(FILE_TYPE, first, { name: 'File', file: picture(name), output: items, runs: items, run: 1 })),
    ...stages.map((kind, index) =>
      made(
        stageComponent(types[kind][0], ids[index], {
          name: types[kind][1],
          input: items,
          output: items,
          runs: items,
          run: 1,
        }),
      ),
    ),
  ]
  return {
    bytes: pushed,
    stages: [
      ...components,
      made(
        pipelineComponent({
          stages: components.map(({ id }) => id),
          input: items,
          output: items,
          run: 1,
          pushed,
          ...(sized ? { width: 8, height: 8 } : {}),
        }),
      ),
    ],
  }
}

const folders: string[] = []
const histories: PipelineHistory[] = []

afterEach(async () => {
  const open = histories.splice(0)
  open.forEach((history) => {
    history.close()
  })
  await Promise.all(open.map((history) => history.idle()))
  await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })))
})

let counter = 800
const newId = (kind: 'asset' | 'entity' | 'component' | 'componentType' | 'field'): Id =>
  uid({ asset: 'a', entity: 'e', component: 'c', componentType: 'ct', field: 'fld' }[kind] as 'a', (counter += 1))

const started = async (layout: Layout = {}) => {
  const test = createTestHub({ ship: stagesOf(layout) })
  test.hub.start()
  test.attach()
  await test.idle()
  return test
}

type Test = Awaited<ReturnType<typeof started>>

const at = '2026-01-01T00:00:00.000Z'

const snapshot = (test: Test): PipelineSnapshot =>
  ({ ...(snapshotOf(test.state(), asset) as object), at }) as PipelineSnapshot

/**
 * Applies the plan of an action through the hub, with the reconciler between the inputs, and waits for the end.
 */
const drive = async (test: Test, plan: Plan) => {
  expect(plan).toMatchObject({ ok: true })
  for (const input of (plan as Extract<Plan, { ok: true }>).inputs) {
    await test.submit(input)
  }
  await test.settled()
}

interface Hosted {
  readonly host: PipelineHost
  readonly ensured: string[]
  readonly types: string[]
}

/**
 * A host with a port of the hub. `after` runs after each input.
 */
const hostOf = (test: Test, after?: (input: { type: string }, index: number) => Promise<void>): Hosted => {
  const port = test.hub.attach({ id: `person-${(counter += 1)}`, kind: 'input' })
  const ensured: string[] = []
  const types: string[] = []
  const host: PipelineHost = {
    copyBytes: () => Promise.resolve(),
    ensure: (hash) => {
      ensured.push(hash)
      return Promise.resolve()
    },
    copyToProduct: () => Promise.resolve(),
    submit: async (input) => {
      types.push(input.type)
      const outcome = await port.submit(input)
      await after?.(input, types.length - 1)
      return outcome
    },
  }
  return { host, ensured, types }
}

const restore = (test: Test, state: PipelineSnapshot, hosted: Hosted = hostOf(test)) =>
  runPlan(actions.restoreState(test.state(), { asset, snapshot: state }), hosted.host)

const view = (test: Test) => test.view() as NonNullable<ReturnType<Test['view']>>

const namesOf = (test: Test) => view(test).stages.map(({ name }) => name)

const imagesOf = (value: unknown) => (value as readonly ImageItem[]).map(({ image }) => image)

const entityOrder = (test: Test) =>
  test
    .state()
    .workbench.entities.find(({ id }) => id === shipIds.entity)
    ?.components.map(({ id }) => id)

const hold = (test: Test) => test.value(shipIds.result, 'hold')

describe('restoreState gives back the pipeline and the picture of a state', () => {
  it('restores a state with one stage less, no size, and the old file', async () => {
    const test = await started()
    const old = snapshot(test)
    await drive(
      test,
      actions.setStage(test.state(), { asset, stage: 'File', settings: { file: picture('h2') } }, newId),
    )
    await drive(test, actions.addStage(test.state(), { asset, type: FLIP_TYPE }, newId))
    await drive(test, actions.setResult(test.state(), { asset, width: 8, height: 8 }))
    expect(namesOf(test)).toEqual(['File', 'Flip'])
    expect(view(test).size).toEqual({ width: 8, height: 8 })
    expect(test.bytes()).toBe(SIZED('h2'))
    const seq = test.hub.record().at(-1)?.seq as number
    const hosted = hostOf(test)

    const outcome = await restore(test, old, hosted)
    await test.idle()

    expect(outcome).toMatchObject({ ok: true })
    expect(namesOf(test)).toEqual(['File'])
    expect(entityOrder(test)).toEqual([first, shipIds.result])
    expect(test.value(first, 'file')).toBe(picture('h1'))
    expect(view(test).size).toEqual({})
    expect(test.state().product.assets[0].components[0].fields[fieldOf(PIPELINE_TYPE, 'width')]).toBeUndefined()
    expect(test.bytes()).toBe(picture('h1'))
    expect(test.runs(seq)).toEqual([])
    expect(test.hub.record().filter((input) => input.type === 'update/send' && input.seq > seq)).toEqual([])
    expect(hold(test)).toBe(false)
    expect(view(test)).toMatchObject({ settled: true, stages: [{ outOfDate: false }], result: { outOfDate: false } })
  })

  it('restores the order of the stages and moves no component of the entity', async () => {
    const test = await started({ stages: ['flip', 'overlay'] })
    const old = snapshot(test)
    await drive(test, actions.moveStage(test.state(), { asset, stage: 'Flip', position: 2 }, newId))
    expect(namesOf(test)).toEqual(['File', 'Overlay', 'Flip'])
    const order = entityOrder(test)
    const seq = test.hub.record().at(-1)?.seq as number
    const hosted = hostOf(test)

    await restore(test, old, hosted)
    await test.idle()

    expect(namesOf(test)).toEqual(['File', 'Flip', 'Overlay'])
    expect(test.value(shipIds.result, 'stages')).toEqual([first, second, third])
    expect(entityOrder(test)).toEqual(order)
    expect(hosted.types.filter((type) => type !== 'store/set-field' && type !== 'store/write-fields')).toEqual([])
    expect(test.runs(seq)).toEqual([])
  })

  it('restores a state with two stages more, with the component IDs of the state', async () => {
    const test = await started({ stages: ['flip', 'overlay'], sized: true })
    const old = snapshot(test)
    await drive(test, actions.removeStage(test.state(), { asset, stage: 'Flip' }, newId))
    await drive(test, actions.removeStage(test.state(), { asset, stage: 'Overlay' }, newId))
    await drive(test, actions.setResult(test.state(), { asset, width: null, height: null }))
    expect(namesOf(test)).toEqual(['File'])
    expect(test.bytes()).toBe(picture('h1'))
    const seq = test.hub.record().at(-1)?.seq as number

    await restore(test, old)
    await test.idle()

    expect(namesOf(test)).toEqual(['File', 'Flip', 'Overlay'])
    expect(view(test).stages.map(({ component }) => component)).toEqual([first, second, third])
    expect(view(test).size).toEqual({ width: 8, height: 8 })
    expect(test.bytes()).toBe(SIZED('h1'))
    expect(test.value(second, 'made')).toBe(old.stages[1].fields[fieldOf(FLIP_TYPE, 'made')])
    expect(imagesOf(test.value(second, 'runs'))).toEqual([picture('h1')])
    expect(test.value(second, 'runs')).toEqual(test.value(second, 'output'))
    expect(test.runs(seq)).toEqual([])
    expect(view(test)).toMatchObject({ settled: true, result: { outOfDate: false } })
    expect(view(test).stages.map(({ outOfDate }) => outOfDate)).toEqual([false, false, false])
  })

  it('keeps run, spent, and runs of a stage that the state has', async () => {
    const test = await started({ stages: ['flip'] })
    const old = snapshot(test)
    const five = [1, 2, 3, 4, 5].map((number) => ({ image: picture(`r${number}`), notes: { run: number, number: 1 } }))
    await test.submit(
      storeInputs().writeFields({
        writes: [
          ['runs', five],
          ['run', 5],
          ['spent', 0.4],
          ['file', picture('h2')],
        ].map(([name, value]) => ({
          type: 'set-field' as const,
          payload: { component: first, field: fieldOf(FILE_TYPE, name as string), value: value as never },
        })),
      }),
    )
    await test.settled()
    expect(test.value(first, 'file')).toBe(picture('h2'))
    const seq = test.hub.record().at(-1)?.seq as number

    await restore(test, old)
    await test.idle()

    expect(test.value(first, 'file')).toBe(picture('h1'))
    expect(test.value(first, 'run')).toBe(5)
    expect(test.value(first, 'spent')).toBe(0.4)
    expect(imagesOf(test.value(first, 'runs'))).toEqual(five.map(({ image }) => image))
    expect(test.runs(seq)).toEqual([])
  })

  it('calls ensure for each hash of the state before the first input', async () => {
    const test = await started({ stages: ['flip'], sized: true })
    const old = snapshot(test)
    await drive(
      test,
      actions.setStage(test.state(), { asset, stage: 'File', settings: { file: picture('h2') } }, newId),
    )
    const hosted = hostOf(test)

    await restore(test, old, hosted)

    expect(new Set(hosted.ensured)).toEqual(new Set([picture('h1'), SIZED('h1')]))
    expect(hosted.types[0]).toBe('store/set-field')
  })
})

describe('the hold of a restore', () => {
  const changed = async () => {
    const test = await started()
    const old = snapshot(test)
    await drive(
      test,
      actions.setStage(test.state(), { asset, stage: 'File', settings: { file: picture('h2') } }, newId),
    )
    await drive(test, actions.addStage(test.state(), { asset, type: FLIP_TYPE }, newId))
    await drive(test, actions.setResult(test.state(), { asset, width: 8, height: 8 }))
    return { test, old }
  }

  it('lets the reconciler send no input between the inputs of the plan', async () => {
    const { test, old } = await changed()
    const first = test.hub.record().at(-1)?.seq as number
    const sent: number[] = []
    const hosted = hostOf(test, async () => {
      await test.idle()
      sent.push(test.sent(first).length)
    })

    const outcome = await restore(test, old, hosted)

    expect(outcome).toMatchObject({ ok: true })
    expect(hosted.types.length).toBeGreaterThanOrEqual(4)
    expect(sent.slice(0, -1).every((count) => count === 0)).toBe(true)
  })

  it('sets the hold in the second input, and clears it in the last', async () => {
    const { test, old } = await changed()
    const plan = actions.restoreState(test.state(), { asset, snapshot: old }) as Extract<Plan, { ok: true }>

    expect(plan.inputs[0]).toMatchObject({
      type: 'store/set-field',
      payload: { component: shipIds.result, field: fieldOf(PIPELINE_TYPE, 'hold'), value: true },
    })
    expect(plan.inputs.at(-1)).toMatchObject({ type: 'store/write-fields' })
    expect(JSON.stringify(plan.inputs.at(-1))).toContain(`"field":"${fieldOf(PIPELINE_TYPE, 'hold')}","value":false`)
  })

  it('clears the hold after the hub refuses an input, and gives the problem', async () => {
    const { test, old } = await changed()
    const lost: PipelineSnapshot = {
      ...old,
      stages: [...old.stages, { component: uid('c', 777), type: uid('ct', 999), enabled: true, fields: {} }],
      pipeline: {
        ...old.pipeline,
        fields: { ...old.pipeline.fields, [fieldOf(PIPELINE_TYPE, 'stages')]: [first, uid('c', 777)] },
      },
    }
    const hosted = hostOf(test)

    const outcome = await restore(test, lost, hosted)
    await test.idle()

    expect(outcome.ok).toBe(false)
    expect(hold(test)).toBe(false)
    expect(view(test).problems).not.toContain('A restore did not end.')
    expect(view(test).settled).toBe(true)
  })

  it('gives the problem A restore did not end for a pipeline with a hold', async () => {
    const test = await started()

    await test.submit(
      storeInputs().setField({ component: shipIds.result, field: fieldOf(PIPELINE_TYPE, 'hold'), value: true }),
    )

    expect(view(test).problems).toContain('A restore did not end.')
  })

  it('applies no rule to a pipeline with a hold', async () => {
    const test = await started()
    await test.submit(
      storeInputs().setField({ component: shipIds.result, field: fieldOf(PIPELINE_TYPE, 'hold'), value: true }),
    )
    const seq = test.hub.record().at(-1)?.seq as number

    await test.submit(
      storeInputs().setField({ component: first, field: fieldOf(FILE_TYPE, 'file'), value: picture('h2') }),
    )

    expect(test.sent(seq)).toEqual([])
    expect(view(test).stages[0].outOfDate).toBe(true)
    await test.submit(
      storeInputs().setField({ component: shipIds.result, field: fieldOf(PIPELINE_TYPE, 'hold'), value: false }),
    )
    await test.settled()
    expect(view(test).stages[0].outOfDate).toBe(false)
    expect(test.bytes()).toBe(picture('h2'))
  })

  it('clears a hold that stays in the first input of each other action', async () => {
    const test = await started({ stages: ['flip', 'overlay'] })
    await test.submit(
      storeInputs().setField({ component: shipIds.result, field: fieldOf(PIPELINE_TYPE, 'hold'), value: true }),
    )
    const state = test.state()
    const clear = {
      type: 'store/set-field',
      payload: { component: shipIds.result, field: fieldOf(PIPELINE_TYPE, 'hold'), value: false },
    }
    const plans: Plan[] = [
      actions.runStage(state, { asset, stage: 'Flip' }, newId),
      actions.stopStage(state, { asset }),
      actions.setResult(state, { asset, width: 4, height: 4 }),
      actions.addStage(state, { asset, type: FLIP_TYPE }, newId),
      actions.removeStage(state, { asset, stage: 'Flip' }, newId),
      actions.moveStage(state, { asset, stage: 'Flip', position: 0 }, newId),
      actions.setStage(state, { asset, stage: 'Flip', name: 'Turn' }, newId),
      actions.selectOutput(state, { asset, stage: 'File', pictures: [picture('h1')] }, newId),
      actions.setReferences(state, { asset, stage: 'Overlay', references: [] }, newId),
      actions.removePictures(state, { asset, stage: 'File', pictures: [] }, new Set()),
    ]

    for (const plan of plans) {
      expect(plan.ok ? plan.inputs[0] : plan).toEqual(clear)
    }
  })

  it('gives no clear input for a pipeline with no hold', async () => {
    const test = await started({ stages: ['flip'] })

    const plan = actions.runStage(test.state(), { asset, stage: 'Flip' }, newId) as Extract<Plan, { ok: true }>

    expect(plan.inputs).toHaveLength(1)
    expect(plan.inputs[0].type).toBe('update/send')
  })
})

describe('the refusals of a restore', () => {
  it('refuses the current state', async () => {
    const test = await started()

    expect(actions.restoreState(test.state(), { asset, snapshot: snapshot(test) })).toEqual({
      ok: false,
      problem: 'This state is the state now.',
    })
  })

  it('refuses a state with missing bytes', async () => {
    const test = await started({ stages: ['flip'] })
    const old = snapshot(test)
    await drive(
      test,
      actions.setStage(test.state(), { asset, stage: 'File', settings: { file: picture('h2') } }, newId),
    )

    expect(actions.restoreState(test.state(), { asset, snapshot: { ...old, missing: true } })).toEqual({
      ok: false,
      problem: 'The bytes of this state are missing.',
    })
  })

  it('refuses a pipeline that is not settled', async () => {
    const test = await started({ stages: ['flip'] })
    const old = snapshot(test)
    await drive(
      test,
      actions.setStage(test.state(), { asset, stage: 'File', settings: { file: picture('h2') } }, newId),
    )
    test.hold(FLIP_TYPE)
    await test.submit(storeInputs().setField({ component: second, field: fieldOf(FLIP_TYPE, 'axis'), value: 'y' }))

    expect(actions.restoreState(test.state(), { asset, snapshot: old })).toEqual({
      ok: false,
      problem: 'A stage works. Try again after the run.',
    })
  })

  it('refuses an asset with no pipeline', () => {
    const test = createTestHub()
    test.hub.start()

    expect(actions.restoreState(test.state(), { asset: uid('a', 99), snapshot: {} as PipelineSnapshot })).toMatchObject(
      {
        ok: false,
      },
    )
  })
})

describe('a restore after a restart', () => {
  it('restores the second state that the history of the folder holds', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'wishem-restore-'))
    folders.push(folder)
    const entry: ByteEntry = { mediaType: 'image/png', size: 3 }
    const test = await started()
    const attach = async (label: string) => {
      const history = attachPipelineHistory({
        reader: test.hub.attach({ id: `history-${label}`, kind: 'output' }),
        folder,
        stageTypes: () => stageTypes,
        ensure: () => Promise.resolve(entry),
        now: () => new Date(Date.UTC(2026, 0, 1, 0, 0, (counter += 1) % 60)),
        log: () => undefined,
      })
      histories.push(history)
      await history.idle()
      return history
    }
    const before = await attach('one')
    await drive(
      test,
      actions.setStage(test.state(), { asset, stage: 'File', settings: { file: picture('h2') } }, newId),
    )
    await before.idle()
    before.close()
    await test.restart()
    const after = await attach('two')

    const states = after.list(asset)
    const outcome = await restore(test, states[1])
    await test.idle()

    expect(states).toHaveLength(2)
    expect(outcome).toMatchObject({ ok: true })
    expect(test.value(first, 'file')).toBe(picture('h1'))
    expect(test.bytes()).toBe(picture('h1'))
  })
})

describe('the history during a restore', () => {
  it('records no state while a restore is half done with the hold set', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'wishem-restore-'))
    folders.push(folder)
    const entry: ByteEntry = { mediaType: 'image/png', size: 3 }
    const test = await started()
    const history = attachPipelineHistory({
      reader: test.hub.attach({ id: 'history-half', kind: 'output' }),
      folder,
      stageTypes: () => stageTypes,
      ensure: () => Promise.resolve(entry),
      now: () => new Date(Date.UTC(2026, 0, 1, 0, 0, (counter += 1) % 60)),
      log: () => undefined,
    })
    histories.push(history)
    await history.idle()
    const old = snapshot(test)
    await drive(
      test,
      actions.setStage(test.state(), { asset, stage: 'File', settings: { file: picture('h2') } }, newId),
    )
    await history.idle()
    const listed = history.list(asset).length

    const plan = actions.restoreState(test.state(), { asset, snapshot: old })
    expect(plan).toMatchObject({ ok: true })
    const inputs = (plan as Extract<Plan, { ok: true }>).inputs
    await test.submit(inputs[0])
    await test.submit(inputs[1])
    await test.settled()
    await history.idle()

    expect(hold(test)).toBe(true)
    expect(test.bytes()).toBe(picture('h1'))
    expect(history.list(asset)).toHaveLength(listed)
  })
})
