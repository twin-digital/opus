// @vitest-environment node
/// <reference types="node" />
import { createHash } from 'node:crypto'
import type { ImageItem } from '@thrashplay/wishem-core'
import type { LoadedScript, PngImage, PropValue } from '@thrashplay/wishem-scripts'
import { loadScripts } from '@thrashplay/wishem-scripts/node'
import { png } from '@thrashplay/wishem-scripts/png'
import { beforeAll, describe, expect, it } from 'vitest'
import { builtInDefinitions } from './definitions.js'
import {
  ALPHA_CHECK_TYPE,
  ASSET_TYPE,
  BODY_CHECK_TYPE,
  FILE_TYPE,
  GENERATE_TYPE,
  JUDGE_TYPE,
  MARGIN_CHECK_TYPE,
  PAIR_CHECK_TYPE,
  PALETTE_CHECK_TYPE,
  PIPELINE_TYPE,
  SERIES_CHECK_TYPE,
  SERVICES_TYPE,
  SET_JUDGE_TYPE,
  SET_PALETTE_CHECK_TYPE,
  SIZE_CHECK_TYPE,
} from './ids.js'
import { loadGeneratePrice, readStageFiles, stagesFolder } from './node.js'
import { stageTypesOf } from './stage-types.js'

type Props = Record<string, PropValue>
type Pixel = readonly [number, number, number, number]

const MAGENTA: Pixel = [255, 0, 255, 255]
const GREEN: Pixel = [0, 255, 0, 255]
const CLEAR: Pixel = [0, 0, 0, 0]
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])
const SIZE_PROBLEM = 'The size is not from 1 to 1024 pixels.'
const COLOR_PROBLEM = 'The color of the blank picture is not of the form #rrggbb.'

/**
 * A picture whose pixel at `x`, `y` is `[x, y, seed, 255]`.
 */
const picture = (width: number, height: number, seed = 0): PngImage => ({
  width,
  height,
  data: new Uint8Array(
    Array.from({ length: width * height }, (_, at) => [at % width, Math.floor(at / width), seed, 255]).flat(),
  ),
})

const pixelsOf = ({ width, height, data }: PngImage): Pixel[][] =>
  Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => [...data.slice((y * width + x) * 4, (y * width + x) * 4 + 4)] as unknown),
  ) as Pixel[][]

const item = (image: string): ImageItem => ({ image, notes: {} })

/**
 * A byte storage in memory, with each hash that a run puts.
 */
const storage = () => {
  const held = new Map<string, Uint8Array>()
  const puts: string[] = []
  const hold = (data: Uint8Array): string => {
    const hash = `sha256-${createHash('sha256').update(data).digest('hex')}`
    held.set(hash, data)
    return hash
  }
  const bytes = {
    put: (data: Uint8Array) => {
      const hash = hold(data)
      puts.push(hash)
      return Promise.resolve(hash)
    },
    get: (hash: string) => Promise.resolve(held.get(hash)),
  }
  const read = (hash: string): PngImage => png.decode(held.get(hash) as Uint8Array)
  return { bytes, hold, puts, read, held, png: (image: PngImage) => hold(png.encode(image)) }
}

let scripts: readonly LoadedScript[]
const scriptNamed = (name: string) => scripts.find((script) => script.name === name) as LoadedScript

/**
 * Calls the handler `run` of the script with a fake task context. `target` is the value of `ref('target')`.
 */
const run = async (name: string, store: ReturnType<typeof storage>, props: Props, target?: Props) => {
  const script = scriptNamed(name)
  const handler = script.handlers.run as unknown as (props: Props, context: unknown) => Promise<Props>
  return handler(props, {
    sidecar: { props: Object.keys(script.props), stage: script.stage },
    event: { type: 'run', values: {} },
    self: { component: 'c_1', entity: 'e_1', componentType: script.componentType },
    bytes: store.bytes,
    ref: (prop: string) => (prop === 'target' ? target : undefined),
  })
}

const outputOf = (result: Props) => (result.output as readonly ImageItem[]).map((each) => each.image)

/**
 * Runs the pipeline component, and gives its writes and the pixels of its picture.
 */
const resultOf = async (store: ReturnType<typeof storage>, props: Props, target: Props | undefined = {}) => {
  const result = await run('Pipeline', store, props, target)
  const [hash] = outputOf(result)
  return { result, hash, image: () => store.read(hash) }
}

const filled = (width: number, height: number, pixel: Pixel) =>
  Array.from({ length: height }, () => Array.from({ length: width }, () => pixel))

