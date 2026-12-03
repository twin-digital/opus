// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Plugin } from 'vite'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PRODUCT_SCRIPTS_MODULE_ID, runConfig } from './run-config.js'

const directory = vi.hoisted(() => ({ descending: false }))

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>()
  const readdirSync = ((...args: Parameters<typeof actual.readdirSync>) => {
    const names = actual.readdirSync(...args)
    return directory.descending && Array.isArray(names) ? [...names].sort().reverse() : names
  }) as typeof actual.readdirSync
  return { ...actual, readdirSync }
})

const RESOLVED = `\0${PRODUCT_SCRIPTS_MODULE_ID}`

const scriptsPlugin = (productScripts?: string): Plugin => {
  const found = runConfig({ entry: 'construct', outDir: '/out', productScripts })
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
    const config = runConfig({ entry: 'run', outDir: '/out' })

    expect(config.build?.outDir).toBe('/out')
    expect(config.build?.emptyOutDir).toBe(false)
    expect(config.build?.minify).toBe(false)
    expect(config.build?.ssr).toBe(join(import.meta.dirname, '..', 'run', 'main.ts'))
    expect(config.ssr?.noExternal).toBe(true)
    expect(JSON.stringify(config.build)).toContain('run.mjs')
    expect(JSON.stringify(config.build)).not.toContain('construct.mjs')
  })

  it('builds the entry of the construct process into construct.mjs, with each dependency in the bundle', () => {
    const config = runConfig({ entry: 'construct', outDir: '/out' })

    expect(config.build?.outDir).toBe('/out')
    expect(config.build?.emptyOutDir).toBe(false)
    expect(config.build?.ssr).toBe(join(import.meta.dirname, '..', 'run', 'construct.ts'))
    expect(config.ssr?.noExternal).toBe(true)
    expect(JSON.stringify(config.build)).toContain('construct.mjs')
    expect(JSON.stringify(config.build)).not.toContain('run.mjs')
  })

  it('gives the bundle of run.mjs no module of the scripts', () => {
    const config = runConfig({ entry: 'run', outDir: '/out', productScripts: '/scripts' })

    expect(config.plugins).toEqual([])
  })

  it.each(['run', 'construct'] as const)('reads no config file and logs only warnings (%s)', (entry) => {
    const config = runConfig({ entry, outDir: '/out' })

    expect(config.configFile).toBe(false)
    expect(config.logLevel).toBe('warn')
  })

  it('gives construct.mjs a hidden source map with no source text', () => {
    const config = runConfig({ entry: 'construct', outDir: '/out' })
    const output = (config.build?.rolldownOptions?.output ?? {}) as { sourcemapExcludeSources?: unknown }

    expect(config.build?.sourcemap).toBe('hidden')
    expect(output.sourcemapExcludeSources).toBe(true)
  })

  it('gives run.mjs no source map', () => {
    const config = runConfig({ entry: 'run', outDir: '/out' })
    const output = (config.build?.rolldownOptions?.output ?? {}) as { sourcemapExcludeSources?: unknown }

    expect(config.build?.sourcemap).toBe(false)
    expect(output.sourcemapExcludeSources).toBeUndefined()
  })

  it.each(['run', 'construct'] as const)('builds one file for Node.js 24 (%s)', (entry) => {
    const config = runConfig({ entry, outDir: '/out' })
    const output = (config.build?.rolldownOptions?.output ?? {}) as { codeSplitting?: unknown; format?: unknown }

    expect(config.build?.target).toBe('node24')
    expect(output.codeSplitting).toBe(false)
    expect(output.format).toBe('es')
    expect(config.resolve?.conditions).toEqual(['source'])
    expect(config.ssr?.resolve?.conditions?.[0]).toBe('source')
  })

  describe('the module of the product scripts', () => {
    let folder: string

    beforeEach(async () => {
      folder = await mkdtemp(join(tmpdir(), 'wishem-run-config-'))
    })

    afterEach(async () => {
      await rm(folder, { recursive: true, force: true })
    })

    it('gives an empty list of sources with no product scripts', () => {
      const plugin = scriptsPlugin()

      expect(call(plugin.resolveId, PRODUCT_SCRIPTS_MODULE_ID)).toBe(RESOLVED)
      expect(call(plugin.load, RESOLVED)).toBe('export const load = async () => []')
      expect(call(plugin.load, 'other')).toBeUndefined()
    })

    it('imports each code file with its own dynamic import and a scope, in the order of the names', async () => {
      await writeFile(join(folder, 'B.script.json'), JSON.stringify({ componentType: 'ct_b' }))
      await writeFile(join(folder, 'B.ts'), 'export default {}')
      await writeFile(join(folder, 'A.script.json'), JSON.stringify({ componentType: 'ct_a' }))
      await writeFile(join(folder, 'A.ts'), 'export default {}')
      await writeFile(join(folder, 'A.script.gen.ts'), 'export type X = 1')
      await mkdir(join(folder, 'sub'))

      const text = String(call(scriptsPlugin(folder).load, RESOLVED))

      expect(text).toContain(`run(scope, () => import(${JSON.stringify(join(folder, 'A.ts'))}))`)
      expect(text).toContain(`run(scope, () => import(${JSON.stringify(join(folder, 'B.ts'))}))`)
      expect(text).not.toMatch(/^import /m)
      expect(text).not.toContain('gen')
      expect(text.indexOf('"A"')).toBeLessThan(text.indexOf('"B"'))
      expect(text.match(/const scope = /g)).toHaveLength(2)
      expect(text).toContain('"sidecar":{"componentType":"ct_a"}')
    })

    it('imports the code files in the order of the names when the folder lists them in reverse', async () => {
      await writeFile(join(folder, 'A.script.json'), JSON.stringify({ componentType: 'ct_a' }))
      await writeFile(join(folder, 'B.script.json'), JSON.stringify({ componentType: 'ct_b' }))
      directory.descending = true

      const text = String(call(scriptsPlugin(folder).load, RESOLVED))

      directory.descending = false
      expect(text.indexOf('"A"')).toBeLessThan(text.indexOf('"B"'))
    })

    it('writes the sidecar as compact JSON', async () => {
      await writeFile(join(folder, 'A.script.json'), JSON.stringify({ componentType: 'ct_a', x: [1] }, null, 2))

      const text = String(call(scriptsPlugin(folder).load, RESOLVED))

      expect(text).toContain('"sidecar":{"componentType":"ct_a","x":[1]}')
    })

    it('replaces the stub module of the product process', () => {
      const plugin = scriptsPlugin()
      const importer = join(import.meta.dirname, '..', 'run', 'construct.ts')

      expect(call(plugin.resolveId, './product-scripts.js', importer)).toBe(RESOLVED)
      expect(call(plugin.resolveId, './product-scripts.js', '/other.ts')).toBeUndefined()
    })
  })
})
