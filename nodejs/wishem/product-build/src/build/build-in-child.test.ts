// @vitest-environment node
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { pathToFileURL } from 'node:url'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { buildProductInChild } from './build-in-child.js'
import { BuildError } from './build-error.js'
import { buildProduct } from './build-product.js'
import type { BuildProductOptions } from './build-product.js'

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>()
  return { ...actual, existsSync: vi.fn(actual.existsSync) }
})

const SAMPLE = resolve(import.meta.dirname, '..', '..', '..', 'sample-product')
// Measured: a build takes under 1 s, a build in a child process under 3 s. The limit is at least 3 times that.
const BUILD_MS = 20_000

const files = async (folder: string) => {
  const names = (await readdir(folder, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(folder.length + 1))
    .sort()
  return Promise.all(names.map(async (name) => [name, (await readFile(join(folder, name))).toString('base64')]))
}

const inEnv = async <T>(value: string | undefined, run: () => Promise<T>) => {
  const before = process.env.NODE_ENV
  if (value === undefined) {
    delete process.env.NODE_ENV
  } else {
    process.env.NODE_ENV = value
  }
  try {
    return await run()
  } finally {
    if (before === undefined) {
      delete process.env.NODE_ENV
    } else {
      process.env.NODE_ENV = before
    }
  }
}

const execFileAsync = promisify(execFile)

describe('buildProductInChild', () => {
  let root: string
  let scripts: string
  const options = (name: string, extra: Partial<BuildProductOptions> = {}): BuildProductOptions => ({
    product: join(SAMPLE, 'model'),
    productScripts: scripts,
    productViews: join(SAMPLE, 'views', 'react'),
    name: 'sample',
    stepMs: 50,
    out: join(root, name),
    ...extra,
  })

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'wishem-build-in-child-'))
    scripts = join(root, 'scripts')
    await cp(join(SAMPLE, 'scripts'), scripts, { recursive: true })
  })

  afterAll(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it(
    'gives the files of a production build when the parent has NODE_ENV=development',
    async () => {
      const production = await inEnv('production', () => buildProduct(options('production')))
      const development = await inEnv('development', () => buildProduct(options('development')))
      const child = await inEnv('development', () => buildProductInChild(options('child')))

      const expected = await files(production.folder)
      expect(await files(child.folder)).toEqual(expected)
      expect(await files(development.folder)).not.toEqual(expected)
    },
    3 * BUILD_MS,
  )

  it(
    'rejects with a BuildError that has the same lines and reason',
    async () => {
      const error = await buildProductInChild(options('missing', { product: join(root, 'no-model') })).catch(
        (caught: unknown) => caught,
      )
      const direct = await buildProduct(options('missing-direct', { product: join(root, 'no-model') })).catch(
        (caught: unknown) => caught,
      )

      expect(direct).toBeInstanceOf(BuildError)
      expect(error).toBeInstanceOf(BuildError)
      expect((error as BuildError).lines).toEqual((direct as BuildError).lines)
      expect((error as BuildError).reason).toBe((direct as BuildError).reason)
    },
    BUILD_MS,
  )

  it(
    'gives the same files in each working folder and each folder of the product scripts',
    async () => {
      const entry = pathToFileURL(resolve(import.meta.dirname, '..', '..', 'dist', 'index.js')).href
      const script = join(root, 'build-here.mjs')
      await writeFile(
        script,
        `import { buildProduct } from ${JSON.stringify(entry)}\nawait buildProduct(JSON.parse(process.argv[2]))\n`,
      )
      const deep = join(root, 'a', 'b', 'c', 'd')
      await mkdir(deep, { recursive: true })
      const here = (cwd: string, name: string, productScripts = scripts) =>
        execFileAsync('node', [script, JSON.stringify(options(name, { productScripts }))], {
          cwd,
          env: { ...process.env, NODE_ENV: 'production' },
        }).then(() => undefined)
      await here(root, 'cwd-near')
      await cp(scripts, join(deep, 'scripts'), { recursive: true })
      await here(deep, 'cwd-deep', join(deep, 'scripts'))

      expect(await files(join(root, 'cwd-deep'))).toEqual(await files(join(root, 'cwd-near')))
    },
    3 * BUILD_MS,
  )

  it(
    'rejects with the path when the build process file is missing',
    async () => {
      vi.mocked(existsSync).mockReturnValueOnce(false)

      await expect(buildProductInChild(options('no-child'))).rejects.toThrow(
        /the build process file is missing: .*build-child\.js\. Build @thrashplay\/wishem-product-build\./,
      )
    },
    BUILD_MS,
  )

  it('rejects an option that is a function', async () => {
    await expect(buildProductInChild(options('log', { log: () => undefined }))).rejects.toThrow(/function option/)
  })
})
