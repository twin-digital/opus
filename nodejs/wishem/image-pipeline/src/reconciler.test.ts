import { storeInputs, TASKS_STOP, type FieldValue, type Id } from '@thrashplay/wishem-core'
import { SEND_INPUT } from '@thrashplay/wishem-scripts'
import { REWIND_INPUT_TYPE, type Input } from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import { actions } from './actions.js'
import { ASSET_TYPE, FILE_TYPE, GENERATE_TYPE as GENERATE_TYPE_OF_WISHEM, PIPELINE_TYPE } from './ids.js'
import { stageTypesOf } from './stage-types.js'
import {
  BYTES_FIELD,
  createTestHub,
  fieldOf,
  fileAndResult,
  FLIP_TYPE,
  GENERATE_TYPE,
  heroIds,
  imageAsset,
  item,
  made,
  OVERLAY_TYPE,
  PICK_TYPE,
  picture,
  pipelineComponent,
  shipIds,
  stageComponent,
  stageTypes,
  uid,
  WIDTH_FIELD,
  workbenchDefinitions,
  type TestHubOptions,
} from './test/hub.js'

const { first, second, result, target } = shipIds

const set = (component: Id, type: Id, name: string, value: FieldValue): Input =>
  storeInputs().setField({ component, field: fieldOf(type, name), value })

const setPicture = (bytes: string, component: Id = target): Input =>
  storeInputs('product').setField({ component, field: BYTES_FIELD, value: bytes })

const setSize = (width: number, height: number): Input =>
  storeInputs().writeFields({
    writes: [
      {
        type: 'set-field',
        payload: { component: result, field: fieldOf(PIPELINE_TYPE, 'width'), value: width },
      },
      {
        type: 'set-field',
        payload: { component: result, field: fieldOf(PIPELINE_TYPE, 'height'), value: height },
      },
    ],
  })

const send = (component: Id): Input => ({ type: SEND_INPUT, payload: { component, name: 'run' } })

const stop = (component: Id): Input => ({ type: TASKS_STOP, payload: { component } })

/**
 * An input that changes no pipeline.
 */
const unrelated = (number = 1): Input => storeInputs().addEntity({ id: uid('e', 500 + number), components: [] })

const feedOf = (component: Id, type: Id, images: readonly string[]) => ({
  type: 'store/write-fields',
  payload: {
    writes: [{ type: 'set-field', payload: { component, field: fieldOf(type, 'input'), value: images.map(item) } }],
  },
})

/**
 * A hub with the reconciler attached and started.
 */
const running = async (options: TestHubOptions) => {
  const test = createTestHub(options)
  test.hub.start()
  test.attach()
  await test.idle()
  return test
}

const plain = (extra: TestHubOptions = {}) =>
  running({ ship: { stages: fileAndResult('h1'), bytes: picture('h1') }, ...extra })

/**
 * The stages `Generate` and `Pick`, which no rule runs, and the pipeline component, all current with the picture `g1`.
 * Only the source `test` is a person.
 */
const manual = () => {
  const items = [item(picture('g1'))]
  return running({
    ship: {
      stages: [
        made(stageComponent(GENERATE_TYPE, first, { name: 'Generate', output: items, runs: items })),
        made(stageComponent(PICK_TYPE, second, { name: 'Pick', input: items, output: items, runs: items })),
        made(pipelineComponent({ stages: [first, second], input: items, output: items, pushed: picture('g1') })),
      ],
      bytes: picture('g1'),
    },
    isPerson: (source) => source === 'test',
  })
}

describe('the input of a stage is the output of the stage before it', () => {
  it('feeds a new output with one input', async () => {
    const test = await manual()
    const images = [picture('n1'), picture('n2')]

    const seq = await test.submit(set(first, GENERATE_TYPE, 'output', images.map(item)))

    expect(test.sent(seq)).toEqual([feedOf(second, PICK_TYPE, images)])
  })

  it('feeds the pipeline component from the last stage with one input', async () => {
    const test = await manual()
    const images = [picture('n1')]

    const seq = await test.submit(set(second, PICK_TYPE, 'output', images.map(item)))

    expect(test.sent(seq)[0]).toEqual(feedOf(result, PIPELINE_TYPE, images))
  })

  it('gives the pipeline component no input with no enabled stage, and it gives the blank picture', async () => {
    const test = await plain()

    await test.submit(storeInputs().removeComponent({ component: first }))

    expect(test.value(result, 'input')).toEqual([])
    expect(test.bytes()).toBe(picture('magenta'))
    expect(test.view()?.settled).toBe(true)
  })

  it('feeds the stage after a disabled stage from the stage before it', async () => {
    const test = await manual()
    await test.submit(set(first, GENERATE_TYPE, 'output', [item(picture('n1'))]))
    await test.submit(set(second, PICK_TYPE, 'output', [item(picture('p1'))]))

    await test.submit(storeInputs().setComponentEnabled({ component: second, enabled: false }))

    expect(test.value(result, 'input')).toEqual([item(picture('n1'))])
  })

  it('follows the new order of a moved stage with one input', async () => {
    const test = await manual()
    await test.submit(set(second, PICK_TYPE, 'output', [item(picture('p1'))]))
    const before = test.hub.seq

    await test.submit(set(result, PIPELINE_TYPE, 'stages', [second, first]))

    expect(test.sent(before).filter((input) => input.type === 'store/write-fields')).toHaveLength(1)
    expect([second, first, result].map((id) => test.value(id, 'input'))).toEqual([
      [],
      [item(picture('p1'))],
      [item(picture('g1'))],
    ])
    expect(test.state().workbench.entities[0].components.map(({ id }) => id)).toEqual([first, second, result])
  })

  it('feeds and runs a listed stage of a different entity', async () => {
    const test = await plain()
    await test.submit(
      storeInputs().addEntity({
        id: uid('e', 600),
        components: [stageComponent(FLIP_TYPE, second, { name: 'Flip' })],
      }),
    )

    const seq = await test.submit(set(result, PIPELINE_TYPE, 'stages', [first, second]))

    expect(test.runs(seq).map((run) => run.component)).toContain(second)
    expect(test.value(second, 'input')).toEqual([item(picture('h1'))])
    expect(test.view()?.settled).toBe(true)
    expect(test.logs).toEqual([])
  })

  it.each([
    ['with the asset files', true],
    ['with no asset files', false],
  ])('gives no input of a shared stage to the later pipeline, %s', async (_, assetFiles) => {
    const test = await plain({ assetFiles })
    const later = stageComponent(PIPELINE_TYPE, uid('c', 21), { name: 'Result', target: uid('c', 20), stages: [first] })
    await test.submit(storeInputs().addEntity({ id: uid('e', 601), components: [later] }))

    await test.submit(addAsset())

    expect(test.value(uid('c', 21), 'input')).toBeUndefined()
    expect(test.bytes(uid('a', 2))).toBe(picture('magenta'))
    expect(test.logs).toEqual([])
  })

  it('sends no input for an entity that is not a pipeline', async () => {
    const test = await manual()

    const seq = await test.submit(unrelated())

    expect(test.sent(seq)).toEqual([])
  })
})

