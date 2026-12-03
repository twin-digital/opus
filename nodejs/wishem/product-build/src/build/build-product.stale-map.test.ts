// @vitest-environment node
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { buildProduct } from './build-product.js'

const MODEL = join(resolve(import.meta.dirname, '..', '..', '..', 'sample-product'), 'model')
const BUILD_MS = 30_000

/**
 * For each bundle of `construct.mjs`: does `construct.mjs.map` of the output folder exist at its start?
 */
const seen = vi.hoisted(() => ({ mapAtStart: [] as boolean[], folder: '' }))

vi.mock('vite', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vite')>()
  return {
    ...actual,
    build: ((config: Parameters<typeof actual.build>[0]) => {
      if (String(config?.build?.ssr).endsWith('construct.ts')) {
        seen.mapAtStart.push(existsSync(join(seen.folder, 'construct.mjs.map')))
      }
      return actual.build(config)
    }) as typeof actual.build,
  }
})

describe('buildProduct and a source map of an earlier run', () => {
  let root: string

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'wishem-stale-map-'))
  })

  afterAll(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it(
    'removes construct.mjs.map before it bundles construct.mjs, and leaves none after the build',
    async () => {
      const out = join(root, 'out')
      seen.folder = out
      // The line of the counts comes after the checks of the output and before the first write.
      const log = (line: string) => {
        if (line.startsWith('wishem: ') && !existsSync(join(out, 'construct.mjs.map'))) {
          mkdirSync(out, { recursive: true })
          writeFileSync(join(out, 'construct.mjs.map'), 'stale')
        }
      }

      await buildProduct({ product: MODEL, name: 'stale', stepMs: 50, out, log })

      expect(seen.mapAtStart).toEqual([false])
      expect(existsSync(join(out, 'construct.mjs.map'))).toBe(false)
    },
    BUILD_MS,
  )
})
