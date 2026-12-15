// @vitest-environment node
/// <reference types="node" />
import { createHash } from 'node:crypto'
import { storeInputs, type Id, type ImageItem } from '@thrashplay/wishem-core'
import type { LoadedScript, PngImage, PropValue } from '@thrashplay/wishem-scripts'
import { loadScripts } from '@thrashplay/wishem-scripts/node'
import { png } from '@thrashplay/wishem-scripts/png'
import { beforeAll, describe, expect, it } from 'vitest'
import { builtInDefinitions } from './definitions.js'
import { FILE_TYPE, PAIR_CHECK_TYPE, PIPELINE_TYPE, SERIES_CHECK_TYPE, SET_PALETTE_CHECK_TYPE } from './ids.js'
import { stagesFolder } from './node.js'
import type { StageType } from './stage-types.js'
import {
  createTestHub,
  fieldOf,
  heroIds,
  pipelineComponent,
  shipIds,
  stageComponent,
  stageTypes,
  type Execute,
} from './test/hub.js'

type Props = Record<string, PropValue>
type Pixel = readonly [number, number, number, number]

const RED: Pixel = [255, 0, 0, 255]
const BLUE: Pixel = [0, 0, 255, 255]
const CLEAR: Pixel = [0, 0, 0, 0]
const NAMES = ['Size check', 'Alpha check', 'Palette check', 'Margin check', 'Body check']

/**
 * A picture whose pixel at `x`, `y` is `pixel(x, y)`.
 */
const picture = (width: number, height: number, pixel: (x: number, y: number) => Pixel): PngImage => ({
  width,
  height,
  data: new Uint8Array(
    Array.from({ length: width * height }, (_, at) => pixel(at % width, Math.floor(at / width))).flat(),
  ),
})

const solid = (width: number, height: number, pixel: Pixel = RED) => picture(width, height, () => pixel)

const item = (image: string, notes: ImageItem['notes'] = {}): ImageItem => ({ image, notes })

/**
 * A byte storage in memory.
 */
const storage = () => {
  const held = new Map<string, Uint8Array>()
  const hold = (data: Uint8Array): string => {
    const hash = `sha256-${createHash('sha256').update(data).digest('hex')}`
    held.set(hash, data)
    return hash
  }
  const bytes = {
    put: (data: Uint8Array) => Promise.resolve(hold(data)),
    get: (hash: string) => Promise.resolve(held.get(hash)),
  }
  return { bytes, hold, png: (image: PngImage) => hold(png.encode(image)) }
}

let scripts: readonly LoadedScript[]
const scriptNamed = (name: string) => scripts.find((script) => script.name === name) as LoadedScript

const run = async (name: string, store: ReturnType<typeof storage>, props: Props) => {
  const script = scriptNamed(name)
  const handler = script.handlers.run as unknown as (props: Props, context: unknown) => Promise<Props>
  return handler(props, {
    sidecar: { props: Object.keys(script.props), stage: script.stage },
    event: { type: 'run', values: {} },
    self: { component: 'c_1', entity: 'e_1', componentType: script.componentType },
    bytes: store.bytes,
    ref: () => undefined,
  })
}

const outputOf = (result: Props) => (result.output as readonly ImageItem[]).map((each) => each.image)

const notesOf = (result: Props, image: string) =>
  (result.runs as readonly ImageItem[]).find((each) => each.image === image)?.notes

beforeAll(async () => {
  scripts = await loadScripts(stagesFolder)
})

