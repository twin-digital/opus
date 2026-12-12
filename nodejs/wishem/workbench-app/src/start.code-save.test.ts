// @vitest-environment node
/**
 * Runs one save through the route of the real workbench with a copy of the sample product.
 * Limits: the start 30 s (expected 8 s), the save 12 s (expected 2 s), the stop 30 s (5 s). The test timeout is 120 s.
 */
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  makeGuideFolders,
  read,
  removeGuideFolders,
  startGuide,
  untilNoProcess,
  type Guide,
  type GuideFolders,
} from './test/code-guide.js'

const START_MS = 30_000
const SAVE_MS = 12_000
const STOP_MS = 30_000
const TEST_MS = 120_000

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

describe('the route of a save of the workbench start', { timeout: TEST_MS }, () => {
  let folders: GuideFolders
  let guide: Guide | undefined

  beforeEach(() => {
    folders = makeGuideFolders()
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

  const postSave = (started: Guide, body: unknown, origin?: string) => {
    const page = new URL(started.workbench.pageUrl)
    return within(
      fetch(`${page.origin}/@wishem/code/save`, {
        method: 'POST',
        headers: { Origin: origin ?? page.origin, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
      SAVE_MS,
      'the save',
    )
  }

  it('writes scripts/Count.ts to the disk for one post, and writes nothing for a foreign origin', async () => {
    guide = await within(startGuide(folders), START_MS, 'the start')
    const file = join(folders.scripts, 'Count.ts')
    const base = read(file)
    const code = `${base}\n// saved by the route\n`

    const foreign = await postSave(guide, { target: 'product', path: 'scripts/Count.ts', code, base }, 'http://x.test')
    expect(foreign.status).toBe(403)
    expect(read(file)).toBe(base)

    const answer = await postSave(guide, { target: 'product', path: 'scripts/Count.ts', code, base })
    expect(answer.status).toBe(200)
    const outcome = (await answer.json()) as { status: string; seq?: number }
    expect(outcome.status).toBe('saved')
    expect(typeof outcome.seq).toBe('number')
    await guide.until(() => read(file) === code, 'the file on the disk')
    expect(read(file)).toBe(code)
  })
})
