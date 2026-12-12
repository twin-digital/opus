import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { makeLayout } from '@thrashplay/wishem-construct-manager/script-packages-support'
import { build } from 'vite'
import type { Plugin } from 'vite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { INPUT_MAPS_MODULE_ID, inputMapFiles, pageConfig, VIEWS_MODULE_ID } from './page-config.js'
import { productSources, viewRefusalLine } from './product-sources.js'
import type { ImportRefusal } from './product-sources.js'

const RESOLVED = `\0${VIEWS_MODULE_ID}`

const viewsPlugin = (views: string): Plugin => {
  const found = pageConfig(views, join(views, 'out'))
    .plugins?.flat()
    .find(
      (plugin): plugin is Plugin =>
        typeof plugin === 'object' && plugin !== null && 'name' in plugin && plugin.name === 'wishem-product-views',
    )
  if (!found) {
    throw new Error('no views plugin')
  }
  return found
}

/**
 * Calls a hook of a plugin, which is a function or an object with a handler.
 */
const call = async (hook: unknown, ...args: unknown[]): Promise<unknown> => {
  const handler = typeof hook === 'function' ? hook : (hook as { handler: unknown }).handler
  return await (handler as (...a: unknown[]) => unknown).apply({}, args)
}

describe('pageConfig', () => {
  let folder: string

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'wishem-views-'))
  })

  afterEach(async () => {
    await rm(folder, { recursive: true, force: true })
  })

  const write = async (name: string, text: string) => {
    await mkdir(folder, { recursive: true })
    await writeFile(join(folder, name), text)
  }

  const react = (type: string) => JSON.stringify({ kind: 'react', componentType: type, props: {} })

  it('resolves the virtual module', async () => {
    const plugin = viewsPlugin(folder)

    expect(await call(plugin.resolveId, VIEWS_MODULE_ID)).toBe(RESOLVED)
    expect(await call(plugin.resolveId, 'other')).toBeUndefined()
  })

  it('imports each sidecar of the kind react and its view file, and no test file', async () => {
    await write('A.view.json', react('ct_a'))
    await write('A.tsx', 'export default () => null')
    await write('A.test.tsx', '')
    await write('B.view.json', react('ct_b'))
    await write('B.tsx', 'export default () => null')
    await write('G.view.json', JSON.stringify({ kind: 'godot', componentType: 'ct_g' }))
    await write('G.tscn', '')
    await write('notes.txt', '')

    const code = String(await call(viewsPlugin(folder).load, RESOLVED))

    expect(code).toContain(JSON.stringify(join(folder, 'A.view.json')))
    expect(code).toContain(JSON.stringify(join(folder, 'A.tsx')))
    expect(code).toContain(JSON.stringify(join(folder, 'B.view.json')))
    expect(code).toContain(JSON.stringify(join(folder, 'B.tsx')))
    expect(code).not.toContain('G.view.json')
    expect(code).not.toContain('.test.')
    expect(code).toContain('collectViews')
    expect(code).toContain("from '@thrashplay/wishem-renderer-react'")
  })

  it('gives the tables of sidecars and views in the order of the names, with the keys of collectViews', async () => {
    await write('A.view.json', react('ct_a'))
    await write('A.tsx', 'export default () => null')
    await write('B.view.json', react('ct_b'))
    await write('B.tsx', 'export default () => null')

    const code = String(await call(viewsPlugin(folder).load, RESOLVED))

    expect(code.split('\n').at(-1)).toBe(
      'export default collectViews({ "./A.view.json": { default: sidecar0 }, "./B.view.json": { default: sidecar1 } }, { "./A.tsx": view0, "./B.tsx": view1 })',
    )
    expect(code).toContain(`import * as view0 from ${JSON.stringify(join(folder, 'A.tsx'))}`)
    expect(code).toContain(`import sidecar1 from ${JSON.stringify(join(folder, 'B.view.json'))}`)
  })

  it('counts a sidecar that is not JSON as a React view, so that the import stops the build', async () => {
    await write('A.view.json', '{ not json')

    const code = String(await call(viewsPlugin(folder).load, RESOLVED))

    expect(code).toContain(JSON.stringify(join(folder, 'A.view.json')))
  })

  it('gives no code for a module that is not the views module', async () => {
    await write('A.view.json', react('ct_a'))

    expect(await call(viewsPlugin(folder).load, 'other')).toBeUndefined()
  })

  it('builds a relative page, clears the output folder, and bundles one copy of React', () => {
    const config = pageConfig(folder, join(folder, 'out'))

    expect(config.base).toBe('./')
    expect(config.build?.emptyOutDir).toBe(true)
    expect(config.resolve?.dedupe).toEqual(['react', 'react-dom'])
    expect(config.resolve?.conditions?.[0]).toBe('source')
    const names = (config.plugins ?? []).flat().map((plugin) => (plugin as { name?: string } | null)?.name ?? '')
    expect(names.some((name) => name.includes('react'))).toBe(true)
  })

  it('rejects a folder with no React view, with the line of the spec', async () => {
    await write('G.view.json', JSON.stringify({ kind: 'godot', componentType: 'ct_g' }))

    await expect(Promise.resolve(call(viewsPlugin(folder).load, RESOLVED))).rejects.toThrow(
      `wishem: the folder ${folder} holds no React view`,
    )
  })

  it('writes no source map', () => {
    const config = pageConfig(folder, join(folder, 'out'))

    expect(config.build?.sourcemap).toBe(false)
    expect(config.build?.outDir).toBe(join(folder, 'out'))
  })

  it('ignores the Vite config files and the preload polyfill', () => {
    const config = pageConfig(folder, join(folder, 'out'))

    expect(config.configFile).toBe(false)
    expect(config.build?.modulePreload).toEqual({ polyfill: false })
  })

  it('takes the page folder with the page file as the root', () => {
    const config = pageConfig(folder, join(folder, 'out'))

    expect(existsSync(join(config.root ?? '/missing', 'index.html'))).toBe(true)
  })
})

