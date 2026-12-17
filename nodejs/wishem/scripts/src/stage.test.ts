import type { ImageItem } from '@thrashplay/wishem-core'
import { describe, expect, it } from 'vitest'
import { codeMark } from './stored-wish.js'
import { png } from './png.js'
import {
  PIPELINE_NOTES,
  RESERVED_NOTES,
  STAGE_FIELDS,
  stage,
  stageMark,
  type StageContext,
  type StageRequest,
} from './stage.js'
import { taskOptions } from './task.js'
import type { PropValue, StageSidecar } from './types.js'

type Make = Parameters<typeof stage>[0]
type Props = Record<string, PropValue>
interface Sidecar {
  props: readonly string[]
  stage?: StageSidecar
  code?: string
}

const CODE = 'fnv1a64-00000000000000c0'

const item = (image: string, notes: ImageItem['notes'] = {}): ImageItem => ({ image, notes })
const bytes = (...values: number[]) => new Uint8Array(values)

/**
 * A task context whose `put` gives the hash `h<byte><byte>…` of the bytes.
 */
const fakeContext = (values: Record<string, string | number | boolean> = {}, sidecar?: Sidecar) => {
  const puts: [number[], string][] = []
  const lookup = (name: string) => () => name
  const context = {
    sidecar,
    event: { type: 'run', values },
    self: { component: 'c_1', entity: 'e_1', componentType: 'ct_1' },
    entity: lookup('entity'),
    component: lookup('component'),
    components: lookup('components'),
    entitiesWith: lookup('entitiesWith'),
    assetComponent: lookup('assetComponent'),
    ref: (name: string) => ({ name }),
    bytes: {
      put: (data: Uint8Array, mediaType: string) => {
        puts.push([[...data], mediaType])
        return Promise.resolve(`h${data.join('.')}`)
      },
      get: () => Promise.resolve(undefined),
    },
    fetch: lookup('fetch'),
    secrets: { key: 'value' },
    signal: { aborted: false },
    progress: (message: string) => {
      progressed.push(message)
    },
  }
  const progressed: string[] = []
  return { context, puts, progressed }
}

/**
 * The sidecar of a script whose props are the keys of `props`.
 */
const sidecarOf = (props: Props, stageKey: Partial<StageSidecar> = {}): Sidecar => ({
  props: Object.keys(props),
  stage: stageKey,
  code: CODE,
})

const start = async (
  make: Make,
  props: Props,
  values?: Record<string, string | number | boolean>,
  sidecar: Sidecar = sidecarOf(props),
) => {
  const fake = fakeContext(values, sidecar)
  const run = stage(make).run as unknown as (props: Props, context: unknown) => Promise<Record<string, unknown>>
  return { ...fake, result: await run(props, fake.context) }
}

/**
 * The request that `make` gets for the props.
 */
const requestOf = async (props: Props, values?: Record<string, string | number | boolean>) => {
  let seen: StageRequest<object> | undefined
  await start(
    (request) => {
      seen = request
      return { pictures: [] }
    },
    props,
    values,
  )
  return seen
}

describe('stageMark', () => {
  const settings = { amount: 2, mode: 'x' }
  const input = [item('a'), item('b')]

  it('gives the mark of the settings, the mark of the input, and the code hash, with "/" between them', () => {
    expect(stageMark({ mode: 'x', amount: 2, input }, [], CODE)).toBe(
      `${codeMark('[["amount",2],["mode","x"]]')}/${codeMark('["a","b"]')}/${CODE}`,
    )
  })

  it('gives an empty code part with no code hash', () => {
    expect(stageMark({ input })).toBe(`${codeMark('[]')}/${codeMark('["a","b"]')}/`)
  })

  it('changes only the third part with the code hash', () => {
    const [settingsPart, inputPart] = stageMark({ ...settings, input }, [], CODE).split('/')
    expect(stageMark({ ...settings, input }, [], 'other').split('/')).toEqual([settingsPart, inputPart, 'other'])
  })

  it('gives null for a setting with no value, and no hash for no input', () => {
    expect(stageMark({ amount: undefined, input: undefined })).toBe(
      `${codeMark('[["amount",null]]')}/${codeMark('[]')}/`,
    )
  })

  it('does not change with a standard field or a name of state', () => {
    const standard = Object.fromEntries(STAGE_FIELDS.filter((name) => name !== 'input').map((name) => [name, 'other']))
    expect(stageMark({ ...settings, ...standard, input, pushed: 'now' }, ['pushed'])).toBe(
      stageMark({ ...settings, input }),
    )
  })

  it('does not change with the notes of the input', () => {
    expect(stageMark({ input: [item('a', { run: 1 })] })).toBe(stageMark({ input: [item('a')] }))
  })
})

