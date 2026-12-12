import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { runInThisContext } from 'node:vm'
import ts from 'typescript'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { decode, encode } from 'fast-png'
import { GUIDE_FOLDER } from './guide.js'
import { blocksOf } from '../tests/markdown-blocks.js'

/**
 * Runs the ts blocks of the guide with fake services: the generator and the select step of `generators.md`, and the
 * repair step `Snap` of `image-filters.md` with the real `fast-png`.
 */

interface Result {
  readonly newAssets: readonly { readonly components: readonly { readonly fields: Record<string, unknown> }[] }[]
  readonly images: readonly { readonly image: string }[]
  readonly price: number | undefined
  readonly through: { readonly target: Record<string, unknown> }
}

type Handler = (props: Record<string, unknown>, context: Record<string, unknown>) => Promise<Result>

let generators = ''
let filters = ''

beforeAll(async () => {
  generators = await readFile(join(GUIDE_FOLDER, 'generators.md'), 'utf8')
  filters = await readFile(join(GUIDE_FOLDER, 'image-filters.md'), 'utf8')
})

const blockOf = (text: string, title: string, language = 'ts'): string => {
  const start = text.indexOf(`\n## ${title}\n`)
  expect(start, title).toBeGreaterThanOrEqual(0)
  const end = text.indexOf('\n## ', start + 1)
  return blocksOf(text.slice(start, end === -1 ? undefined : end)).find((block) => block.language === language)!.text
}

const load = (source: string): Record<string, Handler> => {
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  const exports: { default?: Record<string, Handler> } = {}
  const require = createRequire(import.meta.url)
  const run = runInThisContext(`(exports, require) => {${outputText}}`) as (target: object, load: unknown) => void
  run(exports, (name: string) =>
    name === '@thrashplay/wishem-scripts' ? { task: (handler: unknown) => handler } : (require(name) as unknown),
  )
  return exports.default ?? {}
}

const pngOf = (pixels: number[]): Uint8Array =>
  encode({ width: pixels.length / 4, height: 1, data: new Uint8Array(pixels), channels: 4, depth: 8 })

const RAW = pngOf([250, 10, 10, 255, 10, 10, 250, 255])

/**
 * The context of a task with a fake image service that gives `RAW` and a price, and a store of bytes by hash.
 */
const fakeContext = (usage: unknown) => {
  const store = new Map<string, Uint8Array>()
  const requests: unknown[] = []
  const progress: string[] = []
  let count = 0
  const context = {
    fetch: (_url: string, init: { body: string }) => {
      requests.push(JSON.parse(init.body))
      const base64 = Buffer.from(RAW).toString('base64')
      return Promise.resolve({
        status: 200,
        json: () =>
          Promise.resolve({ image: { base64: `data:image/png;base64,${base64}` }, ...(usage ? { usage } : {}) }),
      })
    },
    secrets: { pixellab: 'key' },
    bytes: {
      put: (data: Uint8Array) => {
        const hash = `sha256-${String(store.size)}`
        store.set(hash, data)
        return Promise.resolve(hash)
      },
    },
    progress: (message: string) => progress.push(message),
    newId: (kind: string) => `${kind}-${String((count += 1))}`,
  }
  return { context, store, requests, progress }
}

const generate = (batch: number, usage: unknown, extra: Record<string, unknown> = {}) => {
  const fake = fakeContext(usage)
  const script = load(blockOf(generators, 'The script'))
  const run = () =>
    script.generate({ prompt: 'a fox', service: 'http://fake', batch, target: 'cmp', ...extra }, fake.context)
  return { ...fake, run }
}

describe('the generator of the topic generators', () => {
  it('keeps the raw image of each candidate and gives the same hash to its item', async () => {
    const fake = generate(2, { type: 'usd', usd: 0.007 })
    const result = await fake.run()
    const hashes = result.newAssets.map((asset) => asset.components[0].fields)
    const bytes = hashes.map((fields) => Object.values(fields)[0] as string)
    expect(bytes.map((hash) => fake.store.get(hash))).toEqual([RAW, RAW])
    expect(result.images.map((item) => item.image)).toEqual(bytes)
  })

  it('gives the price of each candidate and of the batch', async () => {
    const result = await generate(2, { type: 'usd', usd: 0.007 }).run()
    const prices = result.newAssets.map((asset) => Object.values(asset.components[1].fields).at(-1))
    expect(prices).toEqual([0.007, 0.007])
    expect(result.price).toBeCloseTo(0.014)
  })

  it('gives no price when the service gives none', async () => {
    const result = await generate(1, undefined, { price: 5 }).run()
    expect(result.price).toBeUndefined()
    expect(result).toHaveProperty('price')
    expect(Object.values(result.newAssets[0].components[1].fields)).not.toContain(undefined)
  })

  it('shows the count and the time of the running batch', async () => {
    const fake = generate(3, undefined)
    await fake.run()
    expect(fake.progress).toHaveLength(3)
    fake.progress.forEach((message, index) => {
      expect(message).toMatch(new RegExp(`^Image ${String(index + 1)} of 3, \\d+ s$`))
    })
  })
})

