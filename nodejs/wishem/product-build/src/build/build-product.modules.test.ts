// @vitest-environment node
import { cp, mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { makeLayout, NOISE, PNG } from '@thrashplay/wishem-construct-manager/script-packages-support'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildProduct } from './build-product.js'
import type { BuildProductOptions } from './build-product.js'

/**
 * The module ID that the next builds add to the chunk of `file`, as a mock of a bundler that holds a module.
 */
const injected = vi.hoisted(() => ({ file: undefined as string | undefined, id: '' }))

vi.mock('vite', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vite')>()
  return {
    ...actual,
    build: async (config: Parameters<typeof actual.build>[0]) => {
      const output = await actual.build(config)
      const name = (config as { build?: { rolldownOptions?: { output?: { entryFileNames?: string } } } }).build
        ?.rolldownOptions?.output?.entryFileNames
      const results = Array.isArray(output) ? output : [output]
      for (const result of results) {
        if ('output' in result && (name === injected.file || (injected.file === 'page' && name === undefined))) {
          const chunk = result.output.find((item) => item.type === 'chunk')
          if (chunk?.type === 'chunk') {
            chunk.modules[injected.id] = { renderedLength: 1 } as (typeof chunk.modules)[string]
          }
        }
      }
      return output
    },
  }
})

const SAMPLE = resolve(import.meta.dirname, '..', '..', '..', 'sample-product')
const COUNT_SIDECAR = join(SAMPLE, 'scripts', 'Count.script.json')
// Measured: a build takes under 2 s. The limit is at least 3 times that time.
const BUILD_MS = 30_000

describe('buildProduct with a module of the project in a bundle', () => {
  let root: string
  let project: string
  let scripts: string
  let views: string
  let count = 0

  const options = (extra: Partial<BuildProductOptions> = {}): BuildProductOptions => {
    count += 1
    return {
      product: join(project, 'product', 'model'),
      productScripts: scripts,
      name: 'p',
      stepMs: 50,
      out: join(root, `out-${String(count)}`),
      log: () => undefined,
      ...extra,
    }
  }

  const model = () => join(project, 'product', 'model', 'state.json')
  const noise = () => join(project, 'node_modules', '.pnpm', 'noise@1.0.0', 'node_modules', 'noise', 'index.js')

  beforeAll(async () => {
    root = await realpath(await mkdtemp(join(tmpdir(), 'wishem-build-modules-')))
    project = join(root, 'project')
    await mkdir(project)
    await makeLayout(project, [NOISE, PNG])
    await cp(join(SAMPLE, 'model'), join(project, 'product', 'model'), { recursive: true })
    scripts = join(project, 'product', 'scripts')
    await cp(COUNT_SIDECAR, join(scripts, 'Count.script.json'))
    await writeFile(join(scripts, 'Count.ts'), "export default { 'time/advance': () => undefined }\n")
    views = join(project, 'product', 'views', 'react')
    await mkdir(views, { recursive: true })
    await writeFile(join(views, 'A.view.json'), JSON.stringify({ kind: 'react', componentType: 'ct_a', props: {} }))
    await writeFile(join(views, 'A.tsx'), 'export default () => null\n')
  })

  beforeEach(() => {
    injected.file = undefined
  })

  afterAll(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it.each(['run.mjs', 'construct.mjs'])(
    'stops for a file of the product model in %s',
    async (file) => {
      injected.file = file
      injected.id = model()

      await expect(buildProduct(options())).rejects.toMatchObject({
        reason: 'workbench-module',
        lines: [`wishem: the build holds ${model()}, which is not part of a product`],
      })
    },
    BUILD_MS,
  )

  it.each(['run.mjs', 'construct.mjs'])(
    'allows a file of a product package in %s',
    async (file) => {
      injected.file = file
      injected.id = noise()

      await expect(buildProduct(options())).resolves.toMatchObject({ modules: expect.any(Object) as unknown })
    },
    BUILD_MS,
  )

  it(
    'stops for a file of a product package in the page',
    async () => {
      injected.file = 'page'
      injected.id = noise()

      await expect(buildProduct(options({ productViews: views }))).rejects.toMatchObject({
        reason: 'workbench-module',
        lines: [`wishem: the build holds ${noise()}, which is not part of a product`],
      })
    },
    BUILD_MS,
  )

  it(
    'allows a file of the views folder in the page',
    async () => {
      injected.file = 'page'
      injected.id = join(views, 'A.tsx')

      await expect(buildProduct(options({ productViews: views }))).resolves.toMatchObject({
        modules: expect.any(Object) as unknown,
      })
    },
    BUILD_MS,
  )
})