describe('the virtual module of the input maps', () => {
  const MAPS = `\0${INPUT_MAPS_MODULE_ID}`
  let folder: string

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'wishem-maps-'))
  })

  afterEach(async () => {
    await rm(folder, { recursive: true, force: true })
  })

  const mapsPlugin = (): Plugin => {
    const found = (pageConfig(folder, join(folder, 'out')).plugins ?? [])
      .flat()
      .find((plugin) => (plugin as Plugin | null)?.name === 'wishem-product-input-maps')
    if (!found) {
      throw new Error('no input maps plugin')
    }
    return found as Plugin
  }

  it('resolves the virtual module', async () => {
    expect(await call(mapsPlugin().resolveId, INPUT_MAPS_MODULE_ID)).toBe(MAPS)
    expect(await call(mapsPlugin().resolveId, 'other')).toBeUndefined()
    expect(await call(mapsPlugin().load, 'other')).toBeUndefined()
  })

  it('holds each input map of the folder, in the order of the names, and no other file', async () => {
    await writeFile(join(folder, 'B.input.json'), '{}')
    await writeFile(join(folder, 'A.input.json'), '{}')
    await writeFile(join(folder, 'A.view.json'), '{}')
    await writeFile(join(folder, 'notes.json'), '{}')

    const code = String(await call(mapsPlugin().load, MAPS))

    expect(code.split('\n')).toEqual([
      "import { collectInputMaps } from '@thrashplay/wishem-renderer-react'",
      `import map0 from ${JSON.stringify(join(folder, 'A.input.json'))}`,
      `import map1 from ${JSON.stringify(join(folder, 'B.input.json'))}`,
      'export default collectInputMaps({ "A.input.json": map0, "B.input.json": map1 })',
    ])
  })

  it('skips a dot file, a link, a folder, and a name with a control character', async () => {
    await writeFile(join(folder, 'A.input.json'), '{}')
    await writeFile(join(folder, 'Real.input.json'), '{}')
    await writeFile(join(folder, '._A.input.json'), '{}')
    await symlink(join(folder, 'missing'), join(folder, '.#A.input.json'))
    await symlink(join(folder, 'Real.input.json'), join(folder, 'Linked.input.json'))
    await mkdir(join(folder, 'Dir.input.json'))
    await writeFile(join(folder, 'Bell\u0007.input.json'), '{}')

    expect(await inputMapFiles(folder)).toEqual(['A.input.json', 'Real.input.json'])
    const code = String(await call(mapsPlugin().load, MAPS))
    expect(code).toContain('"A.input.json": map0, "Real.input.json": map1')
  })

  it('gives an empty table for a folder with no input map', async () => {
    await writeFile(join(folder, 'A.view.json'), '{}')

    const code = String(await call(mapsPlugin().load, MAPS))

    expect(code.split('\n')).toEqual([
      "import { collectInputMaps } from '@thrashplay/wishem-renderer-react'",
      'export default collectInputMaps({  })',
    ])
  })
})

describe('pageConfig with the guard of the views', () => {
  const BUILD_MS = 60_000
  const LEAKED = 'LEAKED-FILE-TEXT'
  let root: string

  beforeEach(async () => {
    root = await realpath(await mkdtemp(join(tmpdir(), 'wishem-page-guard-')))
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  const textsOf = async (folder: string) => {
    const entries = (await readdir(folder, { recursive: true, withFileTypes: true })).filter((e) => e.isFile())
    return Promise.all(entries.map((entry) => readFile(join(entry.parentPath, entry.name), 'utf8')))
  }

  /**
   * A project whose view `A` imports the product package `leak`, which imports a file outside the project as text.
   */
  const leakingProject = async () => {
    const project = join(root, 'project')
    const outside = join(root, 'outside')
    await mkdir(project)
    await mkdir(outside)
    await writeFile(join(outside, 'secret.txt'), LEAKED)
    await makeLayout(project, [
      {
        name: 'leak',
        side: 'product',
        code: `import text from '${join(outside, 'secret.txt')}?raw'\nexport const leak = () => text\n`,
      },
    ])
    const views = join(project, 'product', 'views', 'react')
    await mkdir(views, { recursive: true })
    await writeFile(join(views, 'A.view.json'), JSON.stringify({ kind: 'react', componentType: 'ct_a', props: {} }))
    await writeFile(join(views, 'A.tsx'), "import { leak } from 'leak'\nexport default () => leak()\n")
    const sources = productSources(join(project, 'product', 'scripts'))
    if (sources === undefined) {
      throw new Error('no sources')
    }
    return { views, sources }
  }

  it(
    'stops a build whose view imports a product package, and no output file holds the text of the file of the package',
    async () => {
      const { views, sources } = await leakingProject()
      const refusals: ImportRefusal[] = []
      const outDir = join(root, 'page')

      await expect(build(pageConfig(views, outDir, { sources, views, refusals }))).rejects.toThrow()

      expect(refusals).toHaveLength(1)
      expect(viewRefusalLine(refusals[0], views)).toBe(
        'wishem: the view A.tsx imports the package leak; a view cannot use a product package',
      )
      for (const text of await textsOf(outDir).catch(() => [])) {
        expect(text).not.toContain(LEAKED)
      }
    },
    BUILD_MS,
  )

  it('adds no guard plugin without a guard', () => {
    const names = (pageConfig(root, join(root, 'out')).plugins ?? []).flat().map((p) => (p as Plugin).name)

    expect(names).not.toContain('wishem-view-imports')
  })
})
