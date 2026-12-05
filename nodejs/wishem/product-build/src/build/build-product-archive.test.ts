// @vitest-environment node
import { mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { buildProduct } from './build-product.js'

vi.mock('./archive.js', () => ({
  writeArchive: async (_folder: string, archive: string) => {
    await writeFile(archive, 'partial')
    throw new Error('the disk is full')
  },
}))

const MODEL = resolve(import.meta.dirname, '..', '..', '..', 'sample-product', 'model')

const exists = (path: string) =>
  stat(path).then(
    () => true,
    () => false,
  )

describe('buildProduct when the archive fails', () => {
  let root: string

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'wishem-build-archive-'))
  })

  afterAll(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('removes the archive and the folder that it made', async () => {
    const out = join(root, 'product')
    const views = join(root, 'views')
    await mkdir(views)

    await expect(
      buildProduct({
        product: MODEL,
        name: 'p',
        stepMs: 50,
        out,
        godotViews: views,
        exportPack: (options) => writeFile(options.outFile, 'pack'),
      }),
    ).rejects.toThrow('the disk is full')

    expect(await exists(`${out}.tar.gz`)).toBe(false)
    expect(await exists(out)).toBe(false)
  }, 120_000)
})