describe('the standard fields and the reserved notes', () => {
  it('gives the reserved notes that make cannot give', () => {
    expect(PIPELINE_NOTES).toEqual(['run', 'number', 'picked', 'dropped', 'name', 'follows', 'source', 'criteria'])
  })

  it('gives the names', () => {
    expect(STAGE_FIELDS).toEqual(['name', 'input', 'output', 'runs', 'run', 'made', 'taken', 'problem', 'spent'])
    expect(RESERVED_NOTES).toEqual([
      'run',
      'number',
      'picked',
      'price',
      'prompt',
      'from',
      'references',
      'name',
      'follows',
      'source',
      'dropped',
      'criteria',
    ])
  })
})

describe('stage', () => {
  it('gives a script with one task handler, for run, and none for changed', () => {
    const script = stage(() => ({ pictures: [] }))
    expect(Object.keys(script)).toEqual(['run'])
    expect(taskOptions(script.run)).toEqual({ timeLimit: 120, partial: true })
  })

  it('gives the time limit of the options to the task', () => {
    const script = stage(() => ({ pictures: [] }), { timeLimit: 600 })
    expect(taskOptions(script.run)).toEqual({ timeLimit: 600, partial: true })
  })

  it('sets partial also when the options give partial false', () => {
    expect(taskOptions(stage(() => ({ pictures: [] }), { partial: false }).run)?.partial).toBe(true)
  })

  it('gives a label to each picture of runs and none to a picture of the input', async () => {
    const held = item('a', { run: 1, number: 2 })
    const request = await requestOf({ name: 'Flip 2', input: [held], runs: [held], run: 1 })
    expect(request?.runs).toStrictEqual([{ image: 'a', label: 'Flip 2 1.2', notes: held.notes }])
    expect(request?.input).toStrictEqual([{ image: 'a', notes: held.notes }])
  })

  it('gives make the input, the settings, the values, the runs, and the number of the run', async () => {
    const request = await requestOf(
      {
        name: 'Flip',
        input: [item('a', { run: 3, number: 2 })],
        output: [],
        runs: [item('b', { run: 1, number: 2 }), item('c')],
        run: 4,
        made: 'x',
        taken: [],
        problem: 'x',
        spent: 1,
        amount: 2,
        pushed: 'y',
      },
      { mode: 'soft' },
    )
    expect(request).toEqual({
      input: [{ image: 'a', notes: { run: 3, number: 2 } }],
      settings: { amount: 2, pushed: 'y' },
      values: { mode: 'soft' },
      runs: [
        { image: 'b', label: 'Flip 1.2', notes: { run: 1, number: 2 } },
        { image: 'c', notes: {} },
      ],
      run: 5,
      add: false,
    })
  })

  it('gives empty lists and the run 1 to a new stage', async () => {
    expect(await requestOf({ name: 'Flip', input: undefined, runs: undefined, run: undefined })).toEqual({
      input: [],
      settings: {},
      values: {},
      runs: [],
      run: 1,
      add: false,
    })
  })

  it('gives make the model of the task context, and no model with none', async () => {
    const model = { criteriaMark: 'none', ask: () => Promise.resolve({ text: '', tokens: 0 }) }
    let seen: StageContext | undefined
    await start((_request, stageContext) => {
      seen = stageContext
      return { pictures: [] }
    }, {})
    expect(seen !== undefined && 'model' in seen).toBe(false)

    const fake = fakeContext({}, sidecarOf({}))
    const run = stage((_request, stageContext) => {
      seen = stageContext
      return { pictures: [] }
    }).run as unknown as (props: Props, context: unknown) => Promise<unknown>
    await run({}, { ...fake.context, model })
    expect(seen?.model).toBe(model)
  })

  it('gives make the context of a stage', async () => {
    let seen: StageContext | undefined
    const { context, progressed } = await start((_request, stageContext) => {
      seen = stageContext
      stageContext.progress('Start')
      return { pictures: [] }
    }, {})

    expect(seen?.self).toBe(context.self)
    expect(seen?.bytes).toBe(context.bytes)
    expect(seen?.fetch).toBe(context.fetch)
    expect(seen?.secrets).toBe(context.secrets)
    expect(seen?.signal).toBe(context.signal)
    expect(seen?.png).toBe(png)
    expect(seen?.ref('target')).toEqual({ name: 'target' })
    expect([
      seen?.entity('e'),
      seen?.component('c'),
      seen?.components('e', 't'),
      seen?.entitiesWith('t'),
      seen?.assetComponent('a', 't'),
    ]).toEqual(['entity', 'component', 'components', 'entitiesWith', 'assetComponent'])
    expect(progressed).toEqual(['Start'])
  })
})

