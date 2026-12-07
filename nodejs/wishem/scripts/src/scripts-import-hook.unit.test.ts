// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Resolve = (
  specifier: string,
  context: { parentURL?: string },
  next: (specifier: string, context: unknown) => { url: string },
) => { url: string; shortCircuit?: boolean }

const registry = vi.hoisted(() => ({ calls: 0, resolve: undefined as Resolve | undefined }))

vi.mock('node:module', async (importOriginal) => {
  const original = await importOriginal<typeof import('node:module')>()
  return {
    // eslint-disable-next-line @typescript-eslint/no-misused-spread
    ...original,
    registerHooks: (hooks: { resolve: Resolve }) => {
      registry.calls += 1
      registry.resolve = hooks.resolve
      return { deregister: () => undefined }
    },
  }
})

describe('registerScriptsImportHook', () => {
  beforeEach(async () => {
    registry.calls = 0
    registry.resolve = undefined
    vi.resetModules()
    const { registerScriptsImportHook } = await import('./scripts-import-hook.js')
    registerScriptsImportHook()
  })

  const resolve = (specifier: string, parentURL: string | undefined) => {
    if (registry.resolve === undefined) {
      throw new Error('no hook')
    }
    return registry.resolve(specifier, { parentURL }, () => ({ url: 'file:///next.ts' }))
  }

  it('registers one hook for each process', async () => {
    const { registerScriptsImportHook } = await import('./scripts-import-hook.js')
    registerScriptsImportHook()
    registerScriptsImportHook()
    expect(registry.calls).toBe(1)
  })

  it('gives the specifier of the package, from a file of a load, the root entry of this copy', () => {
    const resolved = resolve('@thrashplay/wishem-scripts', 'file:///w/scripts/Count.ts?load=3')
    expect(resolved.url).toMatch(/\/src\/index\.ts$/)
    expect(resolved.shortCircuit).toBe(true)
  })

  it('leaves each other specifier and each other parent to the next hook', () => {
    expect(resolve('@thrashplay/wishem-scripts/node', 'file:///w/scripts/Count.ts?load=3').url).toBe('file:///next.ts')
    expect(resolve('@thrashplay/wishem-scripts', 'file:///w/views/Count.ts').url).toBe('file:///next.ts')
    expect(resolve('@thrashplay/wishem-scripts', undefined).url).toBe('file:///next.ts')
  })
})