const ids = (): Parameters<typeof actions.addStage>[2] => {
  const prefixes = { asset: 'a', entity: 'e', component: 'c', componentType: 'ct', field: 'fld' } as const
  let number = 700
  return (kind) => uid(prefixes[kind], (number += 1))
}

describe('the list of an action and the reconciler', () => {
  const apply = async (test: Awaited<ReturnType<typeof running>>, plan: ReturnType<typeof actions.addStage>) => {
    expect(plan).toMatchObject({ ok: true })
    for (const input of (plan as Extract<typeof plan, { ok: true }>).inputs) {
      await test.submit(input)
    }
  }
  const flipOf = (test: Awaited<ReturnType<typeof running>>) => test.view()?.stages[1]

  it('runs an added step, and then the pipeline component', async () => {
    const test = await plain()

    await apply(test, actions.addStage(test.state(), { asset: shipIds.asset, type: FLIP_TYPE }, ids()))

    expect(flipOf(test)).toMatchObject({ name: 'Flip', outOfDate: false })
    expect(test.value(result, 'input')).toEqual(flipOf(test)?.output.map(({ image, notes }) => ({ image, notes })))
    expect(test.view()?.settled).toBe(true)
  })

  it('runs a step that is added while R4 marks the picture of File once, after the feed of its input', async () => {
    const test = await running({})
    const imported = test.submit(addAsset(picture('hero')))
    const asset = uid('a', 2)
    // The step comes in the same turn as the write of R4.
    for (let tick = 0; tick < 200 && test.view(asset)?.stages[0]?.runs[0]?.notes.picked !== true; tick += 1) {
      await Promise.resolve()
    }
    expect(test.view(asset)?.stages[0].runs[0].notes.picked).toBe(true)
    const plan = actions.addStage(test.state(), { asset, type: FLIP_TYPE }, ids())
    expect(plan).toMatchObject({ ok: true })
    await test.submitAll((plan as Extract<typeof plan, { ok: true }>).inputs)
    await imported
    await test.idle()

    const flip = test.view(asset)?.stages[1].component
    expect(test.runs().filter(({ component }) => component === flip)).toHaveLength(1)
  })

  it('runs a step that is added while R3 writes the picture of a reference, and gets no run with an empty input', async () => {
    const test = await referencing(ASSET_TYPE, 'asset', [follow('hero', heroIds.result, 'h1')])
    const hold = test.pauseAfter(({ type, payload }) => type === 'store/write-fields' && isWriteOf(payload, first))
    const hero = test.submit(setHero('h2'))
    await hold.reached
    const plan = actions.addStage(test.state(), { asset: shipIds.asset, type: FLIP_TYPE }, ids())
    expect(plan).toMatchObject({ ok: true })
    await test.submitNow((plan as Extract<typeof plan, { ok: true }>).inputs)
    hold.release()
    await hero
    await test.idle()

    const flip = test.view()?.stages[1].component
    const runs = test.started.filter(({ component }) => component === flip)
    expect(runs.length).toBeGreaterThan(0)
    expect(runs.filter(({ input }) => input.length === 0)).toEqual([])
  })

  it('feeds the pipeline component from File again after a removed step', async () => {
    const test = await withStep()

    await apply(test, actions.removeStage(test.state(), { asset: shipIds.asset, stage: 'Flip' }, ids()))

    expect(test.component(second)).toBeUndefined()
    expect(test.value(result, 'input')).toEqual([item(picture('h1'))])
    expect(test.view()?.settled).toBe(true)
  })
})

describe('a stage that is out of date and does not cost money runs', () => {
  it('runs File, feeds the pipeline component, and runs it after a new file', async () => {
    const test = await plain()

    const seq = await test.submit(set(first, FILE_TYPE, 'file', picture('h2')))

    expect(test.runs(seq)).toEqual([
      { component: first, name: 'run' },
      { component: result, name: 'run' },
    ])
    expect(test.bytes()).toBe(picture('h2'))
    expect(test.view()?.settled).toBe(true)
  })

  it('starts no task for a stage with a secret, with a price or with no price', async () => {
    const test = await manual()

    const seq = await test.submit(set(first, GENERATE_TYPE, 'output', [item(picture('n1'))]))

    expect(test.view()?.stages[1].outOfDate).toBe(true)
    expect(test.runs(seq)).toEqual([])

    await test.submit(set(first, GENERATE_TYPE, 'axis', 'x'))

    expect(test.view()?.stages[0].outOfDate).toBe(true)
    expect(test.runs(seq)).toEqual([])
    expect(test.logs).toEqual([])
  })

  it('runs the pipeline component after a person runs a stage that costs money', async () => {
    const test = await running({
      ship: {
        stages: [
          stageComponent(GENERATE_TYPE, first, { name: 'Generate' }),
          made(stageComponent(FLIP_TYPE, second, { name: 'Flip' })),
          made(pipelineComponent({ stages: [first, second], pushed: picture('g1') })),
        ],
        bytes: picture('g1'),
      },
      isPerson: (source) => source === 'test',
    })

    const seq = await test.submit(send(first))

    expect(test.runs(seq)).toEqual([
      { component: second, name: 'run' },
      { component: result, name: 'run' },
    ])
    expect(test.bytes()).toBe(picture('generated'))
  })

  it('runs a stage again after a change of the code of its type', async () => {
    const test = await plain()
    test.recode(FILE_TYPE)

    const seq = await test.reload()

    expect(test.runs(seq)).toEqual([{ component: first, name: 'run' }])
    expect(test.view()?.stages[0]).toMatchObject({ outOfDate: false, codeChanged: false })
  })

  it('runs no stage with a secret after a change of the code of its type', async () => {
    const test = await manual()
    test.recode(GENERATE_TYPE)

    const seq = await test.submit(unrelated())

    expect(test.view()?.stages[0]).toMatchObject({ outOfDate: true, codeChanged: true })
    expect(test.runs(seq)).toEqual([])
    expect(test.view()?.settled).toBe(true)
  })

  it('sends no run to a disabled stage', async () => {
    const [source] = fileAndResult('h1')
    const items = [item(picture('h1'))]
    const last = made(
      pipelineComponent({ stages: [first, second], input: items, output: items, run: 1, pushed: picture('h1') }),
    )
    const test = await running({
      ship: {
        stages: [source, stageComponent(FLIP_TYPE, second, { name: 'Flip' }, false), last],
        bytes: picture('h1'),
      },
    })

    expect(test.runs()).toEqual([])
  })
})

