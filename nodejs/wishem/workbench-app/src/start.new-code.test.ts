// @vitest-environment node
/**
 * Runs one `newCode` and one `addProps` through the routes of the real workbench. The product has one type with the
 * fields `x` and `score`, and no script.
 * Limits: the start 30 s (expected 8 s), each call 12 s (expected 2 s), the stop 30 s (5 s). The test timeout is 120 s.
 */
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Model } from '@thrashplay/wishem-core'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  makeGuideFolders,
  read,
  removeGuideFolders,
  save,
  startGuide,
  untilNoProcess,
  type Guide,
  type GuideFolders,
} from './test/code-guide.js'

const START_MS = 30_000
const CALL_MS = 12_000
const STOP_MS = 30_000
const TEST_MS = 120_000

const PLAYER = 'ct_5b0d2c41-7f3e-4a8b-9c16-2e4f6a8d0b13'
const X = 'fld_0c7e9a12-3b45-4d6f-8a90-1b2c3d4e5f60'
const SCORE = 'fld_7d1e2f30-4a5b-4c6d-9e7f-8091a2b3c4d5'
const LIVES = 'fld_a1b2c3d4-5e6f-4a7b-8c9d-0e1f2a3b4c5d'

const within = <T>(promise: Promise<T>, ms: number, what: string): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`timeout: ${what}`))
    }, ms)
  })
  return Promise.race([promise, limit]).finally(() => {
    clearTimeout(timer)
  })
}

const definition = (fields: object[]) => JSON.stringify({ id: PLAYER, label: 'Player', fields })
const FIELDS = [
  { id: X, label: 'x', type: 'number' },
  { id: SCORE, label: 'score', type: 'number' },
]

/**
 * Replaces the product of the guide folders with one type and no code.
 */
const makeProduct = (folders: GuideFolders) => {
  for (const folder of [folders.model, folders.scripts, folders.views]) {
    rmSync(folder, { recursive: true, force: true })
    mkdirSync(folder, { recursive: true })
  }
  mkdirSync(join(folders.model, 'definitions'))
  writeFileSync(join(folders.model, 'definitions', `${PLAYER}.json`), definition(FIELDS))
  writeFileSync(join(folders.model, 'state.json'), JSON.stringify({ entities: [] }))
}

describe('the routes of new code of the workbench start', { timeout: TEST_MS }, () => {
  let folders: GuideFolders
  let guide: Guide | undefined

  beforeEach(() => {
    folders = makeGuideFolders()
    makeProduct(folders)
  })

  afterEach(async () => {
    try {
      await within(guide?.close() ?? Promise.resolve(), STOP_MS, 'the close')
    } finally {
      guide = undefined
      const left = await untilNoProcess(folders.root)
      removeGuideFolders(folders)
      expect(left).toEqual([])
    }
  })

  const post = (started: Guide, route: string, body: unknown, origin?: string) => {
    const page = new URL(started.workbench.pageUrl)
    return within(
      fetch(`${page.origin}/@wishem/code/${route}`, {
        method: 'POST',
        headers: { Origin: origin ?? page.origin, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
      CALL_MS,
      `the call of ${route}`,
    )
  }

  it('makes scripts/Player.ts and its sidecar, then adds a prop, and writes nothing for a foreign origin', async () => {
    guide = await within(startGuide(folders), START_MS, 'the start')
    const started = guide
    const args = { kind: 'script', componentType: PLAYER, name: 'Player' }

    const foreign = await post(started, 'new', args, 'http://x.test')
    expect(foreign.status).toBe(403)
    expect(readdirSync(folders.scripts)).toEqual([])

    const made = await post(started, 'new', args)
    expect(made.status).toBe(200)
    const outcome = (await made.json()) as { status: string; path?: string; seq?: number }
    expect(outcome).toMatchObject({ status: 'made', path: 'scripts/Player.ts' })
    const code = join(folders.scripts, 'Player.ts')
    const sidecar = join(folders.scripts, 'Player.script.json')
    await started.until(() => existsSync(code) && existsSync(sidecar), 'the two files on the disk')
    expect(JSON.parse(read(sidecar))).toEqual({ componentType: PLAYER, props: { x: X, score: SCORE } })
    expect(read(code)).toContain('Player')

    const again = await post(started, 'new', args)
    expect(((await again.json()) as { status: string }).status).toBe('refused')

    const file = join(folders.model, 'definitions', `${PLAYER}.json`)
    save(file, definition([...FIELDS, { id: LIVES, label: 'lives', type: 'number' }]))
    await started.until(
      () =>
        (started.workbench.hub.read().product as Model | undefined)?.definitions.some((entry) =>
          entry.fields.some((field) => field.id === LIVES),
        ) === true,
      'the field in the product',
    )
    const added = await post(started, 'props', { path: 'scripts/Player.script.json', fields: [LIVES] })
    expect(added.status).toBe(200)
    expect(await added.json()).toMatchObject({ status: 'added', names: ['lives'] })
    await started.until(() => read(sidecar).includes('lives'), 'the prop on the disk')
    expect(JSON.parse(read(sidecar))).toEqual({
      componentType: PLAYER,
      props: { x: X, score: SCORE, lives: LIVES },
    })
  })
})