beforeAll(async () => {
  scripts = await loadScripts(stagesFolder)
})

describe('the folder of the types of Wishem', () => {
  it('gives the scripts of the types of Wishem with the fields of their definitions', () => {
    expect(scripts.map(({ name, componentType }) => [name, componentType])).toEqual([
      ['Alpha check', ALPHA_CHECK_TYPE],
      ['Asset', ASSET_TYPE],
      ['Body check', BODY_CHECK_TYPE],
      ['File', FILE_TYPE],
      ['Generate', GENERATE_TYPE],
      ['Judge', JUDGE_TYPE],
      ['Margin check', MARGIN_CHECK_TYPE],
      ['Pair check', PAIR_CHECK_TYPE],
      ['Palette check', PALETTE_CHECK_TYPE],
      ['Pipeline', PIPELINE_TYPE],
      ['Series check', SERIES_CHECK_TYPE],
      ['Services', SERVICES_TYPE],
      ['Set judge', SET_JUDGE_TYPE],
      ['Set palette check', SET_PALETTE_CHECK_TYPE],
      ['Size check', SIZE_CHECK_TYPE],
    ])
    for (const script of scripts) {
      const definition = builtInDefinitions.find((each) => each.id === script.componentType)
      expect(script.props).toEqual(Object.fromEntries((definition?.fields ?? []).map(({ label, id }) => [label, id])))
    }
    expect(scriptNamed('Asset').stage).toEqual({ references: ['asset'] })
    expect(scriptNamed('File').stage).toEqual({})
    expect(scriptNamed('Pipeline').stage).toEqual({ state: ['pushed', 'hold'] })
    expect(scriptNamed('Services').stage).toBeUndefined()
    expect(scripts.map(({ name, secrets }) => [name, secrets])).toContainEqual(['Generate', ['pixellab']])
    expect(scripts.filter(({ secrets }) => secrets !== undefined)).toHaveLength(1)
  })
})

describe('the price table of the stages folder for a Node.js process', () => {
  it('loads generatePrice from the file of the folder', async () => {
    const generatePrice = await loadGeneratePrice()

    expect(generatePrice({ count: 4 }, false)).toBeCloseTo(0.02872, 10)
    expect(generatePrice({ width: 96, height: 96 }, false)).toBeUndefined()
    expect(await loadGeneratePrice()).toBe(generatePrice)
  })

  it('loads the helper file of the view itself, which has no import of another folder', async () => {
    const url = `${new URL('../stages/views/generate-price.ts', import.meta.url).href}?load=0`
    const table = (await import(/* @vite-ignore */ url)) as { generatePrice: unknown }
    expect(await loadGeneratePrice()).toBe(table.generatePrice)
  })
})

describe('the loader and a reader of the stages folder', () => {
  it('gives the text of each code file of the folder', async () => {
    expect(Object.keys(await readStageFiles()).sort()).toEqual([
      'Alpha check.script.json',
      'Alpha check.ts',
      'Asset.script.json',
      'Asset.ts',
      'Body check.script.json',
      'Body check.ts',
      'File.script.json',
      'File.ts',
      'Generate.script.json',
      'Generate.ts',
      'Judge.script.json',
      'Judge.ts',
      'Margin check.script.json',
      'Margin check.ts',
      'Pair check.script.json',
      'Pair check.ts',
      'Palette check.script.json',
      'Palette check.ts',
      'Pipeline.script.json',
      'Pipeline.ts',
      'Series check.script.json',
      'Series check.ts',
      'Services.script.json',
      'Services.ts',
      'Set judge.script.json',
      'Set judge.ts',
      'Set palette check.script.json',
      'Set palette check.ts',
      'Size check.script.json',
      'Size check.ts',
      'check-stage.ts',
      'generate-price.ts',
      'generate-requests.ts',
      'image-checks.ts',
      'judge-core.ts',
      'result-picture.ts',
    ])
  })

  it('agrees on the code of each script', async () => {
    const types = stageTypesOf(await readStageFiles(), builtInDefinitions, true)

    expect(types.map(({ componentType, code }) => [componentType, code])).toEqual(
      scripts.map(({ componentType, code }) => [componentType, code]),
    )
  })
})

