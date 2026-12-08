// @vitest-environment node
import { createHash } from 'node:crypto'
import { cp, lstat, mkdir, mkdtemp, readdir, readFile, rename, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { list } from 'tar'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { BuildError } from './build-error.js'
import { buildProduct } from './build-product.js'
import type { BuildProductOptions } from './build-product.js'

const SAMPLE = resolve(import.meta.dirname, '..', '..', '..', 'sample-product')
const MODEL = join(SAMPLE, 'model')
const VIEWS = join(SAMPLE, 'views', 'react')
const SCRIPTS = join(SAMPLE, 'scripts')
// Measured: a build takes under 1 s. The limit is more than 3 times that.
const BUILD_MS = 15_000

const hashOf = async (path: string) =>
  createHash('sha256')
    .update(await readFile(path))
    .digest('hex')

/**
 * The kind or the hash of each entry under `path`, and of `path` itself.
 */
const snapshot = async (path: string): Promise<Record<string, string>> => {
  const info = await lstat(path).catch(() => undefined)
  if (info === undefined) {
    return {}
  }
  if (!info.isDirectory()) {
    return { '.': await hashOf(path) }
  }
  const result: Record<string, string> = { '.': 'dir' }
  for (const entry of await readdir(path, { recursive: true, withFileTypes: true })) {
    const full = join(entry.parentPath, entry.name)
    result[full.slice(path.length + 1)] = entry.isDirectory() ? 'dir' : await hashOf(full)
  }
  return result
}

describe('buildProduct with replace when the build fails', () => {
  let root: string
  let brokenViews: string
  let throwingScripts: string

  const options = (name: string, extra: Partial<BuildProductOptions> = {}): BuildProductOptions => ({
    product: MODEL,
    productViews: VIEWS,
    name,
    stepMs: 50,
    out: join(root, name),
    replace: true,
    ...extra,
  })

  /**
   * Builds an earlier build and gives the snapshot of its folder and its archive.
   */
  const earlier = async (name: string) => {
    const built = await buildProduct(options(name, { replace: false }))
    await writeFile(join(built.folder, 'my-notes.txt'), 'notes')
    return { built, folder: await snapshot(built.folder), archive: await snapshot(built.archive) }
  }

  const siblings = async (name: string) => (await readdir(root)).filter((entry) => entry.startsWith(name)).sort()

  const expectKept = async (name: string, kept: Awaited<ReturnType<typeof earlier>>) => {
    expect(await snapshot(kept.built.folder)).toEqual(kept.folder)
    expect(await snapshot(kept.built.archive)).toEqual(kept.archive)
    expect(await siblings(name)).toEqual([name, `${name}.tar.gz`])
  }

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'wishem-keep-earlier-'))
    brokenViews = join(root, 'broken-views')
    await cp(VIEWS, brokenViews, { recursive: true })
    await writeFile(join(brokenViews, 'Count.tsx'), 'export const Count = () => <div>\n')
    throwingScripts = join(root, 'throwing-scripts')
    await cp(SCRIPTS, throwingScripts, { recursive: true })
    const code = await readFile(join(throwingScripts, 'Count.ts'), 'utf8')
    await writeFile(
      join(throwingScripts, 'Count.ts'),
      `${code}\nif (import.meta.url.endsWith('construct.mjs')) throw new Error('load fails')\n`,
    )
  })

  afterAll(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('keeps the earlier build, byte for byte, when the bundle fails', { timeout: BUILD_MS }, async () => {
    const kept = await earlier('bundle')

    const error = await buildProduct(options('bundle', { productViews: brokenViews })).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(Error)
    await expectKept('bundle', kept)
  })

  it('keeps the earlier build, byte for byte, when the load check fails', { timeout: BUILD_MS }, async () => {
    const kept = await earlier('load')

    const error = await buildProduct(options('load', { productScripts: throwingScripts })).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(BuildError)
    expect((error as BuildError).reason).toBe('product-scripts')
    await expectKept('load', kept)
  })

  it('keeps the earlier build, byte for byte, when the Godot export fails', { timeout: BUILD_MS }, async () => {
    const kept = await earlier('godot')
    const views = join(root, 'views-for-godot')
    await mkdir(views, { recursive: true })

    const error = await buildProduct(
      options('godot', {
        productViews: undefined,
        godotViews: views,
        exportPack: () => Promise.reject(new Error('the export failed')),
      }),
    ).catch((e: unknown) => e)

    expect((error as BuildError).reason).toBe('godot')
    await expectKept('godot', kept)
  })

  it(
    'replaces the earlier build when the build passes, and leaves no other folder',
    { timeout: BUILD_MS },
    async () => {
      const kept = await earlier('pass')

      const built = await buildProduct(options('pass'))

      expect(built.folder).toBe(kept.built.folder)
      expect(await siblings('pass')).toEqual(['pass', 'pass.tar.gz'])
      const files = await snapshot(built.folder)
      expect(files['my-notes.txt']).toBeUndefined()
      expect(files['product.json']).toBeDefined()
    },
  )

  it('holds the new folder under its own name in the archive', { timeout: BUILD_MS }, async () => {
    const built = await buildProduct(options('named'))
    const paths: string[] = []
    await list({ file: built.archive, onReadEntry: (entry) => paths.push(entry.path) })

    expect(paths).toContain('named/product.json')
    expect(paths.every((path) => path === 'named' || path.startsWith('named/'))).toBe(true)
  })

  it('builds when no earlier build exists, and leaves no other folder', { timeout: BUILD_MS }, async () => {
    const built = await buildProduct(options('fresh'))

    expect(await siblings('fresh')).toEqual(['fresh', 'fresh.tar.gz'])
    expect((await snapshot(built.folder))['construct.mjs.map']).toBeUndefined()
    expect(built.archive).toBe(`${built.folder}.tar.gz`)
  })

  it('is not blocked by files that a crash left, and removes them', { timeout: BUILD_MS }, async () => {
    const kept = await earlier('crash')
    await mkdir(join(root, 'crash.building'))
    await writeFile(join(root, 'crash.building', '.wishem-staging'), '')
    await writeFile(join(root, 'crash.building', 'half.txt'), 'half')
    await symlink(MODEL, join(root, 'crash.building', 'link'))
    await writeFile(join(root, 'crash.building.tar.gz'), 'half')
    await cp(kept.built.folder, join(root, 'crash.earlier'), { recursive: true })
    await cp(kept.built.archive, join(root, 'crash.earlier.tar.gz'))

    const built = await buildProduct(options('crash'))

    expect(built.folder).toBe(kept.built.folder)
    expect(await siblings('crash')).toEqual(['crash', 'crash.tar.gz'])
    expect((await snapshot(MODEL))['state.json']).toBeDefined()
  })

  it('is not blocked by a folder that a crash left, with no replace', { timeout: BUILD_MS }, async () => {
    await mkdir(join(root, 'plain.building'))

    await buildProduct(options('plain', { replace: false }))

    expect(await siblings('plain')).toEqual(['plain', 'plain.tar.gz'])
  })

  it('keeps the earlier build when a crash left a folder and the build fails', { timeout: BUILD_MS }, async () => {
    const kept = await earlier('crash-fail')
    await mkdir(join(root, 'crash-fail.building'))

    await buildProduct(options('crash-fail', { productViews: brokenViews })).catch(() => undefined)

    await expectKept('crash-fail', kept)
  })

  describe('when a rename fails', () => {
    it('puts the earlier build back and removes the new files', { timeout: BUILD_MS }, async () => {
      const kept = await earlier('rename')
      const staged = `${kept.built.folder}.building.tar.gz`

      const error = await buildProduct({
        ...options('rename'),
        renamePath: async (from, to) => {
          if (from === staged) {
            throw new Error('rename refused')
          }
          await rename(from, to)
        },
      }).catch((e: unknown) => e)

      expect(error).toBeInstanceOf(BuildError)
      expect((error as BuildError).lines).toEqual([
        `wishem: the build did not replace ${kept.built.folder}: rename refused`,
        'wishem: the earlier build is in place',
      ])
      await expectKept('rename', kept)
    })

    it('names the earlier build when it cannot put it back', { timeout: BUILD_MS }, async () => {
      const kept = await earlier('rename2')
      const staged = `${kept.built.folder}.building.tar.gz`
      const aside = `${kept.built.folder}.earlier`

      const error = await buildProduct({
        ...options('rename2'),
        renamePath: async (from, to) => {
          if (from === staged || (from === aside && to === kept.built.folder)) {
            throw new Error('rename refused')
          }
          await rename(from, to)
        },
      }).catch((e: unknown) => e)

      expect(error).toBeInstanceOf(BuildError)
      expect((error as BuildError).lines).toEqual([
        `wishem: the build did not replace ${kept.built.folder}: rename refused`,
        `wishem: the earlier build is at ${aside}`,
      ])
      expect(await snapshot(aside)).toEqual(kept.folder)
    })
  })

  describe('an output folder in an input folder', () => {
    it.each([false, true])('is refused before any removal, replace %s', async (replace) => {
      const product = join(root, `inside-product-${String(replace)}`)
      await cp(MODEL, product, { recursive: true })
      const out = join(product, 'build')
      await mkdir(out)
      await writeFile(join(out, 'keep.txt'), 'keep')
      await writeFile(`${out}.tar.gz`, 'keep')

      const error = await buildProduct({ ...options('unused', { replace }), product, out }).catch((e: unknown) => e)

      expect(error).toBeInstanceOf(BuildError)
      expect((error as BuildError).lines).toEqual([
        `wishem: ${out} is in ${product}, so a build cannot write it. Select another --out.`,
      ])
      expect(await readdir(out)).toEqual(['keep.txt'])
      expect(await readFile(`${out}.tar.gz`, 'utf8')).toBe('keep')
    })

    it('is refused when the output folder does not exist yet', async () => {
      const product = join(root, 'inside-product-new')
      await cp(MODEL, product, { recursive: true })
      const out = join(product, 'not-yet', 'build')

      const error = await buildProduct({ ...options('unused'), product, out }).catch((e: unknown) => e)

      expect((error as BuildError).lines).toEqual([
        `wishem: ${out} is in ${product}, so a build cannot write it. Select another --out.`,
      ])
      expect(await lstat(join(product, 'not-yet')).catch(() => undefined)).toBeUndefined()
    })
  })
})