describe('the result of a run', () => {
  const input = [item('a'), item('b')]

  it('writes the pictures of a stage that flips each picture', async () => {
    const props = { name: 'Flip', input, amount: 2 }
    const { result, puts } = await start(
      () => ({ pictures: [{ image: bytes(1) }, { image: bytes(2), mediaType: 'image/webp' }] }),
      props,
    )
    const items = [item('h1', { run: 1, number: 1 }), item('h2', { run: 1, number: 2 })]

    expect(puts).toEqual([
      [[1], 'image/png'],
      [[2], 'image/webp'],
    ])
    expect(result).toStrictEqual({
      output: items,
      runs: items,
      run: 1,
      made: stageMark(props, [], CODE),
      taken: input,
      problem: undefined,
    })
  })

  it('adds the notes of make to a new item', async () => {
    const { result } = await start(() => ({ pictures: [{ image: bytes(1), notes: { frame: 3 } }] }), {})
    expect(result.output).toEqual([item('h1', { frame: 3, run: 1, number: 1 })])
  })

  it('keeps the item and the label of a hash that runs holds, and numbers only the new items', async () => {
    const held = item('h1', { run: 1, number: 1 })
    const { result } = await start(
      () => ({ pictures: [{ image: bytes(1), notes: { frame: 1 } }, { image: bytes(2) }] }),
      { runs: [held], run: 1 },
    )
    const next = item('h2', { run: 2, number: 1 })
    expect(result.output).toEqual([held, next])
    expect(result.runs).toEqual([held, next])
  })

  it('keeps one item in runs and in output for a hash that make gives two times', async () => {
    const { result } = await start(
      () => ({ pictures: [{ image: bytes(1) }, { image: bytes(2) }, { image: bytes(1) }] }),
      {},
    )
    const items = [item('h1', { run: 1, number: 1 }), item('h2', { run: 1, number: 2 })]
    expect(result.runs).toEqual(items)
    expect(result.output).toEqual(items)
  })

  it('keeps one item in output for a picture of the old output that a run adds again', async () => {
    const held = item('h1', { run: 1, number: 1 })
    const { result } = await start(
      () => ({ pictures: [{ image: bytes(1) }] }),
      { output: [held], runs: [held], run: 1 },
      { add: true },
    )
    expect(result.output).toEqual([held])
  })

  it('takes the hash of a picture of the input or of the runs', async () => {
    const held = item('r', { run: 1, number: 1 })
    const { result, puts } = await start(() => ({ pictures: [{ image: 'a' }, { image: 'r' }] }), {
      input,
      runs: [held],
      run: 1,
    })
    const taken = item('a', { run: 2, number: 1 })
    expect(puts).toEqual([])
    expect(result.output).toEqual([taken, held])
    expect(result.runs).toEqual([held, taken])
  })

  it('fails for a hash that is not a picture of the stage', async () => {
    await expect(start(() => ({ pictures: [{ image: 'sha256-other' }] }), { input })).rejects.toThrow(
      'The picture sha256-other is not a picture of this stage.',
    )
  })
})