describe('the stage type File', () => {
  it('gives the picture of its file', async () => {
    const store = storage()
    const file = store.png(picture(2, 2))
    expect(outputOf(await run('File', store, { file }))).toEqual([file])
  })

  it('gives the bytes of a file that is not a PNG file with no change', async () => {
    const store = storage()
    const file = store.hold(JPEG)
    expect(outputOf(await run('File', store, { file }))).toEqual([file])
  })

  it('gives no picture with no file', async () => {
    const result = await run('File', storage(), { output: [item('old')], runs: [item('old')] })
    expect(result.output).toEqual([])
  })

  it('does not use its input', async () => {
    const store = storage()
    const file = store.png(picture(2, 2))
    const input = [item(store.png(picture(1, 1)))]
    expect(outputOf(await run('File', store, { file, input }))).toEqual([file])
    expect((await run('File', store, { input })).output).toEqual([])
  })

  it('fails when the storage does not have the file', async () => {
    await expect(run('File', storage(), { file: 'sha256-none' })).rejects.toThrow(
      'The picture sha256-none is not in the byte storage.',
    )
  })
})

describe('the blank picture and the pick', () => {
  it('gives an opaque #ff00ff picture of 32 by 32 pixels with no input, no size, and no blank', async () => {
    const { image } = await resultOf(storage(), {})
    expect(pixelsOf(image())).toEqual(filled(32, 32, MAGENTA))
  })

  it('gives the color blank at the size of the pipeline', async () => {
    const { image } = await resultOf(storage(), { blank: '#00ff00', width: 3, height: 2 })
    expect(pixelsOf(image())).toEqual(filled(3, 2, GREEN))
  })

  it('takes a color with capital digits', async () => {
    const { image } = await resultOf(storage(), { blank: '#00FF00', width: 1, height: 1 })
    expect(pixelsOf(image())).toEqual(filled(1, 1, GREEN))
  })

  it.each(['green', '#00ff0', '#00ff000', '00ff00', ''])('fails for the blank color "%s"', async (blank) => {
    await expect(run('Pipeline', storage(), { blank })).rejects.toThrow(COLOR_PROBLEM)
  })

  it('takes the input that pick names, else the first input', async () => {
    const store = storage()
    const inputs = [1, 2, 3].map((seed) => store.png(picture(2, 2, seed)))
    const input = inputs.map(item)
    expect((await resultOf(store, { input })).hash).toBe(inputs[0])
    expect((await resultOf(store, { input, pick: inputs[2] })).hash).toBe(inputs[2])
    expect((await resultOf(store, { input, pick: 'sha256-none' })).hash).toBe(inputs[0])
  })
})

describe('the pipeline component crops or pads to its size', () => {
  const sized = async (from: PngImage, size: Props) => {
    const store = storage()
    const { image } = await resultOf(store, { input: [item(store.png(from))], ...size })
    return pixelsOf(image())
  }

  it('crops a larger picture about its centre', async () => {
    const from = picture(4, 2)
    const [top, bottom] = pixelsOf(from)
    expect(await sized(from, { width: 2, height: 2 })).toEqual([top.slice(1, 3), bottom.slice(1, 3)])
  })

  it('takes the extra pixel of an odd crop from the right and from the bottom', async () => {
    const rows = pixelsOf(picture(5, 5))
    expect(await sized(picture(5, 5), { width: 2, height: 2 })).toEqual([rows[1].slice(1, 3), rows[2].slice(1, 3)])
  })

  it('pads a smaller picture about its centre with transparent pixels', async () => {
    const from = picture(2, 2, 9)
    const [top, bottom] = pixelsOf(from)
    const empty = [CLEAR, CLEAR, CLEAR, CLEAR]
    expect(await sized(from, { width: 4, height: 4 })).toEqual([
      empty,
      [CLEAR, ...top, CLEAR],
      [CLEAR, ...bottom, CLEAR],
      empty,
    ])
  })

  it('puts the extra pixel of an odd pad at the right and at the bottom', async () => {
    const from = picture(1, 1, 9)
    expect(await sized(from, { width: 2, height: 2 })).toEqual([
      [pixelsOf(from)[0][0], CLEAR],
      [CLEAR, CLEAR],
    ])
  })

  it('crops one axis and pads the other', async () => {
    const from = picture(3, 1, 9)
    expect(await sized(from, { width: 1, height: 3 })).toEqual([[CLEAR], [pixelsOf(from)[0][1]], [CLEAR]])
  })

  it('keeps the size of the input with an empty width or height, and does not read the size of the asset', async () => {
    for (const size of [{}, { width: 8 }, { height: 8 }, { width: 0 }]) {
      const store = storage()
      const input = store.png(picture(2, 3))
      const { hash } = await resultOf(store, { input: [item(input)], ...size }, { width: 9, height: 9 })
      expect(hash).toBe(input)
    }
  })

  it('takes each size from 1 to 1024', async () => {
    const { image } = await resultOf(storage(), { width: 1, height: 1024 })
    expect([image().width, image().height]).toEqual([1, 1024])
  })

  it('fails for a size that is not from 1 to 1024', async () => {
    const sizes = [
      { width: 0, height: 2 },
      { width: 1025, height: 2 },
      { width: 2, height: 0 },
      { width: 2, height: 1025 },
      { width: 2.5, height: 2 },
    ]
    for (const size of sizes) {
      await expect(run('Pipeline', storage(), size)).rejects.toThrow(SIZE_PROBLEM)
    }
  })

  it('fails for a picture that is not a PNG file when the size is set, and writes nothing', async () => {
    const store = storage()
    const input = [item(store.hold(JPEG))]
    await expect(run('Pipeline', store, { input, width: 2, height: 2 }, {})).rejects.toThrow(
      'The picture is not a PNG file.',
    )
    expect(store.puts).toEqual([])
  })

  it('keeps a picture that is not a PNG file with no size', async () => {
    const store = storage()
    const input = store.hold(JPEG)
    expect((await resultOf(store, { input: [item(input)] })).hash).toBe(input)
  })

  it('writes its size over a size of the asset that a person changed', async () => {
    const { result, hash, image } = await resultOf(storage(), { width: 8, height: 8 }, { width: 99, height: 8 })
    expect([image().width, image().height]).toEqual([8, 8])
    expect(result.through).toStrictEqual({ target: { bytes: hash, width: 8, height: 8 } })
  })
})

