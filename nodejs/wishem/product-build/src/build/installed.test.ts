// @vitest-environment node
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { makeLayout, NOISE, PNG } from '@thrashplay/wishem-construct-manager/script-packages-support'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  isProductPackageFolder,
  notInstalledLine,
  notInstalledLines,
  outsideLinkLine,
  outsideLinkLines,
} from './installed.js'

describe('installed packages and links', () => {
  let base: string
  let outside: string
  let count = 0

  /**
   * Makes a project with the packages `noise` (product) and `png` (workbench).
   */
  const project = async (): Promise<string> => {
    count += 1
    const root = join(base, `p${String(count)}`)
    await mkdir(root)
    await makeLayout(root, [NOISE, PNG])
    return root
  }

  const scriptsOf = (root: string, side: 'product' | 'workbench' = 'product') => join(root, side, 'scripts')

  const dependencies = (root: string, names: string[], side: 'product' | 'workbench' = 'product') =>
    writeFile(
      join(root, side, 'package.json'),
      JSON.stringify({ dependencies: Object.fromEntries(names.map((name) => [name, '1.0.0'])) }),
    )

  beforeAll(async () => {
    base = await realpath(await mkdtemp(join(tmpdir(), 'wishem-installed-')))
    outside = join(base, 'outside')
    await mkdir(join(outside, 'lib'), { recursive: true })
    await writeFile(join(outside, 'lib', 'package.json'), '{}')
  })

  afterAll(async () => {
    await rm(base, { recursive: true, force: true })
  })

  describe('isProductPackageFolder', () => {
    it('is true for a link to a package of the store and false for a folder outside it', async () => {
      const root = await project()

      expect(isProductPackageFolder(root, join(root, 'product', 'node_modules', 'noise'))).toBe(true)
      expect(isProductPackageFolder(root, join(outside, 'lib'))).toBe(false)
    })
  })

  describe('notInstalledLines', () => {
    it('names the line of a package', () => {
      expect(notInstalledLine('x')).toBe(
        'wishem: the package x of product/package.json is not installed. Start the workbench to install the packages, then build again.',
      )
    })

    it('gives no line when each package of dependencies is linked into the store', async () => {
      const root = await project()

      expect(notInstalledLines(scriptsOf(root))).toEqual([])
    })

    it('gives a line for a package that product/node_modules does not link', async () => {
      const root = await project()
      await dependencies(root, ['noise', 'ghost'])

      expect(notInstalledLines(scriptsOf(root))).toEqual([notInstalledLine('ghost')])
    })

    it('gives a line for a real folder with a package.json and for a link out of the store', async () => {
      const root = await project()
      await dependencies(root, ['real', 'linked'])
      await mkdir(join(root, 'product', 'node_modules', 'real'), { recursive: true })
      await writeFile(join(root, 'product', 'node_modules', 'real', 'package.json'), '{}')
      await symlink(join(outside, 'lib'), join(root, 'product', 'node_modules', 'linked'))

      expect(notInstalledLines(scriptsOf(root))).toEqual([notInstalledLine('real'), notInstalledLine('linked')])
    })

    it('gives no line for the side workbench and for a folder outside a project', async () => {
      const root = await project()
      await dependencies(root, ['ghost'], 'workbench')

      expect(notInstalledLines(scriptsOf(root, 'workbench'))).toEqual([])
      expect(notInstalledLines(join(outside, 'scripts'))).toEqual([])
    })
  })

  describe('outsideLinkLines', () => {
    it('gives no line for a project with no link out of it', async () => {
      const root = await project()

      expect(outsideLinkLines(scriptsOf(root))).toEqual([])
    })

    it('gives a line for a link of the side product', async () => {
      const root = await project()
      await symlink(join(outside, 'lib'), join(root, 'product', 'node_modules', 'out'))

      expect(outsideLinkLines(scriptsOf(root))).toEqual([
        outsideLinkLine('product/node_modules/out', join(outside, 'lib')),
      ])
    })

    it('gives a line for a link in the store, which has no side', async () => {
      const root = await project()
      await symlink(join(outside, 'lib'), join(root, 'node_modules', '.pnpm', 'out'))

      expect(outsideLinkLines(scriptsOf(root))).toEqual([
        outsideLinkLine('node_modules/.pnpm/out', join(outside, 'lib')),
      ])
    })

    it('gives no line for a link of the side workbench', async () => {
      const root = await project()
      await symlink(join(outside, 'lib'), join(root, 'workbench', 'node_modules', 'out'))

      expect(outsideLinkLines(scriptsOf(root))).toEqual([])
    })

    it('gives no line for the scripts of the side workbench and for a folder outside a project', async () => {
      const root = await project()
      await symlink(join(outside, 'lib'), join(root, 'product', 'node_modules', 'out'))

      expect(outsideLinkLines(scriptsOf(root, 'workbench'))).toEqual([])
      expect(outsideLinkLines(join(outside, 'scripts'))).toEqual([])
    })

    it('names the link and its target', () => {
      expect(outsideLinkLine('a/b', '/t')).toBe(
        'wishem: the link a/b leads to /t, which is outside the project. A build bundles no file outside the project.',
      )
    })
  })
})