/**
 * The stages `File` and `Flip`, and the pipeline component, all current with the picture `h1`.
 */
const withStep = () => {
  const items = [item(picture('h1'))]
  const [source] = fileAndResult('h1')
  return running({
    ship: {
      stages: [
        source,
        made(stageComponent(FLIP_TYPE, second, { name: 'Flip', input: items, output: items, taken: items })),
        made(
          pipelineComponent({ stages: [first, second], input: items, output: items, run: 1, pushed: picture('h1') }),
        ),
      ],
      bytes: picture('h1'),
    },
  })
}

describe('a stage whose stage type is gone', () => {
  it('feeds the pipeline component from the stage before it', async () => {
    const test = await manual()
    await test.submit(set(first, GENERATE_TYPE, 'output', [item(picture('n1'))]))
    await test.submit(set(second, PICK_TYPE, 'output', [item(picture('p1'))]))

    test.forget(PICK_TYPE)
    await test.submit(unrelated())

    expect(test.value(result, 'input')).toEqual([item(picture('n1'))])
    expect(test.view()?.stages.map((stage) => stage.component)).toEqual([first])
    expect(test.view()?.problems).toEqual(['The stage Pick has no stage type. Its script is gone.'])
    expect(test.logs).toEqual([])
  })
})

describe('a stage type of a wish costs money by its secret', () => {
  const upscale = () => {
    const files = {
      'Upscale.script.json': JSON.stringify({
        componentType: FLIP_TYPE,
        props: stageTypes.find(({ componentType }) => componentType === FLIP_TYPE)?.props,
        secrets: ['upscaler'],
        stage: { cost: 0 },
      }),
      'Upscale.ts': 'export default {}\n',
    }
    return stageTypesOf(files, workbenchDefinitions, false)
  }

  const withUpscale = () => {
    const items = [item(picture('h1'))]
    const [source] = fileAndResult('h1')
    return running({
      ship: {
        stages: [
          source,
          stageComponent(FLIP_TYPE, second, { name: 'Upscale' }),
          made(pipelineComponent({ stages: [first, second], input: items, output: items, pushed: picture('h1') })),
        ],
        bytes: picture('h1'),
      },
      replaced: upscale(),
      isPerson: (source) => source === 'test',
    })
  }

  it('starts no task until a person runs the stage', async () => {
    const test = await withUpscale()

    await test.submit(unrelated())

    expect(test.view()?.stages[1]).toMatchObject({ cost: true, outOfDate: true })
    expect(test.runs().filter(({ component }) => component === second)).toEqual([])
    expect(test.logs).toEqual([])

    await test.submit(send(second))

    expect(test.view()?.stages[1].outOfDate).toBe(false)
  })
})

