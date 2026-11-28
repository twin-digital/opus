import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { Plugin } from 'vite'
import { describe, expect, it } from 'vitest'
import { PRODUCT_CODE_MODULE_ID, runConfig } from './run-config.js'

const RESOLVED = `\0${PRODUCT_CODE_MODULE_ID}`

const codePlugin = (productCodeUrl?: string): Plugin => {
  const found = runConfig({ outDir: '/out', productCodeUrl })
    .plugins?.flat()
    .find((plugin): plugin is Plugin => typeof plugin === 'object' && plugin !== null && 'name' in plugin)
  if (!found) {
    throw new Error('no plugin')
  }
  return found
}

const call = (hook: unknown, ...args: unknown[]): unknown => {
  const handler = typeof hook === 'function' ? hook : (hook as { handler: unknown }).handler
  return (handler as (...a: unknown[]) => unknown).apply({}, args)
}

describe('runConfig', () => {
  it('builds the entry of the product process into run.mjs, with each dependency in the bundle', () => {
    const config = runConfig({ outDir: '/out' })

    expect(config.build?.outDir).toBe('/out')
    expect(config.build?.emptyOutDir).toBe(false)
    expect(config.build?.minify).toBe(false)
    expect(config.ssr?.noExternal).toBe(true)
    expect(JSON.stringify(config.build)).toContain('run.mjs')
  })

  it('builds one file for Node.js 24 with no source map and the source condition', () => {
    const config = runConfig({ outDir: '/out' })
    const output = (config.build?.rolldownOptions?.output ?? {}) as { codeSplitting?: unknown; format?: unknown }

    expect(config.build?.target).toBe('node24')
    expect(config.build?.sourcemap).toBe(false)
    expect(output.codeSplitting).toBe(false)
    expect(output.format).toBe('es')
    expect(config.resolve?.conditions).toEqual(['source'])
    expect(config.ssr?.resolve?.conditions?.[0]).toBe('source')
  })

  it('gives an empty list of behaviors with no product code', () => {
    const plugin = codePlugin()

    expect(call(plugin.resolveId, PRODUCT_CODE_MODULE_ID)).toBe(RESOLVED)
    expect(call(plugin.load, RESOLVED)).toBe('export const behaviors = []')
    expect(call(plugin.load, 'other')).toBeUndefined()
  })

  it('re-exports the behaviors of the product code', () => {
    const file = join('/p', 'code.js')

    expect(call(codePlugin(pathToFileURL(file).href).load, RESOLVED)).toBe(
      `export { behaviors } from ${JSON.stringify(file)}`,
    )
  })

  it('replaces the stub module of the product process', () => {
    const plugin = codePlugin()
    const importer = join(import.meta.dirname, '..', 'run', 'main.ts')

    expect(call(plugin.resolveId, './product-code.js', importer)).toBe(RESOLVED)
    expect(call(plugin.resolveId, './product-code.js', '/other.ts')).toBeUndefined()
  })
})
