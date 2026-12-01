// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Resolve = (
  specifier: string,
  context: { parentURL?: string },
  next: (specifier: string, context: unknown) => { url: string },
) => { url: string }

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

describe('registerVersionHook', () => {
  beforeEach(async () => {
    registry.calls = 0
    registry.resolve = undefined
    vi.resetModules()
    const { registerVersionHook } = await import('./version-hook.js')
    registerVersionHook()
  })

  const resolve = (parentURL: string | undefined, url: string): string => {
    if (registry.resolve === undefined) {
      throw new Error('no hook')
    }
    return registry.resolve('./x.ts', { parentURL }, () => ({ url })).url
  }

  it('registers one hook for each process', async () => {
    const { registerVersionHook } = await import('./version-hook.js')
    registerVersionHook()
    registerVersionHook()
    expect(registry.calls).toBe(1)
  })

  it('gives a file in the folder of the parent the query load of the parent', () => {
    expect(resolve('file:///w/a/Count.ts?load=7', 'file:///w/a/helper.ts')).toBe('file:///w/a/helper.ts?load=7')
  })

  it('gives the query of a parent with more than one digit', () => {
    expect(resolve('file:///w/a/Count.ts?load=123', 'file:///w/a/helper.ts')).toBe('file:///w/a/helper.ts?load=123')
  })

  it('keeps a file when the parent has no query load', () => {
    expect(resolve('file:///w/a/Count.ts', 'file:///w/a/helper.ts')).toBe('file:///w/a/helper.ts')
    expect(resolve(undefined, 'file:///w/a/helper.ts')).toBe('file:///w/a/helper.ts')
  })

  it('keeps a file when the query of the parent has more than the query load', () => {
    expect(resolve('file:///w/a/Count.ts?load=7&x=1', 'file:///w/a/helper.ts')).toBe('file:///w/a/helper.ts')
    expect(resolve('file:///w/a/Count.ts?x=1?load=7', 'file:///w/a/helper.ts')).toBe('file:///w/a/helper.ts')
  })

  it('keeps a file that has a query', () => {
    expect(resolve('file:///w/a/Count.ts?load=7', 'file:///w/a/helper.ts?x=1')).toBe('file:///w/a/helper.ts?x=1')
  })

  it('keeps a file in a different folder', () => {
    expect(resolve('file:///w/a/Count.ts?load=7', 'file:///w/b/other.ts')).toBe('file:///w/b/other.ts')
  })

  it('keeps a module that is not a file', () => {
    expect(resolve('file:///w/a/Count.ts?load=7', 'node:fs')).toBe('node:fs')
  })
})