describe('a run that replaces or adds', () => {
  const old = [1, 2, 3, 4].map((number) => item(`h${number}`, { run: 1, number }))
  const four = () => ({ pictures: [5, 6, 7, 8].map((value) => ({ image: bytes(value) })) })
  const added = [5, 6, 7, 8].map((value, index) => item(`h${value}`, { run: 2, number: index + 1 }))

  it('adds one more batch after the old output for the value add', async () => {
    let add: boolean | undefined
    const { result } = await start(
      (request) => {
        add = request.add
        return four()
      },
      { output: old, runs: old, run: 1 },
      { add: true },
    )
    expect(add).toBe(true)
    expect(result.output).toEqual([...old, ...added])
  })

  it.each([
    ['no value add', {}],
    ['the value add false', { add: false }],
    ['the value add "true"', { add: 'true' }],
  ])('replaces the output for %s', async (_label, values) => {
    const { result } = await start(four, { output: old, runs: old, run: 1 }, values)
    expect(result.output).toEqual(added)
    expect(result.runs).toEqual([...old, ...added])
  })

  it('gives make the full input when the input of a stage with no each grows', async () => {
    const taken = [item('a'), item('b')]
    const input = [...taken, item('c'), item('d')]
    const request = await requestOf({ input, taken })
    expect(request?.input.map((picture) => picture.image)).toEqual(['a', 'b', 'c', 'd'])
    expect(request?.add).toBe(false)
  })
})

describe('the other writes of a run', () => {
  it('adds the price to the field spent', async () => {
    const { result } = await start(() => ({ pictures: [], spent: 0.08 }), { spent: 0.16 })
    expect(result.spent).toBe(0.24)
  })

  it('writes the price of the first run', async () => {
    const { result } = await start(() => ({ pictures: [], spent: 0.08 }), {})
    expect(result.spent).toBe(0.08)
  })

  it('writes no spent with no price', async () => {
    const { result } = await start(() => ({ pictures: [] }), { spent: 0.16 })
    expect('spent' in result).toBe(false)
  })

  it('writes the settings and the state of write, and the writes of through', async () => {
    const through = { target: { width: 4 } }
    const { result } = await start(() => ({ pictures: [], write: { pushed: 'now' }, through }), {})
    expect(result.pushed).toBe('now')
    expect(result.through).toEqual(through)
  })

  it('gives made the mark of the props after the writes of write', async () => {
    const input = [item('a')]
    const { result } = await start(() => ({ pictures: [], write: { seed: 3, note: undefined } }), {
      input,
      seed: 2,
      note: 'x',
    })

    expect(result.made).toBe(stageMark({ input, seed: 3, note: undefined }, [], CODE))
  })

  it('clears a field with null in write and in through', async () => {
    const input = [item('a')]
    const { result } = await start(
      () => ({ pictures: [], write: { seed: null, note: 'y' }, through: { target: { width: null, height: 4 } } }),
      { input, seed: 2, note: 'x' },
    )

    expect(Object.keys(result)).toContain('seed')
    expect(result.seed).toBeUndefined()
    expect(result.note).toBe('y')
    expect(result.through).toStrictEqual({ target: { width: undefined, height: 4 } })
    expect(result.made).toBe(stageMark({ input, seed: undefined, note: 'y' }, [], CODE))
  })

  it('writes no through with none', async () => {
    const { result } = await start(() => ({ pictures: [] }), {})
    expect('through' in result).toBe(false)
  })
})

