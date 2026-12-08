// @vitest-environment node
// The stored wish and the status of a script after a wish from the wish box (issue 1234): the workbench with a product,
// real files, real processes, and the fake Claude command. The tests run with Node.js 24 and 26.
// Local times: start 0.5 s, a wish 0.3 s. The limits are 25 s (start) and 15 s (a wish or a file). The timeout of a test
// is above the sum of its limits.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { agentInputs, newWishId, type AgentPart, type WishEntry } from '@thrashplay/wishem-agent'
import { COLOR_TYPE, SPRITE_TYPE } from '@thrashplay/wishem-sample-product'
import type { CodePart } from '@thrashplay/wishem-core'
import { wishCodeMark } from '@thrashplay/wishem-scripts'
import {
  drive,
  makeGuideFolders,
  mark,
  read,
  removeGuideFolders,
  rewindInput,
  save,
  startGuide,
  untilNoProcess,
  type Client,
  type Driven,
  type Guide,
  type GuideFolders,
} from './test/code-guide.js'
import { scriptStatus } from './components/script-status.js'
import { FAKE_COMMAND } from '../tests/start-fake.js'

const WAIT_MS = 15_000
const TEST_MS = 400_000

const COLOR_CODE =
  "import type { Handlers } from './Color.script.gen.js'\n\nexport default {\n  'time/advance': () => ({ color: '#1d4ed8' }),\n} satisfies Handlers\n"
const SPRITE_CODE =
  "import type { Handlers } from './Sprite.script.gen.js'\n\nexport default {\n  'time/advance': () => undefined,\n} satisfies Handlers\n"
const IMAGE_FIELD = 'fld_f2d89e57-4d4d-40a1-83b6-872b605cb182'
const SPRITE_CODE_TWO = `${SPRITE_CODE}\n// Second version.\n`

const reply = (text: string, change: string) => ({
  tool: 'reply',
  arguments: { text, changes: [{ target: 'product', text: change }], assumptions: [] },
})

const writeSprite = (code: string, wish?: string) => ({
  tool: 'writeScript',
  arguments: {
    target: 'product',
    name: 'Sprite',
    code,
    sidecar: { componentType: SPRITE_TYPE },
    ...(wish === undefined ? {} : { wish }),
  },
})

