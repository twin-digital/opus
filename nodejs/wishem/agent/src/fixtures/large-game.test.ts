import { rm, rmdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { inputMapProblems } from '@thrashplay/wishem-renderer-react/input-map'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createCodeChecker } from '../check/checker.js'
import type { CodeChecker } from '../check/checker.js'
import {
  LARGE_GAME_NAMES,
  LARGE_GAME_WISH,
  largeGameAnswer,
  largeGameCalls,
  largeGameDefinitions,
  largeGameFiles,
  largeGameHandSave,
  writeLargeGame,
} from './large-game.js'

const lines = (text: string): number => text.split('\n').length - 1

describe('the large fixture game', () => {
  const files = largeGameFiles()
  const names = LARGE_GAME_NAMES

  it('has the 20 names of the design in order', () => {
    expect(names).toHaveLength(20)
    expect(names.slice(0, 3)).toEqual(['Room', 'Guard', 'Hero'])
    expect(names[8]).toBe('Trap')
    expect(names[19]).toBe('Clock')
  })

  it('has 20 definitions of 4 to 6 fields with a number first', () => {
    const definitions = largeGameDefinitions()
    expect(definitions.map((definition) => definition.label)).toEqual([...names])
    for (const definition of definitions) {
      expect(definition.fields.length).toBeGreaterThanOrEqual(4)
      expect(definition.fields.length).toBeLessThanOrEqual(6)
      expect(definition.fields[0]?.type).toBe('number')
    }
    expect(definitions[8]?.fields[0]?.label).toBe('damage')
    expect(Object.keys(files).filter((path) => path.startsWith('product/model/definitions/'))).toHaveLength(20)
  })

  it('has 20 scripts and 20 views of 140 to 160 lines, each with a sidecar', () => {
    for (const name of names) {
      for (const path of [`product/scripts/${name}.ts`, `product/views/${name}.tsx`]) {
        const count = lines(files[path] ?? '')
        expect({ path, ok: count >= 140 && count <= 160 }).toEqual({ path, ok: true })
      }
      expect(files[`product/scripts/${name}.script.json`]).toBeDefined()
      expect(files[`product/views/${name}.view.json`]).toBeDefined()
    }
  })

  it('has the helpers, and each script and view imports its helper', () => {
    expect(files['product/scripts/math.ts']).toContain('export const clamp')
    expect(files['product/views/format.ts']).toContain('export const label')
    for (const name of names) {
      expect(files[`product/scripts/${name}.ts`]).toContain("import { clamp } from './math.ts'")
      expect(files[`product/views/${name}.tsx`]).toContain("import { label } from './format.ts'")
    }
  })

  it('has the input map of Hero and the handler hero-reset', () => {
    const map = JSON.parse(files['product/views/Hero.input.json'] ?? 'null') as Record<string, unknown>
    expect(map).toMatchObject({ event: 'hero-reset', actions: { reset: { button: ['KeyR'] } } })
    expect(map.componentType).toBe(largeGameDefinitions()[2]?.id)
    expect(files['product/scripts/Hero.ts']).toContain("'hero-reset'")
  })

  it('gives the same files in two builds', () => {
    expect(largeGameFiles()).toEqual(files)
    expect(largeGameDefinitions()).toEqual(largeGameDefinitions())
  })

  it('makes 41 calls: 20 readScript, 20 readView, then one writeScript of Trap', () => {
    const calls = largeGameCalls()
    expect(calls).toHaveLength(41)
    expect(calls.slice(0, 20).map((call) => call.tool)).toEqual(Array(20).fill('readScript'))
    expect(calls.slice(20, 40).map((call) => call.tool)).toEqual(Array(20).fill('readView'))
    expect(calls.slice(0, 20).map((call) => call.arguments.name)).toEqual([...names])
    expect(calls.slice(20, 40).map((call) => call.arguments.name)).toEqual([...names])
    const last = calls[40]
    expect(last).toMatchObject({ tool: 'writeScript', arguments: { name: 'Trap' } })
    expect(last.arguments.code).toBe(largeGameAnswer().code)
    expect(largeGameAnswer().code).toContain('{ damage: 5 }')
    expect(files['product/scripts/Trap.ts']).toContain('{ damage: 0 }')
    expect(LARGE_GAME_WISH).toBe('When a trap is reset, set its damage to 5, not 0.')
  })

  it('makes a hand save of Trap with damage 1000 + k in time/advance', () => {
    expect(largeGameHandSave(3)).toContain('damage: 1003')
    expect(largeGameHandSave(3)).not.toEqual(largeGameHandSave(4))
    expect(largeGameHandSave(3)).toContain('{ damage: 0 }')
  })
})

/**
 * The real check process of `dist/check/process.js` checks each file. Build the package first.
 * A measured run: a check takes 0.1 s, the first one 1 s, and the slowest test (20 views) 2.5 s.
 * The limit of one check is 5 times the first check. The test limit is 6 times the slowest test.
 */
const CHECK_LIMIT_MS = 5_000
const TEST_MS = 15_000
const FOLDER = join(import.meta.dirname, '..', '..', '.large-game-test', String(process.pid))

describe('the large fixture game in the real check', () => {
  let checker: CodeChecker

  beforeAll(async () => {
    checker = createCodeChecker({ timeoutMs: CHECK_LIMIT_MS })
    await writeLargeGame(FOLDER)
  }, TEST_MS)

  afterAll(async () => {
    await checker.close()
    await rm(FOLDER, { recursive: true, force: true })
    await rmdir(dirname(FOLDER)).catch(() => undefined)
  })

  const check = async (kind: 'script' | 'view', name: string, folder: string) => {
    const files = largeGameFiles()
    const ext = kind === 'script' ? 'ts' : 'tsx'
    const code = files[`product/${folder}/${name}.${ext}`] ?? ''
    const sidecar = files[`product/${folder}/${name}.${kind}.json`] ?? ''
    const result = await checker.checkCode(kind, name, code, sidecar, largeGameDefinitions(), {
      folder: join(FOLDER, 'product', folder),
    })
    return { name, problems: result.problems }
  }

  it(
    'gives no problem for each script, with the helper math.ts',
    async () => {
      for (const name of LARGE_GAME_NAMES) {
        expect(await check('script', name, 'scripts')).toEqual({ name, problems: [] })
      }
    },
    TEST_MS,
  )

  it(
    'gives no problem for each view, with the helper format.ts',
    async () => {
      for (const name of LARGE_GAME_NAMES) {
        expect(await check('view', name, 'views')).toEqual({ name, problems: [] })
      }
    },
    TEST_MS,
  )

  it('has an input map with no problem', () => {
    const map = JSON.parse(largeGameFiles()['product/views/Hero.input.json'] ?? 'null') as unknown
    expect(inputMapProblems(map)).toEqual([])
  })
})
