// @vitest-environment node
// The workbench keeps the time record of each wish (#2136): a real workbench, the scripted adapter, and one wish.
import {
  existsSync,
  watch,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { agentInputs, newWishId, type AgentPart, type WishEntry, type WishTimes } from '@thrashplay/wishem-agent'
import { createScriptedAdapter, type AgentScript } from '@thrashplay/wishem-agent/adapters/scripted'
import {
  drive,
  makeGuideFolders,
  read,
  removeGuideFolders,
  save,
  startGuide,
  untilNoProcess,
  type Driven,
  type Guide,
  type GuideFolders,
} from './test/code-guide.js'

const START_MS = 40_000
const WISH_MS = 20_000
const RECORD_MS = 10_000
const EDIT_MS = 15_000
const TEST_MS = 120_000
const FLICKER = join(import.meta.dirname, '..', 'tests', 'fixtures', 'agent', 'flicker.json')

/**
 * Waits until the check is true. It checks again on each change under the folder, and fails after `ms`.
 */
const untilFiles = (folder: string, check: () => boolean, what: string, ms: number) =>
  new Promise<void>((resolve, reject) => {
    const watcher = watch(folder, { recursive: true }, () => {
      test()
    })
    const timer = setTimeout(() => {
      watcher.close()
      reject(new Error(`no ${what} in ${String(ms)} ms`))
    }, ms)
    const test = () => {
      if (check()) {
        clearTimeout(timer)
        watcher.close()
        resolve()
      }
    }
    test()
  })

describe('the start script keeps the time record of each wish', () => {
  let folders: GuideFolders
  let guide: Guide | undefined

  beforeEach(() => {
    folders = makeGuideFolders()
  })

  afterEach(async () => {
    try {
      await guide?.close()
    } finally {
      guide = undefined
      const left = await untilNoProcess(folders.root)
      removeGuideFolders(folders)
      expect(left).toEqual([])
    }
  })

  const directory = () => join(folders.wb, '.wishem', 'wish-times')
  const fileOf = (wish: string) => join(directory(), `${wish}.json`)

  const start = async (): Promise<{ guide: Guide; driven: Driven }> => {
    const script = JSON.parse(readFileSync(FLICKER, 'utf8')) as AgentScript
    const started = await startGuide(folders, { agent: createScriptedAdapter(script) })
    guide = started
    return { guide: started, driven: await drive(started) }
  }

  const entryOf = (driven: Driven, wish: string): WishEntry | undefined =>
    (driven.workbench.output.read().agent as AgentPart).wishes.find((entry) => entry.wish === wish)

  const runWish = async (guide: Guide, driven: Driven, wish: string) => {
    const result = await driven.workbench.input.submit(agentInputs.wish({ wish, text: 'make the color fill flicker' }))
    expect(result).toMatchObject({ ok: true })
    await guide.until(() => entryOf(driven, wish)?.status === 'done', `the end of ${wish}`, WISH_MS)
  }

  const recordOf = (wish: string) => JSON.parse(readFileSync(fileOf(wish), 'utf8')) as WishTimes

  it(
    'writes the file of a wish with 3 call rows, and keeps it after a hand edit of a product script',
    {
      timeout: TEST_MS,
    },
    async () => {
      const { guide: running, driven } = await start()
      const wish = newWishId()
      await runWish(running, driven, wish)
      await untilFiles(folders.wb, () => existsSync(fileOf(wish)), `the file of ${wish}`, RECORD_MS)
      const first = recordOf(wish)
      expect(first).toMatchObject({ version: 1, wish })
      expect(first.calls).toHaveLength(3)
      expect(first.totals.calls).toBe(3)
      expect(readdirSync(directory())).toEqual([`${wish}.json`])
      const before = readFileSync(fileOf(wish), 'utf8')

      const countTs = join(folders.scripts, 'Count.ts')
      const edited = read(countTs).replace('count + 10 }', 'count + 100 }')
      save(countTs, edited)
      await running.until(
        () =>
          driven.workbench.applied.some(
            (input) =>
              input.type === 'product-code/set-files' &&
              input.source !== wish &&
              (input.payload as { files: Record<string, string> }).files['scripts/Count.ts'] === edited,
          ),
        'the hand edit in the record of the hub',
        EDIT_MS,
      )
      expect(readFileSync(fileOf(wish), 'utf8')).toBe(before)
    },
  )

  it(
    'removes the oldest file when the folder holds 200 files and one more wish ends',
    { timeout: TEST_MS },
    async () => {
      mkdirSync(directory(), { recursive: true })
      const names: string[] = []
      for (let n = 0; n < 200; n++) {
        const name = `wish-00000000-0000-4000-8000-${String(n).padStart(12, '0')}.json`
        names.push(name)
        writeFileSync(join(directory(), name), '{}')
        utimesSync(join(directory(), name), 1_700_000_000 + n, 1_700_000_000 + n)
      }
      const { guide: running, driven } = await start()
      const wish = newWishId()
      await runWish(running, driven, wish)
      await untilFiles(
        folders.wb,
        () =>
          existsSync(fileOf(wish)) && readdirSync(directory()).filter((name) => name.endsWith('.json')).length === 200,
        'the prune to 200 files',
        RECORD_MS,
      )
      expect(existsSync(join(directory(), names[0] ?? ''))).toBe(false)
      expect(existsSync(join(directory(), names[1] ?? ''))).toBe(true)
      expect(statSync(fileOf(wish)).isFile()).toBe(true)
    },
  )

  it('gives the line and keeps the status done when the folder path is a file', { timeout: TEST_MS }, async () => {
    mkdirSync(join(folders.wb, '.wishem'), { recursive: true })
    writeFileSync(directory(), 'a file')
    const { guide: running, driven } = await start()
    const wish = newWishId()
    await runWish(running, driven, wish)
    await running.until(
      () =>
        running.lines.some((line) => line.startsWith(`wishem: .wishem/wish-times/${wish}.json cannot be written: `)),
      'the line of the failed write',
      RECORD_MS,
    )
    expect(entryOf(driven, wish)?.status).toBe('done')
    expect(readFileSync(directory(), 'utf8')).toBe('a file')
    rmSync(directory())
    const next = newWishId()
    await runWish(running, driven, next)
    await untilFiles(folders.wb, () => existsSync(fileOf(next)), `the file of ${next}`, RECORD_MS)
    expect(recordOf(next).calls).toHaveLength(3)
  })
})