describe('the stored wish and the status of a script after a wish from the wish box', () => {
  let folders: GuideFolders
  let scratch: string
  const guides: Guide[] = []
  const savedFake = process.env.WISHEM_FAKE_CLAUDE

  beforeEach(() => {
    folders = makeGuideFolders()
    scratch = mkdtempSync(join(tmpdir(), 'wishem-stored-wish-status-'))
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

  const fakeScript = (name: string, calls: object[]) => {
    const file = join(scratch, `${name}.json`)
    const record = join(scratch, `${name}.record.json`)
    writeFileSync(file, JSON.stringify({ fixture: 'success', calls, record }))
    process.env.WISHEM_FAKE_CLAUDE = file
    return record
  }

  const start = async () => {
    const guide = await startGuide(folders, { claudeCommand: FAKE_COMMAND })
    guides.push(guide)
    return { guide, driven: await drive(guide) }
  }

  const entryOf = (client: Client, wish: string): WishEntry | undefined =>
    (client.output.read().agent as AgentPart).wishes.find((entry) => entry.wish === wish)

  const infoOf = (client: Client, componentType: string) =>
    scriptStatus({
      part: (client.output.read()['product-code'] as CodePart | undefined) ?? {},
      componentType,
      fault: undefined,
    })

  /**
   * Sends a wish from the wish box and waits until it is done.
   */
  const wishBox = async (guide: Guide, driven: Driven, text: string) => {
    const wish = newWishId()
    const result = await driven.workbench.input.submit(agentInputs.wish({ wish, text, place: { kind: 'wish-box' } }))
    expect(result).toMatchObject({ ok: true })
    await guide.until(() => entryOf(driven.workbench, wish)?.status === 'done', `the wish ${wish} done`, WAIT_MS)
  }

  const callsOf = (record: string) =>
    (JSON.parse(readFileSync(record, 'utf8')) as { calls: { tool: string; isError: boolean }[] }).calls

  const seedSprite = (code: string, wish: { text: string; by: string }) => {
    save(join(folders.scripts, 'Sprite.ts'), code)
    save(
      join(folders.scripts, 'Sprite.script.json'),
      `${JSON.stringify({ componentType: SPRITE_TYPE, props: { image: IMAGE_FIELD }, wish, wishCode: wishCodeMark(wish.text, code) }, null, 2)}\n`,
    )
  }

  it('refuses the first script of a type when the call has no wish', { timeout: TEST_MS }, async () => {
    const record = fakeScript('cell', [writeSprite(SPRITE_CODE), reply('Done.', 'The script Sprite holds still.')])
    const { guide, driven } = await start()
    await wishBox(guide, driven, 'Make the sprite hold still.')
    expect(callsOf(record)[0]?.isError).toBe(true)
    expect(infoOf(driven.workbench, SPRITE_TYPE).status).toBe('none')
  })

  it(
    'shows Hand-written after a write with no wish for a script with no stored wish',
    { timeout: TEST_MS },
    async () => {
      save(join(folders.scripts, 'Sprite.ts'), SPRITE_CODE)
      save(
        join(folders.scripts, 'Sprite.script.json'),
        `${JSON.stringify({ componentType: SPRITE_TYPE, props: { image: IMAGE_FIELD } }, null, 2)}\n`,
      )
      const record = fakeScript('cell-hand', [writeSprite(SPRITE_CODE_TWO), reply('Done.', 'The script changed.')])
      const { guide, driven } = await start()
      await wishBox(guide, driven, 'Change the sprite.')
      expect(callsOf(record).map((call) => call.isError)).toEqual([false, false])
      await guide.until(() => infoOf(driven.workbench, SPRITE_TYPE).code === SPRITE_CODE_TWO, 'the new code', WAIT_MS)
      expect(infoOf(driven.workbench, SPRITE_TYPE).status).toBe('hand-written')
      expect(infoOf(driven.workbench, SPRITE_TYPE).stored).toBeUndefined()
    },
  )

  it('stores the wish of the agent for a type with no script', { timeout: TEST_MS }, async () => {
    const record = fakeScript('cell-wish', [
      writeSprite(SPRITE_CODE, 'The sprite holds still.'),
      reply('Done.', 'The script Sprite holds still.'),
    ])
    const { guide, driven } = await start()
    await wishBox(guide, driven, 'Make the sprite hold still.')
    expect(callsOf(record).map((call) => call.isError)).toEqual([false, false])
    expect(infoOf(driven.workbench, SPRITE_TYPE)).toMatchObject({
      status: 'from-wish',
      stored: { text: 'The sprite holds still.', by: 'agent' },
    })
  })

  it(
    'replaces the stored wish of the agent in a later wish that changes the script',
    { timeout: TEST_MS },
    async () => {
      seedSprite(SPRITE_CODE, { text: 'First.', by: 'agent' })
      const refused = fakeScript('rain-refused', [writeSprite(SPRITE_CODE_TWO), reply('Done.', 'The script changed.')])
      const { guide, driven } = await start()
      expect(infoOf(driven.workbench, SPRITE_TYPE)).toMatchObject({ status: 'from-wish', stored: { text: 'First.' } })
      await wishBox(guide, driven, 'Change the sprite.')
      expect(callsOf(refused)[0]?.isError).toBe(true)
      expect(read(join(folders.scripts, 'Sprite.ts'))).toBe(SPRITE_CODE)

      const record = fakeScript('rain', [
        writeSprite(SPRITE_CODE_TWO, 'First, and then second.'),
        reply('Done.', 'The script changed.'),
      ])
      await wishBox(guide, driven, 'Change the sprite.')
      expect(callsOf(record).map((call) => call.isError)).toEqual([false, false])
      await guide.until(() => infoOf(driven.workbench, SPRITE_TYPE).code === SPRITE_CODE_TWO, 'the new code', WAIT_MS)
      expect(infoOf(driven.workbench, SPRITE_TYPE)).toMatchObject({
        status: 'from-wish',
        stored: { text: 'First, and then second.', by: 'agent' },
      })
    },
  )

  describe('a stored wish of the designer', () => {
    const colorWrite = [
      {
        tool: 'writeScript',
        arguments: { target: 'product', name: 'Color', code: COLOR_CODE },
      },
      reply('Done.', 'The script Color sets one color.'),
    ]

    it('shows Hand-written after a write that the stored wish does not describe', { timeout: TEST_MS }, async () => {
      fakeScript('color', colorWrite)
      const { guide, driven } = await start()
      expect(infoOf(driven.workbench, COLOR_TYPE).status).toBe('from-wish')
      const first = infoOf(driven.workbench, COLOR_TYPE).stored
      await wishBox(guide, driven, 'Use one color.')
      await guide.until(() => infoOf(driven.workbench, COLOR_TYPE).code === COLOR_CODE, 'the new code', WAIT_MS)
      expect(infoOf(driven.workbench, COLOR_TYPE)).toMatchObject({ status: 'hand-written', stored: first })
    })

    it('shows From wish again after one undo', { timeout: TEST_MS }, async () => {
      fakeScript('color-undo', colorWrite)
      const { guide, driven } = await start()
      const before = infoOf(driven.workbench, COLOR_TYPE).code
      await wishBox(guide, driven, 'Use one color.')
      await guide.until(() => infoOf(driven.workbench, COLOR_TYPE).code === COLOR_CODE, 'the new code', WAIT_MS)
      expect(infoOf(driven.workbench, COLOR_TYPE).status).toBe('hand-written')
      expect(await driven.workbench.input.submit(agentInputs.undo())).toMatchObject({ ok: true })
      await guide.until(() => infoOf(driven.workbench, COLOR_TYPE).code === before, 'the earlier code', WAIT_MS)
      expect(infoOf(driven.workbench, COLOR_TYPE).status).toBe('from-wish')
    })

    it('follows a rewind to a point before the wish', { timeout: TEST_MS }, async () => {
      fakeScript('color-rewind', colorWrite)
      const { guide, driven } = await start()
      const before = infoOf(driven.workbench, COLOR_TYPE).code
      const position = await mark(driven.workbench)
      await wishBox(guide, driven, 'Use one color.')
      await guide.until(() => infoOf(driven.workbench, COLOR_TYPE).code === COLOR_CODE, 'the new code', WAIT_MS)
      expect(infoOf(driven.workbench, COLOR_TYPE).status).toBe('hand-written')
      expect(await driven.workbench.input.submit(rewindInput(position))).toMatchObject({ ok: true })
      await guide.until(() => infoOf(driven.workbench, COLOR_TYPE).code === before, 'the earlier code', WAIT_MS)
      expect(infoOf(driven.workbench, COLOR_TYPE).status).toBe('from-wish')
    })

    it('shows Hand-written after a hand edit', { timeout: TEST_MS }, async () => {
      fakeScript('color-hand', [reply('Done.', 'Nothing changed.')])
      const { guide, driven } = await start()
      save(join(folders.scripts, 'Color.ts'), COLOR_CODE)
      await guide.until(() => infoOf(driven.workbench, COLOR_TYPE).code === COLOR_CODE, 'the hand edit', WAIT_MS)
      expect(infoOf(driven.workbench, COLOR_TYPE).status).toBe('hand-written')
    })
  })
})
