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
})
