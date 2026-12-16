// @vitest-environment node
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ensurePackageFolders,
  installedVersions,
  isStorePackageFolder,
  linkWarning,
  linkedVersions,
  missingPackages,
  outsideLinks,
  packageNameOf,
  packageReadPaths,
  packagesForNewProcess,
  recordLinkedVersions,
  packagesStamp,
  packageFolderOf,
  READ_PATHS_LIMIT,
  scriptPackages,
  linkedPackageFolders,
  sidePackageFolders,
} from './packages.js'
import type { ScriptPackages } from './packages.js'
import { link, makeTestLayout, slotFolder } from './packages.test-support.js'

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>()
  return { ...actual, readdirSync: vi.fn(actual.readdirSync), readFileSync: vi.fn(actual.readFileSync) }
})

const CHECKOUT_SCRIPTS = fileURLToPath(new URL('../../workbench/scripts', import.meta.url))

describe('the packages of a project', () => {
  let root = ''
  let outside = ''

  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'wishem-packages-')))
    outside = realpathSync(mkdtempSync(join(tmpdir(), 'wishem-packages-outside-')))
  })

  afterEach(() => {
    rmSync(root, { recursive: true, force: true })
    rmSync(outside, { recursive: true, force: true })
  })

  const file = (path: string, text: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), text)
  }
  const manifest = (side: string, dependencies: string[], devDependencies: string[] = []) => {
    const list = (names: string[]) => Object.fromEntries(names.map((name) => [name, '1.0.0']))
    file(
      `${side}/package.json`,
      JSON.stringify({ dependencies: list(dependencies), devDependencies: list(devDependencies) }),
    )
  }
  const project = () => {
    file('pnpm-workspace.yaml', 'packages:\n  - workbench\n  - product\n')
    manifest('product', ['noise'], ['types-only'])
    manifest('workbench', ['png'])
    mkdirSync(join(root, 'product/scripts'), { recursive: true })
    mkdirSync(join(root, 'workbench/scripts'), { recursive: true })
  }
  const packagesOf = (side: 'product' | 'workbench'): ScriptPackages => {
    const found = scriptPackages(join(root, side, 'scripts'))
    if (found === undefined) {
      throw new Error('The scripts folder is not in a project.')
    }
    return found
  }
  /**
   * Makes the slot `.pnpm/<name>@1.0.0/node_modules/<name>` and a link `<where>/<name>` to it.
   */
  const install = (where: string, name: string) => {
    const slot = join(root, 'node_modules/.pnpm', `${name}@1.0.0`, 'node_modules', name)
    mkdirSync(slot, { recursive: true })
    mkdirSync(join(root, where), { recursive: true })
    symlinkSync(slot, join(root, where, name))
  }
  const link = (where: string, name: string, target: string) => {
    mkdirSync(join(root, where), { recursive: true })
    symlinkSync(target, join(root, where, name))
  }

  describe('scriptPackages', () => {
    it('reads the lists of a product scripts folder', () => {
      project()
      expect(packagesOf('product')).toEqual({
        root,
        side: 'product',
        folder: join(root, 'product/scripts'),
        dependencies: ['noise'],
        devDependencies: ['types-only'],
        otherSide: 'workbench',
        other: ['png'],
      })
    })

    it('reads the lists of a workbench scripts folder', () => {
      project()
      expect(packagesOf('workbench')).toMatchObject({
        side: 'workbench',
        dependencies: ['png'],
        devDependencies: [],
        otherSide: 'product',
        other: ['noise', 'types-only'],
      })
    })

    it('gives nothing for the scripts folder of the checkout', () => {
      expect(scriptPackages(CHECKOUT_SCRIPTS)).toBeUndefined()
    })

    it('gives nothing without pnpm-workspace.yaml', () => {
      project()
      rmSync(join(root, 'pnpm-workspace.yaml'))
      expect(scriptPackages(join(root, 'product/scripts'))).toBeUndefined()
    })

    it('gives nothing without package.json of the side', () => {
      project()
      rmSync(join(root, 'product/package.json'))
      expect(scriptPackages(join(root, 'product/scripts'))).toBeUndefined()
    })

    it('gives nothing for a folder that is not named scripts or not in a side', () => {
      project()
      mkdirSync(join(root, 'product/other'))
      mkdirSync(join(root, 'elsewhere/scripts'), { recursive: true })
      expect(scriptPackages(join(root, 'product/other'))).toBeUndefined()
      expect(scriptPackages(join(root, 'elsewhere/scripts'))).toBeUndefined()
    })

    it('gives empty lists for a package.json that is not valid JSON', () => {
      project()
      file('product/package.json', '{ not json')
      expect(packagesOf('product')).toMatchObject({ dependencies: [], devDependencies: [], other: ['png'] })
    })

    it('gives empty lists for a package.json with no lists', () => {
      project()
      file('product/package.json', '{}')
      expect(packagesOf('product')).toMatchObject({ dependencies: [], devDependencies: [] })
    })
  })

  describe('installedVersions', () => {
    it('gives the version of each package of each side, also of an @scope package', () => {
      makeTestLayout(root, [
        { name: 'noise', side: 'product', version: '2.1.0' },
        { name: '@acme/tool', side: 'product', version: '0.3.1' },
        { name: 'png', side: 'workbench', version: '1.0.0' },
      ])
      expect(installedVersions(root)).toEqual({
        product: { noise: '2.1.0', '@acme/tool': '0.3.1' },
        workbench: { png: '1.0.0' },
      })
    })

    it('gives no package for a side with no node_modules folder', () => {
      expect(installedVersions(root)).toEqual({ product: {}, workbench: {} })
    })

    it('gives no version for a link out of the project', () => {
      makeTestLayout(root, [{ name: 'noise', side: 'product' }])
      writeFileSync(join(outside, 'package.json'), JSON.stringify({ name: 'bad', version: '9.9.9' }))
      link('product/node_modules', 'bad', outside)
      expect(installedVersions(root).product).toEqual({ noise: '1.0.0' })
    })

    it('gives no version for a name that packageNameProblem refuses, and reads no file outside node_modules', () => {
      makeTestLayout(root, [{ name: 'noise', side: 'product' }])
      const modules = join(root, 'product', 'node_modules')
      const slot = slotFolder(root, { name: 'noise' })
      link('product/node_modules', '..%2f', slot)
      link('product/node_modules', 'Bad Name', slot)
      writeFileSync(join(root, 'product', 'package.json'), JSON.stringify({ name: 'p', version: '7.7.7' }))
      vi.mocked(readFileSync).mockClear()
      expect(installedVersions(root).product).toEqual({ noise: '1.0.0' })
      const reads = vi.mocked(readFileSync).mock.calls.map(([path]) => String(path))
      expect(reads.length).toBeGreaterThan(0)
      expect(reads.every((path) => path.startsWith(modules + sep))).toBe(true)
    })

    it('uses the name of the folder and not the name of the package.json', () => {
      makeTestLayout(root, [{ name: 'noise', side: 'product' }])
      const folder = slotFolder(root, { name: 'noise' })
      writeFileSync(join(folder, 'package.json'), JSON.stringify({ name: '../../x', version: '4.0.0' }))
      expect(installedVersions(root).product).toEqual({ noise: '4.0.0' })
    })

    it('gives no version for a package.json with no version text', () => {
      makeTestLayout(root, [{ name: 'noise', side: 'product' }])
      writeFileSync(join(slotFolder(root, { name: 'noise' }), 'package.json'), JSON.stringify({ version: 3 }))
      expect(installedVersions(root).product).toEqual({})
    })
  })

  describe('packageNameOf', () => {
    it.each([
      ['noise', 'noise'],
      ['noise/sub/path.js', 'noise'],
      ['@scope/name', '@scope/name'],
      ['@scope/name/sub/path.js', '@scope/name'],
      ['@scope', '@scope'],
    ])('gives the name of %s', (specifier, name) => {
      expect(packageNameOf(specifier)).toBe(name)
    })
  })

  describe('packagesStamp', () => {
    it('gives nothing without lock.yaml and a different value after each change of it', () => {
      project()
      const packages = packagesOf('product')
      expect(packagesStamp(packages)).toBeUndefined()
      file('node_modules/.pnpm/lock.yaml', 'a')
      const first = packagesStamp(packages)
      expect(first).toBeDefined()
      expect(packagesStamp(packages)).toBe(first)
      utimesSync(join(root, 'node_modules/.pnpm/lock.yaml'), new Date(1_000_000), new Date(1_000_000))
      const second = packagesStamp(packages)
      expect(second).not.toBe(first)
      file('node_modules/.pnpm/lock.yaml', 'longer text')
      expect(packagesStamp(packages)).not.toBe(second)
    })
  })

  describe('ensurePackageFolders', () => {
    it('makes the three folders', () => {
      ensurePackageFolders(root)
      for (const path of ['product/node_modules', 'workbench/node_modules', 'node_modules/.pnpm']) {
        expect(existsSync(join(root, path))).toBe(true)
      }
    })

    it('does not throw when node_modules of a side is a dangling link', () => {
      mkdirSync(join(root, 'product'), { recursive: true })
      symlinkSync(join(outside, 'missing'), join(root, 'product/node_modules'))
      expect(() => {
        ensurePackageFolders(root)
      }).not.toThrow()
      expect(existsSync(join(root, 'workbench/node_modules'))).toBe(true)
      expect(existsSync(join(root, 'node_modules/.pnpm'))).toBe(true)
    })

    it('makes no folder through a link at node_modules of the root', () => {
      project()
      symlinkSync(outside, join(root, 'node_modules'))
      ensurePackageFolders(root)
      expect(readdirSync(outside)).toEqual([])
      expect(existsSync(join(root, 'product/node_modules'))).toBe(true)
    })

    it('changes nothing when they exist', () => {
      file('product/node_modules/keep.txt', 'x')
      file('node_modules/.pnpm/lock.yaml', 'y')
      ensurePackageFolders(root)
      expect(existsSync(join(root, 'product/node_modules/keep.txt'))).toBe(true)
      expect(existsSync(join(root, 'node_modules/.pnpm/lock.yaml'))).toBe(true)
    })
  })

  describe('outsideLinks', () => {
    it('gives none for a project with no node_modules', () => {
      project()
      expect(outsideLinks(root)).toEqual([])
    })

    it('gives none for links into .pnpm and for a link below .pnpm', () => {
      project()
      install('product/node_modules', 'noise')
      install('workbench/node_modules', 'png')
      install('node_modules/.pnpm/node_modules', 'noise')
      link(
        'node_modules/.pnpm/noise@1.0.0/node_modules',
        'dep',
        join(root, 'node_modules/.pnpm/png@1.0.0/node_modules/png'),
      )
      expect(outsideLinks(root)).toEqual([])
    })

    it('gives none for a link to the virtual store itself', () => {
      project()
      mkdirSync(join(root, 'node_modules/.pnpm'), { recursive: true })
      link('product/node_modules', 'store', join(root, 'node_modules/.pnpm'))
      expect(outsideLinks(root)).toEqual([])
    })

    it('gives none for a dangling link to the virtual store of a root reached through a link', () => {
      project()
      link('product/node_modules', 'store', join(root, 'node_modules/.pnpm'))
      const alias = join(outside, 'alias')
      symlinkSync(root, alias)
      expect(outsideLinks(alias)).toEqual([])
    })

    it('lists a link to a folder whose name starts like the virtual store', () => {
      project()
      mkdirSync(join(root, 'node_modules/.pnpm-other'), { recursive: true })
      link('product/node_modules', 'near', join(root, 'node_modules/.pnpm-other'))
      expect(outsideLinks(root).map((entry) => entry.path)).toEqual(['product/node_modules/near'])
    })

    it('lists the links of one folder in the order of their names', () => {
      project()
      link('product/node_modules', 'c', outside)
      link('product/node_modules', 'a', outside)
      link('product/node_modules', 'b', outside)
      expect(outsideLinks(root).map((entry) => entry.path)).toEqual([
        'product/node_modules/a',
        'product/node_modules/b',
        'product/node_modules/c',
      ])
    })

    it('lists a link in a side', () => {
      project()
      link('product/node_modules', 'x', outside)
      expect(outsideLinks(root)).toEqual([{ path: 'product/node_modules/x', target: outside, side: 'product' }])
    })

    it('lists a link in an @scope folder of a side', () => {
      project()
      link('workbench/node_modules/@scope', 'x', outside)
      expect(outsideLinks(root)).toEqual([
        { path: 'workbench/node_modules/@scope/x', target: outside, side: 'workbench' },
      ])
    })

    it('lists a link in .pnpm/node_modules', () => {
      project()
      link('node_modules/.pnpm/node_modules', 'product', join(root, 'product'))
      expect(outsideLinks(root)).toEqual([
        { path: 'node_modules/.pnpm/node_modules/product', target: join(root, 'product'), side: undefined },
      ])
    })

    it('lists a link in a slot', () => {
      project()
      link('node_modules/.pnpm/noise@1.0.0/node_modules', 'x', outside)
      expect(outsideLinks(root)).toEqual([
        { path: 'node_modules/.pnpm/noise@1.0.0/node_modules/x', target: outside, side: undefined },
      ])
    })

    it('lists a link in an @scope folder of a slot', () => {
      project()
      link('node_modules/.pnpm/a@1.0.0/node_modules/@s', 'x', outside)
      expect(outsideLinks(root).map((entry) => entry.path)).toEqual(['node_modules/.pnpm/a@1.0.0/node_modules/@s/x'])
    })

    it('lists a link named .bin and a link named with a dot, in a side and in a slot', () => {
      project()
      link('product/node_modules', '.bin', outside)
      link('workbench/node_modules', '.hidden', outside)
      link('node_modules/.pnpm/noise@1.0.0/node_modules', '.bin', outside)
      expect(outsideLinks(root).map((entry) => entry.path)).toEqual([
        'product/node_modules/.bin',
        'workbench/node_modules/.hidden',
        'node_modules/.pnpm/noise@1.0.0/node_modules/.bin',
      ])
    })

    it('lists a link inside a folder .bin and inside a folder named with a dot', () => {
      project()
      link('product/node_modules/.bin', 'tool', outside)
      link('product/node_modules/.cache', 'x', outside)
      expect(outsideLinks(root).map((entry) => entry.path)).toEqual([
        'product/node_modules/.bin/tool',
        'product/node_modules/.cache/x',
      ])
    })

    describe.each([
      ['a package folder of a slot', 'node_modules/.pnpm/a@1/node_modules/a'],
      ['a package folder of .pnpm/node_modules', 'node_modules/.pnpm/node_modules/a'],
      ['a real folder of a side', 'product/node_modules/real'],
      ['an @scope folder of a side', 'product/node_modules/@s/p'],
      ['a folder below .bin', 'product/node_modules/.bin/sub'],
      ['an @scope folder of a slot', 'node_modules/.pnpm/a@1/node_modules/@t/p'],
      ['a folder of a slot', 'node_modules/.pnpm/a@1/deep/er/folder'],
      ['a dot folder of .pnpm/node_modules', 'node_modules/.pnpm/node_modules/.cache/x/y'],
      ['a folder of the workbench side', 'workbench/node_modules/real/more/deep'],
    ])('for a link in %s', (_name, folder) => {
      it('lists an absolute link out of the project and an absolute link to the model', () => {
        project()
        link(folder, 'evil', outside)
        link(folder, 'model', join(root, 'product/model'))
        expect(outsideLinks(root).map((entry) => entry.path)).toEqual([`${folder}/evil`, `${folder}/model`])
      })

      it('lists a relative link to the model', () => {
        project()
        mkdirSync(join(root, folder), { recursive: true })
        link(folder, 'evil', relative(join(root, folder), join(root, 'product/model')))
        expect(outsideLinks(root).map((entry) => entry.path)).toEqual([`${folder}/evil`])
      })

      it('gives no read path for the side of a link out of the project', () => {
        project()
        ensurePackageFolders(root)
        link(folder, 'evil', join(root, 'product/model'))
        const side = folder.startsWith('workbench') ? 'workbench' : 'product'
        expect(packageReadPaths(packagesOf(side), undefined, { all: true }).paths).toEqual([])
      })

      it('gives none for a link at that depth to a folder below .pnpm', () => {
        project()
        mkdirSync(join(root, 'node_modules/.pnpm/b@1/node_modules/b'), { recursive: true })
        link(folder, 'ok', join(root, 'node_modules/.pnpm/b@1/node_modules/b'))
        link(folder, 'okrel', relative(join(root, folder), join(root, 'node_modules/.pnpm/b@1/node_modules/b')))
        expect(outsideLinks(root)).toEqual([])
      })
    })

    it('does not follow a link inside a real folder and stops at a cycle', () => {
      project()
      link('node_modules/.pnpm/a@1/node_modules/a', 'loop', join(root, 'node_modules/.pnpm/a@1'))
      link('product/node_modules/real', 'up', join(root, 'node_modules/.pnpm/a@1'))
      expect(outsideLinks(root).map((entry) => entry.path)).toEqual([])
    })

    it('lists a link out of the project only once, with no walk into the target', () => {
      project()
      mkdirSync(join(outside, 'inner'), { recursive: true })
      symlinkSync(outside, join(outside, 'inner', 'self'))
      link('product/node_modules/real', 'evil', outside)
      expect(outsideLinks(root).map((entry) => entry.path)).toEqual(['product/node_modules/real/evil'])
    })

    it('lists a link at the level of a slot of .pnpm', () => {
      project()
      link('node_modules/.pnpm', 'evil', join(root, 'product'))
      expect(outsideLinks(root)).toEqual([
        { path: 'node_modules/.pnpm/evil', target: join(root, 'product'), side: undefined },
      ])
    })

    it('lists node_modules of a slot, .pnpm/node_modules, and node_modules of a side when they are links out', () => {
      project()
      mkdirSync(join(root, 'node_modules/.pnpm/noise@1.0.0'), { recursive: true })
      symlinkSync(outside, join(root, 'node_modules/.pnpm/noise@1.0.0/node_modules'))
      symlinkSync(outside, join(root, 'node_modules/.pnpm/node_modules'))
      symlinkSync(outside, join(root, 'workbench/node_modules'))
      expect(outsideLinks(root).map((entry) => [entry.path, entry.side])).toEqual([
        ['workbench/node_modules', 'workbench'],
        ['node_modules/.pnpm/node_modules', undefined],
        ['node_modules/.pnpm/noise@1.0.0/node_modules', undefined],
      ])
    })

    it('lists node_modules of the root when it is a link, for both sides', () => {
      project()
      symlinkSync(outside, join(root, 'node_modules'))
      expect(outsideLinks(root).map((entry) => [entry.path, entry.side, entry.target])).toEqual([
        ['node_modules', undefined, outside],
      ])
    })

    it('lists node_modules of the root when it is a link into the project', () => {
      project()
      mkdirSync(join(root, 'product/model'), { recursive: true })
      symlinkSync(join(root, 'product/model'), join(root, 'node_modules'))
      expect(outsideLinks(root).map((entry) => entry.path)).toEqual(['node_modules'])
    })

    it('lists .pnpm when it is a link out of the project', () => {
      project()
      mkdirSync(join(root, 'node_modules'), { recursive: true })
      symlinkSync(outside, join(root, 'node_modules/.pnpm'))
      expect(outsideLinks(root).map((entry) => entry.path)).toEqual(['node_modules/.pnpm'])
    })

    describe('a link at a package folder', () => {
      const FOLDERS = [
        ['product/node_modules', 'product'],
        ['workbench/node_modules', 'workbench'],
        ['node_modules/.pnpm', undefined],
      ] as const
      const TARGETS = ['product/model', 'workbench', ''] as const

      it.each(FOLDERS.flatMap(([folder, side]) => TARGETS.map((target) => [folder, side, target] as const)))(
        'lists %s as a link to the project (%s%s) with no walk below it',
        (folder, side, target) => {
          project()
          mkdirSync(join(root, 'product/model/inner'), { recursive: true })
          mkdirSync(join(root, 'workbench/inner'), { recursive: true })
          symlinkSync(outside, join(root, 'product/model/inner/out'))
          symlinkSync(outside, join(root, 'workbench/inner/out'))
          mkdirSync(dirname(join(root, folder)), { recursive: true })
          const real = join(root, target)
          symlinkSync(relative(dirname(join(root, folder)), real) || '.', join(root, folder))
          expect(outsideLinks(root)).toEqual([{ path: folder, target: real, side }])
        },
      )

      it.each(FOLDERS)('lists %s as a dangling link', (folder, side) => {
        project()
        mkdirSync(join(root, folder, '..'), { recursive: true })
        symlinkSync('missing-folder', join(root, folder))
        expect(outsideLinks(root)).toEqual([{ path: folder, target: join(root, folder, '..', 'missing-folder'), side }])
      })

      it.each(FOLDERS)('gives no read path when %s is a link to a folder of the project', (folder, side) => {
        project()
        mkdirSync(join(root, 'product/other'), { recursive: true })
        ensurePackageFolders(root)
        rmSync(join(root, folder), { recursive: true })
        symlinkSync(relative(dirname(join(root, folder)), join(root, 'product/other')), join(root, folder))
        expect(packageReadPaths(packagesOf('product'), undefined, { all: true }).paths).toHaveLength(
          side === 'workbench' ? 2 : 0,
        )
        expect(packageReadPaths(packagesOf('workbench'), undefined, { all: true }).paths).toHaveLength(
          side === 'product' ? 2 : 0,
        )
      })

      it('reuses the links that the caller gives and walks nothing', () => {
        project()
        ensurePackageFolders(root)
        symlinkSync(outside, join(root, 'product/node_modules/x'))
        expect(packageReadPaths(packagesOf('product'), undefined, { all: true }).paths).toEqual([])
        expect(packageReadPaths(packagesOf('product'), [], { all: true }).paths).toHaveLength(2)
      })
    })

    it('lists a link that leads to a folder that does not exist', () => {
      project()
      link('product/node_modules', 'gone', join(outside, 'missing'))
      expect(outsideLinks(root)).toEqual([
        { path: 'product/node_modules/gone', target: join(outside, 'missing'), side: 'product' },
      ])
    })
  })

  describe('linkWarning', () => {
    it('names the side', () => {
      expect(linkWarning({ path: 'product/node_modules/x', target: '/somewhere/x', side: 'product' })).toBe(
        'wishem: warning: the link product/node_modules/x leads to /somewhere/x, which is outside the project. The scripts of product/ import no package.',
      )
    })

    it('names the project for a link in .pnpm', () => {
      expect(linkWarning({ path: 'node_modules/.pnpm/node_modules/x', target: '/somewhere/x', side: undefined })).toBe(
        'wishem: warning: the link node_modules/.pnpm/node_modules/x leads to /somewhere/x, which is outside the project. The scripts of the project import no package.',
      )
    })
  })

  describe('packageReadPaths', () => {
    it('gives the real paths of the side and of .pnpm', () => {
      project()
      install('product/node_modules', 'noise')
      expect(packageReadPaths(packagesOf('product'), undefined, { all: true }).paths).toEqual([
        join(root, 'product/node_modules'),
        join(root, 'node_modules/.pnpm'),
      ])
    })

    it('gives only the paths that exist', () => {
      project()
      mkdirSync(join(root, 'node_modules/.pnpm'), { recursive: true })
      expect(packageReadPaths(packagesOf('product'), undefined, { all: true }).paths).toEqual([
        join(root, 'node_modules/.pnpm'),
      ])
    })

    it('gives the path of the side of the folder only', () => {
      project()
      ensurePackageFolders(root)
      expect(packageReadPaths(packagesOf('workbench'), undefined, { all: true }).paths).toEqual([
        join(root, 'workbench/node_modules'),
        join(root, 'node_modules/.pnpm'),
      ])
    })

    it('gives none for the side with a link out of the project, and the other side keeps its paths', () => {
      project()
      ensurePackageFolders(root)
      link('product/node_modules', 'x', outside)
      expect(packageReadPaths(packagesOf('product'), undefined, { all: true }).paths).toEqual([])
      expect(packageReadPaths(packagesOf('workbench'), undefined, { all: true }).paths).toHaveLength(2)
    })

    it('gives none for both sides with a link in .pnpm', () => {
      project()
      ensurePackageFolders(root)
      link('node_modules/.pnpm/node_modules', 'product', join(root, 'product'))
      expect(packageReadPaths(packagesOf('product'), undefined, { all: true }).paths).toEqual([])
      expect(packageReadPaths(packagesOf('workbench'), undefined, { all: true }).paths).toEqual([])
    })

    it('gives none for a link named .bin or a link at the level of a slot', () => {
      project()
      ensurePackageFolders(root)
      link('product/node_modules', '.bin', join(root, 'product/model'))
      expect(packageReadPaths(packagesOf('product'), undefined, { all: true }).paths).toEqual([])
      rmSync(join(root, 'product/node_modules/.bin'))
      expect(packageReadPaths(packagesOf('product'), undefined, { all: true }).paths).toHaveLength(2)
      link('node_modules/.pnpm', 'evil', join(root, 'product'))
      expect(packageReadPaths(packagesOf('product'), undefined, { all: true }).paths).toEqual([])
    })

    it('gives none when node_modules of the side is a link to the model, the root, or the workbench', () => {
      project()
      mkdirSync(join(root, 'product/model'), { recursive: true })
      ensurePackageFolders(root)
      for (const target of [join(root, 'product/model'), root, join(root, 'workbench')]) {
        rmSync(join(root, 'product/node_modules'), { recursive: true, force: true })
        symlinkSync(target, join(root, 'product/node_modules'))
        expect(packageReadPaths(packagesOf('product'), undefined, { all: true }).paths).toEqual([])
        rmSync(join(root, 'product/node_modules'))
      }
    })

    it('gives none for both sides when node_modules of the root is a link', () => {
      project()
      mkdirSync(join(root, 'product/model/.pnpm'), { recursive: true })
      symlinkSync(join(root, 'product/model'), join(root, 'node_modules'))
      expect(packageReadPaths(packagesOf('product'), undefined, { all: true }).paths).toEqual([])
      expect(packageReadPaths(packagesOf('workbench'), undefined, { all: true }).paths).toEqual([])
    })

    it('gives none when node_modules of a side is a real folder below the model through a linked side', () => {
      file('pnpm-workspace.yaml', 'packages:\n  - workbench\n  - product\n')
      manifest('product', [])
      manifest('workbench', [])
      file('product/model/node_modules/keep.txt', 'x')
      file('product/model/scripts/keep.txt', 'x')
      rmSync(join(root, 'workbench'), { recursive: true })
      symlinkSync(join(root, 'product/model'), join(root, 'workbench'))
      file('product/model/package.json', '{}')
      expect(outsideLinks(root)).toEqual([])
      expect(packageReadPaths(packagesOf('workbench'), undefined, { all: true }).paths).toEqual([])
    })

    it('gives none when .pnpm is a link to the model, the root, a parent of the root, or the workbench', () => {
      project()
      mkdirSync(join(root, 'product/model'), { recursive: true })
      ensurePackageFolders(root)
      for (const target of [join(root, 'product/model'), root, dirname(root), join(root, 'workbench')]) {
        rmSync(join(root, 'node_modules/.pnpm'), { recursive: true, force: true })
        symlinkSync(target, join(root, 'node_modules/.pnpm'))
        expect(packageReadPaths(packagesOf('product'), undefined, { all: true }).paths).toEqual([])
        rmSync(join(root, 'node_modules/.pnpm'))
      }
    })
  })
})