describe('a stage that failed or was stopped waits', () => {
  it.each([
    ['a stage', FILE_TYPE, first],
    ['the pipeline component', PIPELINE_TYPE, result],
  ])('sends no new run after a failed run of %s', async (_, type, component) => {
    const test = await plain()
    test.fail(type)
    await test.submit(set(first, FILE_TYPE, 'file', picture('h2')))

    const seq = await test.submit(unrelated())

    expect(test.runs().filter((run) => run.component === component)).toHaveLength(1)
    expect(test.sent(seq)).toEqual([])
    expect(test.view()?.settled).toBe(true)
  })

  it('runs a failed stage again after a new setting', async () => {
    const test = await plain()
    test.fail(FILE_TYPE)
    await test.submit(set(first, FILE_TYPE, 'file', picture('h2')))
    test.succeed(FILE_TYPE)

    const seq = await test.submit(set(first, FILE_TYPE, 'file', picture('h3')))

    expect(test.runs(seq)[0]).toEqual({ component: first, name: 'run' })
    expect(test.bytes()).toBe(picture('h3'))
  })

  it('runs at a source hash that failed, after a later run succeeded', async () => {
    const test = await plain()
    test.fail(FILE_TYPE)
    await test.submit(set(first, FILE_TYPE, 'file', picture('h2')))
    test.succeed(FILE_TYPE)
    await test.submit(set(first, FILE_TYPE, 'file', picture('h3')))

    await test.submit(set(first, FILE_TYPE, 'file', picture('h2')))

    expect(test.bytes()).toBe(picture('h2'))
  })

  it('sends no new run after a person stops the run', async () => {
    const test = await plain()
    test.hold(FILE_TYPE)
    await test.submit(set(first, FILE_TYPE, 'file', picture('h2')))

    await test.submit(stop(first))
    await test.submit(unrelated())

    expect(test.runs()).toHaveLength(1)
    expect(test.view()?.stages[0].outOfDate).toBe(true)
    expect(test.view()?.settled).toBe(true)
  })

  it('sends no run after a person stops a run that a person sent', async () => {
    const test = await plain()
    test.hold(FILE_TYPE)
    await test.submitAll([set(first, FILE_TYPE, 'file', picture('h2')), send(first)])

    const seq = await test.submit(stop(first))
    await test.submit(unrelated())

    expect(test.runs()).toEqual([])
    expect(test.sent(seq)).toEqual([])
  })

  it('logs one line for a component with no handler run, and sends no second run', async () => {
    const test = await plain({ refused: [FILE_TYPE] })

    await test.submit(set(first, FILE_TYPE, 'file', picture('h2')))
    await test.submit(unrelated())
    await test.submit(unrelated(2))

    expect(test.logs).toEqual([expect.stringContaining('has no script.')])
  })

  it('sends no second refused run when an earlier run of the component failed', async () => {
    const test = await plain()
    test.fail(FILE_TYPE)
    await test.submit(set(first, FILE_TYPE, 'file', picture('h2')))
    test.refuse(FILE_TYPE)

    await test.submit(set(first, FILE_TYPE, 'file', picture('h3')))
    await test.submit(unrelated())
    await test.submit(unrelated(2))

    expect(test.logs).toEqual([expect.stringContaining('has no script.')])
  })

  it('runs a stage at the start of the hub, also when the reconciler attached before it', async () => {
    const [source, last] = fileAndResult('h1')
    const changed = stageComponent(FILE_TYPE, first, { name: 'File', file: picture('h2') })
    const test = createTestHub({
      ship: { stages: [{ ...source, fields: { ...source.fields, ...changed.fields } }, last], bytes: picture('h1') },
    })
    test.attach()
    await test.idle()

    test.hub.start()
    await test.idle()

    expect(test.runs()).toEqual([
      { component: first, name: 'run' },
      { component: result, name: 'run' },
    ])
    expect(test.logs).toEqual([])
  })

  it('sends one run after a restart, and no second run when it fails', async () => {
    const test = await plain()
    test.fail(FILE_TYPE)
    await test.submit(set(first, FILE_TYPE, 'file', picture('h2')))
    const before = test.hub.seq

    await test.restart()
    await test.submit(unrelated())

    expect(test.runs(before)).toEqual([{ component: first, name: 'run' }])
    expect(test.view()?.settled).toBe(true)
  })

  it('sends one run when the run of before the restart is interrupted after it', async () => {
    const test = await plain()
    test.hold(FILE_TYPE)
    await test.submit(set(first, FILE_TYPE, 'file', picture('h2')))
    await test.restart()

    const seq = await test.submit({
      type: 'tasks/interrupt',
      payload: { component: first },
    })

    expect(test.runs(seq)).toEqual([{ component: first, name: 'run' }])
  })
})

describe('a pipeline entity that is disabled', () => {
  it('runs a stage that is out of date after the entity is enabled again', async () => {
    const test = await withStep()
    await test.submit(storeInputs().setEntityEnabled({ entity: shipIds.entity, enabled: false }))

    await test.submit(set(second, FLIP_TYPE, 'axis', 'x'))
    expect(test.view()?.stages[1].outOfDate).toBe(true)
    const seq = await test.submit(storeInputs().setEntityEnabled({ entity: shipIds.entity, enabled: true }))

    expect(test.runs(seq)).toEqual([{ component: second, name: 'run' }])
    expect(test.view()?.settled).toBe(true)
  })
})

describe('a changed code and the last try', () => {
  it('gives one new run after a failed run and a change of the code, and is not settled while it works', async () => {
    const test = await withStep()
    test.fail(FLIP_TYPE)
    await test.submit(set(second, FLIP_TYPE, 'axis', 'x'))
    test.succeed(FLIP_TYPE)
    test.hold(FLIP_TYPE)
    test.recode(FLIP_TYPE)

    const seq = await test.submit(unrelated())
    await test.submit(unrelated(2))

    expect(test.runs(seq)).toEqual([{ component: second, name: 'run' }])
    expect(test.view()?.settled).toBe(false)
  })

  it('gives one more run after update/reload when the run went to the old code', async () => {
    const test = await withStep()
    const old = test.value(second, 'made')
    test.recode(FLIP_TYPE)

    await test.submit(unrelated())
    await test.submit(unrelated(2))

    expect(test.runs()).toEqual([{ component: second, name: 'run' }])
    expect(test.value(second, 'made')).toBe(old)
    expect(test.view()?.stages[1].outOfDate).toBe(true)

    const seq = await test.reload()

    expect(test.runs(seq)).toEqual([{ component: second, name: 'run' }])
    expect(test.view()?.stages[1]).toMatchObject({ status: 'idle', outOfDate: false })
    expect(test.value(second, 'made')).not.toBe(old)
    expect(test.logs).toEqual([])
  })

  it('runs the fix after update/reload when the old code failed', async () => {
    const test = await withStep()
    const old = test.value(second, 'made')
    test.fail(FLIP_TYPE)
    test.recode(FLIP_TYPE)

    await test.submit(unrelated())

    expect(test.view()?.stages[1].status).toBe('failed')
    // The loaded script set is the one that failed.
    expect(test.view()?.settled).toBe(true)

    test.succeed(FLIP_TYPE)
    const seq = await test.reload()
    await test.submit(unrelated(2))

    expect(test.runs(seq)).toEqual([{ component: second, name: 'run' }])
    expect(test.view()?.stages[1]).toMatchObject({ status: 'idle', outOfDate: false })
    expect(test.value(second, 'made')).not.toBe(old)
  })

  it('gives no second run after update/reload-failed', async () => {
    const test = await withStep()
    const old = test.value(second, 'made')
    test.recode(FLIP_TYPE)
    await test.submit(unrelated())

    const seq = await test.failReload()
    await test.submit(unrelated(2))

    expect(test.runs(seq)).toEqual([])
    expect(test.runs()).toEqual([{ component: second, name: 'run' }])
    expect(test.value(second, 'made')).toBe(old)
  })

  it.each([
    ['a stage', FILE_TYPE, first, set(first, FILE_TYPE, 'file', picture('h2'))],
    ['the pipeline component', PIPELINE_TYPE, result, setSize(8, 8)],
  ])('gives a failed run of %s one more run after each update/reload', async (_, type, component, change) => {
    const test = await plain()
    test.fail(type)
    await test.submit(change)

    const seq = await test.reload()
    await test.submit(unrelated())

    expect(test.runs(seq)).toEqual([{ component, name: 'run' }])
    expect(test.view()?.settled).toBe(true)

    const again = await test.reload()

    expect(test.runs(again)).toEqual([{ component, name: 'run' }])
  })

  it.each([
    ['fails', { type: 'test/result', payload: { component: second, error: 'No.' } }],
    ['is interrupted', { type: 'tasks/interrupt', payload: { component: second } }],
    ['is stopped', stop(second)],
    ['succeeds', { type: 'test/result', payload: { component: second } }],
  ])('gives one more run when the run of the old code %s after update/reload', async (_, end) => {
    const test = await withStep()
    test.hold(FLIP_TYPE)
    test.recode(FLIP_TYPE)
    await test.submit(unrelated())
    await test.reload()

    const seq = await test.submit(end)
    await test.submit(unrelated(2))

    expect(test.runs(seq)).toEqual([{ component: second, name: 'run' }])
  })

  it('runs a stage that failed with the old code again after a rewind to the load', async () => {
    const test = await withStep()
    test.fail(FLIP_TYPE)
    await test.submit(set(second, FLIP_TYPE, 'axis', 'x'))
    test.succeed(FLIP_TYPE)
    const load = await test.reload()

    const seq = await test.submit({ type: REWIND_INPUT_TYPE, payload: { seq: load } })

    expect(test.runs(seq)).toEqual([{ component: second, name: 'run' }])
  })

  it('tries a component whose run the hub refused one more time after update/reload', async () => {
    const test = await plain({ refused: [FILE_TYPE] })
    await test.submit(set(first, FILE_TYPE, 'file', picture('h2')))

    await test.reload()
    await test.submit(unrelated())

    expect(test.logs).toHaveLength(2)
  })
})

