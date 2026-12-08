// @vitest-environment node
// Step 12 of the test guide of the change 878 (the component type panel), and the start of a wish of a component type
// with the Claude adapter and the fake command: the workbench with a product, real files, real processes, and clients of
// the link at the address of the page. The page is not part of this test. The tests run with Node.js 26.
// Local times: start 0.5 s, a wish 0.3 s. The limits are 25 s (start), 15 s (a wish), and 10 s (a file). The timeout of
// a test is above the sum of its limits.
import { mkdtempSync, readFileSync, rmSync, watch, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { agentInputs, newWishId, type AgentPart, type WishEntry } from '@thrashplay/wishem-agent'
import { pidEnded } from '@thrashplay/wishem-agent/test-support'
import { COLOR_TYPE, SPRITE_TYPE } from '@thrashplay/wishem-sample-product'
import type { CodePart } from '@thrashplay/wishem-core'
import {
  drive,
  makeGuideFolders,
  read,
  removeGuideFolders,
  startGuide,
  untilNoProcess,
  type Client,
  type Driven,
  type Guide,
  type GuideFolders,
} from './test/code-guide.js'
import { scriptStatus } from './components/script-status.js'
import { FAKE_COMMAND } from '../tests/start-fake.js'

const START_MS = 25_000
const WAIT_MS = 15_000
const FILE_MS = 10_000
const TEST_MS = 400_000
const COLOR_SIDECAR = 'scripts/Color.script.json'
const WISH_TEXT = 'Flicker between cold colors, one time a second.'
const HOLD_STILL = 'Hold still.'

const COLOR_CODE =
  "import type { Handlers } from './Color.script.gen.js'\n\nconst COLD = ['#1d4ed8', '#0e7490']\n\nexport default {\n  'time/advance': (_props, { event }) => ({ color: COLD[event.ticks % COLD.length] }),\n} satisfies Handlers\n"
const SPRITE_CODE =
  "import type { Handlers } from './Sprite.script.gen.js'\n\nexport default {\n  'time/advance': () => undefined,\n} satisfies Handlers\n"

const reply = (text: string, change: string) => ({
  tool: 'reply',
  arguments: { text, changes: [{ target: 'product', text: change }], assumptions: [] },
})

interface Record_ {
  pid: number
  stdin?: string
  calls: { tool: string }[]
}

describe('the component type panel with the Claude adapter and the fake command', () => {
  let folders: GuideFolders
  let scratch: string
  const guides: Guide[] = []
  const savedFake = process.env.WISHEM_FAKE_CLAUDE

  beforeEach(() => {
    folders = makeGuideFolders()
    scratch = mkdtempSync(join(tmpdir(), 'wishem-type-panel-guide-'))
  })

  afterEach(async () => {
    if (savedFake === undefined) {
      delete process.env.WISHEM_FAKE_CLAUDE
    } else {
      process.env.WISHEM_FAKE_CLAUDE = savedFake
    }
    try {
      for (const guide of guides.splice(0).reverse()) {
        await guide.close()
      }
    } finally {
      const left = await untilNoProcess(folders.root)
      removeGuideFolders(folders)
      rmSync(scratch, { recursive: true, force: true })
      expect(left).toEqual([])
    }
  })

  /**
   * Writes the script of the fake and its record file, and sets the variable that names the script.
   */
  const fakeScript = (name: string, script: object) => {
    const file = join(scratch, `${name}.json`)
    const record = join(scratch, `${name}.record.json`)
    writeFileSync(file, JSON.stringify({ ...script, record }))
    process.env.WISHEM_FAKE_CLAUDE = file
    return record
  }

  const start = async () => {
    const guide = await startGuide(folders, { claudeCommand: FAKE_COMMAND })
    guides.push(guide)
    return { guide, driven: await drive(guide) }
  }

  const partOf = (client: Client) => client.output.read().agent as AgentPart
  const entryOf = (client: Client, wish: string): WishEntry | undefined =>
    partOf(client).wishes.find((entry) => entry.wish === wish)
  const recordOf = (record: string) => JSON.parse(readFileSync(record, 'utf8')) as Record_

  const untilEnded = (guide: Guide, driven: Driven, wish: string, status: WishEntry['status']) =>
    guide.until(() => entryOf(driven.workbench, wish)?.status === status, `the status ${status} of ${wish}`, WAIT_MS)

  /**
   * Waits at most `ms` until the check is true. The check runs at the start and at each event of the folder.
   */
  const untilRecord = (record: string, check: () => boolean, what: string, ms = FILE_MS) =>
    new Promise<void>((resolve, reject) => {
      const watcher = watch(dirname(record), () => {
        try {
          if (check()) {
            done()
            resolve()
          }
        } catch {
          // The record is not complete yet. The next event runs the check again.
        }
      })
      const timer = setTimeout(() => {
        done()
        reject(new Error(`no ${what} in ${String(ms)} ms`))
      }, ms)
      const done = () => {
        clearTimeout(timer)
        watcher.close()
      }
      try {
        if (check()) {
          done()
          resolve()
        }
      } catch {
        // The record does not exist yet.
      }
    })

  const sendWish = async (driven: Driven, wish: string, text: string, componentType: string) => {
    const result = await driven.workbench.input.submit(
      agentInputs.wish({ wish, text, place: { kind: 'component-type', target: 'product', componentType } }),
    )
    expect(result).toMatchObject({ ok: true })
  }

  const untilUndo = (guide: Guide, driven: Driven, after: number) =>
    guide.until(
      () => {
        const { undo } = partOf(driven.workbench)
        return undo !== undefined && undo.seq > after && undo.status === 'done'
      },
      'the undo done',
      WAIT_MS,
    )

  const wroteAfter = (guide: Guide, from: number, ...paths: string[]) =>
    paths.every((path) => guide.syncs.slice(from).some((sync) => [...sync.written, ...sync.removed].includes(path)))

  const statusOf = (client: Client, componentType: string) =>
    scriptStatus({
      part: (client.output.read()['product-code'] as CodePart | undefined) ?? {},
      componentType,
      fault: undefined,
    }).status

  it(
    'a wish of a component type stores the designer wish before the first tool call',
    { timeout: TEST_MS },
    async () => {
      const record = fakeScript('hold', { fixture: 'success', hold: true })
      const { guide, driven } = await start()
      const colorFirst = read(join(folders.scripts, 'Color.ts'))
      const sidecarFirst = JSON.parse(read(join(folders.scripts, 'Color.script.json'))) as { wish: unknown }
      const wish = newWishId()
      await sendWish(driven, wish, WISH_TEXT, COLOR_TYPE)

      // The hold point: the fake has read the request and makes no call.
      await untilRecord(record, () => recordOf(record).stdin !== undefined, 'the request in the record')
      expect(recordOf(record).calls).toEqual([])
      const inputs = driven.workbench.applied.filter((input) => input.source === wish)
      expect(inputs.map((input) => input.type)).toEqual(['product-code/set-files'])
      const files = (inputs[0]?.payload as { files: Record<string, string> }).files
      expect(Object.keys(files)).toEqual([COLOR_SIDECAR])
      const stored = JSON.parse(files[COLOR_SIDECAR] ?? '{}') as { wish: unknown; wishCode: unknown }
      expect(stored.wish).toEqual({ text: WISH_TEXT, by: 'designer' })
      expect(stored.wish).not.toEqual(sidecarFirst.wish)
      expect(read(join(folders.scripts, 'Color.ts'))).toBe(colorFirst)
      expect(recordOf(record).stdin).toContain(WISH_TEXT)

      // Stop ends the fake.
      const { pid } = recordOf(record)
      expect(await driven.workbench.input.submit(agentInputs.stop(wish))).toMatchObject({ ok: true })
      await untilEnded(guide, driven, wish, 'stopped')
      expect(pidEnded(pid)).toBe(true)
      await guide.close()
      guides.pop()
      expect(await untilNoProcess(folders.root)).toEqual([])
    },
  )

  it('one undo restores the earlier stored wish and the earlier code', { timeout: TEST_MS }, async () => {
    fakeScript('color', {
      fixture: 'success',
      calls: [
        { tool: 'writeScript', arguments: { target: 'product', name: 'Color', code: COLOR_CODE } },
        reply('The color flickers between cold colors.', 'The script Color flickers between cold colors.'),
      ],
    })
    const { guide, driven } = await start()
    const sidecarPath = join(folders.scripts, 'Color.script.json')
    const codePath = join(folders.scripts, 'Color.ts')
    const sidecarFirst = read(sidecarPath)
    const codeFirst = read(codePath)
    const from = guide.syncs.length
    const wish = newWishId()
    await sendWish(driven, wish, WISH_TEXT, COLOR_TYPE)
    await untilEnded(guide, driven, wish, 'done')
    await guide.until(
      () => wroteAfter(guide, from, 'scripts/Color.ts', COLOR_SIDECAR),
      'the files of the wish',
      WAIT_MS,
    )
    const after = JSON.parse(read(sidecarPath)) as { wish: unknown; wishCode: unknown }
    expect(after.wish).toEqual({ text: WISH_TEXT, by: 'designer' })
    expect(after.wishCode).not.toBe((JSON.parse(sidecarFirst) as { wishCode: unknown }).wishCode)
    expect(read(codePath)).toBe(COLOR_CODE)
    expect(statusOf(driven.workbench, COLOR_TYPE)).toBe('from-wish')

    const undoFrom = guide.syncs.length
    const lastUndo = partOf(driven.workbench).undo?.seq ?? 0
    expect(await driven.workbench.input.submit(agentInputs.undo())).toMatchObject({ ok: true })
    await untilUndo(guide, driven, lastUndo)
    await guide.until(
      () => wroteAfter(guide, undoFrom, 'scripts/Color.ts', COLOR_SIDECAR),
      'the files after the undo',
      WAIT_MS,
    )
    expect(read(sidecarPath)).toBe(sidecarFirst)
    expect(read(codePath)).toBe(codeFirst)
    expect(statusOf(driven.workbench, COLOR_TYPE)).toBe('from-wish')
  })

  it('a restart keeps From wish (step 12)', { timeout: TEST_MS }, async () => {
    const record = fakeScript('sprite', {
      fixture: 'success',
      calls: [
        {
          tool: 'writeScript',
          arguments: { target: 'product', name: 'Sprite', code: SPRITE_CODE, sidecar: { componentType: SPRITE_TYPE } },
        },
        reply('The sprite holds still.', 'The script Sprite does nothing at each tick.'),
      ],
    })
    const first = await start()
    expect(statusOf(first.driven.workbench, SPRITE_TYPE)).toBe('none')
    const wish = newWishId()
    await sendWish(first.driven, wish, HOLD_STILL, SPRITE_TYPE)
    await untilEnded(first.guide, first.driven, wish, 'done')
    await first.guide.until(
      () => statusOf(first.driven.workbench, SPRITE_TYPE) === 'from-wish',
      'the status of Sprite after the wish',
      WAIT_MS,
    )
    expect(recordOf(record).calls.map((call) => call.tool)).toEqual(['writeScript', 'reply'])
    expect(pidEnded(recordOf(record).pid)).toBe(true)
    await first.guide.close()
    guides.pop()

    // The same folders, a new workbench.
    const second = await start()
    await second.guide.until(
      () => statusOf(second.driven.workbench, SPRITE_TYPE) === 'from-wish',
      'the status of Sprite after the restart',
      WAIT_MS,
    )
    const sidecar = JSON.parse(read(join(folders.scripts, 'Sprite.script.json'))) as { wish: unknown }
    expect(sidecar.wish).toEqual({ text: HOLD_STILL, by: 'designer' })
    await second.guide.close()
    guides.pop()
    expect(await untilNoProcess(folders.root)).toEqual([])
  })
})