describe('a dropped picture', () => {
  const input = [item('a', { run: 1, number: 1 }), item('b', { run: 1, number: 2 })]
  const dropped = [{ image: 'b', reason: 'fills 40 % of the frame' }]

  it('stays in runs with the note dropped, and is not in the output', async () => {
    const { result } = await start(() => ({ pictures: [{ image: 'a' }], dropped }), { input })
    const passed = item('a', { run: 1, number: 1 })
    expect(result.output).toEqual([passed])
    expect(result.runs).toEqual([passed, item('b', { run: 1, number: 2, dropped: 'fills 40 % of the frame' })])
  })

  it('numbers a dropped picture after the pictures of the run', async () => {
    const { result } = await start(() => ({ pictures: [{ image: 'a' }], dropped }), { input, run: 2 })
    expect(result.runs).toEqual([
      item('a', { run: 3, number: 1 }),
      item('b', { run: 3, number: 2, dropped: 'fills 40 % of the frame' }),
    ])
  })

  it('gets the note dropped on the item that runs holds', async () => {
    const held = item('b', { run: 1, number: 7 })
    const { result } = await start(() => ({ pictures: [], dropped }), { input, runs: [held], run: 1 })
    expect(result.runs).toEqual([item('b', { run: 1, number: 7, dropped: 'fills 40 % of the frame' })])
  })

  it('is not in the output also when make gives it as a picture', async () => {
    const { result } = await start(() => ({ pictures: [{ image: 'b' }], dropped }), { input })
    expect(result.output).toEqual([])
  })

  it('fails for a hash that is not a picture of the input, with no put', async () => {
    const props = { input, runs: [item('r')] }
    const fake = fakeContext({}, sidecarOf(props))
    const run = stage(() => ({ pictures: [{ image: bytes(1) }], dropped: [{ image: 'r', reason: 'x' }] }))
      .run as unknown as (props: Props, context: unknown) => Promise<unknown>

    await expect(run(props, fake.context)).rejects.toThrow('The picture r is not a picture of this stage.')
    expect(fake.puts).toEqual([])
  })

  it('loses the note dropped when it passes in a later run, and keeps its label', async () => {
    const held = item('a', { run: 1, number: 7, dropped: 'too small' })
    const { result } = await start(() => ({ pictures: [{ image: 'a' }] }), { input, runs: [held], run: 1 })
    const passed = item('a', { run: 1, number: 7 })
    expect(result.output).toStrictEqual([passed])
    expect(result.runs).toStrictEqual([passed])
  })

  it('replaces the notes of make of an item in runs when the outcome has renote, and keeps its reserved notes', async () => {
    const held = item('a', { run: 1, number: 7, name: 'hero', score: 50, spread: 2, problem: 'old' })
    const { result } = await start(() => ({ pictures: [{ image: 'a', notes: { score: 80 } }], renote: true }), {
      input,
      runs: [held],
      run: 1,
    })
    const renoted = item('a', { run: 1, number: 7, name: 'hero', score: 80 })
    expect(result.output).toStrictEqual([renoted])
    expect(result.runs).toStrictEqual([renoted])
  })

  it('refreshes the old output item of a run that adds when the outcome has renote', async () => {
    const held = item('a', { run: 1, number: 7, name: 'hero', score: 50, spread: 2 })
    const { result } = await start(
      () => ({ pictures: [{ image: 'a', notes: { score: 80 } }], renote: true }),
      { input, output: [held], runs: [held], run: 1 },
      { add: true },
    )
    const renoted = item('a', { run: 1, number: 7, name: 'hero', score: 80 })
    expect(result.output).toStrictEqual([renoted])
    expect(result.runs).toStrictEqual([renoted])
  })

  it('keeps the old notes with no renote', async () => {
    const held = item('a', { run: 1, number: 7, name: 'hero', score: 50 })
    const { result } = await start(() => ({ pictures: [{ image: 'a', notes: { score: 80 } }] }), {
      input,
      runs: [held],
      run: 1,
    })
    expect(result.output).toStrictEqual([held])
    expect(result.runs).toStrictEqual([held])
  })

  it('gets the notes of make when it passes in a later run, and keeps its label', async () => {
    const held = item('a', { run: 1, number: 7, name: 'hero', dropped: 'too small' })
    const { result } = await start(() => ({ pictures: [{ image: 'a', notes: { check: 'pass' } }] }), {
      input,
      runs: [held],
      run: 1,
    })
    const passed = item('a', { run: 1, number: 7, name: 'hero', check: 'pass' })
    expect(result.output).toStrictEqual([passed])
    expect(result.runs).toStrictEqual([passed])
  })

  it('leaves the old output of a run that adds', async () => {
    const [a, b] = input
    const { result } = await start(
      () => ({ pictures: [], dropped }),
      { input, output: [a, b], runs: [a, b], run: 1 },
      { add: true },
    )
    expect(result.output).toEqual([a])
  })
})

describe('the outcomes of make', () => {
  it('writes an empty output for no picture', async () => {
    const { result } = await start(() => ({ pictures: [] }), { output: [item('a')], runs: [item('a')], run: 1 })
    expect(result).toMatchObject({ output: [], runs: [item('a')], run: 2, made: stageMark({}, [], CODE) })
  })

  it('writes a part of the pictures and the problem', async () => {
    const problem = '1 of 2 pictures was made: The service answered 500.'
    const { result } = await start(() => ({ pictures: [{ image: bytes(1) }], problem }), {})
    expect(result.output).toHaveLength(1)
    expect(result.problem).toBe(problem)
  })

  it.each(PIPELINE_NOTES)('fails for the reserved note %s, with no put', async (name) => {
    const fake = fakeContext({}, sidecarOf({}))
    const run = stage(() => ({
      pictures: [{ image: bytes(1) }, { image: bytes(2), notes: { [name]: 1 } }],
    })).run as unknown as (props: Props, context: unknown) => Promise<unknown>

    await expect(run({}, fake.context)).rejects.toThrow(`The note "${name}" is reserved.`)
    expect(fake.puts).toEqual([])
  })

  it('gives a new item the notes with a fixed meaning', async () => {
    const notes = { prompt: 'a red ship', price: 0.08, references: 'hull', from: 'Generate 1.1' }
    const { result } = await start(() => ({ pictures: [{ image: bytes(1), notes }] }), {})
    expect(result.output).toEqual([item('h1', { ...notes, run: 1, number: 1 })])
  })

  it('fails with the error of make', async () => {
    await expect(
      start(() => {
        throw new Error('The file is not a PNG.')
      }, {}),
    ).rejects.toThrow('The file is not a PNG.')
  })
})