describe('isStorePackageFolder', () => {
  let root = ''
  let other = ''

  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'wishem-store-')))
    other = realpathSync(mkdtempSync(join(tmpdir(), 'wishem-store-other-')))
  })

  afterEach(() => {
    rmSync(root, { recursive: true, force: true })
    rmSync(other, { recursive: true, force: true })
  })

  const store = () => join(root, 'node_modules', '.pnpm')

  /**
   * Makes a folder, with a `package.json` when `manifest` is true.
   */
  const made = (folder: string, manifest = true): string => {
    mkdirSync(folder, { recursive: true })
    if (manifest) {
      writeFileSync(join(folder, 'package.json'), '{}')
    }
    return folder
  }

  it('is true for a package and for a scoped package in a slot', () => {
    expect(isStorePackageFolder(root, made(join(store(), 'a@1.0.0', 'node_modules', 'a')))).toBe(true)
    expect(isStorePackageFolder(root, made(join(store(), '@s+n@1.0.0', 'node_modules', '@s', 'n')))).toBe(true)
  })

  it('is true for a link to a package of the store and for a root that is a link', () => {
    const folder = made(join(store(), 'a@1.0.0', 'node_modules', 'a'))
    link(join(other, 'alias'), folder)
    link(join(other, 'root'), root)

    expect(isStorePackageFolder(root, join(other, 'alias'))).toBe(true)
    expect(isStorePackageFolder(join(other, 'root'), folder)).toBe(true)
  })

  it('is false for a folder with no package.json and for a folder that does not exist', () => {
    expect(isStorePackageFolder(root, made(join(store(), 'a@1.0.0', 'node_modules', 'a'), false))).toBe(false)
    expect(isStorePackageFolder(root, join(store(), 'a@1.0.0', 'node_modules', 'gone'))).toBe(false)
  })

  it('is false for the store, a slot, and the node_modules folder of a slot, also with a package.json', () => {
    expect(isStorePackageFolder(root, made(store()))).toBe(false)
    expect(isStorePackageFolder(root, made(join(store(), 'a@1.0.0')))).toBe(false)
    expect(isStorePackageFolder(root, made(join(store(), 'a@1.0.0', 'node_modules')))).toBe(false)
  })

  it('is false for a folder of a slot that is not below its node_modules folder', () => {
    expect(isStorePackageFolder(root, made(join(store(), 'a@1.0.0', 'lib', 'a')))).toBe(false)
  })

  it('is false for a folder that is below a different folder of the store prefix', () => {
    expect(
      isStorePackageFolder(root, made(join(root, 'node_modules', '.pnpm-x', 'a@1.0.0', 'node_modules', 'a'))),
    ).toBe(false)
  })

  it('is false for a layout of the same shape outside the store', () => {
    // The part after the length of the store prefix has the shape of a slot.
    const pad = 'p'.repeat(Math.max(1, `${store()}/`.length - `${other}/`.length - 1))
    const folder = made(join(other, pad, 'a@1.0.0', 'node_modules', 'a'))

    expect(isStorePackageFolder(root, folder)).toBe(false)
    expect(isStorePackageFolder(root, made(join(root, 'product', 'node_modules', 'a')))).toBe(false)
  })

  it('is false for a link that leads out of the store', () => {
    link(join(store(), 'a@1.0.0', 'node_modules', 'out'), made(join(other, 'lib')))

    expect(isStorePackageFolder(root, join(store(), 'a@1.0.0', 'node_modules', 'out'))).toBe(false)
  })
})