describe('a change of the size runs only the pipeline component', () => {
  it('runs the pipeline component with the new size, and no stage', async () => {
    const test = await plain()

    const seq = await test.submit(setSize(8, 8))

    expect(test.runs(seq)).toEqual([{ component: result, name: 'run' }])
    expect(test.bytes()).toBe(picture(`${picture('h1')} at 8x8`))
    expect(test.view()?.settled).toBe(true)
  })

  it('sends no new run after a failed run at a size, until the size changes', async () => {
    const test = await plain()
    test.fail(PIPELINE_TYPE)
    await test.submit(setSize(8, 8))

    await test.submit(unrelated())

    expect(test.runs()).toHaveLength(1)
    expect(test.view()?.settled).toBe(true)

    await test.submit(setSize(4, 4))

    expect(test.runs()).toHaveLength(2)
  })

  it('sends no run for a size of the component of the product', async () => {
    const test = await plain()

    const seq = await test.submit(storeInputs('product').setField({ component: target, field: WIDTH_FIELD, value: 99 }))

    expect(test.sent(seq)).toEqual([])
  })
})

describe('no run that costs money starts without an action of a person', () => {
  it('starts no task after a restart with an interrupted run that costs money', async () => {
    const test = await manual()
    await test.submit(set(first, GENERATE_TYPE, 'axis', 'x'))
    test.hold(GENERATE_TYPE)
    await test.submit(send(first))
    await test.restart()

    const seq = await test.submit({ type: 'tasks/interrupt', payload: { component: first } })
    await test.restart()

    expect(test.runs()).toEqual([])
    expect(test.sent(seq)).toEqual([])
    expect(test.view()?.stages[0]).toMatchObject({ status: 'interrupted', outOfDate: true })
    expect(test.logs).toEqual([])
  })

  it('has its run of a stage with a secret refused by the hub', async () => {
    const test = await manual()

    expect(await test.submitAsReconciler(send(first))).toMatchObject({
      ok: false,
      problems: [{ message: 'The script Generate uses a secret. Only an action of a person starts its task.' }],
    })
  })
})

/**
 * An input that adds the image asset `a_2` with the picture.
 */
const addAsset = (bytes?: string): Input =>
  storeInputs('product').addAsset(imageAsset(uid('a', 2), uid('c', 20), bytes === undefined ? {} : { bytes }))

describe('each image asset gets a pipeline entity', () => {
  const imported = async () => {
    const test = await running({})
    const seq = await test.submit(addAsset(picture('hero')))
    return { test, seq }
  }

  it('makes a File stage and a pipeline component for an imported file, and nothing runs', async () => {
    const { test, seq } = await imported()

    expect(test.sent(seq).map((input) => input.type)).toEqual(['store/add-entity', 'store/set-field'])
    expect(test.view(uid('a', 2))).toMatchObject({
      settled: true,
      stages: [{ typeLabel: 'File', outOfDate: false }],
      result: { outOfDate: false },
    })
    expect(test.bytes(uid('a', 2))).toBe(picture('hero'))
    expect(test.copies).toEqual([picture('hero')])
    const view = test.view(uid('a', 2))
    expect(test.value(view?.result.component as Id, 'stages')).toEqual(view?.stages.map((stage) => stage.component))
  })

  it('sends no second entity after a different input', async () => {
    const { test } = await imported()

    const seq = await test.submit(unrelated())

    expect(test.sent(seq)).toEqual([])
    expect(test.state().workbench.entities).toHaveLength(2)
  })

  it('makes only the pipeline component for an asset with no picture, and runs it', async () => {
    const test = await running({})

    await test.submit(addAsset())

    expect(test.view(uid('a', 2))?.stages).toEqual([])
    expect(test.value(test.view(uid('a', 2))?.result.component as Id, 'stages')).toEqual([])
    expect(test.bytes(uid('a', 2))).toBe(picture('magenta'))
  })

  it('makes the entity at its start, also when the hub starts after the attach', async () => {
    const test = createTestHub({ ship: { stages: [], bytes: picture('hero') } })
    test.attach()
    await test.idle()

    test.hub.start()
    await test.idle()

    expect(test.view()?.stages.map((stage) => stage.typeLabel)).toEqual(['File'])
    expect(test.logs).toEqual([])
  })

  it('sends no input when the copy of the picture fails, logs one line, and tries again', async () => {
    const test = await running({})
    test.copyFailure.message = 'No bytes.'

    const seq = await test.submit(addAsset(picture('hero')))

    expect(test.sent(seq)).toEqual([])
    expect(test.logs).toEqual([expect.stringContaining('No bytes.')])

    test.copyFailure.message = undefined
    await test.submit(unrelated())

    expect(test.view(uid('a', 2))?.stages).toHaveLength(1)
  })
})