describe('the picture check stage types', () => {
  it('has a script for each type with the fields of its definition and the keys of a check', () => {
    for (const name of NAMES) {
      const script = scriptNamed(name)
      const definition = builtInDefinitions.find(({ label }) => label === name)
      expect(definition, name).toBeDefined()
      expect(script.componentType, name).toBe(definition?.id)
      expect(script.props, name).toEqual(
        Object.fromEntries((definition?.fields ?? []).map(({ label, id }) => [label, id])),
      )
      expect(script.stage, name).toEqual({ each: true, action: 'Check', state: ['result'] })
      expect(script.secrets, name).toBeUndefined()
    }
  })

  it('has the settings and the state field of each type', () => {
    const labels = (name: string) =>
      (builtInDefinitions.find((definition) => definition.label === name)?.fields ?? [])
        .slice(9)
        .map(({ label, type }) => `${label}:${type}`)
    expect(labels('Size check')).toEqual(['width:number', 'height:number', 'result:string'])
    expect(labels('Alpha check')).toEqual(['opaque:boolean', 'result:string'])
    expect(labels('Palette check')).toEqual(['colours:number', 'result:string'])
    expect(labels('Margin check')).toEqual(['margin:number', 'min:number', 'max:number', 'result:string'])
    expect(labels('Body check')).toEqual(['share:number', 'result:string'])
  })

  it('keeps the picture of the size and drops each other picture with its reason', async () => {
    const store = storage()
    const [right, small, wide, tall] = [solid(64, 64), solid(48, 48), solid(64, 32), solid(32, 64)].map(store.png)
    const result = await run('Size check', store, {
      name: 'Size check',
      width: 64,
      height: 64,
      input: [right, small, wide, tall].map((image) => item(image)),
    })

    expect(outputOf(result)).toEqual([right])
    expect(notesOf(result, right)).toMatchObject({ check: 'pass' })
    expect(notesOf(result, small)).toMatchObject({ dropped: 'The picture is 48 x 48 pixels, not 64 x 64.' })
    expect(notesOf(result, wide)).toMatchObject({ dropped: 'The picture is 64 x 32 pixels, not 64 x 64.' })
    expect(result.result).toBe('1 of 4 pictures pass.')
  })

  it('drops a picture that is not a PNG file', async () => {
    const store = storage()
    const jpeg = store.hold(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]))
    const result = await run('Size check', store, { width: 1, height: 1, input: [item(jpeg)] })

    expect(outputOf(result)).toEqual([])
    expect(notesOf(result, jpeg)).toMatchObject({ dropped: 'The picture is not a PNG file.' })
    expect(result.result).toBe('0 of 1 pictures pass.')
  })

  it('fails the size check with no width or no height', async () => {
    const store = storage()
    const input = [item(store.png(solid(1, 1)))]
    await expect(run('Size check', store, { height: 4, input })).rejects.toThrow(
      'The size check needs a width and a height.',
    )
    await expect(run('Size check', store, { width: 4, input })).rejects.toThrow(
      'The size check needs a width and a height.',
    )
  })

  it('gives the result of each of the five types with its own settings', async () => {
    const store = storage()
    const opaque = store.png(solid(4, 4))
    const holed = store.png(picture(4, 4, (x, y) => (x === 0 && y === 0 ? CLEAR : RED)))
    const colourful = store.png(
      picture(4, 4, (x, y) =>
        x < 2 ? RED
        : y < 2 ? BLUE
        : [0, 255, 0, 255],
      ),
    )
    const framed = store.png(picture(4, 4, (x, y) => (x === 0 || y === 0 || x === 3 || y === 3 ? CLEAR : RED)))
    const split = store.png(
      picture(5, 1, (x) =>
        x === 2 ? CLEAR
        : x < 2 ? RED
        : BLUE,
      ),
    )

    const drops = async (name: string, props: Props, images: string[]) => {
      const result = await run(name, store, { ...props, input: images.map((image) => item(image)) })
      return images.filter((image) => !outputOf(result).includes(image))
    }

    expect(await drops('Alpha check', { opaque: true }, [opaque, holed])).toEqual([holed])
    expect(await drops('Palette check', { colours: 2 }, [opaque, colourful])).toEqual([colourful])
    expect(await drops('Margin check', { margin: 1 }, [opaque, framed])).toEqual([opaque])
    expect(await drops('Body check', { share: 90 }, [opaque, split])).toEqual([split])
  })

  it('counts the pictures of the whole output when a run adds', async () => {
    const store = storage()
    const [a, b, c, d] = [solid(8, 8), solid(4, 4), solid(8, 8, BLUE), solid(2, 2)].map(store.png)
    const settings = { name: 'Size check', width: 8, height: 8 }
    const first = await run('Size check', store, { ...settings, input: [item(a), item(b)] })
    expect(first.result).toBe('1 of 2 pictures pass.')

    const second = await run('Size check', store, {
      ...settings,
      ...first,
      input: [item(a), item(b), item(c), item(d)],
    })
    expect(outputOf(second)).toEqual([a, c])
    expect(second.result).toBe('2 of 4 pictures pass.')
    expect(notesOf(second, d)).toMatchObject({ dropped: 'The picture is 2 x 2 pixels, not 8 x 8.' })
  })

  it('gives the note check pass to a picture that an earlier run dropped', async () => {
    const store = storage()
    const small = store.png(solid(48, 48))
    const first = await run('Size check', store, { name: 'Size check', width: 64, height: 64, input: [item(small)] })
    expect(notesOf(first, small)).toMatchObject({ dropped: 'The picture is 48 x 48 pixels, not 64 x 64.' })
    const second = await run('Size check', store, {
      ...first,
      name: 'Size check',
      width: 48,
      height: 48,
      input: [item(small)],
    })
    expect(outputOf(second)).toEqual([small])
    expect(notesOf(second, small)).toMatchObject({ check: 'pass' })
    expect(notesOf(second, small)).not.toHaveProperty('dropped')
  })
})