describe('sidePackageFolders and packageFolderOf', () => {
  let root = ''

  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'wishem-side-packages-')))
  })

  afterEach(() => {
    rmSync(root, { recursive: true, force: true })
  })

  const folder = (name: string, version = '1.0.0') => slotFolder(root, { name, version })

  describe('sidePackageFolders', () => {
    it('gives the folders of the packages of the side and of their packages, and not those of the other side', () => {
      makeTestLayout(root, [
        { name: 'reexport', side: 'product', imports: ['noise'] },
        { name: 'noise' },
        { name: 'png', side: 'workbench' },
      ])

      expect(sidePackageFolders(root, 'product')).toEqual(new Set([folder('reexport'), folder('noise')]))
      expect(sidePackageFolders(root, 'workbench')).toEqual(new Set([folder('png')]))
    })

    it('gives the folder of a scoped package and its scoped package', () => {
      makeTestLayout(root, [{ name: '@s/top', side: 'product', imports: ['@s/inner'] }, { name: '@s/inner' }])

      expect(sidePackageFolders(root, 'product')).toEqual(new Set([folder('@s/top'), folder('@s/inner')]))
    })

    it('follows the links of the slot of a scoped package to an unscoped package', () => {
      makeTestLayout(root, [{ name: '@s/top', side: 'product', imports: ['noise'] }, { name: 'noise' }])

      expect(sidePackageFolders(root, 'product')).toEqual(new Set([folder('@s/top'), folder('noise')]))
    })

    it('keeps only links, also for a real folder of a package that is in a slot', () => {
      makeTestLayout(root, [{ name: 'a', side: 'product' }])
      const bundled = join(root, 'node_modules', '.pnpm', 'a@1.0.0', 'node_modules', 'bundled')
      mkdirSync(bundled)
      writeFileSync(join(bundled, 'package.json'), '{}')

      expect(sidePackageFolders(root, 'product')).toEqual(new Set([folder('a')]))
    })

    it('gives each folder once for a cycle of links', () => {
      makeTestLayout(root, [
        { name: 'a', side: 'product', imports: ['b'] },
        { name: 'b', imports: ['a'] },
      ])

      expect([...sidePackageFolders(root, 'product')].sort()).toEqual([folder('a'), folder('b')].sort())
    })

    it('visits the slot of each folder once for a cycle of three', () => {
      makeTestLayout(root, [
        { name: 'a', side: 'product', imports: ['b'] },
        { name: 'b', imports: ['c'] },
        { name: 'c', imports: ['a'] },
      ])
      vi.mocked(readdirSync).mockClear()

      expect([...sidePackageFolders(root, 'product')].sort()).toEqual([folder('a'), folder('b'), folder('c')].sort())
      expect(vi.mocked(readdirSync).mock.calls.length).toBeLessThanOrEqual(4)
    })

    it('does not follow a link out of the virtual store', () => {
      makeTestLayout(root, [{ name: 'a', side: 'product' }])
      const outside = realpathSync(mkdtempSync(join(tmpdir(), 'wishem-side-outside-')))
      try {
        mkdirSync(join(outside, 'lib'))
        writeFileSync(join(outside, 'lib', 'package.json'), '{}')
        link(join(root, 'node_modules', '.pnpm', 'a@1.0.0', 'node_modules', 'out'), join(outside, 'lib'))
        link(join(root, 'product', 'node_modules', 'out'), join(outside, 'lib'))

        expect(sidePackageFolders(root, 'product')).toEqual(new Set([folder('a')]))
      } finally {
        rmSync(outside, { recursive: true, force: true })
      }
    })

    it('does not keep a link to the virtual store itself or a real folder of the side', () => {
      makeTestLayout(root, [{ name: 'a', side: 'product' }])
      link(join(root, 'product', 'node_modules', 'store'), join(root, 'node_modules', '.pnpm'))
      mkdirSync(join(root, 'product', 'node_modules', 'real'))
      writeFileSync(join(root, 'product', 'node_modules', 'real', 'package.json'), '{}')

      expect(sidePackageFolders(root, 'product')).toEqual(new Set([folder('a')]))
    })

    it('scans only the @scope folders of node_modules for links, one level deep', () => {
      makeTestLayout(root, [{ name: 'a', side: 'product' }, { name: 'plain' }, { name: 'deep' }])
      const modules = join(root, 'product', 'node_modules')
      link(join(modules, 'dir', 'plain'), folder('plain'))
      link(join(modules, '@s', '@t', 'deep'), folder('deep'))

      expect(sidePackageFolders(root, 'product')).toEqual(new Set([folder('a')]))
    })

    it('gives an empty set when the side has no node_modules folder', () => {
      expect(sidePackageFolders(root, 'product')).toEqual(new Set())
    })
  })

  describe('linkedPackageFolders', () => {
    it('gives the folders that sidePackageFolders gives', () => {
      makeTestLayout(root, [
        { name: '@s/top', side: 'product', imports: ['noise'] },
        { name: 'noise', imports: ['@s/top'] },
        { name: 'png', side: 'workbench' },
      ])

      for (const side of ['product', 'workbench'] as const) {
        expect(linkedPackageFolders(root, side)).toEqual(sidePackageFolders(root, side))
      }
      expect(linkedPackageFolders(root, 'product')).toEqual(new Set([folder('@s/top'), folder('noise')]))
    })

    it('gives a folder with no package.json that a link reaches', () => {
      makeTestLayout(root, [{ name: 'a', side: 'product', imports: ['b'] }, { name: 'b' }])
      rmSync(join(folder('b'), 'package.json'))

      expect(linkedPackageFolders(root, 'product')).toEqual(new Set([folder('a'), folder('b')]))
      expect(sidePackageFolders(root, 'product')).toEqual(new Set([folder('a')]))
    })

    it('gives no folder for a link that does not lead into a slot of the store', () => {
      makeTestLayout(root, [{ name: 'a', side: 'product' }])
      link(join(root, 'product', 'node_modules', 'store'), join(root, 'node_modules', '.pnpm'))
      link(join(root, 'product', 'node_modules', 'out'), join(root, 'workbench', 'scripts'))

      expect(linkedPackageFolders(root, 'product')).toEqual(new Set([folder('a')]))
    })
  })

  describe('packageFolderOf', () => {
    it.each([
      [
        '/p/node_modules/.pnpm/@s+n@1.0.0/node_modules/@s/n/lib/a.js',
        '/p/node_modules/.pnpm/@s+n@1.0.0/node_modules/@s/n',
      ],
      ['/p/node_modules/a/node_modules/b/x/y.js', '/p/node_modules/a/node_modules/b'],
      ['/p/node_modules/a/node_modules/@s/b/x.js', '/p/node_modules/a/node_modules/@s/b'],
      ['file:///p/node_modules/a/index.js', '/p/node_modules/a'],
    ])('gives the folder of the package of %s', (path, expected) => {
      expect(packageFolderOf(path)).toBe(expected)
    })

    it.each(['/p/product/scripts/Count.ts', '/p/node_modules', '/p/node_modules/@s'])(
      'gives undefined for %s',
      (path) => {
        expect(packageFolderOf(path)).toBeUndefined()
      },
    )
  })
})

