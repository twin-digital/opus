// @vitest-environment node
/// <reference types="node" />
import { createHash } from 'node:crypto'
import type { ImageItem } from '@thrashplay/wishem-core'
import type { LoadedScript, PngImage, PropValue } from '@thrashplay/wishem-scripts'
import { loadScripts } from '@thrashplay/wishem-scripts/node'
import { png } from '@thrashplay/wishem-scripts/png'
import { beforeAll, describe, expect, it } from 'vitest'
import { builtInDefinitions } from './definitions.js'
import { stagesFolder } from './node.js'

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
})