describe('a picture that changed outside its pipeline', () => {
  it('becomes the file of a plain image while the workbench runs', async () => {
    const test = await plain()

    const seq = await test.submit(setPicture(picture('edit')))

    expect(test.value(first, 'file')).toBe(picture('edit'))
    expect(test.bytes()).toBe(picture('edit'))
    expect(test.copies).toEqual([picture('edit')])
    expect(test.sent(seq)[0]).toEqual({
      type: 'store/set-field',
      payload: { component: first, field: test.fileField, value: picture('edit') },
    })
    expect(test.logs).toEqual([])
  })

  it('becomes the file of a plain image at the start', async () => {
    const test = await running({ ship: { stages: fileAndResult('h1'), bytes: picture('edit') } })

    expect(test.value(first, 'file')).toBe(picture('edit'))
    expect(test.bytes()).toBe(picture('edit'))
  })

  it('writes the result of an image with a step again, and logs the file of the asset', async () => {
    const test = await withStep()

    const seq = await test.submit(setPicture(picture('edit')))

    expect(test.sent(seq)).toEqual([
      {
        type: 'product/set-field',
        payload: { component: target, field: BYTES_FIELD, value: picture('h1') },
      },
    ])
    expect(test.bytes()).toBe(picture('h1'))
    expect(test.logs).toEqual([
      'wishem: the picture of assets/ship.png was changed outside its pipeline, and the result of the pipeline is written again',
    ])
  })

  it('takes the picture into the file of a list of one File stage, also with a component that is not listed', async () => {
    const [source, last] = fileAndResult('h1')
    const test = await running({
      ship: { stages: [source, stageComponent(FLIP_TYPE, second, { name: 'Flip' }), last], bytes: picture('edit') },
    })

    expect(test.value(first, 'file')).toBe(picture('edit'))
    expect(test.bytes()).toBe(picture('edit'))
  })

  it('writes the blank picture again for a pipeline with no stage', async () => {
    const test = await running({
      ship: { stages: [made(pipelineComponent({ stages: [], pushed: picture('b1') }))], bytes: picture('b1') },
    })

    await test.submit(setPicture(picture('edit')))

    expect(test.bytes()).toBe(picture('b1'))
    expect(test.logs).toHaveLength(1)
  })

  it('sends nothing when the file already holds the picture of the asset', async () => {
    const test = await plain()
    test.fail(PIPELINE_TYPE)
    await test.submit(setPicture(picture('edit')))

    const seq = await test.submit(unrelated())

    expect(test.sent(seq)).toEqual([])
    expect(
      test
        .sent()
        .filter((input) => input.type === 'store/set-field' && input.payload.field === fieldOf(FILE_TYPE, 'file')),
    ).toHaveLength(1)
    expect(test.bytes()).toBe(picture('edit'))
  })

  it('waits until the pipeline is settled', async () => {
    const test = await plain()
    test.hold(FILE_TYPE)
    await test.submit(set(first, FILE_TYPE, 'file', picture('h2')))

    const seq = await test.submit(setPicture(picture('edit')))

    expect(test.sent(seq)).toEqual([])
  })

  it('sends no input when the copy of the picture fails, and logs one line', async () => {
    const test = await plain()
    test.copyFailure.message = 'No bytes.'

    const seq = await test.submit(setPicture(picture('edit')))

    expect(test.sent(seq)).toEqual([])
    expect(test.logs).toEqual([expect.stringContaining('No bytes.')])
  })
})

describe('the rules hold after a rewind and an undo', () => {
  it('sends the feed again after a rewind to before it', async () => {
    const test = await manual()
    const output = await test.submit(set(first, GENERATE_TYPE, 'output', [item(picture('n1'))]))

    const seq = await test.submit({ type: REWIND_INPUT_TYPE, payload: { seq: output } })

    expect(test.sent(seq)).toEqual([feedOf(second, PICK_TYPE, [picture('n1')])])
  })

  it('feeds the stage after a hand edit of an output at its start', async () => {
    const items = [item(picture('g2'))]
    const test = await running({
      ship: {
        stages: [
          made(stageComponent(GENERATE_TYPE, first, { name: 'Generate', output: items, runs: items })),
          stageComponent(PICK_TYPE, second, { name: 'Pick', input: [item(picture('g1'))] }),
          made(pipelineComponent({ stages: [first, second], pushed: picture('g1') })),
        ],
        bytes: picture('g1'),
      },
    })

    expect(test.value(second, 'input')).toEqual(items)
  })

  it('runs a failed stage again after a rewind to before its failed result', async () => {
    const test = await plain()
    test.fail(FILE_TYPE)
    const changed = await test.submit(set(first, FILE_TYPE, 'file', picture('h2')))
    test.succeed(FILE_TYPE)

    const seq = await test.submit({ type: REWIND_INPUT_TYPE, payload: { seq: changed } })

    expect(test.runs(seq)).toEqual([
      { component: first, name: 'run' },
      { component: result, name: 'run' },
    ])
    expect(test.view()?.settled).toBe(true)

    await test.submit(setPicture(picture('edit')))

    expect(test.value(first, 'file')).toBe(picture('edit'))
    expect(test.bytes()).toBe(picture('edit'))
  })

  it('runs a failed pipeline component again after a rewind to before its failed result', async () => {
    const test = await plain()
    test.fail(PIPELINE_TYPE)
    const changed = await test.submit(setSize(8, 8))
    test.succeed(PIPELINE_TYPE)

    const seq = await test.submit({ type: REWIND_INPUT_TYPE, payload: { seq: changed } })

    expect(test.runs(seq)).toEqual([{ component: result, name: 'run' }])
    expect(test.view()?.settled).toBe(true)
  })

  it('sends no new run after a rewind to after the failed result', async () => {
    const test = await plain()
    test.fail(FILE_TYPE)
    await test.submit(set(first, FILE_TYPE, 'file', picture('h2')))
    test.succeed(FILE_TYPE)
    const later = await test.submit(unrelated())
    await test.submit(unrelated(2))

    const seq = await test.submit({ type: REWIND_INPUT_TYPE, payload: { seq: later } })

    expect(test.runs(seq)).toEqual([])
    expect(test.view()?.settled).toBe(true)
  })
})