describe('the slot read paths of a side', () => {
  let root = ''

  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'wishem-slots-')))
  })

  afterEach(() => {
    rmSync(root, { recursive: true, force: true })
  })

  const packagesOf = (side: 'product' | 'workbench'): ScriptPackages => {
    const found = scriptPackages(join(root, side, 'scripts'))
    if (found === undefined) {
      throw new Error('The scripts folder is not in a project.')
    }
    return found
  }
  const slot = (name: string, version = '1.0.0') =>
    join(root, 'node_modules', '.pnpm', `${name.replace('/', '+')}@${version}`, 'node_modules')
  const modules = (side: 'product' | 'workbench') => join(root, side, 'node_modules')
  const store = () => join(root, 'node_modules', '.pnpm')

  const layout = () => {
    makeTestLayout(root, [
      { name: 'png', side: 'workbench', imports: ['zlib'] },
      { name: 'zlib' },
      { name: 'noise', side: 'product' },
    ])
  }
  const flagsLength = (slots: ReadonlySet<string>) =>
    [...slots].map((folder) => `--allow-fs-read=${folder}`).join(' ').length

  it('gives the side folder and the sorted slot folders of the closure', () => {
    layout()

    const result = packageReadPaths(packagesOf('workbench'))

    expect(result).toEqual({
      paths: [modules('workbench'), slot('png'), slot('zlib')],
      slots: new Set([slot('png'), slot('zlib')]),
      all: false,
    })
  })

  it('gives no slot of a package of the other side', () => {
    layout()

    expect(packageReadPaths(packagesOf('product')).paths).toEqual([modules('product'), slot('noise')])
  })

  it('gives the folder two levels above a scoped package', () => {
    makeTestLayout(root, [{ name: '@types/png', side: 'workbench' }])

    expect(packageReadPaths(packagesOf('workbench')).slots).toEqual(new Set([slot('@types/png')]))
  })

  it('gives .pnpm and the warning when the slot flags are longer than the limit', () => {
    makeTestLayout(root, [
      { name: 'png', side: 'workbench', imports: ['zlib', 'crc'] },
      { name: 'zlib' },
      { name: 'crc' },
    ])

    expect(packageReadPaths(packagesOf('workbench'), undefined, { limit: 200 })).toEqual({
      paths: [modules('workbench'), store()],
      slots: new Set(),
      all: true,
      warning:
        'wishem: warning: the scripts of workbench/ use 3 packages, which are too many read paths for the command line. ' +
        'They read each package of node_modules/.pnpm.',
    })
  })

  it('keeps the slots when the flags have exactly the limit of characters', () => {
    layout()
    const length = flagsLength(packageReadPaths(packagesOf('workbench')).slots)

    expect(packageReadPaths(packagesOf('workbench'), undefined, { limit: length }).all).toBe(false)
    expect(packageReadPaths(packagesOf('workbench'), undefined, { limit: length - 1 }).all).toBe(true)
  })

  it('has a limit of 24000 characters', () => {
    expect(READ_PATHS_LIMIT).toBe(24_000)
  })

  it('gives the two paths of the side and of .pnpm with the option all', () => {
    layout()

    expect(packageReadPaths(packagesOf('workbench'), undefined, { all: true, limit: 1 })).toEqual({
      paths: [modules('workbench'), store()],
      slots: new Set(),
      all: true,
    })
  })

  it('gives no path and no slot for a link out of the project', () => {
    layout()
    link(join(modules('workbench'), 'out'), tmpdir())

    expect(packageReadPaths(packagesOf('workbench'))).toEqual({ paths: [], slots: new Set(), all: false })
  })

  describe('missingPackages', () => {
    it('gives none for the paths of the current packages', () => {
      layout()
      const packages = packagesOf('workbench')

      expect(missingPackages(packages, packageReadPaths(packages))).toEqual([])
    })

    it('names a package whose slot an install adds after the first call', () => {
      layout()
      const packages = packagesOf('workbench')
      const granted = packageReadPaths(packages)
      makeFolder(join(slot('@types/png'), '@types', 'png'))
      link(join(modules('workbench'), '@types', 'png'), join(slot('@types/png'), '@types', 'png'))

      expect(missingPackages(packages, granted)).toEqual(['@types/png'])
    })

    it('names a package with a changed version', () => {
      layout()
      const packages = packagesOf('workbench')
      const granted = packageReadPaths(packages)
      makeFolder(join(slot('png', '2.0.0'), 'png'))
      rmSync(join(modules('workbench'), 'png'))
      link(join(modules('workbench'), 'png'), join(slot('png', '2.0.0'), 'png'))

      expect(missingPackages(packages, granted)).toEqual(['png'])
    })

    it('gives none for read paths with all', () => {
      layout()
      const packages = packagesOf('workbench')

      expect(missingPackages(packages, packageReadPaths(packages, undefined, { all: true }))).toEqual([])
    })
  })

  describe('packagesForNewProcess', () => {
    const install = (name: string, version: string) => {
      const folder = join(slot(name, version), name)
      mkdirSync(folder, { recursive: true })
      writeFileSync(join(folder, 'package.json'), JSON.stringify({ name, version }))
      rmSync(join(modules('workbench'), name), { force: true })
      link(join(modules('workbench'), name), folder)
    }
    const start = (all: boolean) => {
      layout()
      const packages = packagesOf('workbench')
      return { packages, granted: packageReadPaths(packages, undefined, { all }), atStart: linkedVersions(packages) }
    }

    it('records the versions of the packages that the side links', () => {
      expect(start(false).atStart).toEqual({ png: '1.0.0' })
    })

    it('names a package with a new slot', () => {
      const { packages, granted, atStart } = start(false)
      install('png', '2.0.0')

      expect(packagesForNewProcess(packages, granted, atStart)).toEqual(['png'])
    })

    it('names a package with a changed version for read paths with all', () => {
      const { packages, granted, atStart } = start(true)
      install('png', '2.0.0')

      expect(packagesForNewProcess(packages, granted, atStart)).toEqual(['png'])
    })

    it('gives none for equal versions', () => {
      const { packages, granted, atStart } = start(false)

      expect(packagesForNewProcess(packages, granted, atStart)).toEqual([])
    })

    it('gives none for a new name with read paths with all', () => {
      const { packages, granted, atStart } = start(true)
      install('crc', '1.0.0')

      expect(packagesForNewProcess(packages, granted, atStart)).toEqual([])
    })

    it('names a package that was added after the start and then changed, for read paths with all', () => {
      const { packages, granted, atStart } = start(true)
      install('crc', '1.0.0')
      expect(packagesForNewProcess(packages, granted, atStart)).toEqual([])
      install('crc', '2.0.0')

      expect(packagesForNewProcess(packages, granted, atStart)).toEqual(['crc'])
    })

    it('names a package that a record saw at 1.0.0 and an install changed to 2.0.0', () => {
      const { packages, granted, atStart } = start(true)
      install('crc', '1.0.0')
      recordLinkedVersions(packages, atStart)
      install('crc', '2.0.0')

      expect(packagesForNewProcess(packages, granted, atStart)).toEqual(['crc'])
    })

    it('keeps the base of a record for each atStart object', () => {
      const { packages, granted, atStart } = start(true)
      install('crc', '1.0.0')
      recordLinkedVersions(packages, atStart)
      install('crc', '2.0.0')
      const next = linkedVersions(packages)
      recordLinkedVersions(packages, next)

      expect(packagesForNewProcess(packages, granted, next)).toEqual([])
      expect(packagesForNewProcess(packages, granted, atStart)).toEqual(['crc'])
    })

    it('gives none for a package that was added after the start and is not changed', () => {
      const { packages, granted, atStart } = start(true)
      install('crc', '1.0.0')
      packagesForNewProcess(packages, granted, atStart)

      expect(packagesForNewProcess(packages, granted, atStart)).toEqual([])
    })
  })

  const makeFolder = (folder: string) => {
    mkdirSync(folder, { recursive: true })
    writeFileSync(join(folder, 'package.json'), '{}')
  }
})
