import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { makeLayout, NOISE, PNG } from '@thrashplay/wishem-construct-manager/script-packages-support'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { findProjectModule, findWorkbenchModule, wishemRoot as rootOf, workbenchModuleLine } from './module-check.js'
import { productSources } from './product-sources.js'
import type { ProductSources } from './product-sources.js'

const REPO = '/work/opus/nodejs/wishem'
const THIS_WISHEM_ROOT = rootOf()

describe('wishemRoot', () => {
  it('gives the node_modules folder that holds the Wishem package for a global install', () => {
    const dir = '/usr/lib/node_modules/@thrashplay/wishem/dist'

    expect(rootOf(dir)).toBe('/usr/lib/node_modules')
  })

  it('gives the node_modules folder that holds the Wishem package for a local install in the home folder', () => {
    const dir = '/home/u/node_modules/@thrashplay/wishem/dist/build'

    expect(rootOf(dir)).toBe('/home/u/node_modules')
  })
})

describe('findWorkbenchModule', () => {
  it.each(['workbench', 'workbench-app', 'command'])('finds a module of %s', (name) => {
    const id = `${REPO}/${name}/src/index.ts`

    expect(findWorkbenchModule([`${REPO}/hub/src/hub.ts`, id])).toBe(id)
  })

  it('finds a module of a published package of the workbench', () => {
    const id = '/x/node_modules/@thrashplay/wishem-workbench-app/dist/index.js'

    expect(findWorkbenchModule([id])).toBe(id)
  })

  it('finds a module of Vite', () => {
    const id = '/x/node_modules/.pnpm/vite@8.0.0/node_modules/vite/dist/node/index.js'

    expect(findWorkbenchModule([id])).toBe(id)
  })

  it('finds a module of construct-manager other than the product construct and the ids', () => {
    const id = `${REPO}/construct-manager/src/launchers.ts`

    expect(findWorkbenchModule([`${REPO}/construct-manager/src/product-construct.ts`, id])).toBe(id)
  })

  it.each([
    `${REPO}/construct-manager/src/launchers/docker.ts`,
    `${REPO}/construct-manager/dist/launchers/docker.js`,
    '/x/node_modules/@thrashplay/wishem-construct-manager/dist/sub/x.js',
  ])('finds a module of construct-manager in a sub-folder: %s', (id) => {
    expect(findWorkbenchModule([id])).toBe(id)
  })

  it.each([`${REPO}/construct-manager/src/sub/ids.ts`, `${REPO}/construct-manager/src/sub/product-construct.ts`])(
    'finds a module in a sub-folder that has the name of an allowed module: %s',
    (id) => {
      expect(findWorkbenchModule([id])).toBe(id)
    },
  )

  it('passes the reaper of construct-manager', () => {
    expect(
      findWorkbenchModule([`${REPO}/construct-manager/src/reaper.ts`, `${REPO}/construct-manager/dist/reaper.js`]),
    ).toBeUndefined()
  })

  it('passes the product construct and the ids of construct-manager', () => {
    expect(
      findWorkbenchModule([
        `${REPO}/construct-manager/src/product-construct.ts`,
        `${REPO}/construct-manager/src/ids.ts`,
        `${REPO}/construct-manager/dist/product-construct.js`,
      ]),
    ).toBeUndefined()
  })

  it('passes the modules of the task process of construct-manager', () => {
    expect(
      findWorkbenchModule([
        `${REPO}/construct-manager/src/task-process.ts`,
        `${REPO}/construct-manager/src/task-process-child.ts`,
        `${REPO}/construct-manager/src/script-process.ts`,
        `${REPO}/construct-manager/src/process-bytes.ts`,
        `${REPO}/construct-manager/dist/task-process.js`,
      ]),
    ).toBeUndefined()
  })

  it('passes the child end of construct-manager', () => {
    expect(
      findWorkbenchModule([
        `${REPO}/construct-manager/src/child-ended.ts`,
        `${REPO}/construct-manager/dist/child-ended.js`,
      ]),
    ).toBeUndefined()
  })

  it('passes the secret guard of construct-manager', () => {
    expect(
      findWorkbenchModule([
        `${REPO}/construct-manager/src/secret-guard.ts`,
        `${REPO}/construct-manager/dist/secret-guard.js`,
      ]),
    ).toBeUndefined()
  })

  it.each([
    `${REPO}/construct-manager/src/task-process-entry.ts`,
    `${REPO}/construct-manager/src/task-process-support.ts`,
    `${REPO}/construct-manager/src/launcher-tasks.ts`,
  ])('finds a module of construct-manager that the task process does not need: %s', (id) => {
    expect(findWorkbenchModule([id])).toBe(id)
  })

  it('finds a module of construct-manager with a name that only ends like an allowed name', () => {
    const id = `${REPO}/construct-manager/src/not-product-construct.ts`

    expect(findWorkbenchModule([id])).toBe(id)
  })

  it.each([`${REPO}/construct-manager/src/ids.tsx`, `${REPO}/construct-manager/src/reaper.js.map`])(
    'finds a module of construct-manager with a name that only starts like an allowed name: %s',
    (id) => {
      expect(findWorkbenchModule([id])).toBe(id)
    },
  )

  it('passes the modules that a product holds, and the helpers of Vite', () => {
    expect(
      findWorkbenchModule([
        `${REPO}/hub/src/hub.ts`,
        `${REPO}/workbench-extra/src/x.ts`,
        `${REPO}/sample-product/src/index.ts`,
        '/x/node_modules/react/index.js',
        '\0vite/preload-helper.js',
        '\0vite/modulepreload-polyfill.js',
      ]),
    ).toBeUndefined()
  })

  it('ignores the marks of a plugin in an ID', () => {
    const id = `${REPO}/command/src/cli.ts`

    expect(findWorkbenchModule([`\0${id}?commonjs-proxy`])).toBe(id)
  })
})

