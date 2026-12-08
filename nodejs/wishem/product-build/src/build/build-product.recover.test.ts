// @vitest-environment node
import { cp, mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { list } from 'tar'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { BuildError } from './build-error.js'
import { buildProduct } from './build-product.js'
import type { BuildProductOptions } from './build-product.js'

const MODEL = join(resolve(import.meta.dirname, '..', '..', '..', 'sample-product'), 'model')
const BUILD_MS = 15_000
const MARKER = '.wishem-staging'

describe('buildProduct after a stop in the swap', () => {
  let root: string

  const options = (name: string, extra: Partial<BuildProductOptions> = {}): BuildProductOptions => ({
    product: MODEL,
    name,
    stepMs: 50,
    out: join(root, name),
    ...extra,
  })

  const siblings = async (name: string) => (await readdir(root)).filter((entry) => entry.startsWith(name)).sort()

  /**
   * Builds an earlier build with a note file, then leaves the state of a stop after the moves aside.
   */
  const stopped = async (name: string, { archive = true }: { archive?: boolean } = {}) => {
    const built = await buildProduct(options(name))
    await writeFile(join(built.folder, 'my-notes.txt'), 'notes')
    await rename(built.folder, `${built.folder}.earlier`)
    if (archive) {
      await rename(built.archive, `${built.folder}.earlier.tar.gz`)
    }
    return built
  }

  const user = async (path: string) => {
    await mkdir(path)
    await writeFile(join(path, 'mine.txt'), 'mine')
  }

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'wishem-recover-'))
  })

  afterAll(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('moves the earlier build back before a failed build, with replace', { timeout: BUILD_MS }, async () => {
    const built = await stopped('a', { archive: false })

    await buildProduct({ ...options('a'), replace: true, productViews: join(root, 'missing') }).catch(() => undefined)

    expect(await readFile(join(built.folder, 'my-notes.txt'), 'utf8')).toBe('notes')
    expect(await siblings('a')).toEqual(['a', 'a.tar.gz'])
  })

  it('moves the earlier build back and stops, with no replace', { timeout: BUILD_MS }, async () => {
    const built = await stopped('d')

    const error = await buildProduct(options('d')).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(BuildError)
    expect((error as BuildError).reason).toBe('exists')
    expect(await readFile(join(built.folder, 'my-notes.txt'), 'utf8')).toBe('notes')
    expect(await siblings('d')).toEqual(['d', 'd.tar.gz'])
  })

  it('replaces the restored build when the build passes, with replace', { timeout: BUILD_MS }, async () => {
    const built = await stopped('e')

    await buildProduct({ ...options('e'), replace: true })

    expect(await siblings('e')).toEqual(['e', 'e.tar.gz'])
    expect(await readdir(built.folder)).not.toContain('my-notes.txt')
  })

  it('restores the earlier build after a stop between the renames', { timeout: BUILD_MS }, async () => {
    const built = await buildProduct(options('s'))
    await writeFile(join(built.folder, 'my-notes.txt'), 'notes')
    let moves = 0

    const error = await buildProduct({
      ...options('s'),
      replace: true,
      renamePath: async (from, to) => {
        if (moves++ > 0) {
          throw new Error('the process stopped')
        }
        await rename(from, to)
      },
    }).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(BuildError)
    expect(await readdir(root)).not.toContain('s')
    await buildProduct({ ...options('s'), replace: true, productViews: join(root, 'missing') }).catch(() => undefined)
    expect(await readFile(join(built.folder, 'my-notes.txt'), 'utf8')).toBe('notes')
    const next = await buildProduct(options('s')).catch((e: unknown) => e)
    expect((next as BuildError).reason).toBe('exists')
    expect(await siblings('s')).toEqual(['s', 's.tar.gz'])
  })

  describe('a path that the user made', () => {
    it.each(['building', 'earlier'])('keeps a folder at <out>.%s, with no replace', async (kind) => {
      const path = join(root, `u-${kind}.${kind}`)
      await user(path)

      const error = await buildProduct(options(`u-${kind}`)).catch((e: unknown) => e)

      expect(error).toBeInstanceOf(BuildError)
      expect((error as BuildError).reason).toBe('exists')
      expect((error as BuildError).lines.join('\n')).toContain(path)
      expect(await readFile(join(path, 'mine.txt'), 'utf8')).toBe('mine')
    })

    it.each(['building', 'earlier'])('keeps an archive at <out>.%s.tar.gz, with replace', async (kind) => {
      const path = join(root, `v-${kind}.${kind}.tar.gz`)
      await writeFile(path, 'mine')

      const error = await buildProduct({ ...options(`v-${kind}`), replace: true }).catch((e: unknown) => e)

      expect(error).toBeInstanceOf(BuildError)
      expect((error as BuildError).reason).toBe('exists')
      expect((error as BuildError).lines.join('\n')).toContain(path)
      expect(await readFile(path, 'utf8')).toBe('mine')
    })

    it('removes a folder with the marker, and an empty folder', { timeout: BUILD_MS }, async () => {
      await mkdir(join(root, 'm.building'))
      await writeFile(join(root, 'm.building', MARKER), '')
      await writeFile(join(root, 'm.building', 'half.txt'), 'half')
      await mkdir(join(root, 'm.earlier'))

      await buildProduct(options('m'))

      expect(await siblings('m')).toEqual(['m', 'm.tar.gz'])
    })

    it('leaves no marker in the build or in its archive', { timeout: BUILD_MS }, async () => {
      const built = await buildProduct(options('k'))
      const paths: string[] = []
      await list({ file: built.archive, onReadEntry: (entry) => paths.push(entry.path) })

      expect(await readdir(built.folder)).not.toContain(MARKER)
      expect(paths.filter((path) => path.endsWith(MARKER))).toEqual([])
    })
  })

  describe('an input folder at the staging path', () => {
    it.each(['building', 'earlier'])('is refused before any removal, <out>.%s', async (kind) => {
      const product = join(root, `i-${kind}.${kind}`)
      await cp(MODEL, product, { recursive: true })

      const error = await buildProduct({ ...options(`i-${kind}`), product }).catch((e: unknown) => e)

      expect(error).toBeInstanceOf(BuildError)
      expect((error as BuildError).reason).toBe('output')
      expect(await readdir(product)).toContain('state.json')
    })
  })
})