describe('the sidecar of the script', () => {
  it('fails with no sidecar, and writes nothing', async () => {
    const fake = fakeContext({})
    let calls = 0
    const run = stage(() => {
      calls += 1
      return { pictures: [{ image: bytes(1) }] }
    }).run as unknown as (props: Props, context: unknown) => Promise<unknown>

    await expect(run({}, fake.context)).rejects.toThrow('The script has no key stage in its sidecar.')
    expect(calls).toBe(0)
    expect(fake.puts).toEqual([])
  })

  it('reads no key stage as an empty object: no prop is state, and the stage has no each', async () => {
    const props = { input: [item('a'), item('b')], taken: [item('a')], pushed: 'now' }
    let given: readonly string[] | undefined
    const { result } = await start(
      (request) => {
        given = request.input.map((picture) => picture.image)
        return { pictures: [] }
      },
      { ...props, made: stageMark({ input: [item('a')], pushed: 'now' }, [], CODE) },
      undefined,
      { props: ['input', 'pushed'], code: CODE },
    )

    expect(given).toEqual(['a', 'b'])
    expect(result.made).toBe(`${codeMark('[["pushed","now"]]')}/${codeMark('["a","b"]')}/${CODE}`)
  })

  it('writes the mark of the prop names of the sidecar, with no standard field and no name of state', async () => {
    const props = { name: 'Result', input: [item('a')], output: [item('b')], amount: 2, pushed: 'now' }
    const { result } = await start(() => ({ pictures: [] }), props, undefined, {
      props: ['name', 'input', 'output', 'amount', 'pushed', 'unset'],
      stage: { state: ['pushed'] },
      code: CODE,
    })
    expect(result.made).toBe(`${codeMark('[["amount",2],["unset",null]]')}/${codeMark('["a"]')}/${CODE}`)
  })
})

