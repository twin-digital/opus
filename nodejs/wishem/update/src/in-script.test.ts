import { createStore, type Model } from '@thrashplay/wishem-core'
import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createHub, hubInputs, type Hub } from '@thrashplay/wishem-hub'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import type { UpdatePart } from './part.js'
import { UPDATE_ID, createUpdate, type UpdateOptions } from './update.js'

const THING = 'ct_11111111-1111-4111-8111-111111111111'
const COUNT = 'fld_11111111-1111-4111-8111-111111111111'
const E1 = 'e_11111111-1111-4111-8111-111111111111'
const C1 = 'c_11111111-1111-4111-8111-111111111111'

const model = (): Model => ({
  assets: [],
  definitions: [{ id: THING, label: 'Thing', fields: [{ id: COUNT, label: 'count', type: 'number' }] }],
  entities: [{ id: E1, enabled: true, components: [{ id: C1, type: THING, enabled: true, fields: { [COUNT]: 5 } }] }],
})

/**
 * An `inScript` option that counts the scripts it runs and tells whether its body runs.
 */
const tracker = () => {
  const names: string[] = []
  let inside = false
  const option: NonNullable<UpdateOptions['inScript']> = (script, body) => {
    names.push(script.name)
    inside = true
    try {
      return body()
    } finally {
      inside = false
    }
  }
  return { option, names, inside: () => inside }
}

const open = (handler: LoadedScript['handlers'][string], inScript?: UpdateOptions['inScript']): Hub => {
  const script: LoadedScript = {
    name: 'Thing',
    code: '',
    componentType: THING,
    props: { count: COUNT },
    handlers: { 'time/advance': handler },
  }
  const hub = createHub({
    subsystems: [
      createTime(),
      ...createUpdate({
        store: createStore({ model: model() }),
        scripts: [script],
        ...(inScript === undefined ? {} : { inScript }),
      }),
    ],
    checkpointInterval: 1000,
  })
  hub.start()
  return hub
}

const part = (hub: Hub) => hub.read()[UPDATE_ID] as UpdatePart

const count = (hub: Hub) => (hub.read().store as Model).entities[0]?.components[0]?.fields[COUNT]

const advance = async (hub: Hub) => {
  const input = hub.attach({ id: 'input', kind: 'input' })
  await input.submit({ type: 'update/start' })
  await input.submit(timeInputs.advance(50))
  return input
}

describe('the option inScript of the update subsystem', () => {
  it('runs the handler in the scope of its script', async () => {
    const seen: boolean[] = []
    const track = tracker()
    await advance(
      open(() => {
        seen.push(track.inside())
        return undefined
      }, track.option),
    )
    expect(seen).toEqual([true])
    expect(track.names).toEqual(['Thing'])
  })

  it('reads the then getter of the result in the scope', async () => {
    const seen: boolean[] = []
    const track = tracker()
    const hub = open(
      () => ({
        count: 6,
        get then() {
          seen.push(track.inside())
          return undefined
        },
      }),
      track.option,
    )
    await advance(hub)
    expect(seen.length).toBeGreaterThan(0)
    expect(seen.every(Boolean)).toBe(true)
  })

  it('reads the keys of the result in the scope', async () => {
    const seen: boolean[] = []
    const track = tracker()
    const hub = open(
      () =>
        new Proxy(
          { count: 6 },
          {
            ownKeys: (target) => {
              seen.push(track.inside())
              return Reflect.ownKeys(target)
            },
          },
        ),
      track.option,
    )
    await advance(hub)
    expect(seen.length).toBeGreaterThan(0)
    expect(seen.every(Boolean)).toBe(true)
    expect(count(hub)).toBe(6)
  })

  it('reads the text of a thrown value in the scope', async () => {
    const seen: boolean[] = []
    const track = tracker()
    const hub = open(() => {
      // eslint-disable-next-line @typescript-eslint/only-throw-error
      throw {
        toString() {
          seen.push(track.inside())
          return 'thrown text'
        },
      }
    }, track.option)
    await advance(hub)
    expect(seen).toEqual([true])
    expect(part(hub).fault?.message).toBe('thrown text')
  })

  it('records a fault with a text for a value that throws at instanceof', async () => {
    const hub = open(() => {
      // eslint-disable-next-line @typescript-eslint/only-throw-error
      throw new Proxy(
        {},
        {
          getPrototypeOf: () => {
            // eslint-disable-next-line @typescript-eslint/only-throw-error
            throw { toString: () => 'x' }
          },
        },
      )
    }, tracker().option)
    await advance(hub)
    expect(part(hub).fault?.message).toBe('The error has no text.')
    expect(part(hub).fault).not.toHaveProperty('reference')
  })

  it('records a fixed text for a value that has no text', async () => {
    const hub = open(() => {
      throw Object.create(null)
    }, tracker().option)
    await advance(hub)
    expect(part(hub).fault?.message).toBe('The error has no text.')
  })

  it('records a string for an error with a message that is an object', async () => {
    const hub = open(() => {
      const error = new Error('a')
      Object.defineProperty(error, 'message', { value: { toString: () => 'txt' } })
      throw error
    }, tracker().option)
    await advance(hub)
    expect(part(hub).fault?.message).toBe('txt')
  })

  describe('with and without the option', () => {
    const counting: LoadedScript['handlers'][string] = (props) => ({ count: (props.count as number) + 1 })
    const results: [string, LoadedScript['handlers'][string]][] = [
      ['a write', counting],
      ['a thrown error', () => ({ count: Symbol('x') as never })],
      ['a promise', () => Promise.resolve({ count: 9 }) as never],
    ]

    it.each(results)('gives the same state and record for %s', async (_name, handler) => {
      const plain = open(handler)
      const wrapped = open(handler, tracker().option)
      for (const hub of [plain, wrapped]) {
        const input = await advance(hub)
        await input.submit(timeInputs.advance(50))
      }
      expect(wrapped.read()).toEqual(plain.read())
      expect(wrapped.record()).toEqual(plain.record())
    })

    it('gives the same state after a rewind', async () => {
      const plain = open(counting)
      const wrapped = open(counting, tracker().option)
      for (const hub of [plain, wrapped]) {
        const input = await advance(hub)
        await input.submit(timeInputs.advance(50))
        await input.submit(timeInputs.advance(50))
        expect(count(hub)).toBe(8)
        await input.submit(hubInputs.rewind(2))
        expect(count(hub)).toBe(6)
      }
      expect(wrapped.read()).toEqual(plain.read())
    })

    it('gives the same state after a replay of the record', async () => {
      const wrapped = open(counting, tracker().option)
      const input = await advance(wrapped)
      await input.submit(timeInputs.advance(50))
      const replay = createHub({
        subsystems: [
          createTime(),
          ...createUpdate({
            store: createStore({ model: model() }),
            scripts: [
              {
                name: 'Thing',
                code: '',
                componentType: THING,
                props: { count: COUNT },
                handlers: { 'time/advance': counting },
              },
            ],
          }),
        ],
        checkpointInterval: 1000,
        record: { start: wrapped.recordStart(), inputs: wrapped.record() },
      })
      expect(count(replay)).toBe(7)
      expect(replay.read()).toEqual(wrapped.read())
    })
  })
})
