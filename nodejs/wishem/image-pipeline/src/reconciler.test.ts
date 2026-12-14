import { storeInputs, TASKS_STOP, type FieldValue, type Id } from '@thrashplay/wishem-core'
import { REWIND_INPUT_TYPE, type Input } from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import { FILE_TYPE, RESULT_TYPE } from './ids.js'
import {
  BYTES_FIELD,
  createTestHub,
  fieldOf,
  fileAndResult,
  FLIP_TYPE,
  GENERATE_TYPE,
  HEIGHT_FIELD,
  imageAsset,
  item,
  made,
  PICK_TYPE,
  picture,
  resultStage,
  shipIds,
  stageComponent,
  uid,
  WIDTH_FIELD,
  type TestHubOptions,
} from './test/hub.js'

const { first, second, result, target } = shipIds

const set = (component: Id, type: Id, name: string, value: FieldValue): Input =>
  storeInputs().setField({ component, field: fieldOf(type, name), value })

const setPicture = (bytes: string, component: Id = target): Input =>
  storeInputs('product').setField({ component, field: BYTES_FIELD, value: bytes })

const setSize = (width: number, height: number): Input =>
  storeInputs('product').writeFields({
    writes: [
      { type: 'set-field', payload: { component: target, field: WIDTH_FIELD, value: width } },
      { type: 'set-field', payload: { component: target, field: HEIGHT_FIELD, value: height } },
    ],
  })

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
 * The stages `Generate` and `Pick`, which no rule runs, and the result stage, all current with the picture `g1`.
 */
const manual = () => {
  const items = [item(picture('g1'))]
  return running({
    ship: {
      stages: [
        made(stageComponent(GENERATE_TYPE, first, { name: 'Generate', output: items, runs: items })),
        made(stageComponent(PICK_TYPE, second, { name: 'Pick', input: items, output: items, runs: items })),
        made(resultStage({ input: items, output: items, pushed: picture('g1'), sized: '' })),
      ],
      bytes: picture('g1'),
    },
  })
}

describe('the input of a stage is the output of the stage before it', () => {
  it('feeds a new output with one input', async () => {
    const test = await manual()
    const images = [picture('n1'), picture('n2')]

    const seq = await test.submit(set(first, GENERATE_TYPE, 'output', images.map(item)))

    expect(test.sent(seq)).toEqual([feedOf(second, PICK_TYPE, images)])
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
    const moved = test.component(second)
    const before = test.hub.seq

    await test.submitAll([
      storeInputs().removeComponent({ component: second }),
      storeInputs().addComponent({ entity: shipIds.entity, component: moved, index: 0 }),
    ])

    expect(test.sent(before).filter((input) => input.type === 'store/write-fields')).toHaveLength(1)
    expect([second, first, result].map((id) => test.value(id, 'input'))).toEqual([
      [],
      [item(picture('p1'))],
      [item(picture('g1'))],
    ])
  })

  it('sends no input for an entity that is not a pipeline', async () => {
    const test = await manual()

    const seq = await test.submit(unrelated())

    expect(test.sent(seq)).toEqual([])
  })
})