describe('a stage with each', () => {
  const [a, b, c, d] = ['a', 'b', 'c', 'd'].map((image) => item(image))
  const passed = ['a', 'b'].map((image, index) => item(image, { run: 1, number: index + 1 }))
  const next = ['c', 'd'].map((image, index) => item(image, { run: 2, number: index + 1 }))
  const before = (input: ImageItem[], settings: Props = { amount: 2 }): Props => ({
    name: 'Filter',
    amount: 2,
    input,
    taken: [a, b],
    output: passed,
    runs: passed,
    run: 1,
    made: stageMark({ ...settings, input: [a, b] }, [], CODE),
  })

  const filter = async (props: Props, each = true, values: Record<string, string | number | boolean> = {}) => {
    let request: StageRequest<object> | undefined
    const { result } = await start(
      (seen) => {
        request = seen
        return { pictures: seen.input.map(({ image }) => ({ image })) }
      },
      props,
      values,
      sidecarOf(props, { each }),
    )
    return { result, given: request?.input.map((picture) => picture.image), add: request?.add }
  }

  describe('with the model service', () => {
    const model = (criteriaMark: string) => ({
      criteriaMark,
      ask: () => Promise.resolve({ text: '', tokens: 0 }),
    })
    const scored = (criteria?: string) =>
      ['a', 'b'].map((image, index) =>
        item(image, { run: 1, number: index + 1, ...(criteria === undefined ? {} : { criteria }) }),
      )
    const judge = async (props: Props, criteriaMark: string | undefined) => {
      let request: StageRequest<object> | undefined
      const fake = fakeContext({}, sidecarOf(props, { each: true }))
      const run = stage((seen) => {
        request = seen
        return { pictures: seen.input.map(({ image }) => ({ image, notes: { score: 1 } })), renote: true }
      }).run as unknown as (props: Props, context: unknown) => Promise<Record<string, unknown>>
      const result = await run(props, {
        ...fake.context,
        ...(criteriaMark === undefined ? {} : { model: model(criteriaMark) }),
      })
      return { result, given: request?.input.map((picture) => picture.image), add: request?.add }
    }
    const held = (held: readonly ImageItem[]): Props => ({ ...before([a, b, c, d]), output: held, runs: held })

    it('gives each item of the run the criteria note of the model, and a stage with no model none', async () => {
      const { result } = await judge(before([a, b]), 'm1')
      expect((result.runs as ImageItem[]).map((each) => each.notes.criteria)).toEqual(['m1', 'm1'])
      const none = await judge(before([a, b]), undefined)
      expect((none.result.runs as ImageItem[]).some((each) => 'criteria' in each.notes)).toBe(false)
    })

    it('gives make only the new pictures when each taken item has the criteria note of the model', async () => {
      const { given, add, result } = await judge(held(scored('m1')), 'm1')
      expect(given).toEqual(['c', 'd'])
      expect(add).toBe(true)
      expect((result.output as ImageItem[]).map((each) => each.notes.criteria)).toEqual(['m1', 'm1', 'm1', 'm1'])
    })

    it.each([
      ['a different criteria note', scored('m0')],
      ['no criteria note', scored()],
    ])('gives make the full input when a taken item has %s', async (_label, items) => {
      const { given, add, result } = await judge(held(items), 'm1')
      expect(given).toEqual(['a', 'b', 'c', 'd'])
      expect(add).toBe(false)
      expect((result.output as ImageItem[]).map((each) => each.notes.criteria)).toEqual(['m1', 'm1', 'm1', 'm1'])
    })
  })

  it('gives make only the new pictures, and adds to the output', async () => {
    const { result, given, add } = await filter(before([a, b, c, d]))
    expect(given).toEqual(['c', 'd'])
    expect(add).toBe(true)
    expect(result.output).toEqual([...passed, ...next])
    expect(result.runs).toEqual([...passed, ...next])
    expect(result.taken).toEqual([a, b, c, d])
    expect(result.made).toBe(stageMark({ amount: 2, input: [a, b, c, d] }, [], CODE))
  })

  it('gives make no picture and keeps the output when the input holds no new picture', async () => {
    const { result, given } = await filter(before([b, a]))
    expect(given).toEqual([])
    expect(result.output).toEqual(passed)
  })

  it('gives make the full input and replaces the output after a changed setting', async () => {
    const { result, given, add } = await filter(before([a, b, c, d], { amount: 1 }))
    expect(given).toEqual(['a', 'b', 'c', 'd'])
    expect(add).toBe(false)
    expect(result.output).toEqual([...passed, ...next])
    expect(result.output).toHaveLength(4)
  })

  it.each([
    ['an other code hash', stageMark({ amount: 2, input: [a, b] }, [], 'fnv1a64-00000000000000c1')],
    ['no code part', stageMark({ amount: 2, input: [a, b] }).slice(0, -1)],
  ])('gives make the full input and replaces the output when made has %s', async (_label, made) => {
    const { result, given, add } = await filter({ ...before([a, b, c, d]), made })
    expect(given).toEqual(['a', 'b', 'c', 'd'])
    expect(add).toBe(false)
    expect(result.output).toHaveLength(4)
    expect(result.made).toBe(stageMark({ amount: 2, input: [a, b, c, d] }, [], CODE))
  })

  it('gives make the full input and replaces the output when a picture of taken left the input', async () => {
    const { result, given, add } = await filter(before([a, c]))
    expect(given).toEqual(['a', 'c'])
    expect(add).toBe(false)
    expect(result.output).toEqual([passed[0], item('c', { run: 2, number: 1 })])
  })

  it('gives make the full input on the first run', async () => {
    const { given, add } = await filter({ name: 'Filter', input: [a, b] })
    expect(given).toEqual(['a', 'b'])
    expect(add).toBe(false)
  })

  it('gives make the full input of a stage with no each that grows', async () => {
    const { given, add } = await filter(before([a, b, c, d]), false)
    expect(given).toEqual(['a', 'b', 'c', 'd'])
    expect(add).toBe(false)
  })

  it.each([
    ['with no value', {}],
    ['also with the value add', { add: true }],
  ])(
    'gives make each picture and keeps only the pictures of the run after a changed setting, %s',
    async (_l, values) => {
      const { result, given, add } = await filter(before([c, d], { amount: 1 }), true, values)
      expect(given).toEqual(['c', 'd'])
      expect(add).toBe(false)
      expect(result.output).toEqual(next)
    },
  )

  it('replaces for the value add when a picture of taken left the input', async () => {
    const { result, given, add } = await filter(before([a, c]), true, { add: true })
    expect(given).toEqual(['a', 'c'])
    expect(add).toBe(false)
    expect(result.output).toEqual([passed[0], item('c', { run: 2, number: 1 })])
  })

  it('gives make only the new pictures also with the value add', async () => {
    const { result, given, add } = await filter(before([a, b, c, d]), true, { add: true })
    expect(given).toEqual(['c', 'd'])
    expect(add).toBe(true)
    expect(result.output).toEqual([...passed, ...next])
  })
})