describe('workbenchModuleLine', () => {
  it('gives the line of the spec', () => {
    expect(workbenchModuleLine('/a/b.ts')).toBe('wishem: the build holds /a/b.ts, which is not part of a product')
  })
})

describe('findProjectModule', () => {
  let base: string
  let root: string
  let sources: ProductSources
  let views: string
  let wishemRoot: string
  let outside: string

  const noise = () => join(root, 'node_modules', '.pnpm', 'noise@1.0.0', 'node_modules', 'noise', 'index.js')
  const png = () => join(root, 'node_modules', '.pnpm', 'png@1.0.0', 'node_modules', 'png', 'index.js')

  beforeAll(async () => {
    base = await realpath(await mkdtemp(join(tmpdir(), 'wishem-project-module-')))
    root = join(base, 'project')
    wishemRoot = join(base, 'wishem')
    outside = join(base, 'outside')
    await mkdir(root)
    await mkdir(wishemRoot)
    await mkdir(outside)
    await makeLayout(root, [NOISE, PNG])
    views = join(root, 'product', 'views', 'react')
    await mkdir(views, { recursive: true })
    const found = productSources(join(root, 'product', 'scripts'))
    if (found === undefined) {
      throw new Error('no sources')
    }
    sources = found
  })

  afterAll(async () => {
    await rm(base, { recursive: true, force: true })
  })

  it('allows a hoisted dependency of Wishem and finds a file of the person in the home folder', () => {
    const installed = rootOf(join(outside, 'node_modules', '@thrashplay', 'wishem', 'dist'))
    const hoisted = join(outside, 'node_modules', 'react', 'index.js')
    const person = join(outside, 'views', 'x.ts')

    expect(findProjectModule([hoisted], sources, { page: true, wishemRoot: installed })).toBeUndefined()
    expect(findProjectModule([person], sources, { page: true, wishemRoot: installed })).toBe(person)
  })

  it('finds a module of a package of the workbench side only', () => {
    expect(findProjectModule([noise(), png()], sources, { views, wishemRoot })).toBe(png())
  })

  it('finds a file of the product model', () => {
    const id = join(root, 'product', 'model', 'state.json')

    expect(findProjectModule([id], sources, { views, wishemRoot })).toBe(id)
  })

  it('finds a file of the workbench folder', () => {
    const id = join(root, 'workbench', 'scripts', 'x.ts')

    expect(findProjectModule([id], sources, { views, wishemRoot })).toBe(id)
  })

  it('allows a script, a file of the views folder, and a module of a product package', () => {
    const ids = [join(root, 'product', 'scripts', 'Count.ts'), join(views, 'A.tsx'), noise()]

    expect(findProjectModule(ids, sources, { views, wishemRoot })).toBeUndefined()
  })

  it('ignores a module outside the project, a virtual module, and the marks of a plugin', () => {
    const ids = [join(outside, 'lib.js'), '\0vite/preload-helper.js', `\0${noise()}?commonjs-proxy`]

    expect(findProjectModule(ids, sources, { views, wishemRoot })).toBeUndefined()
  })

  it('finds a module with a mark of a plugin by its clean ID', () => {
    expect(findProjectModule([`\0${png()}?commonjs-proxy`], sources, { views, wishemRoot })).toBe(png())
  })

  it('refuses a views folder file when no views folder is given', () => {
    expect(findProjectModule([join(views, 'A.tsx')], sources, { wishemRoot })).toBe(join(views, 'A.tsx'))
  })

  it('allows a view of a project below a link, with the views folder given as a real path', async () => {
    const linked = join(base, 'linked')
    await symlink(root, linked)
    const found = productSources(join(linked, 'product', 'scripts'))
    if (found === undefined) {
      throw new Error('no sources')
    }

    expect(
      findProjectModule([join(views, 'A.tsx')], found, { views: join(linked, 'product', 'views', 'react') }),
    ).toBeUndefined()
  })

  describe('an installed layout of the scripts package', () => {
    const SCRIPTS = '@thrashplay/wishem-scripts'
    let installed: string
    let installedSources: ProductSources
    let store: string

    beforeAll(async () => {
      installed = join(base, 'installed')
      await mkdir(installed)
      await makeLayout(installed, [])
      store = join(installed, 'node_modules', '.pnpm', '@thrashplay+wishem-scripts@1.0.0', 'node_modules', SCRIPTS)
      await mkdir(join(store, 'dist'), { recursive: true })
      await writeFile(
        join(store, 'package.json'),
        JSON.stringify({ name: SCRIPTS, exports: { '.': { import: { import: './dist/index.js' } }, './*': null } }),
      )
      await writeFile(join(store, 'dist', 'index.js'), '')
      await writeFile(join(store, 'dist', 'node.js'), '')
      await writeFile(join(store, 'dist', 'other.js'), '')
      await mkdir(join(installed, 'node_modules', '@thrashplay'), { recursive: true })
      await symlink(store, join(installed, 'node_modules', SCRIPTS))
      const other = join(installed, 'node_modules', '.pnpm', 'left-pad@1.0.0', 'node_modules', 'left-pad')
      await mkdir(other, { recursive: true })
      await writeFile(join(other, 'index.js'), '')
      const found = productSources(join(installed, 'product', 'scripts'))
      if (found === undefined) {
        throw new Error('no sources')
      }
      installedSources = found
    })

    it('gives the result for the root entry by the id below the store of pnpm', () => {
      const id = join(store, 'dist', 'index.js')

      expect(findProjectModule([id], installedSources, { wishemRoot })).toBeUndefined()
    })

    it('gives the result for the root entry by the id of the link in node_modules', () => {
      const id = join(installed, 'node_modules', SCRIPTS, 'dist', 'index.js')

      expect(findProjectModule([id], installedSources, { wishemRoot })).toBeUndefined()
    })

    it.each(['node.js', 'other.js'])('finds the file %s of the scripts package that is not the root entry', (name) => {
      const id = join(installed, 'node_modules', SCRIPTS, 'dist', name)

      expect(findProjectModule([id], installedSources, { wishemRoot })).toBe(id)
    })

    it('finds the root entry of a copy of the scripts package below the product folder', async () => {
      const copy = join(installed, 'product', 'node_modules', SCRIPTS)
      await mkdir(join(copy, 'dist'), { recursive: true })
      await writeFile(
        join(copy, 'package.json'),
        JSON.stringify({ name: SCRIPTS, exports: { '.': { import: { import: './dist/index.js' } } } }),
      )
      await writeFile(join(copy, 'dist', 'index.js'), '')
      const id = join(copy, 'dist', 'index.js')

      expect(findProjectModule([id], installedSources, { wishemRoot })).toBe(id)
    })

    it('finds a module of another package below the store of pnpm', () => {
      const id = join(installed, 'node_modules', '.pnpm', 'left-pad@1.0.0', 'node_modules', 'left-pad', 'index.js')

      expect(findProjectModule([id], installedSources, { wishemRoot })).toBe(id)
    })
  })

  describe('the dependency closure of the scripts root entry, in a pnpm layout', () => {
    let project: string
    let projectSources: ProductSources

    const slot = (folder: string, name: string) => join(project, 'node_modules', '.pnpm', folder, 'node_modules', name)
    const scripts = (file: string) =>
      join(slot('@thrashplay+wishem-scripts@1.0.0', '@thrashplay/wishem-scripts'), 'dist', file)
    const core = () => join(slot('@thrashplay+wishem-core@1.0.0', '@thrashplay/wishem-core'), 'index.js')
    const fastPng = () => join(slot('fast-png@8.0.0', 'fast-png'), 'lib', 'index.js')
    const fflate = () => join(slot('fflate@0.8.2', 'fflate'), 'index.js')
    const iobuffer = () => join(slot('iobuffer@6.0.1', 'iobuffer'), 'index.js')

    const addPackage = async (folder: string, name: string, dependencies: [string, string][] = []) => {
      const path = slot(folder, name)
      await mkdir(path, { recursive: true })
      await writeFile(
        join(path, 'package.json'),
        JSON.stringify({
          name,
          exports: { '.': { import: { import: './dist/index.js' } } },
          dependencies: Object.fromEntries(dependencies.map(([, dependency]) => [dependency, '1.0.0'])),
        }),
      )
      for (const [dependencyFolder, dependency] of dependencies) {
        const link = join(project, 'node_modules', '.pnpm', folder, 'node_modules', dependency)
        await mkdir(dirname(link), { recursive: true })
        await symlink(slot(dependencyFolder, dependency), link)
      }
    }

    const addFile = async (path: string, text = '') => {
      await mkdir(dirname(path), { recursive: true })
      await writeFile(path, text)
    }

    beforeAll(async () => {
      project = join(base, 'closure')
      await mkdir(project)
      await makeLayout(project, [])
      await addPackage('fflate@0.8.2', 'fflate')
      await addPackage('iobuffer@6.0.1', 'iobuffer')
      await addPackage('fast-png@8.0.0', 'fast-png', [
        ['fflate@0.8.2', 'fflate'],
        ['iobuffer@6.0.1', 'iobuffer'],
      ])
      await addPackage('@thrashplay+wishem-core@1.0.0', '@thrashplay/wishem-core')
      await addPackage('@thrashplay+wishem-scripts@1.0.0', '@thrashplay/wishem-scripts', [
        ['@thrashplay+wishem-core@1.0.0', '@thrashplay/wishem-core'],
        ['fast-png@8.0.0', 'fast-png'],
      ])
      await addFile(scripts('index.js'), "export { png } from './png.js'\nexport {\n  stage,\n} from './stage.js'\n")
      await addFile(scripts('png.js'), "import { decode } from 'fast-png'\nexport const png = decode\n")
      await addFile(scripts('stage.js'), "import { png } from './png.js'\nimport './mark.js'\n")
      await addFile(scripts('mark.js'))
      await addFile(scripts('node.js'), "import './png.js'\n")
      for (const file of [core(), fastPng(), fflate(), iobuffer()]) {
        await addFile(file)
      }
      const found = productSources(join(project, 'product', 'scripts'))
      if (found === undefined) {
        throw new Error('no sources')
      }
      projectSources = found
    })

    const check = (ids: string[]) => findProjectModule(ids, projectSources, { wishemRoot })

    it('allows the root entry, the files of fast-png, and the files of its dependencies', () => {
      expect(check([scripts('index.js'), fastPng(), fflate(), iobuffer(), core()])).toBeUndefined()
    })

    it('allows the files that the root entry imports, with no root entry in the bundle', () => {
      expect(check([scripts('stage.js'), scripts('png.js'), scripts('mark.js'), fastPng()])).toBeUndefined()
    })

    it('finds a file of the scripts package that the root entry does not import', () => {
      expect(check([scripts('png.js'), scripts('node.js')])).toBe(scripts('node.js'))
    })

    it('finds a module of a package outside the closure', async () => {
      await addPackage('fflate@0.7.0', 'fflate')
      const other = join(slot('fflate@0.7.0', 'fflate'), 'index.js')
      await addFile(other)

      expect(check([scripts('png.js'), fastPng(), other])).toBe(other)
    })
  })

  describe('exemptions that stay narrow', () => {
    const near = (folder: string, name: string) => join(`${folder}-near`, name)

    it('finds each file of product/ that is not below the views folder or the scripts folder', () => {
      const ids = [
        join(root, 'product', 'views', 'vue', 'B.tsx'),
        join(root, 'product', 'views', 'X.tsx'),
        join(root, 'product', 'package.json'),
        join(root, 'product', 'model', 'state.json'),
        near(views, 'A.tsx'),
        near(join(root, 'product', 'scripts'), 'x.ts'),
      ]

      for (const id of ids) {
        expect(findProjectModule([id], sources, { views, wishemRoot })).toBe(id)
      }
    })

    it('finds a file of the store that is not below a folder of a product package', () => {
      const other = join(root, 'node_modules', '.pnpm', 'other@1.0.0', 'node_modules', 'other', 'index.js')
      const near = join(`${join(root, 'node_modules', '.pnpm', 'noise@1.0.0', 'node_modules', 'noise')}-near`, 'i.js')

      expect(findProjectModule([other], sources, { views, wishemRoot })).toBe(other)
      expect(findProjectModule([near], sources, { views, wishemRoot })).toBe(near)
    })

    it('allows a file of the scripts folder for both bundles', () => {
      const id = join(root, 'product', 'scripts', 'Count.ts')

      expect(findProjectModule([id], sources, { views, wishemRoot })).toBeUndefined()
      expect(findProjectModule([id], sources, { views, wishemRoot, page: true })).toBeUndefined()
    })

    it('judges an ID by its real path', async () => {
      const links = await mkdtemp(join(base, 'links-'))
      const modelFile = join(root, 'product', 'model', 'state.json')
      await mkdir(join(modelFile, '..'), { recursive: true })
      await writeFile(modelFile, '{}')
      await mkdir(join(views, 'sub'), { recursive: true })
      const toModel = join(links, 'model.json')
      const toPng = join(links, 'png.js')
      const toNoise = join(links, 'noise.js')
      const viewToModel = join(views, 'sub', 'model.json')
      await symlink(modelFile, toModel)
      await symlink(png(), toPng)
      await symlink(noise(), toNoise)
      await symlink(modelFile, viewToModel)

      expect(findProjectModule([toModel], sources, { views, wishemRoot })).toBe(toModel)
      expect(findProjectModule([toPng], sources, { views, wishemRoot })).toBe(toPng)
      expect(findProjectModule([toNoise], sources, { views, wishemRoot })).toBeUndefined()
      expect(findProjectModule([viewToModel], sources, { views, wishemRoot })).toBe(viewToModel)
    })

    it('judges a views folder that is a link by its real path', async () => {
      const links = await mkdtemp(join(base, 'links-'))
      await mkdir(views, { recursive: true })
      await writeFile(join(views, 'L.tsx'), '')
      const viewsLink = join(links, 'views')
      await symlink(views, viewsLink)

      expect(findProjectModule([join(views, 'L.tsx')], sources, { views: viewsLink, wishemRoot })).toBeUndefined()
    })

    describe('for the page bundle', () => {
      it('judges no ID that is not absolute and no absolute file of the project that no guarded folder holds', () => {
        const ids = ['react/index.js', './x.js', join(root, 'other.js'), join(root, 'package.json')]

        expect(findProjectModule(ids, sources, { views, wishemRoot, page: true })).toBeUndefined()
      })

      it('refuses a file next to the project and next to Wishem', () => {
        for (const id of [near(root, 'x.js'), near(wishemRoot, 'x.js')]) {
          expect(findProjectModule([id], sources, { views, wishemRoot, page: true })).toBe(id)
        }
      })

      it('judges an absolute ID by its real path', async () => {
        const links = await mkdtemp(join(base, 'links-'))
        const inWishem = join(wishemRoot, 'react.js')
        await writeFile(inWishem, '')
        const toWishem = join(links, 'wishem.js')
        const toOutside = join(wishemRoot, 'escape.js')
        await symlink(inWishem, toWishem)
        await symlink(join(outside, 'lib.js'), toOutside)
        await writeFile(join(outside, 'lib.js'), '')

        expect(findProjectModule([toWishem], sources, { views, wishemRoot, page: true })).toBeUndefined()
        expect(findProjectModule([toOutside], sources, { views, wishemRoot, page: true })).toBe(toOutside)
      })

      it('uses the root of this Wishem by default', () => {
        const inside = join(THIS_WISHEM_ROOT, 'package.json')

        expect(findProjectModule([inside], sources, { views, page: true })).toBeUndefined()
        expect(findProjectModule([join(outside, 'lib.js')], sources, { views, page: true })).toBe(
          join(outside, 'lib.js'),
        )
      })
    })
  })

  describe('for the page bundle', () => {
    it('refuses a module of a product package', () => {
      expect(findProjectModule([noise()], sources, { views, wishemRoot, page: true })).toBe(noise())
    })

    it('refuses an absolute module outside the project and outside Wishem', () => {
      const id = join(outside, 'lib.js')

      expect(findProjectModule([id], sources, { views, wishemRoot, page: true })).toBe(id)
    })

    it('allows an absolute module of Wishem, a file of the views folder, and a virtual module', () => {
      const ids = [
        join(wishemRoot, 'node_modules', 'react', 'index.js'),
        join(views, 'A.tsx'),
        '\0virtual:wishem-product-views',
      ]

      expect(findProjectModule(ids, sources, { views, wishemRoot, page: true })).toBeUndefined()
    })

    it('still refuses a file of the product model', () => {
      const id = join(root, 'product', 'model', 'state.json')

      expect(findProjectModule([id], sources, { views, wishemRoot, page: true })).toBe(id)
    })
  })
})

describe('wishemRoot', () => {
  it('gives a folder above this package that holds the workspace file', () => {
    const root = rootOf()

    expect(import.meta.dirname.startsWith(root + '/')).toBe(true)
    expect(existsSync(join(root, 'pnpm-workspace.yaml'))).toBe(true)
  })
})
