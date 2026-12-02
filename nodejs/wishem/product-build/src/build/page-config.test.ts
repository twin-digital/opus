import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Plugin } from 'vite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { pageConfig, VIEWS_MODULE_ID } from './page-config.js'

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

/** Calls a hook of a plugin, which is a function or an object with a handler. */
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