describe('the pictures that a run did not handle', () => {
  const [a, b] = [item('a'), item('b')]
  const problem = '1 of 2 pictures was made: The service answered 500.'

  /**
   * One run whose `make` passes each picture that it gets, but the pictures of `failed`.
   */
  const run = async (props: Props, failed: readonly string[], each = true) => {
    let request: StageRequest<object> | undefined
    const { result } = await start(
      (seen) => {
        request = seen
        const pictures = seen.input.filter(({ image }) => !failed.includes(image))
        return {
          pictures: pictures.map(({ image }) => ({ image })),
          ...(failed.length === 0 ? {} : { failed, problem }),
        }
      },
      props,
      {},
      sidecarOf(props, { each }),
    )
    return {
      result,
      props: { ...props, ...(result as Props) },
      given: request?.input.map((picture) => picture.image),
      add: request?.add,
    }
  }
  const imagesOf = (value: unknown) => (value as readonly ImageItem[]).map((entry) => entry.image)
  const fresh: Props = {
    name: 'Filter',
    input: [a, b],
    output: undefined,
    runs: undefined,
    run: undefined,
    made: undefined,
    taken: undefined,
  }

  it('gives a failed picture of a filter to make again, and keeps the output', async () => {
    const first = await run(fresh, ['b'])
    expect(first.result.taken).toEqual([a])
    expect(first.result.problem).toBe(problem)

    const second = await run(first.props, [])
    expect(second.given).toEqual(['b'])
    expect(second.add).toBe(true)
    expect(imagesOf(second.result.output)).toEqual(['a', 'b'])
    expect(second.result.taken).toEqual([a, b])
    expect(second.result.problem).toBeUndefined()
  })

  it('gives a picture that fails two times to make a third time', async () => {
    const first = await run(fresh, ['b'])
    const second = await run(first.props, ['b'])
    expect(second.result.taken).toEqual([a])
    expect(second.result.problem).toBe(problem)
    expect((await run(second.props, [])).given).toEqual(['b'])
  })

  it('gives each picture again when each picture failed', async () => {
    const first = await run(fresh, ['a', 'b'])
    expect(first.result.taken).toEqual([])
    expect((await run(first.props, [])).given).toEqual(['a', 'b'])
  })

  it('leaves a failed picture out of taken of a stage with no each', async () => {
    const { result } = await run(fresh, ['b'], false)
    expect(result.taken).toEqual([a])
  })

  it.each([
    ['is not a picture of the stage', 'other', { input: [a, b] }],
    ['is in runs and not in the input', 'r', { input: [a], runs: [item('r')] }],
    [
      'is a taken picture that make did not get',
      'a',
      { input: [a, b], taken: [a], made: stageMark({ input: [a] }, [], CODE) },
    ],
  ])('fails for a hash of failed that %s, with no put', async (_label, image, props: Props) => {
    const fake = fakeContext({}, sidecarOf(props, { each: true }))
    const script = stage(() => ({ pictures: [{ image: bytes(1) }], failed: [image] })).run as unknown as (
      props: Props,
      context: unknown,
    ) => Promise<unknown>

    await expect(script(props, fake.context)).rejects.toThrow(`The picture ${image} is not a picture of this stage.`)
    expect(fake.puts).toEqual([])
  })
})