describe('a stage that is out of date and does not cost money runs', () => {
  it('runs File, feeds the result stage, and runs it after a new file', async () => {
    const test = await plain()

    const seq = await test.submit(set(first, FILE_TYPE, 'file', picture('h2')))

    expect(test.runs(seq)).toEqual([
      { component: first, name: 'run' },
      { component: result, name: 'run', values: { size: '' } },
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
  })

  it('runs a stage again after a change of the code of its type', async () => {
    const test = await plain()
    test.recode(FILE_TYPE)

    const seq = await test.submit(unrelated())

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
    const test = await running({
      ship: {
        stages: [...fileAndResult('h1').slice(0, 1), stageComponent(FLIP_TYPE, second, { name: 'Flip' }, false)].concat(
          fileAndResult('h1').slice(1),
        ),
        bytes: picture('h1'),
      },
    })

    expect(test.sent()).toEqual([])
  })

  it('sends no new run after a failed run', async () => {
    const test = await plain()
    test.fail(FILE_TYPE)
    await test.submit(set(first, FILE_TYPE, 'file', picture('h2')))

    const seq = await test.submit(unrelated())

    expect(test.runs()).toEqual([{ component: first, name: 'run' }])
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

  it('runs at a mark that failed, after a later run succeeded', async () => {
    const test = await plain()
    test.fail(FILE_TYPE)
    await test.submit(set(first, FILE_TYPE, 'file', picture('h2')))
    test.succeed(FILE_TYPE)
    await test.submit(set(first, FILE_TYPE, 'file', picture('h3')))

    await test.submit(set(first, FILE_TYPE, 'file', picture('h2')))

    expect(test.bytes()).toBe(picture('h2'))
  })

  it('gives no other run to a result stage whose run failed at the current size', async () => {
    const test = await plain()
    test.fail(RESULT_TYPE)
    await test.submit(set(first, FILE_TYPE, 'file', picture('h2')))

    const seq = await test.submit(unrelated())

    expect(test.runs().filter((run) => run.component === result)).toHaveLength(1)
    expect(test.sent(seq)).toEqual([])
    expect(test.view()?.settled).toBe(true)
  })

  it('gives one run at the current size to a result stage whose run failed at an earlier size', async () => {
    const test = await plain()
    test.fail(RESULT_TYPE)
    await test.submit(set(first, FILE_TYPE, 'file', picture('h2')))

    const seq = await test.submit(setSize(8, 8))
    await test.submit(unrelated())

    expect(test.runs(seq)).toEqual([{ component: result, name: 'run', values: { size: '8x8' } }])
    expect(test.view()?.settled).toBe(true)
  })

  it('logs one line for a run that the hub refuses', async () => {
    const test = await plain({ refused: [FILE_TYPE] })

    await test.submit(set(first, FILE_TYPE, 'file', picture('h2')))

    expect(test.logs).toEqual([expect.stringContaining('has no script.')])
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

  it('makes the stages File and Result for an imported file, and no stage runs', async () => {
    const { test, seq } = await imported()

    expect(test.sent(seq).map((input) => input.type)).toEqual(['store/add-entity'])
    expect(test.view(uid('a', 2))).toMatchObject({
      settled: true,
      stages: [
        { typeLabel: 'File', outOfDate: false },
        { typeLabel: 'Result', outOfDate: false },
      ],
    })
    expect(test.bytes(uid('a', 2))).toBe(picture('hero'))
    expect(test.copies).toEqual([picture('hero')])
  })

  it('sends no second entity after a different input', async () => {
    const { test } = await imported()

    const seq = await test.submit(unrelated())

    expect(test.sent(seq)).toEqual([])
    expect(test.state().workbench.entities).toHaveLength(2)
  })

  it('makes only the result stage for an asset with no picture, and runs it', async () => {
    const test = await running({})

    await test.submit(addAsset())

    expect(test.view(uid('a', 2))?.stages.map((stage) => stage.typeLabel)).toEqual(['Result'])
    expect(test.bytes(uid('a', 2))).toBe(picture('magenta'))
  })

  it('makes the entity at its start, also when the hub starts after the attach', async () => {
    const test = createTestHub({ ship: { stages: [], bytes: picture('hero') } })
    test.attach()
    await test.idle()

    test.hub.start()
    await test.idle()

    expect(test.view()?.stages.map((stage) => stage.typeLabel)).toEqual(['File', 'Result'])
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

    expect(test.view(uid('a', 2))?.stages).toHaveLength(2)
  })
})

describe('the result stage runs when the size of the asset changes', () => {
  it('runs with the new size, and writes the picture', async () => {
    const test = await plain()

    const seq = await test.submit(setSize(8, 8))

    expect(test.runs(seq)).toEqual([{ component: result, name: 'run', values: { size: '8x8' } }])
    expect(test.bytes()).toBe(picture(`${picture('h1')} at 8x8`))
    expect(test.view()?.settled).toBe(true)
  })

  it('sends no other run after a failed run until the size changes', async () => {
    const test = await plain()
    test.fail(RESULT_TYPE)
    await test.submit(setSize(8, 8))

    await test.submit(unrelated())

    expect(test.runs()).toHaveLength(1)
    expect(test.view()?.settled).toBe(true)

    await test.submit(setSize(4, 4))

    expect(test.runs().map((run) => run.values)).toEqual([{ size: '8x8' }, { size: '4x4' }])
  })

  it('sends no other run after a person stops the run', async () => {
    const test = await plain()
    test.hold(RESULT_TYPE)
    await test.submit(setSize(8, 8))

    await test.submit({ type: TASKS_STOP, payload: { component: result } })
    await test.submit(unrelated())

    expect(test.runs()).toHaveLength(1)
    expect(test.view()?.settled).toBe(true)
  })
})

/**
 * The stages `File`, `Flip`, and the result stage, all current with the picture `h1`.
 */
const withStep = () => {
  const items = [item(picture('h1'))]
  const [source, last] = fileAndResult('h1')
  return running({
    ship: {
      stages: [
        source,
        made(stageComponent(FLIP_TYPE, second, { name: 'Flip', input: items, output: items, taken: items })),
        last,
      ],
      bytes: picture('h1'),
    },
  })
}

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

  it('sends nothing when the file already holds the picture of the asset', async () => {
    const test = await plain()
    test.fail(RESULT_TYPE)
    await test.submit(setPicture(picture('edit')))

    const seq = await test.submit(unrelated())

    expect(test.sent(seq)).toEqual([])
    expect(test.sent().filter((input) => input.type === 'store/set-field')).toHaveLength(1)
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
          made(resultStage({ pushed: picture('g1'), sized: '' })),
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
      { component: result, name: 'run', values: { size: '' } },
    ])
    expect(test.view()?.settled).toBe(true)

    await test.submit(setPicture(picture('edit')))

    expect(test.value(first, 'file')).toBe(picture('edit'))
    expect(test.bytes()).toBe(picture('edit'))
  })

  it('runs a failed result stage again after a rewind to before its failed result', async () => {
    const test = await plain()
    test.fail(RESULT_TYPE)
    const changed = await test.submit(setSize(8, 8))
    test.succeed(RESULT_TYPE)

    const seq = await test.submit({ type: REWIND_INPUT_TYPE, payload: { seq: changed } })

    expect(test.runs(seq)).toEqual([{ component: result, name: 'run', values: { size: '8x8' } }])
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

describe('close', () => {
  it('sends no input after it', async () => {
    const test = createTestHub({ ship: { stages: fileAndResult('h1'), bytes: picture('h1') } })
    test.hub.start()
    const pipelines = test.attach()
    await pipelines.idle()

    pipelines.close()
    await test.submit(set(first, FILE_TYPE, 'file', picture('h2')))
    await pipelines.idle()

    expect(test.sent()).toEqual([])
  })
})
