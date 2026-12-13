import { readFile, readdir, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { codeInputs } from '@thrashplay/wishem-core'
import { afterEach, describe, expect, it } from 'vitest'
import { createScriptedAdapter } from '../adapters/scripted.js'
import type { AgentScript } from '../adapters/scripted.js'
import { startAgentFixture, waitFor } from '../test-support.js'
import type { AgentFixture } from '../test-support.js'
import { agentInputs } from '../wishes/wish-list.js'
import { SESSION_CLOSED } from './change.js'
import { addComponentType } from './definitions.js'
import { removeScript, removeView } from './remove-code.js'
import { NO_PRODUCT } from './target.js'
import {
  COUNTER,
  errorText,
  HOLD_LIMIT_MS,
  NO_SET_FILES,
  rig,
  SCRIPTS,
  tempDir,
  TEST_TIMEOUT,
  VIEWS,
  WB_SCRIPTS,
  WB_VIEWS,
  WISH_SOURCE,
  wishInputs,
  within,
} from './write-code-test-support.js'
import type { Rig, Setup } from './write-code-test-support.js'
import { writeView } from './write-code.js'

const AGENT_STOP_MS = 15_000
const UNDO_TIMEOUT = 120_000
const TRY_VIEW = 'const TryCompare = () => <p>try</p>\n\nexport default TryCompare\n'
const VIEW_SIDECAR = JSON.stringify({ kind: 'react', componentType: COUNTER, props: {} })

const viewFiles = {
  'views/Badge.tsx': 'const Badge = () => <b>badge</b>\n\nexport default Badge\n',
  'views/Badge.view.json': VIEW_SIDECAR,
  'views/Panel.tsx': "import Badge from './Badge.tsx'\n\nconst Panel = () => <Badge />\n\nexport default Panel\n",
  'views/Panel.view.json': VIEW_SIDECAR,
}

const noInput = (r: Rig) => {
  expect(r.hub.record()).toEqual([])
}

describe('removeView', () => {
  it(
    'removes a test view of the workbench as one input of the wish',
    async () => {
      const r = await rig()
      // AppBar.view.json names CT, so the view gets its own component type.
      const added = await addComponentType(r.context, { target: 'workbench', label: 'Try' })
      expect(added).toMatchObject({ ok: true })
      const { componentType } = (added as unknown as { value: { componentType: string } }).value
      const written = await writeView(r.context, {
        target: 'workbench',
        name: 'TryCompare',
        code: TRY_VIEW,
        sidecar: { componentType },
      })
      expect(written).toMatchObject({ ok: true })
      const result = await removeView(r.context, { target: 'workbench', name: 'TryCompare' })
      const files = ['views/TryCompare.tsx', 'views/TryCompare.view.json']
      expect(result).toEqual({ ok: true, value: { ok: true, seq: expect.any(Number) as number, files } })
      const inputs = NO_SET_FILES(r)
      expect(inputs).toHaveLength(2)
      expect(inputs[1]).toMatchObject({
        type: 'code/set-files',
        seq: (result as unknown as { value: { seq: number } }).value.seq,
      })
      expect(inputs[1]?.source).toMatch(WISH_SOURCE)
      expect(inputs[1]?.payload).toEqual({ files: { [files[0]]: null, [files[1]]: null } })
      const part = r.hub.read().code as Record<string, string>
      expect(Object.keys(part).filter((path) => path.includes('TryCompare'))).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a view that another file imports',
    async () => {
      const r = await rig({ productFiles: viewFiles })
      const result = await removeView(r.context, { target: 'product', name: 'Badge' })
      expect(errorText(result)).toBe('The view Badge was not removed, because these files import it: Panel.tsx.')
      noInput(r)
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a view of the installed workbench, and changes no file',
    async () => {
      const r = await rig({ folders: { workbench: { views: WB_VIEWS, scripts: WB_SCRIPTS, readOnly: ['views'] } } })
      const before = await readFile(join(WB_VIEWS, 'AppBar.tsx'), 'utf8')
      const result = await removeView(r.context, { target: 'workbench', name: 'AppBar' })
      expect(errorText(result)).toBe(
        'The views folder of the workbench is only read (the views of the installed workbench), so the view AppBar was not removed.',
      )
      noInput(r)
      expect(await readFile(join(WB_VIEWS, 'AppBar.tsx'), 'utf8')).toBe(before)
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a helper file of the views folder',
    async () => {
      const r = await rig({ productFiles: { 'views/util.ts': 'export const one = 1\n' } })
      const result = await removeView(r.context, { target: 'product', name: 'util' })
      expect(errorText(result)).toBe(
        'The file util.ts is a helper file (it has no sidecar), so the view util was not removed.',
      )
      noInput(r)
    },
    TEST_TIMEOUT,
  )
})

describe('removeScript', () => {
  it(
    'gives the error for a name that is not state',
    async () => {
      const r = await rig()
      const result = await removeScript(r.context, { target: 'product', name: 'Nope' })
      expect(errorText(result)).toBe('The product has no script Nope.')
      noInput(r)
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a name that differs only in case',
    async () => {
      const r = await rig()
      const result = await removeScript(r.context, { target: 'product', name: 'count' })
      expect(errorText(result)).toBe('The name count differs only in case from the script Count. Use the name Count.')
      noInput(r)
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a file whose suffix differs only in case',
    async () => {
      const r = await rig({ productFiles: { 'scripts/Lone.Script.json': '{}' } })
      const result = await removeScript(r.context, { target: 'product', name: 'Lone' })
      expect(errorText(result)).toBe(
        'The file scripts/Lone.Script.json differs only in case from scripts/Lone.script.json. Rename the file scripts/Lone.Script.json to Lone.script.json.',
      )
      noInput(r)
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a file on the disk that is not state, and does not change the link',
    async () => {
      const folder = await tempDir()
      const outside = await tempDir()
      await writeFile(join(outside, 'target.ts'), 'export {}\n')
      await symlink(join(outside, 'target.ts'), join(folder, 'Leak.ts'))
      const r = await rig({ folders: { product: { scripts: folder, views: VIEWS } } })
      const result = await removeScript(r.context, { target: 'product', name: 'Leak' })
      expect(errorText(result)).toBe(
        'The file scripts/Leak.ts of the product is not in the state (for example a link, or a file that is not text or is too large), so the script Leak was not removed. Ask the designer to remove or rename the file.',
      )
      noInput(r)
      expect(await readdir(folder)).toEqual(['Leak.ts'])
      expect(await readFile(join(outside, 'target.ts'), 'utf8')).toBe('export {}\n')
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a helper file',
    async () => {
      const r = await rig({ productFiles: { 'scripts/Util.ts': 'export const one = 1\n' } })
      const result = await removeScript(r.context, { target: 'product', name: 'Util' })
      expect(errorText(result)).toBe(
        'The file Util.ts is a helper file (it has no sidecar), so the script Util was not removed.',
      )
      noInput(r)
    },
    TEST_TIMEOUT,
  )

  it(
    'removes a sidecar that has no code file',
    async () => {
      const r = await rig({ productFiles: { 'scripts/Lone.script.json': '{}' } })
      const result = await removeScript(r.context, { target: 'product', name: 'Lone' })
      expect(result).toMatchObject({ ok: true, value: { files: ['scripts/Lone.script.json'] } })
      expect(wishInputs(r)[0]?.payload).toEqual({ files: { 'scripts/Lone.script.json': null } })
      expect(r.productCode()['scripts/Lone.script.json']).toBeUndefined()
    },
    TEST_TIMEOUT,
  )

  it.each<[string, Setup, 'product' | 'workbench', string, string]>([
    [
      'a name that is not correct',
      {},
      'product',
      '../x',
      'The name "../x" is not correct. A name matches ^[A-Za-z][A-Za-z0-9]*$.',
    ],
    ['a workbench with no product', { noProduct: true }, 'product', 'Count', NO_PRODUCT],
    [
      'a target with no folder',
      { folders: { product: { views: VIEWS } } },
      'product',
      'Count',
      'The product has no scripts folder.',
    ],
    [
      'a folder that is only read',
      { folders: { product: { views: VIEWS, scripts: SCRIPTS, readOnly: ['scripts'] } } },
      'product',
      'Count',
      'The scripts folder of the product is only read, so the script Count was not removed.',
    ],
  ])(
    'refuses %s',
    async (_title, setup, target, name, text) => {
      const r = await rig(setup)
      expect(errorText(await removeScript(r.context, { target, name }))).toBe(text)
      noInput(r)
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a target with no code part',
    async () => {
      const r = await rig()
      const context = { ...r.context, codeParts: { workbench: 'code', product: 'no-such-part' } }
      expect(errorText(await removeScript(context, { target: 'product', name: 'Count' }))).toBe(
        'The product has no code part, so the script Count was not removed.',
      )
      noInput(r)
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the closed session error, and sends no input',
    async () => {
      const r = await rig({ isOpen: () => false })
      expect(errorText(await removeScript(r.context, { target: 'product', name: 'Count' }))).toBe(SESSION_CLOSED)
      noInput(r)
    },
    TEST_TIMEOUT,
  )

  describe('a hand edit before the input', () => {
    it.each([
      ['the code file', 'scripts/Count.ts', '// by hand\n'],
      ['the sidecar', 'scripts/Count.script.json', VIEW_SIDECAR],
    ])(
      'refuses the removal for a hand edit of %s, and keeps the edit',
      async (_title, path, edit) => {
        let reached: () => void = () => undefined
        const holding = new Promise<void>((resolve) => {
          reached = resolve
        })
        let release: () => void = () => undefined
        const released = new Promise<void>((resolve) => {
          release = resolve
        })
        const r = await rig({
          holdBeforeSubmit: async () => {
            reached()
            await released
          },
        })
        const call = removeScript(r.context, { target: 'product', name: 'Count' })
        await within(holding, HOLD_LIMIT_MS)
        const person = r.hub.attach({ id: 'person', kind: 'input' })
        expect((await person.submit(codeInputs('product-code').setFiles({ [path]: edit }))).ok).toBe(true)
        release()
        expect(errorText(await call)).toBe(
          'The script Count changed while the removal ran, so it was not removed. Read it again.',
        )
        expect(wishInputs(r)).toEqual([])
        expect(r.productCode()[path]).toBe(edit)
      },
      TEST_TIMEOUT,
    )
  })
})

describe('a removal in a wish', () => {
  let agent: AgentFixture | undefined

  afterEach(async () => {
    try {
      await within(agent?.stop() ?? Promise.resolve(), AGENT_STOP_MS)
    } finally {
      agent = undefined
    }
  }, AGENT_STOP_MS * 2)

  const REMOVE_COUNT: AgentScript = {
    calls: [{ tool: 'removeScript', arguments: { target: 'product', name: 'Count' } }],
    reply: 'Removed.',
  }
  const PATHS = ['scripts/Count.ts', 'scripts/Count.script.json']

  const removed = async () => {
    const f = await startAgentFixture({ adapter: createScriptedAdapter(REMOVE_COUNT) })
    agent = f
    const texts = () => {
      const part = f.hub.read()['product-code'] as Record<string, string>
      return PATHS.map((path) => part[path])
    }
    const before = texts()
    const wish = await f.wish()
    const entry = await f.ended(wish)
    return { f, wish, entry, before, texts }
  }

  it(
    'shows the removal in the change list',
    async () => {
      const { entry } = await removed()
      expect(entry).toMatchObject({ status: 'done', tools: ['removeScript'], changes: 1 })
    },
    TEST_TIMEOUT,
  )

  it(
    'gives both files back with one undo of the wish',
    async () => {
      const { f, wish, before, texts } = await removed()
      expect(before.every((text) => typeof text === 'string')).toBe(true)
      expect(texts()).toEqual([undefined, undefined])
      expect((await f.page.submit(agentInputs.undo({ wish }))).ok).toBe(true)
      await waitFor(f.page, () => (f.entry(wish)?.undone === undefined ? undefined : true))
      expect(texts()).toEqual(before)
    },
    UNDO_TIMEOUT,
  )
})
