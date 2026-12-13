import type { ImageItem } from '@thrashplay/wishem-core'
import { describe, expect, it } from 'vitest'
import { codeMark } from './stored-wish.js'
import { png } from './png.js'
import { RESERVED_NOTES, STAGE_FIELDS, stage, stageMark, type StageContext, type StageRequest } from './stage.js'
import { taskOptions } from './task.js'
import type { PropValue } from './types.js'

type Make = Parameters<typeof stage>[0]
type Props = Record<string, PropValue>

const item = (image: string, notes: ImageItem['notes'] = {}): ImageItem => ({ image, notes })
const bytes = (...values: number[]) => new Uint8Array(values)

/**
 * A task context whose `put` gives the hash `h<byte><byte>…` of the bytes.
 */
const fakeContext = (values: Record<string, string | number | boolean> = {}) => {
  const puts: [number[], string][] = []
  const lookup = (name: string) => () => name
  const context = {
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

const start = async (make: Make, props: Props, values?: Record<string, string | number | boolean>) => {
  const fake = fakeContext(values)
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

  it('gives the mark of the settings, "/", and the mark of the input', () => {
    expect(stageMark({ mode: 'x', amount: 2, input })).toBe(
      `${codeMark('[["amount",2],["mode","x"]]')}/${codeMark('["a","b"]')}`,
    )
  })

  it('gives null for a setting with no value, and no hash for no input', () => {
    expect(stageMark({ amount: undefined, input: undefined })).toBe(
      `${codeMark('[["amount",null]]')}/${codeMark('[]')}`,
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
      'asset',
      'source',
      'dropped',
    ])
  })
})

describe('stage', () => {
  it('gives a script with one task handler, for run, and none for changed', () => {
    const script = stage(() => ({ pictures: [] }))
    expect(Object.keys(script)).toEqual(['run'])
    expect(taskOptions(script.run)).toEqual({ timeLimit: 120 })
  })

  it('gives the time limit of the options to the task', () => {
    expect(taskOptions(stage(() => ({ pictures: [] }), { timeLimit: 600 }).run)).toEqual({ timeLimit: 600 })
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
      made: stageMark(props),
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

  it('keeps one item in runs for a hash that make gives two times', async () => {
    const { result } = await start(() => ({ pictures: [{ image: bytes(1) }, { image: bytes(1) }] }), {})
    const one = item('h1', { run: 1, number: 1 })
    expect(result.runs).toEqual([one])
    expect(result.output).toEqual([one, one])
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

  it('fails for a hash that is not a picture of the input', async () => {
    await expect(
      start(() => ({ pictures: [], dropped: [{ image: 'r', reason: 'x' }] }), { input, runs: [item('r')] }),
    ).rejects.toThrow('The picture r is not a picture of this stage.')
  })
})

describe('the outcomes of make', () => {
  it('writes an empty output for no picture', async () => {
    const { result } = await start(() => ({ pictures: [] }), { output: [item('a')], runs: [item('a')], run: 1 })
    expect(result).toMatchObject({ output: [], runs: [item('a')], run: 2, made: stageMark({}) })
  })

  it('writes a part of the pictures and the problem', async () => {
    const problem = '1 of 2 pictures was made: The service answered 500.'
    const { result } = await start(() => ({ pictures: [{ image: bytes(1) }], problem }), {})
    expect(result.output).toHaveLength(1)
    expect(result.problem).toBe(problem)
  })

  it.each(RESERVED_NOTES)('fails for the reserved note %s, with no put', async (name) => {
    const fake = fakeContext()
    const run = stage(() => ({
      pictures: [{ image: bytes(1) }, { image: bytes(2), notes: { [name]: 1 } }],
    })).run as unknown as (props: Props, context: unknown) => Promise<unknown>

    await expect(run({}, fake.context)).rejects.toThrow(`The note "${name}" is reserved.`)
    expect(fake.puts).toEqual([])
  })

  it('fails with the error of make', async () => {
    await expect(
      start(() => {
        throw new Error('The file is not a PNG.')
      }, {}),
    ).rejects.toThrow('The file is not a PNG.')
  })
})
