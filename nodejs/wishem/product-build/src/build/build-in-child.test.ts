// @vitest-environment node
import { cp, mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildProductInChild } from './build-in-child.js'
import { BuildError } from './build-error.js'
import { buildProduct } from './build-product.js'
import type { BuildProductOptions } from './build-product.js'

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

  it('rejects an option that is a function', async () => {
    await expect(buildProductInChild(options('log', { log: () => undefined }))).rejects.toThrow(/function option/)
  })
})