describe('the writes of the pipeline component', () => {
  it('puts its picture and writes it into the asset with the size, into pushed, and as its output', async () => {
    const store = storage()
    const input = store.png(picture(2, 2))
    const { result, hash } = await resultOf(store, { input: [item(input)], width: 4, height: 6 })
    expect(store.puts).toContain(hash)
    expect(result.output).toEqual([{ image: hash, notes: { run: 1, number: 1 } }])
    expect(result.through).toStrictEqual({ target: { bytes: hash, width: 4, height: 6 } })
    expect(result.pushed).toBe(hash)
    expect(result.problem).toBeUndefined()
  })

  it.each([{}, { width: 8 }, { height: 8 }])('clears the size of the asset with the size %o', async (size) => {
    const { result, hash } = await resultOf(storage(), size, { width: 16, height: 16 })
    expect(result.through).toStrictEqual({ target: { bytes: hash, width: undefined, height: undefined } })
  })

  it('puts a picture that it does not change', async () => {
    const store = storage()
    const input = store.png(picture(2, 2))
    await resultOf(store, { input: [item(input)] })
    expect(store.puts).toContain(input)
  })

  it('writes no reference and gives the problem with a target that is not valid', async () => {
    const store = storage()
    const input = store.png(picture(2, 2))
    const result = await run('Pipeline', store, { input: [item(input)] })
    expect(result.problem).toBe('The asset of this pipeline is gone.')
    expect(result).not.toHaveProperty('through')
    expect(outputOf(result)).toEqual([input])
    expect(result.pushed).toBe(input)
  })
})

describe('the stage type Asset gives the picture of a different asset', () => {
  const reference = (image: string): ImageItem => ({ image, notes: { name: 'hero', follows: 'c_1' } })

  it('gives the picture of its item', async () => {
    const store = storage()
    const hero = store.png(picture(2, 2))

    expect(outputOf(await run('Asset', store, { asset: [reference(hero)] }))).toEqual([hero])
  })

  it('gives no picture with no item', async () => {
    const result = await run('Asset', storage(), { output: [item('old')], runs: [item('old')] })

    expect(result.output).toEqual([])
  })

  it('does not use its input', async () => {
    const store = storage()
    const hero = store.png(picture(2, 2))
    const input = [item(store.png(picture(1, 1)))]

    expect(outputOf(await run('Asset', store, { asset: [reference(hero)], input }))).toEqual([hero])
    expect((await run('Asset', store, { input })).output).toEqual([])
  })

  it('fails for a picture that the byte storage does not have', async () => {
    await expect(run('Asset', storage(), { asset: [reference('sha256-none')] })).rejects.toThrow(
      'The picture sha256-none is not in the byte storage.',
    )
  })
})
