// @vitest-environment node
/// <reference types="node" />
import { createHash } from 'node:crypto'
import type { ImageItem } from '@thrashplay/wishem-core'
import type { LoadedScript, PngImage, PropValue } from '@thrashplay/wishem-scripts'
import { loadScripts } from '@thrashplay/wishem-scripts/node'
import { png } from '@thrashplay/wishem-scripts/png'
import { beforeAll, describe, expect, it } from 'vitest'
import { builtInDefinitions } from './definitions.js'
import { FILE_TYPE, RESULT_TYPE } from './ids.js'
import { readStageFiles, stagesFolder } from './node.js'
import { sizeText } from './read.js'
import { stageTypesOf } from './stage-types.js'

type Props = Record<string, PropValue>
type Pixel = readonly [number, number, number, number]

const MAGENTA: Pixel = [255, 0, 255, 255]
const CLEAR: Pixel = [0, 0, 0, 0]
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])
const SIZE_PROBLEM = 'The size of the asset is not from 1 to 1024 pixels.'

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
 * Runs the result stage, and gives its writes and the pixels of its picture.
 */
const resultOf = async (store: ReturnType<typeof storage>, props: Props, target: Props | undefined = {}) => {
  const result = await run('Result', store, props, target)
  const [hash] = outputOf(result)
  return { result, hash, image: () => store.read(hash) }
}

beforeAll(async () => {
  scripts = await loadScripts(stagesFolder)
})

describe('the folder of the stage types of Wishem', () => {
  it('gives the scripts File and Result with the fields of their definitions', () => {
    expect(scripts.map(({ name, componentType }) => [name, componentType])).toEqual([
      ['File', FILE_TYPE],
      ['Result', RESULT_TYPE],
    ])
    for (const script of scripts) {
      const definition = builtInDefinitions.find((each) => each.id === script.componentType)
      expect(script.props).toEqual(Object.fromEntries((definition?.fields ?? []).map(({ label, id }) => [label, id])))
    }
    expect(scriptNamed('File').stage).toEqual({})
    expect(scriptNamed('Result').stage).toEqual({ state: ['pushed', 'sized'] })
    expect(scripts.map(({ secrets }) => secrets)).toEqual([undefined, undefined])
  })
})

describe('the loader and a reader of the stages folder', () => {
  it('gives the text of each code file of the folder', async () => {
    expect(Object.keys(await readStageFiles()).sort()).toEqual([
      'File.script.json',
      'File.ts',
      'Result.script.json',
      'Result.ts',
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

describe('the result stage with its inputs', () => {
  it('gives a magenta picture of 32 by 32 pixels with no input and no size', async () => {
    const { image } = await resultOf(storage(), {})
    expect(pixelsOf(image())).toEqual(Array.from({ length: 32 }, () => Array.from({ length: 32 }, () => MAGENTA)))
  })

  it('gives a magenta picture of the size of the asset with no input', async () => {
    const { image } = await resultOf(storage(), {}, { width: 3, height: 2 })
    expect(pixelsOf(image())).toEqual([
      [MAGENTA, MAGENTA, MAGENTA],
      [MAGENTA, MAGENTA, MAGENTA],
    ])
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

describe('the result stage and the size of the asset', () => {
  const sized = async (from: PngImage, target: Props) => {
    const store = storage()
    const { image } = await resultOf(store, { input: [item(store.png(from))] }, target)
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

  it('keeps the size of the input with an empty width or height', async () => {
    for (const target of [{}, { width: 8 }, { height: 8 }, { width: 0 }]) {
      const store = storage()
      const input = store.png(picture(2, 3))
      const { hash, result } = await resultOf(store, { input: [item(input)] }, target)
      expect(hash).toBe(input)
      expect(result.sized).toBe('')
    }
  })

  it('takes each size from 1 to 1024', async () => {
    const { image } = await resultOf(storage(), {}, { width: 1, height: 1024 })
    expect([image().width, image().height]).toEqual([1, 1024])
  })

  it('fails for a size that is not from 1 to 1024', async () => {
    const targets = [
      { width: 0, height: 2 },
      { width: 1025, height: 2 },
      { width: 2, height: 0 },
      { width: 2, height: 1025 },
      { width: 2.5, height: 2 },
    ]
    for (const target of targets) {
      await expect(run('Result', storage(), {}, target)).rejects.toThrow(SIZE_PROBLEM)
    }
  })

  it('fails for a picture that is not a PNG file when the size is set', async () => {
    const store = storage()
    const input = [item(store.hold(JPEG))]
    await expect(run('Result', store, { input }, { width: 2, height: 2 })).rejects.toThrow(
      'The picture is not a PNG file.',
    )
    expect(store.puts).toEqual([])
  })

  it('keeps a picture that is not a PNG file with no size', async () => {
    const store = storage()
    const input = store.hold(JPEG)
    expect((await resultOf(store, { input: [item(input)] })).hash).toBe(input)
  })
})

describe('the writes of the result stage', () => {
  it('puts its picture and writes it into the asset, into pushed, and as its output', async () => {
    const store = storage()
    const input = store.png(picture(2, 2))
    const { result, hash } = await resultOf(store, { input: [item(input)] }, { width: 4, height: 6 })
    expect(store.puts).toContain(hash)
    expect(outputOf(result)).toEqual([hash])
    expect(result.through).toEqual({ target: { bytes: hash } })
    expect(result.pushed).toBe(hash)
    expect(result.sized).toBe(sizeText({ width: 4, height: 6 }))
    expect(result.problem).toBeUndefined()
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
    const result = await run('Result', store, { input: [item(input)] })
    expect(result.problem).toBe('The asset of this pipeline is gone.')
    expect(result).not.toHaveProperty('through')
    expect(outputOf(result)).toEqual([input])
    expect(result.pushed).toBe(input)
    expect(result.sized).toBe('')
  })
})