const select = (images: object[], selected: string | undefined, props = ['images']) => {
  const script = load(blockOf(generators, 'The select step'))
  const assets: Record<string, object> = {}
  for (const item of images as { image: string; candidate: string }[]) {
    assets[item.candidate] = { fields: { bytes: item.image, prompt: item.candidate } }
  }
  return script.changed(
    { images, target: 'cmp', selected },
    { event: { props }, newId: () => 'id', assetComponent: (id: string) => assets[id] },
  )
}

const BATCH = [
  { image: 'h1', candidate: 'a1', notes: {} },
  { image: 'h2', candidate: 'a2', notes: {} },
]
const MORE = [...BATCH, { image: 'h3', candidate: 'a3', notes: {} }]

describe('the select step of the topic generators, by ID', () => {
  it('selects the candidate by its ID, also after a new batch', async () => {
    const before = await select(BATCH, 'a1')
    const after = await select(MORE, 'a1')
    expect(before.through.target).toMatchObject({ bytes: 'h1' })
    expect(after.through.target).toEqual(before.through.target)
  })

  it('selects the last image when no ID is set', async () => {
    expect((await select(MORE, undefined)).through.target).toMatchObject({ bytes: 'h3' })
  })

  it('runs when the ID changes', async () => {
    expect((await select(MORE, 'a2', ['selected'])).through.target).toMatchObject({ bytes: 'h2' })
  })

  it('fails when the candidate of the ID is dropped or not in the list', async () => {
    const dropped = [{ ...BATCH[0], notes: { dropped: 'x' } }, BATCH[1]]
    await expect(select(dropped, 'a1')).rejects.toThrow('The selected candidate is not in the list or is dropped.')
    await expect(select(BATCH, 'a9')).rejects.toThrow('The selected candidate is not in the list or is dropped.')
  })
})

interface Node {
  readonly type: unknown
  readonly props: { readonly children?: unknown; readonly onClick?: () => void }
}

const nodesOf = (tree: unknown): Node[] => {
  if (Array.isArray(tree)) {
    return tree.flatMap(nodesOf)
  }
  if (typeof tree !== 'object' || tree === null) {
    return []
  }
  const node = tree as Node
  return [node, ...nodesOf(node.props.children)]
}

const textOf = (node: Node): string =>
  [node.props.children]
    .flat(Infinity)
    .filter((child) => typeof child === 'string')
    .join('')

/**
 * Calls the component of the tsx block of `The view of the select step` with a fake toolkit that gives each element as
 * a plain node.
 */
const latestView = (images: object[], selected: string | undefined) => {
  const { outputText } = ts.transpileModule(blockOf(generators, 'The view of the select step', 'tsx'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  })
  const exports: { default?: (props: object) => unknown } = {}
  const element = (type: unknown, props: object) => ({ type, props })
  const modules: Record<string, unknown> = {
    react: { useCallback: (fn: unknown) => fn, useState: (value: unknown) => [value, () => undefined] },
    'react/jsx-runtime': { jsx: element, jsxs: element },
    '@thrashplay/wishem-ui': new Proxy({}, { get: (_target, name) => name }),
  }
  const run = runInThisContext(`(exports, require) => {${outputText}}`) as (target: object, load: unknown) => void
  run(exports, (name: string) => modules[name])
  const setField = vi.fn()
  const tree = exports.default?.({ images, selected, wishem: { setField, bytesUrl: () => '' } })
  return { nodes: nodesOf(tree), setField }
}

describe('the view of the select step of the topic generators', () => {
  it('lists the kept items with a Pick button that sets selected to the candidate', () => {
    const dropped = [...BATCH, { image: 'h3', candidate: 'a3', notes: { dropped: 'x' } }]
    const { nodes, setField } = latestView(dropped, undefined)
    expect(nodes.filter((node) => node.type === 'Thumbnail')).toHaveLength(2)
    const picks = nodes.filter((node) => node.type === 'Button' && textOf(node) === 'Pick')
    expect(picks).toHaveLength(2)
    picks[1].props.onClick?.()
    expect(setField).toHaveBeenCalledWith('selected', 'a2')
  })

  it('shows the selected item with no Pick button', () => {
    const { nodes } = latestView(BATCH, 'a1')
    expect(nodes.filter((node) => node.type === 'Button' && textOf(node) === 'Pick')).toHaveLength(1)
    expect(nodes.some((node) => node.type === 'p' && textOf(node) === 'Selected')).toBe(true)
  })
})

describe('a changed repair step of the topic image-filters', () => {
  it('reads the raw image again and calls the service no more', async () => {
    const fake = generate(1, undefined)
    const { images } = await fake.run()
    expect(fake.requests).toHaveLength(1)
    const snap = load(blockOf(filters, 'A repair step'))
    const repair = async (palette: string) => {
      const out: Uint8Array[] = []
      const context = {
        eachImage: (items: { image: string }[], fn: (bytes: Uint8Array) => { image?: Uint8Array }) => {
          out.push(...items.map((item) => fn(fake.store.get(item.image)!).image ?? new Uint8Array()))
          return Promise.resolve(items)
        },
      }
      await snap.changed({ images, palette }, context)
      return [...decode(out[0]).data]
    }
    expect(await repair('#ff0000 #0000ff')).toEqual([255, 0, 0, 255, 0, 0, 255, 255])
    expect(await repair('#00ff00 #0000ff')).toEqual([0, 255, 0, 255, 0, 0, 255, 255])
    expect(fake.requests).toHaveLength(1)
    expect(fake.store.get(images[0].image)).toEqual(RAW)
  })
})