describe('a rewind after a change of the code', () => {
  it('keeps the source hash that the failed run had, and runs the stage one time', async () => {
    const test = await withStep()
    test.fail(FLIP_TYPE)
    await test.submit(set(second, FLIP_TYPE, 'axis', 'x'))
    const later = await test.submit(unrelated())
    test.recode(FLIP_TYPE)
    test.hold(FLIP_TYPE)

    const seq = await test.submit({ type: REWIND_INPUT_TYPE, payload: { seq: later } })

    expect(test.runs(seq)).toEqual([{ component: second, name: 'run' }])
    expect(test.view()?.settled).toBe(false)
  })
})

describe('close', () => {
  it('sends no input after it', async () => {
    const test = createTestHub({ ship: { stages: fileAndResult('h1'), bytes: picture('h1') } })
    test.hub.start()
    const pipelines = test.attach()
    await pipelines.idle()
    const before = test.sent().length

    pipelines.close()
    await test.submit(set(first, FILE_TYPE, 'file', picture('h2')))
    await pipelines.idle()

    expect(test.sent()).toHaveLength(before)
  })
})

/**
 * The pipeline of `hero`: the stage `File` with the picture `name`, and the pipeline component.
 */
const heroPipeline = (name: string) => {
  const items = [item(picture(name))]
  return {
    bytes: picture(name),
    stages: [
      made(
        stageComponent(FILE_TYPE, heroIds.first, {
          name: 'File',
          file: picture(name),
          output: items,
          runs: items,
          run: 1,
        }),
      ),
      made(
        stageComponent(PIPELINE_TYPE, heroIds.result, {
          name: 'Result',
          target: heroIds.target,
          stages: [heroIds.first],
          input: items,
          output: items,
          run: 1,
          pushed: picture(name),
        }),
      ),
    ],
  }
}

const follow = (name: string, component: Id, held: string) => ({
  image: picture(held),
  notes: { name, follows: component },
})

const fixed = (name: string, held: string) => ({ image: picture(held), notes: { name, source: 'Generate 1.1' } })

/**
 * The pipeline of `ship` with one stage of the type, with the items in its reference setting.
 */
const shipWith = (type: Id, setting: string, references: readonly ReturnType<typeof follow | typeof fixed>[]) => {
  const items = [item(picture('s1'))]
  return {
    bytes: picture('s1'),
    stages: [
      made(stageComponent(type, first, { name: 'Draw', [setting]: [...references], output: items, runs: items })),
      made(pipelineComponent({ stages: [first], input: items, output: items, run: 1, pushed: picture('s1') })),
    ],
  }
}

const referencing = (type: Id, setting: string, references: readonly ReturnType<typeof follow | typeof fixed>[]) =>
  running({
    ship: { ...shipWith(type, setting, references), hero: heroPipeline('h1') },
    isPerson: (source) => source === 'test',
  })

const setHero = (name: string): Input => set(heroIds.first, FILE_TYPE, 'file', picture(name))

const isWriteOf = (payload: unknown, component: Id) =>
  (payload as { writes: { payload: { component: Id } }[] }).writes.some(
    (write) => write.payload.component === component,
  )

const writesOf = (sent: { type: string; payload: Record<string, unknown> }[], component: Id) =>
  sent.filter(
    ({ type, payload }) =>
      type === 'store/write-fields' &&
      (payload.writes as { payload: { component: Id; field: Id } }[]).some(
        (write) => write.payload.component === component,
      ),
  )