describe('the set check stage types', () => {
  const SET_NAMES = ['Set palette check', 'Pair check', 'Series check']

  /**
   * A set item: the picture, with the name of the reference.
   */
  const named = (image: string, name: string): ImageItem => ({ image, notes: { name } })

  it('has a script for each type with the fields of its definition and the keys of a set check', () => {
    for (const name of SET_NAMES) {
      const script = scriptNamed(name)
      const definition = builtInDefinitions.find(({ label }) => label === name)
      expect(definition, name).toBeDefined()
      expect(script.componentType, name).toBe(definition?.id)
      expect(script.props, name).toEqual(
        Object.fromEntries((definition?.fields ?? []).map(({ label, id }) => [label, id])),
      )
      expect(script.stage, name).toEqual({ action: 'Check', state: ['result'], references: ['set'] })
      expect(script.secrets, name).toBeUndefined()
    }
  })

  it('has the reference setting, the settings, and the state field of each type', () => {
    const labels = (name: string) =>
      (builtInDefinitions.find((definition) => definition.label === name)?.fields ?? [])
        .slice(9)
        .map(({ label, type }) => `${label}:${type}`)
    expect(labels('Set palette check')).toEqual(['set:image-list', 'colours:number', 'result:string'])
    expect(labels('Pair check')).toEqual(['set:image-list', 'differ:number', 'result:string'])
    expect(labels('Series check')).toEqual([
      'set:image-list',
      'keep2Min:number',
      'keep2Max:number',
      'keep3Min:number',
      'keep3Max:number',
      'result:string',
    ])
  })

  it('fails the set of the slots with the number of colours, and gives the input as the output', async () => {
    const store = storage()
    // 13 pictures with 30 colours in all: 4 pictures of 3 colours and 9 pictures of 2 colours, all different.
    const shades = (from: number, count: number) => picture(count, 1, (x) => [from + x, 0, 0, 255] as Pixel)
    const sizes = [3, 3, 3, 3, 2, 2, 2, 2, 2, 2, 2, 2, 2]
    const set = sizes.map((count, at) =>
      named(
        store.png(
          shades(
            sizes.slice(0, at).reduce((sum, n) => sum + n, 0),
            count,
          ),
        ),
        `slot ${String(at + 1)}`,
      ),
    )
    const input = [item(store.png(solid(2, 2)))]

    const result = await run('Set palette check', store, { name: 'Set palette check', set, colours: 24, input })

    expect(result.result).toBe('fail: The set has 30 colours, more than 24.')
    expect(result.problem).toBe('The set has 30 colours, more than 24.')
    expect(outputOf(result)).toEqual(input.map(({ image }) => image))
  })

  it('writes pass, no problem, and keeps the input with a set that passes', async () => {
    const store = storage()
    const set = [named(store.png(solid(2, 2)), 'one'), named(store.png(solid(2, 2, BLUE)), 'two')]
    const input = [item(store.png(solid(3, 3))), item(store.png(solid(4, 4)))]

    const result = await run('Set palette check', store, { set, colours: 24, input, problem: 'Old.' })

    expect(result.result).toBe('pass')
    expect(result.problem).toBeUndefined()
    expect(outputOf(result)).toEqual(input.map(({ image }) => image))
  })

  it('reads the pictures of set in its order, with the name of each item', async () => {
    const store = storage()
    const red = store.png(solid(2, 2))
    const blue = store.png(solid(2, 2, BLUE))
    const input = [item(red)]

    const same = await run('Pair check', store, { set: [named(red, 'a'), named(red, 'b')], input })
    expect(same.result).toBe('fail: The two pictures differ in 0 percent of the pixels, less than 8.')

    const apart = await run('Series check', store, {
      set: [named(red, 'first'), named(blue, 'second'), named(red, 'third')],
      input,
    })
    expect(apart.result).toBe('fail: second has 4 opaque pixels that first has not.')
  })

  it.each([
    ['Pair check', 2, 1],
    ['Pair check', 2, 3],
    ['Series check', 3, 2],
  ])('fails the run of the %s with a set of the wrong size (%i needed, %i given)', async (name, needed, given) => {
    const store = storage()
    const set = Array.from({ length: given }, (_, at) => named(store.png(solid(2, 2)), `p${String(at)}`))

    await expect(run(name, store, { set, input: [] })).rejects.toThrow(
      `The ${name} needs ${String(needed)} pictures in set.`,
    )
  })

  it('fails the run with the name of an item that is not a PNG file', async () => {
    const store = storage()
    const jpeg = store.hold(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]))
    const set = [named(store.png(solid(2, 2)), 'good'), named(jpeg, 'bad')]

    await expect(run('Pair check', store, { set, input: [] })).rejects.toThrow('The picture bad is not a PNG file.')
  })

  describe('in a hub that follows two pipelines', () => {
    const SETTLE_LIMIT = 30_000

    const half = (left: Pixel, right: Pixel) => picture(4, 4, (x) => (x < 2 ? left : right))

    const follow = (image: string, name: string, component: Id): ImageItem => ({
      image,
      notes: { name, follows: component },
    })

    const setup = async () => {
      const store = storage()
      const before = store.png(half(RED, BLUE))
      const same = store.png(half(RED, BLUE))
      const flipped = store.png(half(BLUE, RED))
      const runs: Id[] = []
      const script = scriptNamed('Pair check')
      const handler = script.handlers.run as unknown as (props: Props, context: unknown) => Promise<Props>
      const type = stageTypes.find(({ componentType }) => componentType === PAIR_CHECK_TYPE) as StageType
      const { code } = type
      const execute: Execute = ({ component, props, values }) => {
        runs.push(component)
        return handler(props, {
          sidecar: { props: Object.keys(script.props), stage: script.stage, code },
          event: { type: 'run', values },
          self: { component, entity: shipIds.entity, componentType: PAIR_CHECK_TYPE },
          bytes: store.bytes,
          ref: () => undefined,
        })
      }
      const test = createTestHub({
        ship: {
          bytes: same,
          stages: [
            stageComponent(FILE_TYPE, shipIds.first, { name: 'File', file: same }),
            stageComponent(PAIR_CHECK_TYPE, shipIds.second, {
              name: 'Pair',
              set: [follow(before, 'hero', heroIds.result), follow(same, 'ship', shipIds.first)],
            }),
            pipelineComponent({ stages: [shipIds.first, shipIds.second] }),
          ],
          hero: {
            bytes: before,
            stages: [
              stageComponent(FILE_TYPE, heroIds.first, { name: 'File', file: before }),
              stageComponent(PIPELINE_TYPE, heroIds.result, {
                name: 'Result',
                target: heroIds.target,
                stages: [heroIds.first],
              }),
            ],
          },
        },
        replaced: [{ ...type, stage: script.stage ?? {} }],
        execute: { [PAIR_CHECK_TYPE]: execute },
      })
      test.hub.start()
      test.attach()
      await test.idle()
      await test.settled()
      return { test, runs, flipped, same, before }
    }

    it(
      'runs the pair check by itself, and again when a followed pipeline gets a new result',
      async () => {
        const { test, runs, flipped, same } = await setup()
        const check = shipIds.second

        expect(test.value(check, 'result')).toBe(
          'fail: The two pictures differ in 0 percent of the pixels, less than 8.',
        )
        expect(test.value(check, 'problem')).toBe('The two pictures differ in 0 percent of the pixels, less than 8.')
        expect(test.view()?.stages[1]).toMatchObject({
          state: { result: 'fail: The two pictures differ in 0 percent of the pixels, less than 8.' },
        })
        expect(test.value(check, 'output')).toEqual([expect.objectContaining({ image: same })])
        expect(test.bytes()).toBe(same)
        const first = runs.length

        await test.submit(
          storeInputs().setField({
            component: heroIds.first,
            field: fieldOf(FILE_TYPE, 'file'),
            value: flipped,
          }),
        )
        await test.settled()

        expect(runs.length).toBe(first + 1)
        expect(test.value(check, 'result')).toBe('pass')
        expect(test.view()?.stages[1]).toMatchObject({ state: { result: 'pass' } })
        expect(test.value(check, 'problem')).toBeUndefined()
        expect(test.bytes()).toBe(same)
        expect(test.view()?.stages[1]).toMatchObject({ outOfDate: false })
      },
      SETTLE_LIMIT,
    )

    it(
      'stays current after a restart of the reconciler and runs no more',
      async () => {
        const { test, runs } = await setup()
        const first = runs.length

        await test.restart()
        await test.settled()

        expect(runs.length).toBe(first)
        expect(test.view()?.stages[1]).toMatchObject({ outOfDate: false })
      },
      SETTLE_LIMIT,
    )
  })
})
