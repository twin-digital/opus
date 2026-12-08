// @vitest-environment node
import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { cp, mkdir, mkdtemp, readdir, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, delimiter, join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import type { Readable } from 'node:stream'
import { makeLayout, PNG } from '@thrashplay/wishem-construct-manager/script-packages-support'
import type { LayoutPackage } from '@thrashplay/wishem-construct-manager/script-packages-support'
import { build } from 'vite'
import type { Plugin } from 'vite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { reapWhenParentDies } from '../run/reap.js'
import {
  productImportsPlugin,
  productSources,
  refusalLine,
  viewImportsPlugin,
  viewRefusalLine,
  type ImportRefusal,
  type ProductSources,
} from './product-sources.js'
import { runConfig } from './run-config.js'

const SAMPLE = resolve(import.meta.dirname, '..', '..', '..', 'sample-product')
const COUNT_SIDECAR = join(SAMPLE, 'scripts', 'Count.script.json')
// Measured: a construct bundle takes under 2 s. Each limit is at least 3 times that time.
const BUILD_MS = 30_000
const RUN_MS = 40_000
const WAIT_MS = 15_000
const SECRET = 'STATE-JSON-SECRET-TEXT'

const NODES = (process.env.WISHEM_TEST_NODES ?? '').split(delimiter).filter((node) => node !== '')
if (NODES.length === 0) {
  NODES.push(process.execPath)
}

const COUNT_USING = (imports: string, body = 'void 0') =>
  `${imports}\nexport default { 'time/advance': () => { ${body}; return undefined } }\n`

/**
 * The folder of the package `name` of a hand-made layout, in the slot of version 1.0.0.
 */
const slot = (root: string, name: string) => join(root, 'node_modules', '.pnpm', `${name}@1.0.0`, 'node_modules', name)

interface FakeResult {
  id: string
  external?: boolean
}

/**
 * Calls the `resolveId` hook of a plugin with a fake context whose `resolve` gives `result`.
 */
const callResolve = async (
  plugin: Plugin,
  result: FakeResult | null,
  source: string,
  importer: string | undefined,
): Promise<{ result: unknown; resolved: boolean; error: string | undefined }> => {
  let resolved = false
  let error: string | undefined
  const context = {
    resolve: () => {
      resolved = true
      return Promise.resolve(result)
    },
    error: (message: string) => {
      error = message
      throw new Error(message)
    },
  }
  const hook = plugin.resolveId as unknown
  const handler = typeof hook === 'function' ? hook : (hook as { handler: unknown }).handler
  let output: unknown
  try {
    output = await (handler as (...args: unknown[]) => Promise<unknown>).call(context, source, importer, {
      kind: 'import-statement',
    })
  } catch {
    output = 'error'
  }
  return { result: output, resolved, error }
}

describe('product sources', () => {
  let root: string
  let project: string
  let sources: ProductSources
  let outside: string

  const files = async (folder: string) =>
    (await readdir(folder, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile())

  const noOutputHolds = async (folder: string, text: string) => {
    for (const entry of await files(folder)) {
      expect(await readFile(join(entry.parentPath, entry.name), 'utf8')).not.toContain(text)
    }
  }

  /**
   * Makes the project `<root>/<name>` by hand with the scripts `Count.ts` and gives its sources.
   */
  const makeProject = async (
    name: string,
    packages: readonly LayoutPackage[],
    code: string,
  ): Promise<{ folder: string; scripts: string; sources: ProductSources }> => {
    const folder = join(root, name)
    await mkdir(folder)
    await makeLayout(folder, packages, SECRET)
    const scripts = join(folder, 'product', 'scripts')
    await cp(COUNT_SIDECAR, join(scripts, 'Count.script.json'))
    await writeFile(join(scripts, 'Count.ts'), code)
    const found = productSources(scripts)
    if (found === undefined) {
      throw new Error('no sources')
    }
    return { folder, scripts, sources: found }
  }

  /**
   * Builds `construct.mjs` of a project with the guard, into a new folder.
   */
  const bundle = async (
    made: { scripts: string; sources: ProductSources },
    refusals: ImportRefusal[],
  ): Promise<string> => {
    const outDir = await mkdtemp(join(root, 'out-'))
    await build(
      runConfig({
        entry: 'construct',
        productScripts: made.scripts,
        outDir,
        sources: made.sources,
        refusals,
      }),
    )
    return outDir
  }

  beforeAll(async () => {
    root = await realpath(await mkdtemp(join(tmpdir(), 'wishem-product-sources-')))
    outside = join(root, 'outside')
    await mkdir(outside)
    await writeFile(join(outside, 'lib.js'), `export const outsideValue = 'OUTSIDE-FILE-TEXT'\n`)
    const made = await makeProject('base', [PNG, { name: 'noise', side: 'product', code: 'export const n = 1\n' }], '')
    project = made.folder
    sources = made.sources
  })

  afterAll(async () => {
    await rm(root, { recursive: true, force: true })
  })

  describe('productSources', () => {
    it('gives the real root, the real scripts folder, and the real package folders', () => {
      expect(sources.root).toBe(project)
      expect(sources.scripts).toBe(join(project, 'product', 'scripts'))
      expect([...sources.packages]).toEqual([slot(project, 'noise')])
    })

    it('gives real paths for a scripts folder that is below a link', async () => {
      const made = await makeProject('below-link', [PNG, { name: 'noise', side: 'product', code: '' }], '')
      const linked = join(root, 'below-link-alias')
      await symlink(made.folder, linked)

      const found = productSources(join(linked, 'product', 'scripts'))

      expect(found?.root).toBe(made.folder)
      expect(found?.scripts).toBe(join(made.folder, 'product', 'scripts'))
      expect([...(found?.packages ?? [])]).toEqual([slot(made.folder, 'noise')])
    })

    it('gives undefined for a scripts folder outside a project and for the side of the workbench', () => {
      expect(productSources(join(outside, 'scripts'))).toBeUndefined()
      expect(productSources(join(project, 'workbench', 'scripts'))).toBeUndefined()
    })
  })

  describe('refusalLine', () => {
    it('names the package, its version, and the specifier', () => {
      const leak = slot(project, 'noise')

      expect(
        refusalLine({ importer: join(leak, 'index.js'), specifier: '../x?raw', packageFolder: leak }, sources),
      ).toBe('wishem: the package noise 1.0.0 imports ../x?raw, which is not a file of a product package')
    })

    /**
     * Makes a package folder with a package.json that holds `manifest`.
     */
    const packageWith = async (manifest: unknown): Promise<string> => {
      const folder = await mkdtemp(join(root, 'manifest-'))
      await writeFile(join(folder, 'package.json'), JSON.stringify(manifest))
      return folder
    }

    it('removes control and escape characters from the name, the version, and the specifier of a package', async () => {
      const folder = await packageWith({ name: 'bad\u001b[31mname\u001b]0;title\u0007', version: '1.0\n2' })
      const line = refusalLine(
        { importer: join(folder, 'index.js'), specifier: 'x\u001b[2Jy\nz', packageFolder: folder },
        sources,
      )

      expect(line).toBe(
        'wishem: the package badname 1.0\\u{a}2 imports xy\\u{a}z, which is not a file of a product package',
      )
    })

    it('gives (no version) for a package with no version', async () => {
      const folder = await packageWith({ name: 'leak' })

      expect(refusalLine({ importer: join(folder, 'index.js'), specifier: 'x', packageFolder: folder }, sources)).toBe(
        'wishem: the package leak (no version) imports x, which is not a file of a product package',
      )
    })

    it('gives the base name of the folder and (no version) for a package with no string name and no string version', async () => {
      const folder = await packageWith({ name: 7, version: 1 })
      const line = refusalLine({ importer: join(folder, 'index.js'), specifier: 'x', packageFolder: folder }, sources)

      expect(line).toBe(
        `wishem: the package ${basename(folder)} (no version) imports x, which is not a file of a product package`,
      )
    })

    it('removes control and escape characters from the file and the specifier of a script', () => {
      const line = refusalLine(
        {
          importer: join(sources.scripts, 'a\u001b[31m\tb.ts'),
          specifier: '../x\u0007\u001b[2J',
          packageFolder: undefined,
        },
        sources,
      )

      expect(line).toBe(
        'wishem: the product script a\\u{9}b.ts imports ../x\\u{7}, which is not a file of the product scripts folder or of a product package',
      )
    })

    it('names the script below the scripts folder for an import of a script', () => {
      expect(
        refusalLine(
          {
            importer: join(sources.scripts, 'sub', 'Count.ts'),
            specifier: '../model/state.json',
            packageFolder: undefined,
          },
          sources,
        ),
      ).toBe(
        'wishem: the product script sub/Count.ts imports ../model/state.json, which is not a file of the product scripts folder or of a product package',
      )
    })
  })

  describe('viewRefusalLine', () => {
    const views = () => join(project, 'product', 'views', 'react')

    it('names the view and the package', () => {
      const leak = slot(project, 'noise')

      expect(
        viewRefusalLine({ importer: join(views(), 'A.tsx'), specifier: 'noise', packageFolder: leak }, views()),
      ).toBe('wishem: the view A.tsx imports the package noise; a view cannot use a product package')
    })

    it('removes control and escape characters from the file, the specifier, and the name', async () => {
      const folder = await mkdtemp(join(root, 'manifest-'))
      await writeFile(join(folder, 'package.json'), JSON.stringify({ name: 'p\u001b[31mq\n' }))

      expect(
        viewRefusalLine(
          { importer: join(views(), 'A\u001b[31m\t.tsx'), specifier: 'x\u001b[2J\n', packageFolder: undefined },
          views(),
        ),
      ).toBe('wishem: the view A\\u{9}.tsx imports the package x\\u{a}; a view cannot use a product package')
      expect(
        viewRefusalLine({ importer: join(views(), 'A.tsx'), specifier: 'x', packageFolder: folder }, views()),
      ).toBe('wishem: the view A.tsx imports the package pq\\u{a}; a view cannot use a product package')
    })
  })

  describe('productImportsPlugin (each rule, with a fake resolve)', () => {
    const inPackage = () => join(slot(project, 'noise'), 'index.js')
    const inScript = () => join(sources.scripts, 'Count.ts')

    const run = (result: FakeResult | null, source: string, importer: string | undefined) => {
      const refusals: ImportRefusal[] = []
      const plugin = productImportsPlugin(sources, refusals)
      return callResolve(plugin, result, source, importer).then((out) => ({ ...out, refusals }))
    }

    it('judges no import of a file that is neither a script nor a file of a package', async () => {
      const out = await run({ id: '/elsewhere/x.js' }, './x.js', '/elsewhere/y.js')

      expect(out.resolved).toBe(false)
      expect(out.result).toBeNull()
    })

    it('judges no import with no importer', async () => {
      const out = await run({ id: '/elsewhere/x.js' }, './x.js', undefined)

      expect(out.resolved).toBe(false)
      expect(out.result).toBeNull()
    })

    it('refuses a specifier with a query, also when the result has none', async () => {
      const out = await run({ id: join(slot(project, 'noise'), 'index.js') }, './index.js?raw', inPackage())

      expect(out.result).toBe('error')
      expect(out.refusals).toEqual([
        { importer: inPackage(), specifier: './index.js?raw', packageFolder: slot(project, 'noise') },
      ])
    })

    it('refuses a result with a query, also when the specifier has none', async () => {
      const out = await run({ id: `${join(slot(project, 'noise'), 'index.js')}?raw` }, './index.js', inPackage())

      expect(out.result).toBe('error')
      expect(out.refusals).toHaveLength(1)
    })

    it('gives null when nothing resolves the import', async () => {
      const out = await run(null, 'missing', inPackage())

      expect(out.resolved).toBe(true)
      expect(out.result).toBeNull()
      expect(out.refusals).toEqual([])
    })

    it.each(['node:fs', 'fs'])('allows the Node.js module %s', async (id) => {
      const out = await run({ id, external: true }, id, inPackage())

      expect(out.result).toEqual({ id, external: true })
    })

    it('refuses an external module that is not a Node.js module', async () => {
      const out = await run({ id: 'left-pad', external: true }, 'left-pad', inPackage())

      expect(out.result).toBe('error')
    })

    it('allows a virtual module', async () => {
      const out = await run({ id: '\0virtual:x' }, 'virtual:x', inPackage())

      expect(out.result).toEqual({ id: '\0virtual:x' })
    })

    it('allows a file of a package', async () => {
      const id = join(slot(project, 'noise'), 'index.js')
      const out = await run({ id }, './index.js', inPackage())

      expect(out.result).toEqual({ id })
    })

    it('refuses a file of the workbench side and a file of the product model', async () => {
      for (const id of [join(slot(project, 'png'), 'index.js'), join(project, 'product', 'model', 'state.json')]) {
        expect((await run({ id }, id, inPackage())).result).toBe('error')
        expect((await run({ id }, id, inScript())).result).toBe('error')
      }
    })

    it('refuses a file outside the project', async () => {
      const out = await run({ id: join(outside, 'lib.js') }, join(outside, 'lib.js'), inPackage())

      expect(out.result).toBe('error')
    })

    describe('a module of Wishem', () => {
      const wishemModules = [
        resolve(import.meta.dirname, '..', '..', '..', 'host-nodejs', 'src', 'index.ts'),
        '/x/node_modules/@thrashplay/wishem-host-nodejs/dist/index.js',
      ]

      it.each(wishemModules)('refuses %s for a script, with one refusal', async (id) => {
        const out = await run({ id }, '@thrashplay/wishem-host-nodejs', inScript())

        expect(out.result).toBe('error')
        expect(out.refusals).toEqual([
          { importer: inScript(), specifier: '@thrashplay/wishem-host-nodejs', packageFolder: undefined },
        ])
      })

      it.each(wishemModules)('refuses %s for a package, with one refusal', async (id) => {
        const out = await run({ id }, '@thrashplay/wishem-host-nodejs', inPackage())

        expect(out.result).toBe('error')
        expect(out.refusals).toEqual([
          { importer: inPackage(), specifier: '@thrashplay/wishem-host-nodejs', packageFolder: slot(project, 'noise') },
        ])
      })
    })

    it('allows a file of the scripts folder for a script', async () => {
      const id = join(sources.scripts, 'other.ts')
      const out = await run({ id }, './other.ts', inScript())

      expect(out.result).toEqual({ id })
    })

    it('refuses a file of the scripts folder for a package', async () => {
      const out = await run({ id: join(sources.scripts, 'Count.ts') }, 'x', inPackage())

      expect(out.result).toBe('error')
    })

    it('allows a file of a package for a script', async () => {
      const id = join(slot(project, 'noise'), 'index.js')
      const out = await run({ id }, 'noise', inScript())

      expect(out.result).toEqual({ id })
    })

    describe('the scripts package', () => {
      const SCRIPTS = '@thrashplay/wishem-scripts'
      const ENTRY = resolve(import.meta.dirname, '..', '..', '..', 'scripts', 'src', 'index.ts')

      it('resolves the exact specifier for a script from a file of the builder, and gives the result', async () => {
        const importers: (string | undefined)[] = []
        const refusals: ImportRefusal[] = []
        const context = {
          resolve: (_source: string, importer: string | undefined) => {
            importers.push(importer)
            return Promise.resolve({ id: ENTRY })
          },
          error: (message: string) => {
            throw new Error(message)
          },
        }
        const hook = productImportsPlugin(sources, refusals).resolveId as unknown as (...args: unknown[]) => unknown

        const result = await hook.call(context, SCRIPTS, inScript(), { kind: 'import-statement' })

        expect(result).toEqual({ id: ENTRY })
        expect(importers).toHaveLength(1)
        expect(importers[0]).toMatch(/product-sources\.(?:ts|js)$/)
        expect(refusals).toEqual([])
      })

      it('refuses the specifier for a package, with one refusal, also when nothing resolves it', async () => {
        const out = await run(null, SCRIPTS, inPackage())

        expect(out.result).toBe('error')
        expect(out.refusals).toEqual([
          { importer: inPackage(), specifier: SCRIPTS, packageFolder: slot(project, 'noise') },
        ])
      })

      it('refuses a different file of the scripts package for a script', async () => {
        const out = await run({ id: ENTRY }, `${SCRIPTS}/node`, inScript())

        expect(out.result).toBe('error')
      })
    })

    it('records no package folder for a script', async () => {
      const out = await run({ id: join(outside, 'lib.js') }, '../x', inScript())

      expect(out.refusals).toEqual([{ importer: inScript(), specifier: '../x', packageFolder: undefined }])
    })
  })

  describe('viewImportsPlugin (each rule, with a fake resolve)', () => {
    const views = () => join(project, 'product', 'views', 'react')

    const run = async (result: FakeResult | null, importer: string | undefined) => {
      const refusals: ImportRefusal[] = []
      const plugin = viewImportsPlugin(sources, views(), refusals)
      const out = await callResolve(plugin, result, 'x', importer)
      return { ...out, refusals }
    }

    it('refuses a module of a product package for a view', async () => {
      const out = await run({ id: join(slot(project, 'noise'), 'index.js') }, join(views(), 'A.tsx'))

      expect(out.result).toBe('error')
      expect(out.refusals).toEqual([
        { importer: join(views(), 'A.tsx'), specifier: 'x', packageFolder: slot(project, 'noise') },
      ])
    })

    it('refuses a module of product/node_modules for a view', async () => {
      const out = await run(
        { id: join(project, 'product', 'node_modules', 'real', 'index.js') },
        join(views(), 'A.tsx'),
      )

      expect(out.result).toBe('error')
    })

    it('judges no import of a file that is not a view', async () => {
      const out = await run({ id: join(slot(project, 'noise'), 'index.js') }, join(sources.scripts, 'Count.ts'))

      expect(out.resolved).toBe(false)
      expect(out.result).toBeNull()
    })

    it('judges no import with no importer', async () => {
      const out = await run({ id: join(slot(project, 'noise'), 'index.js') }, undefined)

      expect(out.resolved).toBe(false)
      expect(out.result).toBeNull()
    })

    it('allows a file of the views folder and a file of a package of the workbench side', async () => {
      const own = join(views(), 'B.tsx')
      const png = join(slot(project, 'png'), 'index.js')

      expect((await run({ id: own }, join(views(), 'A.tsx'))).result).toEqual({ id: own })
      expect((await run({ id: png }, join(views(), 'A.tsx'))).result).toEqual({ id: png })
    })

    it('gives null when nothing resolves the import', async () => {
      const out = await run(null, join(views(), 'A.tsx'))

      expect(out.result).toBeNull()
    })
  })

  describe('the guards with links and queries (fake resolve)', () => {
    const views = () => join(project, 'product', 'views', 'react')
    const pkgFile = () => join(slot(project, 'noise'), 'index.js')
    const scriptFile = () => join(sources.scripts, 'Count.ts')
    const outsideFile = () => join(outside, 'lib.js')
    let count = 0

    /**
     * Makes a link in a new folder outside the project that leads to `target`.
     */
    const linkTo = async (target: string, folder = join(root, 'links')): Promise<string> => {
      count += 1
      await mkdir(folder, { recursive: true })
      const path = join(folder, `l${String(count)}-${target.split('/').at(-1) ?? 'x'}`)
      await symlink(target, path)
      return path
    }

    const imports = async (result: FakeResult | null, source: string, importer: string | undefined) => {
      const refusals: ImportRefusal[] = []
      const out = await callResolve(productImportsPlugin(sources, refusals), result, source, importer)
      return { ...out, refusals }
    }

    const viewImports = async (result: FakeResult | null, importer: string, viewsFolder = views()) => {
      const refusals: ImportRefusal[] = []
      const out = await callResolve(viewImportsPlugin(sources, viewsFolder, refusals), result, 'x', importer)
      return { ...out, refusals }
    }

    beforeAll(async () => {
      await mkdir(views(), { recursive: true })
      await writeFile(join(views(), 'A.tsx'), '')
      await writeFile(scriptFile(), '')
      await writeFile(pkgFile(), '')
    })

    describe('productImportsPlugin', () => {
      it('judges an importer by its real path: a link to a file of a package, with a refused result', async () => {
        const importer = await linkTo(pkgFile())

        const out = await imports({ id: outsideFile() }, './x.js', importer)

        expect(out.result).toBe('error')
        expect(out.refusals).toEqual([
          { importer: pkgFile(), specifier: './x.js', packageFolder: slot(project, 'noise') },
        ])
      })

      it('judges an importer by its real path: a link to a script judges it as a script', async () => {
        const importer = await linkTo(scriptFile())

        expect((await imports({ id: outsideFile() }, '../x', importer)).result).toBe('error')
        expect((await imports({ id: join(sources.scripts, 'o.ts') }, './o.ts', importer)).result).toEqual({
          id: join(sources.scripts, 'o.ts'),
        })
      })

      it('judges no importer that is a link in a package to a file outside the project', async () => {
        const importer = join(slot(project, 'noise'), 'linked.js')
        await symlink(outsideFile(), importer)

        const out = await imports({ id: outsideFile() }, './x.js', importer)

        expect(out.resolved).toBe(false)
        expect(out.result).toBeNull()
      })

      it('removes the query of the importer before it judges it', async () => {
        const out = await imports({ id: outsideFile() }, './x.js', `${pkgFile()}?raw`)

        expect(out.result).toBe('error')
        expect(out.refusals[0]?.importer).toBe(pkgFile())
      })

      it('refuses a result that is a link in a package to a file outside the project', async () => {
        const id = join(slot(project, 'noise'), 'escape.js')
        await symlink(outsideFile(), id)

        expect((await imports({ id }, './escape.js', pkgFile())).result).toBe('error')
        expect((await imports({ id }, './escape.js', scriptFile())).result).toBe('error')
      })

      it('refuses a result that is a link in the scripts folder to a file outside the project', async () => {
        const id = join(sources.scripts, 'escape.ts')
        await symlink(outsideFile(), id)

        expect((await imports({ id }, './escape.ts', scriptFile())).result).toBe('error')
      })

      it('refuses a result that is a link to the product model', async () => {
        const id = await linkTo(join(project, 'product', 'model', 'state.json'))

        expect((await imports({ id }, id, pkgFile())).result).toBe('error')
        expect((await imports({ id }, id, scriptFile())).result).toBe('error')
      })

      it('allows a result that is a link outside the project to a file of a package or of the scripts', async () => {
        const id = await linkTo(pkgFile())
        const script = await linkTo(join(sources.scripts, 'Count.ts'))

        expect((await imports({ id }, 'noise', scriptFile())).result).toEqual({ id })
        expect((await imports({ id }, 'noise', pkgFile())).result).toEqual({ id })
        expect((await imports({ id: script }, './Count.ts', scriptFile())).result).toEqual({ id: script })
        expect((await imports({ id: script }, './Count.ts', pkgFile())).result).toBe('error')
      })

      it('refuses a folder that only starts like a folder of a package or of the scripts', async () => {
        const nearPackage = `${slot(project, 'noise')}-near`
        const nearScripts = `${sources.scripts}-near`

        expect((await imports({ id: join(nearPackage, 'i.js') }, 'x', pkgFile())).result).toBe('error')
        expect((await imports({ id: join(nearScripts, 'i.ts') }, 'x', scriptFile())).result).toBe('error')
        expect((await imports({ id: 'x' }, 'x', `${sources.scripts}-near/i.ts`)).resolved).toBe(false)
      })
    })

    describe('viewImportsPlugin', () => {
      it('judges an importer by its real path: a link to a view', async () => {
        const importer = await linkTo(join(views(), 'A.tsx'))

        const out = await viewImports({ id: pkgFile() }, importer)

        expect(out.result).toBe('error')
        expect(out.refusals).toEqual([
          { importer: join(views(), 'A.tsx'), specifier: 'x', packageFolder: slot(project, 'noise') },
        ])
      })

      it('judges no importer that is a link in the views folder to a file outside it', async () => {
        const importer = join(views(), 'out.tsx')
        await symlink(outsideFile(), importer)

        const out = await viewImports({ id: pkgFile() }, importer)

        expect(out.resolved).toBe(false)
        expect(out.result).toBeNull()
      })

      it('judges a views folder that is a link by its real path', async () => {
        const folder = await linkTo(views())

        expect((await viewImports({ id: pkgFile() }, join(views(), 'A.tsx'), folder)).result).toBe('error')
      })

      it('refuses a result that is a link to a file of a package or of product/node_modules', async () => {
        const inPackage = await linkTo(pkgFile())
        const modulesFile = join(project, 'product', 'node_modules', 'real', 'index.js')
        await mkdir(join(modulesFile, '..'), { recursive: true })
        await writeFile(modulesFile, '')
        const inModules = await linkTo(modulesFile)

        expect((await viewImports({ id: inPackage }, join(views(), 'A.tsx'))).result).toBe('error')
        expect((await viewImports({ id: inModules }, join(views(), 'A.tsx'))).result).toBe('error')
      })

      it('refuses a result with a query and judges an importer with a query', async () => {
        const importer = `${join(views(), 'A.tsx')}?x`

        const first = await viewImports({ id: `${pkgFile()}?raw` }, importer)
        const linked = await linkTo(pkgFile())

        expect(first.result).toBe('error')
        expect(first.refusals[0]?.importer).toBe(join(views(), 'A.tsx'))
        expect((await viewImports({ id: `${linked}?raw` }, importer)).result).toBe('error')
        const viewLink = await linkTo(join(views(), 'A.tsx'))
        expect((await viewImports({ id: pkgFile() }, `${viewLink}?x`)).result).toBe('error')
        expect(
          (await viewImports({ id: `${join(project, 'product', 'node_modules', 'r', 'i.js')}?raw` }, importer)).result,
        ).toBe('error')
      })

      it('allows a virtual module', async () => {
        expect((await viewImports({ id: '\0virtual:x' }, join(views(), 'A.tsx'))).result).toEqual({ id: '\0virtual:x' })
      })

      it('allows a result that is a link to a file that is no package file', async () => {
        const id = await linkTo(outsideFile())

        expect((await viewImports({ id }, join(views(), 'A.tsx'))).result).toEqual({ id })
      })

      it('allows a folder that only starts like a folder of a package', async () => {
        const id = join(`${slot(project, 'noise')}-near`, 'i.js')

        expect((await viewImports({ id }, join(views(), 'A.tsx'))).result).toEqual({ id })
      })

      it('judges no importer in a folder that only starts like the views folder', async () => {
        const out = await viewImports({ id: pkgFile() }, join(`${views()}-near`, 'A.tsx'))

        expect(out.resolved).toBe(false)
      })
    })
  })

  describe('real bundles of construct.mjs', () => {
    const refused = async (
      name: string,
      packages: LayoutPackage[],
      code: string,
      extra?: (folder: string) => Promise<void>,
    ) => {
      const made = await makeProject(name, packages, code)
      await extra?.(made.folder)
      const refusals: ImportRefusal[] = []
      const outDir = await mkdtemp(join(root, 'refused-'))
      await expect(
        build(runConfig({ entry: 'construct', productScripts: made.scripts, outDir, sources: made.sources, refusals })),
      ).rejects.toThrow()
      await noOutputHolds(outDir, SECRET)
      await noOutputHolds(outDir, 'OUTSIDE-FILE-TEXT')
      expect(await files(outDir)).toEqual([])
      return { refusals, made }
    }

    const USE_LEAK = COUNT_USING("import { leak } from 'leak'", 'void leak()')

    it(
      'refuses a package that imports the model as text, with the line of the spec',
      async () => {
        const specifier = '../../../../../product/model/state.json?raw'
        const leak: LayoutPackage = {
          name: 'leak',
          side: 'product',
          code: `export const leak = () => import('${specifier}')\n`,
        }

        const { refusals, made } = await refused('leak-model', [leak], USE_LEAK)

        expect(refusals).toHaveLength(1)
        expect(refusalLine(refusals[0], made.sources)).toBe(
          `wishem: the package leak 1.0.0 imports ${specifier}, which is not a file of a product package`,
        )
      },
      BUILD_MS,
    )

    it(
      'refuses a package that imports a file outside the project by an absolute path',
      async () => {
        const leak: LayoutPackage = {
          name: 'leak',
          side: 'product',
          code: `import { outsideValue } from '${join(outside, 'lib.js')}'\nexport const leak = () => outsideValue\n`,
        }

        const { refusals } = await refused('leak-absolute', [leak], USE_LEAK)

        expect(refusals.map((refusal) => refusal.specifier)).toEqual([join(outside, 'lib.js')])
      },
      BUILD_MS,
    )

    it(
      'refuses a package that imports a file of the slot of a package of the workbench side',
      async () => {
        const leak: LayoutPackage = {
          name: 'leak',
          side: 'product',
          code: `export { bonus } from '../../../png@1.0.0/node_modules/png/index.js'\nexport const leak = () => 1\n`,
        }

        const { refusals } = await refused('leak-png', [leak, PNG], USE_LEAK)

        expect(refusals).toHaveLength(1)
        expect(refusals[0]?.packageFolder).toBeDefined()
      },
      BUILD_MS,
    )

    it(
      'refuses a script that imports the model, with the line of the spec',
      async () => {
        const code = COUNT_USING("import state from '../model/state.json'", 'void state')

        const { refusals, made } = await refused('script-model', [], code)

        expect(refusals).toHaveLength(1)
        expect(refusalLine(refusals[0], made.sources)).toBe(
          'wishem: the product script Count.ts imports ../model/state.json, which is not a file of the product scripts folder or of a product package',
        )
      },
      BUILD_MS,
    )

    it(
      'allows a Node.js module, a CommonJS package, a JSON file, a relative file, and a dynamic import of a package',
      async () => {
        const rich: LayoutPackage = {
          name: 'rich',
          side: 'product',
          code: [
            `import { readFileSync } from 'node:fs'`,
            `import data from './data.json'`,
            `import { rel } from './rel.js'`,
            `export const lazy = () => import('./lazy.js')`,
            `export const rich = () => [typeof readFileSync, data.v, rel]`,
          ].join('\n'),
        }
        const cjs: LayoutPackage = { name: 'cjspkg', side: 'product', code: 'module.exports = { c: "CJS-MARKER" }\n' }
        const code = COUNT_USING(
          "import { lazy, rich } from 'rich'\nimport cjs from 'cjspkg'",
          'void rich(); void lazy(); void cjs',
        )
        const made = await makeProject('allowed', [rich, cjs], code)
        const folder = slot(made.folder, 'rich')
        await writeFile(join(folder, 'data.json'), '{"v":"JSON-MARKER"}')
        await writeFile(join(folder, 'rel.js'), `export const rel = 'REL-MARKER'\n`)
        await writeFile(join(folder, 'lazy.js'), `export const lazy = 'LAZY-MARKER'\n`)
        await writeFile(
          join(slot(made.folder, 'cjspkg'), 'package.json'),
          JSON.stringify({ name: 'cjspkg', version: '1.0.0', main: 'index.js' }),
        )
        const refusals: ImportRefusal[] = []

        const outDir = await bundle(made, refusals)

        const text = await readFile(join(outDir, 'construct.mjs'), 'utf8')
        expect(refusals).toEqual([])
        for (const marker of ['JSON-MARKER', 'REL-MARKER', 'LAZY-MARKER', 'CJS-MARKER']) {
          expect(text).toContain(marker)
        }
        expect(text).not.toContain(SECRET)
      },
      BUILD_MS,
    )

    it(
      'builds a script that imports task, with one copy of the root entry of the scripts package',
      async () => {
        const code = [
          "import { task } from '@thrashplay/wishem-scripts'",
          "export default { fetch: task(async () => ({ count: 1 })), 'time/advance': () => undefined }",
          '',
        ].join('\n')
        const made = await makeProject('imports-task', [], code)
        const refusals: ImportRefusal[] = []

        const outDir = await bundle(made, refusals)

        const text = await readFile(join(outDir, 'construct.mjs'), 'utf8')
        expect(refusals).toEqual([])
        expect(text.match(/Symbol\.for\(['"]wishem\.task['"]\)/g)).toHaveLength(1)
      },
      BUILD_MS,
    )

    it(
      'stops the build for a product package that imports the scripts package',
      async () => {
        const leak: LayoutPackage = {
          name: 'leak',
          side: 'product',
          code: "import { task } from '@thrashplay/wishem-scripts'\nexport const leak = () => task\n",
        }

        const { refusals, made } = await refused('package-imports-scripts', [leak], USE_LEAK)

        expect(refusals).toHaveLength(1)
        expect(refusalLine(refusals[0], made.sources)).toBe(
          'wishem: the package leak 1.0.0 imports @thrashplay/wishem-scripts, which is not a file of a product package',
        )
      },
      BUILD_MS,
    )

    describe('a package with an optional require of a package that no product package gives', () => {
      let built: string

      beforeAll(async () => {
        const optional: LayoutPackage = {
          name: 'optional',
          side: 'product',
          code: [
            `let result = 'none'`,
            `try { require('bufferutil'); result = 'loaded-outside' } catch (error) { result = error.code ?? 'error' }`,
            `console.log('bufferutil:' + result)`,
            `export const optional = () => result`,
          ].join('\n'),
        }
        const made = await makeProject(
          'optional',
          [optional],
          COUNT_USING("import { optional } from 'optional'", 'void optional()'),
        )
        // The folder `outs/node_modules` is above the build folder and not above the project.
        const outs = join(root, 'outs')
        await mkdir(join(outs, 'node_modules', 'bufferutil'), { recursive: true })
        await writeFile(join(outs, 'node_modules', 'bufferutil', 'index.js'), 'module.exports = {}\n')
        built = join(outs, 'build')
        await mkdir(built)
        const refusals: ImportRefusal[] = []
        await build(
          runConfig({
            entry: 'construct',
            productScripts: made.scripts,
            outDir: built,
            sources: made.sources,
            refusals,
          }),
        )
        await build(runConfig({ entry: 'run', outDir: built }))
        expect(refusals).toEqual([])
        await cp(join(made.folder, 'product', 'model'), join(built, 'model'), { recursive: true })
        await writeFile(
          join(built, 'product.json'),
          JSON.stringify({ name: 'x', stepMs: 50, page: false, godot: false }),
        )
      }, BUILD_MS)

      it('keeps the require in construct.mjs', async () => {
        expect(await readFile(join(built, 'construct.mjs'), 'utf8')).toMatch(/__require\("bufferutil"\)/)
      })

      it.each(NODES)(
        'runs, and the construct process does not read the folder above the build folder (%s)',
        { timeout: RUN_MS },
        async (node) => {
          const lines: string[] = []
          const child: ChildProcess = spawn(node, ['run.mjs', '--port', '0'], {
            cwd: built,
            detached: true,
            stdio: ['ignore', 'pipe', 'pipe'],
          })
          if (child.pid !== undefined) {
            reapWhenParentDies(child.pid)
          }
          const exited = new Promise<void>((done) => {
            child.once('close', () => {
              done()
            })
            child.once('error', () => {
              done()
            })
          })
          try {
            await new Promise<void>((done, fail) => {
              const timer = setTimeout(() => {
                fail(new Error(`no line of bufferutil:\n${lines.join('\n')}`))
              }, WAIT_MS)
              child.once('close', () => {
                fail(new Error(`the process ended:\n${lines.join('\n')}`))
              })
              for (const stream of [child.stdout, child.stderr]) {
                createInterface({ input: stream as Readable }).on('line', (line) => {
                  lines.push(line)
                  if (line.startsWith('bufferutil:')) {
                    clearTimeout(timer)
                    done()
                  }
                })
              }
            })
          } finally {
            if (child.pid !== undefined) {
              try {
                process.kill(-child.pid, 'SIGKILL')
              } catch {
                // The group has ended.
              }
            }
            await exited
          }

          const line = lines.find((entry) => entry.startsWith('bufferutil:'))
          expect(line).toBeDefined()
          expect(line).not.toBe('bufferutil:loaded-outside')
          expect(line).toMatch(/^bufferutil:(?:MODULE_NOT_FOUND|ERR_ACCESS_DENIED)$/)
        },
      )
    })
  })
})