describe('a reference that follows a component gets its picture', () => {
  it('writes the new picture of the followed asset, and a stage that costs money waits', async () => {
    const test = await referencing(GENERATE_TYPE_OF_WISHEM, 'references', [
      follow('hero', heroIds.result, 'h1'),
      fixed('first try', 'a1'),
    ])
    expect(writesOf(test.sent(), first)).toEqual([])
    expect(test.view()?.stages[0].outOfDate).toBe(false)

    const seq = await test.submit(setHero('h2'))

    expect(writesOf(test.sent(seq), first)).toEqual([
      {
        type: 'store/write-fields',
        payload: {
          writes: [
            {
              type: 'set-field',
              payload: {
                component: first,
                field: fieldOf(GENERATE_TYPE_OF_WISHEM, 'references'),
                value: [follow('hero', heroIds.result, 'h2'), fixed('first try', 'a1')],
              },
            },
          ],
        },
      },
    ])
    expect(test.view()?.stages[0].outOfDate).toBe(true)
    expect(test.runs(seq).map(({ component }) => component)).not.toContain(first)
  })

  it('runs a stage that costs no money again, with a new settings part of its source hash', async () => {
    const test = await referencing(OVERLAY_TYPE, 'overlay', [follow('hero', heroIds.result, 'h1')])
    const before = (test.value(first, 'made') as string).split('/')

    const seq = await test.submit(setHero('h2'))

    expect(test.runs(seq).map(({ component }) => component)).toContain(first)
    const after = (test.value(first, 'made') as string).split('/')
    expect(after[0]).not.toBe(before[0])
    expect(after[1]).toBe(before[1])
  })

  it('writes each wrong item of a pipeline in one input', async () => {
    const test = await referencing(GENERATE_TYPE_OF_WISHEM, 'references', [
      follow('hero', heroIds.result, 'old'),
      follow('raw', heroIds.first, 'old'),
    ])

    expect(writesOf(test.sent(), first)).toHaveLength(1)
    expect(test.value(first, 'references')).toEqual([
      follow('hero', heroIds.result, 'h1'),
      follow('raw', heroIds.first, 'h1'),
    ])
  })

  it('keeps the item when the followed output has no picture', async () => {
    const test = await referencing(GENERATE_TYPE_OF_WISHEM, 'references', [follow('hero', heroIds.result, 'h1')])

    const seq = await test.submit(set(heroIds.result, PIPELINE_TYPE, 'output', []))

    expect(writesOf(test.sent(seq), first)).toEqual([])
    // A write that the hub refuses is only in the log.
    expect(test.logs).toEqual([])
    expect(test.value(first, 'references')).toEqual([follow('hero', heroIds.result, 'h1')])
  })

  it('keeps the item of an asset that is gone, and gives the problem', async () => {
    const test = await referencing(GENERATE_TYPE_OF_WISHEM, 'references', [follow('hero', heroIds.result, 'h1')])

    const seq = await test.submit(storeInputs('product').removeAsset(heroIds.asset))

    expect(writesOf(test.sent(seq), first)).toEqual([])
    expect(test.value(first, 'references')).toEqual([follow('hero', heroIds.result, 'h1')])
    expect(test.view()?.problems).toEqual(['The reference hero names an asset that is gone.'])
  })

  it('writes nothing for a gone item that setReferences keeps, and gives its problem', async () => {
    const test = await referencing(GENERATE_TYPE_OF_WISHEM, 'references', [follow('hero', heroIds.result, 'h1')])
    await test.submit(storeInputs('product').removeAsset(heroIds.asset))

    const plan = actions.setReferences(
      test.state(),
      { asset: shipIds.asset, stage: first, references: [{ name: 'stone', keep: 'hero' }] },
      () => '',
    )
    if (!plan.ok) {
      throw new Error(plan.problem)
    }
    const seq = await test.submit(plan.inputs[0])

    // `sent` has only the inputs of the reconciler.
    expect(writesOf(test.sent(seq), first)).toEqual([])
    expect(test.logs).toEqual([])
    expect(test.value(first, 'references')).toEqual([follow('stone', heroIds.result, 'h1')])
    expect(test.view()?.problems).toEqual(['The reference stone names an asset that is gone.'])
  })

  it('writes no item of a loop from a hand edit, and gives the problem of the loop in each pipeline', async () => {
    const items = [item(picture('h1'))]
    const test = await running({
      ship: {
        ...shipWith(GENERATE_TYPE_OF_WISHEM, 'references', [follow('hero', heroIds.result, 'old hero')]),
        hero: {
          bytes: picture('h1'),
          stages: [
            made(
              stageComponent(GENERATE_TYPE_OF_WISHEM, heroIds.first, {
                name: 'Draw',
                references: [follow('ship', result, 'old ship')],
                output: items,
                runs: items,
              }),
            ),
            made(
              stageComponent(PIPELINE_TYPE, heroIds.result, {
                name: 'Result',
                target: heroIds.target,
                stages: [heroIds.first],
                input: items,
                output: items,
                run: 1,
                pushed: picture('h1'),
              }),
            ),
          ],
        },
      },
      isPerson: (source) => source === 'test',
    })

    expect(writesOf(test.sent(), first)).toEqual([])
    expect(writesOf(test.sent(), heroIds.first)).toEqual([])
    expect(test.view()?.problems).toEqual([
      'The reference to assets/hero.png makes a loop: assets/ship.png → assets/hero.png → assets/ship.png.',
    ])
    expect(test.view(heroIds.asset)?.problems).toEqual([
      'The reference to assets/ship.png makes a loop: assets/hero.png → assets/ship.png → assets/hero.png.',
    ])
  })
})

describe('the stage type Asset gives the picture of a different asset', () => {
  /**
   * The pipeline of `ship` is the banner with the one stage `Asset`, which follows `hero`.
   */
  const banner = () => referencing(ASSET_TYPE, 'asset', [follow('hero', heroIds.result, 'h1')])

  it('runs again when the picture of the other asset changes, and gives the new picture', async () => {
    const test = await banner()

    const seq = await test.submit(setHero('h2'))

    expect(test.runs(seq).map(({ component }) => component)).toContain(first)
    expect(test.value(first, 'output')).toEqual([item(picture('h2'))])
    expect(test.bytes()).toBe(picture('h2'))
    expect(test.view()?.stages[0].outOfDate).toBe(false)
  })
})

describe('R4: the picture that gives the result has the note picked', () => {
  const noted = (name: string) => ({ ...item(picture(name)), notes: { run: 1, number: 1, picked: true } })

  it('gives the note to the picture of runs that the pipeline component takes', async () => {
    const test = await plain()

    expect(test.value(first, 'runs')).toEqual([noted('h1')])
  })

  it('takes the first of three inputs with no pick', async () => {
    const items = ['g1', 'g2', 'g3'].map((name, index) => ({
      image: picture(name),
      notes: { run: 1, number: index + 1 },
    }))
    const test = await running({
      ship: {
        stages: [
          made(stageComponent(GENERATE_TYPE, first, { name: 'Generate', output: items, runs: items })),
          made(pipelineComponent({ stages: [first], input: items, output: items, pushed: picture('g1') })),
        ],
        bytes: picture('g1'),
      },
    })

    expect(test.value(first, 'runs')).toEqual([
      { ...items[0], notes: { ...items[0].notes, picked: true } },
      items[1],
      items[2],
    ])
  })

  it('takes the pick of the pipeline component', async () => {
    const items = ['g1', 'g2', 'g3'].map((name, index) => ({
      image: picture(name),
      notes: { run: 1, number: index + 1 },
    }))
    const test = await running({
      ship: {
        stages: [
          made(stageComponent(GENERATE_TYPE, first, { name: 'Generate', output: items, runs: items })),
          made(
            pipelineComponent({
              stages: [first],
              input: items,
              output: items,
              pick: picture('g2'),
              pushed: picture('g2'),
            }),
          ),
        ],
        bytes: picture('g2'),
      },
    })

    expect(test.value(first, 'runs')).toEqual([
      items[0],
      { ...items[1], notes: { ...items[1].notes, picked: true } },
      items[2],
    ])
  })

  it('removes no note and sends no second input', async () => {
    const test = await plain()
    const seq = await test.submit(unrelated())

    expect(test.sent(seq)).toEqual([])
    expect(test.value(first, 'runs')).toEqual([noted('h1')])
  })
})
