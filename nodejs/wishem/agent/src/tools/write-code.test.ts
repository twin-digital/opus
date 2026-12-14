import { execFileSync } from 'node:child_process'
import { mkdir, readFile, readdir, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { codeInputs } from '@thrashplay/wishem-core'
import type { Model } from '@thrashplay/wishem-core'
import { FILE_TYPE, PIPELINE_TYPE, stageTypesOf } from '@thrashplay/wishem-image-pipeline'
import { wishCodeMark } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { CodeCheckError, createCodeChecker } from '../check/checker.js'
import { UNION } from '../check/limit-cases.js'
import { CT, heldAt, holdingUpdate, wishemPath } from '../test-support.js'
import { SESSION_CLOSED } from './change.js'
import { checkScript } from './check-code.js'
import { addComponentType } from './definitions.js'
import { setField } from './entities.js'
import { FolderError } from './folders.js'
import { writeScriptSchema } from './schemas.js'
import { addStageType } from './stage-types.js'
import type { ToolContext } from './types.js'
import { editScript, editView, writeScript, writeView } from './write-code.js'
import {
  TEST_TIMEOUT,
  HOLD_LIMIT_MS,
  LIMIT_TEST_TIMEOUT,
  within,
  SCRIPTS,
  VIEWS,
  WB_VIEWS,
  WB_SCRIPTS,
  COUNTER,
  COUNT_FIELD,
  COUNT_COMPONENT,
  SPRITE,
  IMAGE,
  BYTES_FIELD,
  IMAGE_FIELD,
  COUNT_TEN,
  COLOR_WRONG,
  HOLD,
  PULSE,
  PULSE_IMAGE,
  COUNT_VIEW_WRONG,
  checkers,
  shared,
  load,
  tempDir,
  rig,
  recording,
  failing,
  errorText,
  WISH_SOURCE,
  wishInputs,
  NO_SET_FILES,
} from './write-code-test-support.js'
import type { Setup, Rig } from './write-code-test-support.js'

describe('No tool changes a type of Wishem', () => {
  const refusal = (argument: string, label: string) => ({
    ok: false,
    text: `${argument}: The stage type ${label} comes with Wishem and cannot be changed. Make a derived stage type.`,
  })
  const pipelineRefusal = (argument: string) => ({
    ok: false,
    text: `${argument}: The type Pipeline comes with Wishem and cannot be changed.`,
  })
  const code = 'export default {}\n'
  const edits = [{ old: 'a', new: 'b' }]

  it.each([
    [
      'writeScript with the name File',
      refusal('name', 'File'),
      (context: ToolContext) => writeScript(context, { target: 'workbench', name: 'File', code }),
    ],
    [
      'editScript with the name Pipeline',
      pipelineRefusal('name'),
      (context: ToolContext) => editScript(context, { target: 'workbench', name: 'Pipeline', edits }),
    ],
    [
      'writeView with the name File',
      refusal('name', 'File'),
      (context: ToolContext) => writeView(context, { target: 'workbench', name: 'File', code }),
    ],
    [
      'editView with the name File',
      refusal('name', 'File'),
      (context: ToolContext) => editView(context, { target: 'workbench', name: 'File', edits }),
    ],
    [
      'writeScript with the component type of File',
      refusal('sidecar', 'File'),
      (context: ToolContext) =>
        writeScript(context, { target: 'workbench', name: 'Copy', code, sidecar: { componentType: FILE_TYPE } }),
    ],
    [
      'writeView with the component type of Pipeline',
      pipelineRefusal('sidecar'),
      (context: ToolContext) =>
        writeView(context, { target: 'workbench', name: 'Copy', code, sidecar: { componentType: PIPELINE_TYPE } }),
    ],
  ])(
    '%s is refused, and no file changes',
    async (_case, expected, call) => {
      const r = await rig()
      expect(await call(r.context)).toEqual(expected)
      expect(r.hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'does not refuse a script of the product with the name Pipeline',
    async () => {
      const r = await rig()
      const result = await writeScript(r.context, { target: 'product', name: 'Pipeline', code })
      expect(result.ok ? '' : result.text).not.toContain('comes with Wishem')
    },
    TEST_TIMEOUT,
  )
})

describe('writeScript', () => {
  it(
    'writes the code of a script of the product as one input of the wish, with only the changed file',
    async () => {
      const r = await rig()
      const result = await writeScript(r.context, { target: 'product', name: 'Count', code: COUNT_TEN })
      expect(result).toMatchObject({
        ok: true,
        value: {
          ok: true,
          files: ['scripts/Count.ts'],
          props: { count: COUNT_FIELD },
          warnings: [],
        },
      })
      const seq = (result as unknown as { value: { seq: number } }).value.seq
      const inputs = r.hub.record()
      expect(inputs).toHaveLength(1)
      expect(inputs[0]).toMatchObject({
        type: 'product-code/set-files',
        seq,
        payload: { files: { 'scripts/Count.ts': COUNT_TEN } },
      })
      expect(inputs[0]?.source).toMatch(WISH_SOURCE)
      expect(Object.keys((inputs[0]?.payload as { files: object }).files)).toEqual(['scripts/Count.ts'])
      expect(r.productCode()['scripts/Count.ts']).toBe(COUNT_TEN)
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the fault that the part update holds from an earlier input',
    async () => {
      const r = await rig({ subsystems: [holdingUpdate()] })
      const set = await setField(r.context, {
        target: 'product',
        component: COUNT_COMPONENT,
        field: COUNT_FIELD,
        value: 3,
      })
      expect(set).toMatchObject({ ok: true, value: { seq: 1 } })
      const result = await writeScript(r.context, { target: 'product', name: 'Count', code: COUNT_TEN })
      expect(result).toMatchObject({ ok: true, value: { ok: true, seq: 2, fault: heldAt(1) } })
    },
    TEST_TIMEOUT,
  )

  it(
    'writes the componentType and the props of the state, and no wishCode, when the call has no sidecar and the script has no stored wish',
    async () => {
      const r = await rig()
      await writeScript(r.context, { target: 'product', name: 'Count', code: COUNT_TEN })
      expect(JSON.parse(r.productCode()['scripts/Count.script.json'] ?? '')).toEqual({
        componentType: COUNTER,
        props: { count: COUNT_FIELD },
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'writes the code and the sidecar of a new script in one input, with the keys in the order componentType, props, wish, wishCode',
    async () => {
      const r = await rig()
      const result = await writeScript(r.context, {
        target: 'product',
        name: 'Hold',
        code: HOLD,
        sidecar: { componentType: SPRITE },
        wish: 'Hold still.',
      })
      expect(result).toMatchObject({
        ok: true,
        value: { files: ['scripts/Hold.ts', 'scripts/Hold.script.json'], props: { image: IMAGE_FIELD } },
      })
      expect(r.hub.record()).toHaveLength(1)
      expect(r.productCode()['scripts/Hold.script.json']).toBe(
        `{\n  "componentType": "${SPRITE}",\n  "props": {\n    "image": "${IMAGE_FIELD}"\n  },\n  "wish": {\n    "text": "Hold still.",\n    "by": "agent"\n  },\n  "wishCode": "${wishCodeMark('Hold still.', HOLD)}"\n}\n`,
      )
    },
    TEST_TIMEOUT,
  )

  it(
    'gives ok and unchanged, and sends no input, for the code and the sidecar of the state',
    async () => {
      const code = await sampleText('Count.ts')
      const state = JSON.stringify({
        componentType: COUNTER,
        props: { count: COUNT_FIELD },
        wishCode: wishCodeMark(undefined, code),
      })
      const r = await rig({ productFiles: { 'scripts/Count.script.json': state } })
      const plain = await writeScript(r.context, { target: 'product', name: 'Count', code })
      const given = await writeScript(r.context, {
        target: 'product',
        name: 'Count',
        code,
        sidecar: { componentType: COUNTER, props: { count: COUNT_FIELD } },
      })
      for (const result of [plain, given]) {
        expect(result).toMatchObject({ ok: true, value: { ok: true, unchanged: true, props: { count: COUNT_FIELD } } })
      }
      expect(r.hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the text of the check problems, and the value, and sends no input, for a wrong type',
    async () => {
      const r = await rig()
      const result = await writeScript(r.context, { target: 'product', name: 'Color', code: COLOR_WRONG })
      expect(result.ok).toBe(false)
      const text = errorText(result)
      expect(text.split('\n')[0]).toBe('The check found problems, so the script Color was not written.')
      expect(text).toMatch(/^- Color\.ts:2:\d+ TS2322: /m)
      expect(result.ok ? undefined : result.value).toMatchObject({ ok: false, passes: false, more: 0, warnings: [] })
      expect(r.hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'ends at the limit of the check with its text, and sends no input',
    async () => {
      const checker = createCodeChecker({ timeoutMs: 5000 })
      checkers.push(checker)
      const r = await rig({ checker })
      const result = await writeScript(r.context, { target: 'product', name: 'Color', code: UNION })
      expect(errorText(result)).toMatch(/^The check did not end in 5 seconds, so it was stopped\./)
      expect(r.hub.record()).toEqual([])
    },
    LIMIT_TEST_TIMEOUT,
  )

  it('gives the message of a CodeCheckError of the check, and sends no input', async () => {
    const r = await rig({ checker: failing(new CodeCheckError('failed', 'The check failed: x')) })
    expect(errorText(await writeScript(r.context, { target: 'product', name: 'Color', code: HOLD }))).toBe(
      'The check failed: x',
    )
    expect(r.hub.record()).toEqual([])
  })

  it('gives the message of a FolderError of the check, and sends no input', async () => {
    const r = await rig({ checker: failing(new FolderError('The file a.ts is not a regular file.')) })
    expect(errorText(await writeScript(r.context, { target: 'product', name: 'Color', code: HOLD }))).toBe(
      'The file a.ts is not a regular file.',
    )
    expect(r.hub.record()).toEqual([])
  })

  it(
    'gives the error of a script with no sidecar, with no check',
    async () => {
      const { checker, calls } = recording()
      const r = await rig({ checker })
      const result = await writeScript(r.context, { target: 'product', name: 'Flicker', code: HOLD })
      expect(errorText(result)).toBe(
        'The script Flicker has no sidecar. Give the argument sidecar with the ID of its component type.',
      )
      expect(calls).toEqual([])
      expect(r.hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  describe('the check', () => {
    it(
      'gets the texts of the role of the part and the sidecar text of the state when the call has no sidecar',
      async () => {
        const { checker, calls } = recording()
        const r = await rig({ checker, productFiles: { 'scripts/Color.ts': '// edited in the state\n' } })
        const before = r.productCode()['scripts/Count.script.json']
        await writeScript(r.context, { target: 'product', name: 'Count', code: COUNT_TEN })
        expect(calls).toHaveLength(1)
        const [kind, name, code, sidecar, , files] = calls[0] ?? []
        expect([kind, name, code]).toEqual(['script', 'Count', COUNT_TEN])
        expect(sidecar).toBe(before)
        expect(files.folder).toBe(SCRIPTS)
        expect(files.texts).toMatchObject({
          'Color.ts': '// edited in the state\n',
          'Count.ts': expect.any(String) as string,
          'Count.script.json': expect.any(String) as string,
        })
        expect(Object.keys(files.texts ?? {}).every((file) => !file.includes('/'))).toBe(true)
        expect(Object.keys(files.texts ?? {}).some((file) => file.endsWith('.tsx'))).toBe(false)
      },
      TEST_TIMEOUT,
    )

    it(
      'gets the keys of the sidecar of the state, with no props of the state, for a call with a sidecar',
      async () => {
        const { checker, calls } = recording()
        const stateSidecar = JSON.stringify({
          wish: { id: 'w_1' },
          componentType: COUNTER,
          props: { old: COUNT_FIELD },
        })
        const r = await rig({ checker, productFiles: { 'scripts/Count.script.json': stateSidecar } })
        await writeScript(r.context, {
          target: 'product',
          name: 'Count',
          code: COUNT_TEN,
          sidecar: { componentType: COUNTER },
        })
        const given = JSON.parse(calls[0][3]) as Record<string, unknown>
        expect(given).toEqual({ wish: { id: 'w_1' }, componentType: COUNTER })
      },
      TEST_TIMEOUT,
    )

    it(
      'gets the props of the call, and the other keys of the state',
      async () => {
        const { checker, calls } = recording()
        const stateSidecar = JSON.stringify({ wish: { id: 'w_1' }, componentType: COUNTER })
        const r = await rig({ checker, productFiles: { 'scripts/Count.script.json': stateSidecar } })
        await writeScript(r.context, {
          target: 'product',
          name: 'Count',
          code: COUNT_TEN,
          sidecar: { componentType: COUNTER, props: { count: COUNT_FIELD } },
        })
        expect(JSON.parse((calls[0]?.[3] as string | undefined) ?? '')).toEqual({
          wish: { id: 'w_1' },
          componentType: COUNTER,
          props: { count: COUNT_FIELD },
        })
      },
      TEST_TIMEOUT,
    )
  })

  describe('the sidecar that is written', () => {
    it(
      'adds the prop map of the check, and keeps the other keys, when the sidecar of the state has no props',
      async () => {
        const stateSidecar = JSON.stringify({ wish: { id: 'w_1' }, componentType: COUNTER })
        const r = await rig({ productFiles: { 'scripts/Count.script.json': stateSidecar } })
        const result = await writeScript(r.context, {
          target: 'product',
          name: 'Count',
          code: COUNT_TEN,
          sidecar: { componentType: COUNTER },
        })
        expect(result).toMatchObject({ ok: true, value: { props: { count: COUNT_FIELD } } })
        expect(r.productCode()['scripts/Count.script.json']).toBe(
          `{\n  "componentType": "${COUNTER}",\n  "props": {\n    "count": "${COUNT_FIELD}"\n  },\n  "wish": {\n    "id": "w_1"\n  }\n}\n`,
        )
      },
      TEST_TIMEOUT,
    )

    it(
      'adds the prop map of the check when the call has no sidecar and the state has no props',
      async () => {
        const stateSidecar = JSON.stringify({ componentType: COUNTER })
        const r = await rig({ productFiles: { 'scripts/Count.script.json': stateSidecar } })
        await writeScript(r.context, { target: 'product', name: 'Count', code: COUNT_TEN })
        expect(JSON.parse(r.productCode()['scripts/Count.script.json'] ?? '')).toEqual({
          componentType: COUNTER,
          props: { count: COUNT_FIELD },
        })
      },
      TEST_TIMEOUT,
    )

    it.each([
      ['no sidecar', undefined],
      ['a sidecar with the component type', { componentType: COUNTER }],
    ])(
      'keeps the key secrets of the sidecar of the state, with its names in order, for a call with %s',
      async (_label, sidecar) => {
        const secrets = ['retro-diffusion', 'fake-image']
        const stateSidecar = JSON.stringify({ componentType: COUNTER, props: { count: COUNT_FIELD }, secrets })
        const r = await rig({ productFiles: { 'scripts/Count.script.json': stateSidecar } })
        const result = await writeScript(r.context, {
          target: 'product',
          name: 'Count',
          code: COUNT_TEN,
          ...(sidecar === undefined ? {} : { sidecar }),
          wish: 'Count by ten.',
        })
        expect(result.ok).toBe(true)
        const written = JSON.parse(r.productCode()['scripts/Count.script.json'] ?? '') as { secrets?: string[] }
        expect(written.secrets).toEqual(secrets)
      },
      TEST_TIMEOUT,
    )

    it(
      'keeps the text of the sidecar of the state when the written sidecar is equal in value',
      async () => {
        const mark = wishCodeMark(undefined, COUNT_TEN)
        const stateSidecar = `{ "wish": 1,\n "wishCode": "${mark}", "props": { "count": "${COUNT_FIELD}" }, "componentType": "${COUNTER}" }`
        const r = await rig({ productFiles: { 'scripts/Count.script.json': stateSidecar } })
        const result = await writeScript(r.context, {
          target: 'product',
          name: 'Count',
          code: COUNT_TEN,
          sidecar: { componentType: COUNTER, props: { count: COUNT_FIELD } },
        })
        expect(result).toMatchObject({ ok: true, value: { files: ['scripts/Count.ts'] } })
        expect(r.productCode()['scripts/Count.script.json']).toBe(stateSidecar)
        expect(Object.keys((r.hub.record()[0]?.payload as { files: object }).files)).toEqual(['scripts/Count.ts'])
      },
      TEST_TIMEOUT,
    )
  })

  describe('a refusal before the input', () => {
    it('refuses a name that is not correct, with the text of readScript', async () => {
      const r = await rig()
      expect(errorText(await writeScript(r.context, { target: 'product', name: '../x', code: HOLD }))).toBe(
        'The name "../x" is not correct. A name matches ^[A-Za-z][A-Za-z0-9]*$.',
      )
      expect(r.hub.record()).toEqual([])
    })

    it('refuses the target product when there is no product', async () => {
      const r = await rig({ noProduct: true })
      expect(errorText(await writeScript(r.context, { target: 'product', name: 'Count', code: HOLD }))).toBe(
        'The workbench has no product.',
      )
    })

    it('refuses a target with no scripts folder', async () => {
      const r = await rig({ folders: { product: { views: VIEWS } } })
      expect(errorText(await writeScript(r.context, { target: 'product', name: 'Count', code: HOLD }))).toBe(
        'The product has no scripts folder.',
      )
    })

    it('refuses a folder that is only read', async () => {
      const r = await rig({
        folders: { workbench: { views: WB_VIEWS, scripts: WB_SCRIPTS, readOnly: ['scripts'] } },
      })
      expect(errorText(await writeScript(r.context, { target: 'workbench', name: 'AppBar', code: HOLD }))).toMatch(
        /^The scripts folder of the workbench is only read.*so the script AppBar was not written\.$/,
      )
      expect(r.hub.record()).toEqual([])
    })

    it('refuses a name that differs only in case from a name of the state', async () => {
      const r = await rig()
      const result = await writeScript(r.context, {
        target: 'product',
        name: 'count',
        code: HOLD,
        sidecar: { componentType: COUNTER },
      })
      expect(errorText(result)).toBe(
        'The name count differs only in case from the script Count. Use the name Count, or a different name.',
      )
      expect(r.hub.record()).toEqual([])
    })

    it('names the file and tells the designer to rename it when its suffix differs in case', async () => {
      const r = await rig({ productFiles: { 'scripts/Count.script.json': null, 'scripts/Count.SCRIPT.json': '{}' } })
      const result = await writeScript(r.context, {
        target: 'product',
        name: 'Count',
        code: HOLD,
        sidecar: { componentType: COUNTER },
      })
      expect(errorText(result)).toBe(
        'The file scripts/Count.SCRIPT.json differs only in case from scripts/Count.script.json. Rename the file scripts/Count.SCRIPT.json to Count.script.json, or use a different name.',
      )
      expect(r.hub.record()).toEqual([])
    })

    it(
      'refuses a file on the disk that is a link, and changes no file',
      async () => {
        const folder = await tempDir()
        const outside = await tempDir()
        await writeFile(join(outside, 'target.ts'), 'export {}\n')
        await symlink(join(outside, 'target.ts'), join(folder, 'Leak.ts'))
        const r = await rig({ folders: { product: { scripts: folder, views: VIEWS } } })
        const result = await writeScript(r.context, {
          target: 'product',
          name: 'Leak',
          code: HOLD.replaceAll('Hold', 'Leak'),
          sidecar: { componentType: SPRITE },
        })
        expect(errorText(result)).toBe(
          'The file scripts/Leak.ts of the product is not in the state (for example a link, or a file that is not text or is too large), so the script Leak was not written. Remove or rename the file, and write the script again.',
        )
        expect(r.hub.record()).toEqual([])
        expect(await readFile(join(outside, 'target.ts'), 'utf8')).toBe('export {}\n')
        expect(await readdir(folder)).toEqual(['Leak.ts'])
      },
      TEST_TIMEOUT,
    )

    describe.each([
      ['a broken link', (path: string) => symlink(join(path, '..', 'missing-target'), path)],
      ['a folder', (path: string) => mkdir(path)],
      [
        'a FIFO',
        (path: string) => {
          execFileSync('mkfifo', [path])
          return Promise.resolve()
        },
      ],
    ])('an entry of the disk that is %s', (_kind, make) => {
      it(
        'is refused with the text of a foreign path, and sends no input',
        async () => {
          const folder = await tempDir()
          await make(join(folder, 'Hold.ts'))
          const r = await rig({ folders: { product: { scripts: folder, views: VIEWS } } })
          const result = await writeScript(r.context, {
            target: 'product',
            name: 'Hold',
            code: HOLD,
            sidecar: { componentType: SPRITE },
          })
          expect(errorText(result)).toBe(
            'The file scripts/Hold.ts of the product is not in the state (for example a link, or a file that is not text or is too large), so the script Hold was not written. Remove or rename the file, and write the script again.',
          )
          expect(r.hub.record()).toEqual([])
          expect(await readdir(folder)).toEqual(['Hold.ts'])
        },
        TEST_TIMEOUT,
      )
    })

    it(
      'refuses a regular file on the disk that is not in the state',
      async () => {
        const folder = await tempDir()
        await writeFile(join(folder, 'Stray.script.json'), '{}\n')
        const r = await rig({ folders: { product: { scripts: folder, views: VIEWS } } })
        const result = await writeScript(r.context, {
          target: 'product',
          name: 'Stray',
          code: HOLD.replaceAll('Hold', 'Stray'),
          sidecar: { componentType: SPRITE },
        })
        expect(errorText(result)).toMatch(/^The file scripts\/Stray\.script\.json of the product is not in the state/)
        expect(r.hub.record()).toEqual([])
      },
      TEST_TIMEOUT,
    )

    it(
      'refuses a helper file, which has no sidecar',
      async () => {
        const r = await rig({ productFiles: { 'scripts/Util.ts': 'export const x = 1\n' } })
        const result = await writeScript(r.context, {
          target: 'product',
          name: 'Util',
          code: HOLD.replaceAll('Hold', 'Util'),
          sidecar: { componentType: SPRITE },
        })
        expect(errorText(result)).toBe(
          'The file Util.ts is a helper file (it has no sidecar), so the script Util was not written.',
        )
        expect(r.hub.record()).toEqual([])
      },
      TEST_TIMEOUT,
    )
  })

  describe('the result of the hub', () => {
    it(
      'gives the text of the store, with the problem of the limit of the files, and does not change the part',
      async () => {
        const filler: Record<string, string> = {}
        const base = Object.keys(await load(SCRIPTS, 'scripts')).length + Object.keys(await load(VIEWS, 'views')).length
        for (let index = 0; index < 999 - base; index += 1) {
          filler[`scripts/F${String(index)}.js`] = ''
        }
        const r = await rig({ productFiles: filler })
        const before = r.productCode()
        const result = await writeScript(r.context, {
          target: 'product',
          name: 'Hold',
          code: HOLD,
          sidecar: { componentType: SPRITE },
          wish: 'Hold still.',
        })
        expect(errorText(result)).toMatch(/^The store refused the change\.\n- .*1000/)
        expect(r.productCode()).toBe(before)
      },
      TEST_TIMEOUT,
    )

    it(
      'gives The wish session is closed. for a close before the input, and sends no input',
      async () => {
        let open = true
        let reached: () => void = () => undefined
        const holding = new Promise<void>((resolve) => {
          reached = resolve
        })
        let release: () => void = () => undefined
        const released = new Promise<void>((resolve) => {
          release = resolve
        })
        const r = await rig({
          isOpen: () => open,
          holdBeforeSubmit: async () => {
            reached()
            await released
          },
        })
        const call = writeScript(r.context, { target: 'product', name: 'Count', code: COUNT_TEN })
        await within(holding, HOLD_LIMIT_MS)
        open = false
        release()
        expect(errorText(await call)).toBe(SESSION_CLOSED)
        expect(NO_SET_FILES(r)).toEqual([])
      },
      TEST_TIMEOUT,
    )
  })

  describe('a hand edit during the check', () => {
    const held = async (path: string, edit: string, setup: Setup = {}) => {
      let reached: () => void = () => undefined
      const holding = new Promise<void>((resolve) => {
        reached = resolve
      })
      let release: () => void = () => undefined
      const released = new Promise<void>((resolve) => {
        release = resolve
      })
      const r = await rig({
        ...setup,
        holdBeforeSubmit: async () => {
          reached()
          await released
        },
      })
      const call = writeScript(r.context, { target: 'product', name: 'Count', code: COUNT_TEN })
      await within(holding, HOLD_LIMIT_MS)
      const person = r.hub.attach({ id: 'person', kind: 'input' })
      const accepted = await person.submit(codeInputs('product-code').setFiles({ [path]: edit }))
      expect(accepted.ok).toBe(true)
      release()
      return { r, result: await call }
    }

    it(
      'refuses the write, sends no input of the wish, and keeps the hand edit of the code file',
      async () => {
        const { r, result } = await held('scripts/Count.ts', '// by hand\n')
        expect(errorText(result)).toBe(
          'The script Count changed while the check ran, so it was not written. Read it again, and keep each hand edit.',
        )
        expect(wishInputs(r)).toEqual([])
        expect(r.productCode()['scripts/Count.ts']).toBe('// by hand\n')
      },
      TEST_TIMEOUT,
    )

    it(
      'refuses the write for a hand edit of the sidecar',
      async () => {
        const edit = JSON.stringify({ componentType: COUNTER, props: { count: COUNT_FIELD }, note: 1 })
        const { r, result } = await held('scripts/Count.script.json', edit)
        expect(errorText(result)).toMatch(/^The script Count changed while the check ran/)
        expect(wishInputs(r)).toEqual([])
        expect(r.productCode()['scripts/Count.script.json']).toBe(edit)
      },
      TEST_TIMEOUT,
    )
  })
})

const FLAME = 'ct_0b1c2d3e-1111-4222-8333-444455556677'
const FLAME_FIELD = 'fld_0b1c2d3e-aaaa-4bbb-8ccc-444455556677'
const FLAME_CODE =
  "import type { Handlers } from './Flame.script.gen.js'\n\nexport default {\n  'time/advance': () => undefined,\n} satisfies Handlers\n"
const FLAME_TEXT = 'Flicker between orange and red.'

const sampleText = (name: string): Promise<string> => readFile(join(SCRIPTS, name), 'utf8')

const sidecarOf = (r: Rig, name: string): Record<string, unknown> =>
  JSON.parse(r.productCode()[`scripts/${name}.script.json`] ?? 'null') as Record<string, unknown>

const addFlame = async (r: Rig): Promise<void> => {
  const added = await r.context.port.submit({
    type: 'product/add-component-type',
    payload: {
      componentType: { id: FLAME, label: 'Flame', fields: [{ id: FLAME_FIELD, label: 'heat', type: 'number' }] },
    },
  })
  expect(added.ok).toBe(true)
}

const flame = (r: Rig, wish?: string) =>
  writeScript(r.context, {
    target: 'product',
    name: 'Flame',
    code: FLAME_CODE,
    sidecar: { componentType: FLAME },
    ...(wish === undefined ? {} : { wish }),
  })

describe('writeScript: the code mark', () => {
  it(
    'writes wishCode with the sidecar of a script write that sets a stored wish, in the key order',
    async () => {
      const state = JSON.stringify({ componentType: COUNTER, props: { count: COUNT_FIELD }, note: 1 })
      const r = await rig({ productFiles: { 'scripts/Count.script.json': state } })
      const result = await writeScript(r.context, {
        target: 'product',
        name: 'Count',
        code: COUNT_TEN,
        wish: 'Count.',
      })
      expect(result).toMatchObject({ ok: true, value: { files: ['scripts/Count.ts', 'scripts/Count.script.json'] } })
      const text = r.productCode()['scripts/Count.script.json'] ?? ''
      expect(Object.keys(JSON.parse(text) as object)).toEqual(['componentType', 'props', 'note', 'wish', 'wishCode'])
      expect(sidecarOf(r, 'Count').wishCode).toBe(wishCodeMark('Count.', COUNT_TEN))
    },
    TEST_TIMEOUT,
  )

  it(
    'gives unchanged only for the same code with the same mark',
    async () => {
      const r = await rig()
      await writeScript(r.context, { target: 'product', name: 'Count', code: COUNT_TEN })
      const again = await writeScript(r.context, { target: 'product', name: 'Count', code: COUNT_TEN })
      const given = await writeScript(r.context, {
        target: 'product',
        name: 'Count',
        code: COUNT_TEN,
        sidecar: { componentType: COUNTER, props: { count: COUNT_FIELD } },
      })
      for (const result of [again, given]) {
        expect(result).toMatchObject({ ok: true, value: { unchanged: true } })
      }
      expect(r.hub.record()).toHaveLength(1)
    },
    TEST_TIMEOUT,
  )

  it(
    'writes only the sidecar for the code of the state when the state has a stored wish and no wishCode',
    async () => {
      const code = await sampleText('Count.ts')
      const state = JSON.stringify({
        componentType: COUNTER,
        props: { count: COUNT_FIELD },
        wish: { text: 'Count.', by: 'agent' },
      })
      const r = await rig({ productFiles: { 'scripts/Count.script.json': state } })
      const result = await writeScript(r.context, { target: 'product', name: 'Count', code })
      expect(result).toMatchObject({ ok: true, value: { files: ['scripts/Count.script.json'] } })
      expect(sidecarOf(r, 'Count')).toEqual({
        componentType: COUNTER,
        props: { count: COUNT_FIELD },
        wish: { text: 'Count.', by: 'agent' },
        wishCode: wishCodeMark('Count.', code),
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'writes only the sidecar for the same code after a new stored wish',
    async () => {
      const code = await sampleText('Color.ts')
      const old = JSON.parse(await sampleText('Color.script.json')) as Record<string, unknown>
      const state = JSON.stringify({ ...old, wish: { text: 'A new stored wish.', by: 'designer' } })
      const r = await rig({ productFiles: { 'scripts/Color.script.json': state } })
      const result = await writeScript(r.context, { target: 'product', name: 'Color', code })
      expect(result).toMatchObject({ ok: true, value: { files: ['scripts/Color.script.json'] } })
      const sidecar = sidecarOf(r, 'Color')
      expect(sidecar.wish).toEqual({ text: 'A new stored wish.', by: 'designer' })
      expect(sidecar.wishCode).toBe(wishCodeMark('A new stored wish.', code))
    },
    TEST_TIMEOUT,
  )

  it(
    'gives unchanged and keeps the text for a sidecar argument that equals the state with its mark',
    async () => {
      const code = await sampleText('Count.ts')
      const state = `{ "wishCode": "${wishCodeMark(undefined, code)}",\n "props": { "count": "${COUNT_FIELD}" }, "componentType": "${COUNTER}" }`
      const r = await rig({ productFiles: { 'scripts/Count.script.json': state } })
      const result = await writeScript(r.context, {
        target: 'product',
        name: 'Count',
        code,
        sidecar: { componentType: COUNTER, props: { count: COUNT_FIELD } },
      })
      expect(result).toMatchObject({ ok: true, value: { unchanged: true } })
      expect(r.hub.record()).toEqual([])
      expect(r.productCode()['scripts/Count.script.json']).toBe(state)
    },
    TEST_TIMEOUT,
  )

  it(
    'writes only the code, and keeps the earlier wishCode, for new code with a sidecar argument that equals the state',
    async () => {
      const code = await sampleText('Count.ts')
      const state = JSON.stringify({
        componentType: COUNTER,
        props: { count: COUNT_FIELD },
        wishCode: wishCodeMark(undefined, code),
      })
      const r = await rig({ productFiles: { 'scripts/Count.script.json': state } })
      const result = await writeScript(r.context, {
        target: 'product',
        name: 'Count',
        code: COUNT_TEN,
        sidecar: { componentType: COUNTER, props: { count: COUNT_FIELD } },
      })
      expect(result).toMatchObject({ ok: true, value: { files: ['scripts/Count.ts'] } })
      expect(sidecarOf(r, 'Count')).toEqual({
        componentType: COUNTER,
        props: { count: COUNT_FIELD },
        wishCode: wishCodeMark(undefined, code),
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'puts wish and wishCode after the other keys',
    async () => {
      const code = await sampleText('Color.ts')
      const old = JSON.parse(await sampleText('Color.script.json')) as Record<string, unknown>
      const state = JSON.stringify({
        wishCode: 'x',
        wish: old.wish,
        extra: 1,
        props: old.props,
        componentType: old.componentType,
      })
      const r = await rig({ productFiles: { 'scripts/Color.script.json': state } })
      await writeScript(r.context, { target: 'product', name: 'Color', code })
      expect(Object.keys(sidecarOf(r, 'Color'))).toEqual(['componentType', 'props', 'extra', 'wish', 'wishCode'])
    },
    TEST_TIMEOUT,
  )
})

describe('writeScript: the stored wish', () => {
  it(
    'writes the argument wish for a type that this wish added, with by agent and the mark',
    async () => {
      const r = await rig({ place: { kind: 'wish-box' } })
      await addFlame(r)
      const result = await flame(r, FLAME_TEXT)
      expect(result).toMatchObject({ ok: true, value: { files: ['scripts/Flame.ts', 'scripts/Flame.script.json'] } })
      expect(sidecarOf(r, 'Flame')).toEqual({
        componentType: FLAME,
        props: { heat: FLAME_FIELD },
        wish: { text: FLAME_TEXT, by: 'agent' },
        wishCode: wishCodeMark(FLAME_TEXT, FLAME_CODE),
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'writes the argument wish when the part agent has no entry of the wish',
    async () => {
      const r = await rig()
      await addFlame(r)
      expect(await flame(r, FLAME_TEXT)).toMatchObject({ ok: true })
      expect(sidecarOf(r, 'Flame').wish).toEqual({ text: FLAME_TEXT, by: 'agent' })
    },
    TEST_TIMEOUT,
  )

  it(
    'replaces the stored wish of the agent of a type that the wish did not add',
    async () => {
      const state = JSON.stringify({
        componentType: COUNTER,
        props: { count: COUNT_FIELD },
        wish: { text: 'Old.', by: 'agent' },
      })
      const r = await rig({ place: { kind: 'wish-box' }, productFiles: { 'scripts/Count.script.json': state } })
      const result = await writeScript(r.context, { target: 'product', name: 'Count', code: COUNT_TEN, wish: 'New.' })
      expect(result).toMatchObject({ ok: true })
      expect(sidecarOf(r, 'Count').wish).toEqual({ text: 'New.', by: 'agent' })
      expect(sidecarOf(r, 'Count').wishCode).toBe(wishCodeMark('New.', COUNT_TEN))
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses new code with no argument wish for a type with a stored wish of the agent, and sends no input',
    async () => {
      const state = JSON.stringify({
        componentType: COUNTER,
        props: { count: COUNT_FIELD },
        wish: { text: 'Old.', by: 'agent' },
      })
      const r = await rig({ place: { kind: 'wish-box' }, productFiles: { 'scripts/Count.script.json': state } })
      const result = await writeScript(r.context, { target: 'product', name: 'Count', code: COUNT_TEN })
      expect(errorText(result)).toMatch(/^The code of the script Count changes, so the stored wish/)
      expect(NO_SET_FILES(r)).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a first script with no argument wish for a type that an earlier wish added, and writes it with the argument',
    async () => {
      const r = await rig({ place: { kind: 'wish-box' } })
      await addFlame(r)
      const later = { ...r.context, wish: 'wish-aaaaaaaa-1111-4222-8333-444455556677' }
      const refused = await flame({ ...r, context: later })
      expect(errorText(refused)).toMatch(/^The code of the script Flame changes, so the stored wish/)
      expect(NO_SET_FILES(r)).toEqual([])
      const retry = await flame({ ...r, context: later }, FLAME_TEXT)
      expect(retry).toMatchObject({ ok: true })
      expect(sidecarOf(r, 'Flame').wish).toEqual({ text: FLAME_TEXT, by: 'agent' })
    },
    TEST_TIMEOUT,
  )

  it(
    'keeps the earlier wishCode and adds no stored wish for new code of a script with no stored wish',
    async () => {
      const state = JSON.stringify({ componentType: COUNTER, props: { count: COUNT_FIELD } })
      const r = await rig({ place: { kind: 'wish-box' }, productFiles: { 'scripts/Count.script.json': state } })
      expect(await writeScript(r.context, { target: 'product', name: 'Count', code: COUNT_TEN })).toMatchObject({
        ok: true,
      })
      expect(sidecarOf(r, 'Count')).toEqual({ componentType: COUNTER, props: { count: COUNT_FIELD } })
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses new code with no argument wish for a type that the wish added, and sends no input',
    async () => {
      const r = await rig({ place: { kind: 'wish-box' } })
      await addFlame(r)
      const result = await writeScript(r.context, {
        target: 'product',
        name: 'Flame',
        code: FLAME_CODE,
        sidecar: { componentType: FLAME },
      })
      expect(errorText(result)).toMatch(/^The code of the script Flame changes, so the stored wish/)
      expect(NO_SET_FILES(r)).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'keeps the stored wish and the earlier wishCode of a stored wish of the designer for new code',
    async () => {
      const state = JSON.stringify({
        componentType: COUNTER,
        props: { count: COUNT_FIELD },
        wish: { text: 'Mine.', by: 'designer' },
        wishCode: wishCodeMark('Mine.', 'old code\n'),
      })
      const r = await rig({ place: { kind: 'wish-box' }, productFiles: { 'scripts/Count.script.json': state } })
      expect(await writeScript(r.context, { target: 'product', name: 'Count', code: COUNT_TEN })).toMatchObject({
        ok: true,
      })
      expect(sidecarOf(r, 'Count')).toMatchObject({
        wish: { text: 'Mine.', by: 'designer' },
        wishCode: wishCodeMark('Mine.', 'old code\n'),
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses the argument wish in a wish of a component type, and sends no input',
    async () => {
      const r = await rig({ place: { kind: 'component-type', target: 'product', componentType: SPRITE } })
      const result = await writeScript(r.context, {
        target: 'product',
        name: 'Hold',
        code: HOLD,
        sidecar: { componentType: SPRITE },
        wish: 'x',
      })
      expect(errorText(result)).toBe(
        'A wish from the panel of a component type keeps the stored wish of the designer, so the script Hold was not written. Leave out the argument wish.',
      )
      expect(NO_SET_FILES(r)).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses the argument wish over a stored wish of the designer, and keeps that wish',
    async () => {
      const r = await rig({ place: { kind: 'wish-box' } })
      await addFlame(r)
      const state = JSON.stringify({ componentType: FLAME, wish: { text: 'Mine.', by: 'designer' } })
      const set = await r.hub
        .attach({ id: 'person', kind: 'input' })
        .submit(codeInputs('product-code').setFiles({ 'scripts/Flame.script.json': state }))
      expect(set.ok).toBe(true)
      const result = await flame(r, FLAME_TEXT)
      expect(errorText(result)).toBe(
        'The stored wish of the script Flame was written by the designer, so the script Flame was not written. Leave out the argument wish.',
      )
      expect(r.productCode()['scripts/Flame.script.json']).toBe(state)
    },
    TEST_TIMEOUT,
  )

  it(
    'stores the text of a wish of a component type, with by designer, for that type',
    async () => {
      const r = await rig({
        place: { kind: 'component-type', target: 'product', componentType: SPRITE },
        wishText: 'Hold still.',
      })
      const result = await writeScript(r.context, {
        target: 'product',
        name: 'Hold',
        code: HOLD,
        sidecar: { componentType: SPRITE },
      })
      expect(result).toMatchObject({ ok: true, value: { files: ['scripts/Hold.ts', 'scripts/Hold.script.json'] } })
      expect(sidecarOf(r, 'Hold')).toEqual({
        componentType: SPRITE,
        props: { image: IMAGE_FIELD },
        wish: { text: 'Hold still.', by: 'designer' },
        wishCode: wishCodeMark('Hold still.', HOLD),
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'keeps the stored wish of a script of another type in a wish of a component type',
    async () => {
      const state = JSON.stringify({
        componentType: COUNTER,
        props: { count: COUNT_FIELD },
        wish: { text: 'Old.', by: 'agent' },
      })
      const r = await rig({
        place: { kind: 'component-type', target: 'product', componentType: SPRITE },
        wishText: 'Hold still.',
        productFiles: { 'scripts/Count.script.json': state },
      })
      await writeScript(r.context, { target: 'product', name: 'Count', code: COUNT_TEN })
      expect(sidecarOf(r, 'Count').wish).toEqual({ text: 'Old.', by: 'agent' })
      expect(sidecarOf(r, 'Count').wishCode).toBeUndefined()
    },
    TEST_TIMEOUT,
  )
})

describe('writeView with the toolkit', () => {
  const UI = '@thrashplay/wishem-ui'
  const BADGE =
    `import { Badge } from '${UI}'\n\n` +
    "const Bar = ({ title }: { title: string | undefined }) => <Badge variant='info'>{title}</Badge>\n\nexport default Bar\n"

  it(
    'writes a workbench view that imports Badge with the map, and refuses it with no map',
    async () => {
      const views = await tempDir()
      const folders = {
        workbench: { views, scripts: WB_SCRIPTS, viewPackages: { [UI]: wishemPath('ui') } },
        product: { views: VIEWS, scripts: SCRIPTS },
      }
      const input = { target: 'workbench', name: 'AppBar', code: BADGE, sidecar: { componentType: CT } } as const
      const mapped = await writeView((await rig({ folders })).context, input)
      expect(mapped).toMatchObject({ ok: true })
      const plain = { ...folders, workbench: { views, scripts: WB_SCRIPTS } }
      const refused = await writeView((await rig({ folders: plain })).context, { ...input, name: 'AppBar' })
      expect(refused).toMatchObject({ ok: false })
      expect(JSON.stringify(refused)).toContain(`The module \\"${UI}\\" cannot be imported`)
    },
    TEST_TIMEOUT,
  )
})

describe('writeView', () => {
  it(
    'writes the code and the sidecar of a new view of the product in one input, with the kind first',
    async () => {
      const views = await tempDir()
      const r = await rig({ folders: { product: { views, scripts: SCRIPTS } } })
      const result = await writeView(r.context, {
        target: 'product',
        name: 'Pulse',
        code: PULSE_IMAGE,
        sidecar: { componentType: IMAGE },
      })
      expect(result).toMatchObject({
        ok: true,
        value: { files: ['views/Pulse.tsx', 'views/Pulse.view.json'], props: { bytes: BYTES_FIELD } },
      })
      expect(r.hub.record()).toHaveLength(1)
      expect(r.hub.record()[0]).toMatchObject({ type: 'product-code/set-files' })
      expect(r.hub.record()[0]?.source).toMatch(WISH_SOURCE)
      expect(r.productCode()['views/Pulse.view.json']).toBe(
        `{\n  "kind": "react",\n  "componentType": "${IMAGE}",\n  "props": {\n    "bytes": "${BYTES_FIELD}"\n  }\n}\n`,
      )
    },
    TEST_TIMEOUT,
  )

  it(
    'gives ok and unchanged, and keeps the text of Count.view.json, for the view of the state',
    async () => {
      const r = await rig()
      const code = r.productCode()['views/Count.tsx'] ?? ''
      const before = r.productCode()['views/Count.view.json']
      const result = await writeView(r.context, {
        target: 'product',
        name: 'Count',
        code,
        sidecar: { componentType: COUNTER, props: { count: COUNT_FIELD } },
      })
      expect(result).toMatchObject({ ok: true, value: { ok: true, unchanged: true } })
      expect(r.hub.record()).toEqual([])
      expect(r.productCode()['views/Count.view.json']).toBe(before)
    },
    TEST_TIMEOUT,
  )

  it(
    'keeps the sidecar text of a view with a sidecar that is equal in value, with a new code',
    async () => {
      const r = await rig()
      const before = r.productCode()['views/Count.view.json']
      const code = PULSE.replaceAll('Pulse', 'Count').replace('Count {count}', 'Total {count}')
      const result = await writeView(r.context, {
        target: 'product',
        name: 'Count',
        code,
        sidecar: { componentType: COUNTER, props: { count: COUNT_FIELD } },
      })
      expect(result).toMatchObject({ ok: true, value: { files: ['views/Count.tsx'] } })
      expect(r.productCode()['views/Count.view.json']).toBe(before)
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the check problems for a view that does not pass, and changes no file',
    async () => {
      const r = await rig()
      const before = r.productCode()
      const result = await writeView(r.context, { target: 'product', name: 'Count', code: COUNT_VIEW_WRONG })
      expect(errorText(result).split('\n')[0]).toBe('The check found problems, so the view Count was not written.')
      expect(r.hub.record()).toEqual([])
      expect(r.productCode()).toBe(before)
    },
    TEST_TIMEOUT,
  )

  it(
    'checks with the folder of the views, and the texts of the views of the part',
    async () => {
      const { checker, calls } = recording()
      const r = await rig({ checker })
      await writeView(r.context, { target: 'product', name: 'Pulse', code: PULSE, sidecar: { componentType: COUNTER } })
      const [kind, , , sidecar, , files] = calls[0] ?? []
      expect(kind).toBe('view')
      expect(JSON.parse(sidecar)).toEqual({ kind: 'react', componentType: COUNTER })
      expect(files.folder).toBe(VIEWS)
      expect(Object.keys(files.texts ?? {})).toContain('Count.tsx')
      expect(Object.keys(files.texts ?? {})).not.toContain('Color.ts')
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses the views folder of the workbench when it is only read, with the text of the installed workbench',
    async () => {
      const r = await rig({ folders: { workbench: { views: WB_VIEWS, scripts: WB_SCRIPTS, readOnly: ['views'] } } })
      const before = await readFile(join(WB_VIEWS, 'AppBar.tsx'), 'utf8')
      const result = await writeView(r.context, { target: 'workbench', name: 'AppBar', code: PULSE })
      expect(errorText(result)).toBe(
        'The views folder of the workbench is only read (the views of the installed workbench), so the view AppBar was not written.',
      )
      expect(r.hub.record()).toEqual([])
      expect(await readFile(join(WB_VIEWS, 'AppBar.tsx'), 'utf8')).toBe(before)
    },
    TEST_TIMEOUT,
  )

  it('refuses a helper file of a view, which has no sidecar', async () => {
    const r = await rig({ productFiles: { 'views/Util.tsx': 'export const x = 1\n' } })
    const result = await writeView(r.context, {
      target: 'product',
      name: 'Util',
      code: PULSE.replaceAll('Pulse', 'Util'),
      sidecar: { componentType: COUNTER },
    })
    expect(errorText(result)).toBe(
      'The file Util.tsx is a helper file (it has no sidecar), so the view Util was not written.',
    )
    expect(r.hub.record()).toEqual([])
  })

  it('refuses a name that differs only in case from a view of the state', async () => {
    const r = await rig()
    const result = await writeView(r.context, {
      target: 'product',
      name: 'count',
      code: PULSE,
      sidecar: { componentType: COUNTER },
    })
    expect(errorText(result)).toBe(
      'The name count differs only in case from the view Count. Use the name Count, or a different name.',
    )
  })

  it(
    'refuses the write for a hand edit of the code file during the check, and sends no input of the wish',
    async () => {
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
      const call = writeView(r.context, {
        target: 'product',
        name: 'Count',
        code: PULSE.replaceAll('Pulse', 'Count').replace('Count {count}', 'Total {count}'),
      })
      await within(holding, HOLD_LIMIT_MS)
      const person = r.hub.attach({ id: 'person', kind: 'input' })
      await person.submit(codeInputs('product-code').setFiles({ 'views/Count.tsx': '// by hand\n' }))
      release()
      expect(errorText(await call)).toBe(
        'The view Count changed while the check ran, so it was not written. Read it again, and keep each hand edit.',
      )
      expect(wishInputs(r)).toEqual([])
    },
    TEST_TIMEOUT,
  )
})

describe('writeScript with sidecar.secrets', () => {
  const task = (step: number) =>
    `import { task } from '@thrashplay/wishem-scripts'\nimport type { Handlers } from './Fetcher.script.gen.js'\n\nexport default {\n  'time/advance': task(async () => {\n    void ${String(step)}\n    return undefined\n  }),\n} satisfies Handlers\n`
  const FETCHER = task(1)
  const FETCHER_TWO = task(2)
  const stateWith = (secrets: string[]) => JSON.stringify({ componentType: SPRITE, secrets })
  const call = (secrets?: string[]) => ({
    target: 'product' as const,
    name: 'Fetcher',
    code: FETCHER,
    wish: 'Fetch an image.',
    sidecar: { componentType: SPRITE, ...(secrets === undefined ? {} : { secrets }) },
  })
  const writtenSidecar = (r: Rig): Record<string, unknown> =>
    JSON.parse(r.productCode()['scripts/Fetcher.script.json'] ?? '') as Record<string, unknown>
  const stateFiles = (secrets: string[]) => ({
    'scripts/Fetcher.script.json': stateWith(secrets),
    'scripts/Fetcher.ts': FETCHER,
  })

  it(
    'writes secrets after props for a new script',
    async () => {
      const r = await rig()
      const result = await writeScript(r.context, call(['fake-image', 'fake-key-5f2c']))
      expect(result.ok).toBe(true)
      const written = writtenSidecar(r)
      expect(Object.keys(written)).toEqual(['componentType', 'props', 'secrets', 'wish', 'wishCode'])
      expect(written.secrets).toEqual(['fake-image', 'fake-key-5f2c'])
    },
    TEST_TIMEOUT,
  )

  it(
    'removes the key secrets for []',
    async () => {
      const r = await rig({ productFiles: stateFiles(['fake-image', 'retro-diffusion']) })
      const result = await writeScript(r.context, { ...call([]), code: FETCHER_TWO })
      expect(result.ok).toBe(true)
      expect(writtenSidecar(r)).not.toHaveProperty('secrets')
    },
    TEST_TIMEOUT,
  )

  it(
    'keeps the secrets of the state with no secrets in the argument',
    async () => {
      const r = await rig({ productFiles: stateFiles(['fake-image', 'retro-diffusion']) })
      const result = await writeScript(r.context, { ...call(), code: FETCHER_TWO })
      expect(result.ok).toBe(true)
      expect(writtenSidecar(r).secrets).toEqual(['fake-image', 'retro-diffusion'])
    },
    TEST_TIMEOUT,
  )

  it(
    'keeps a third secret that a hand edit added before props, with no secrets in the argument',
    async () => {
      const handEdit = JSON.stringify({
        secrets: ['fake-image', 'retro-diffusion', 'hand-added'],
        componentType: SPRITE,
        props: { image: IMAGE_FIELD },
      })
      const r = await rig({
        productFiles: { 'scripts/Fetcher.script.json': handEdit, 'scripts/Fetcher.ts': FETCHER },
      })
      const result = await writeScript(r.context, { ...call(), code: FETCHER_TWO })
      expect(result.ok).toBe(true)
      expect(writtenSidecar(r).secrets).toEqual(['fake-image', 'retro-diffusion', 'hand-added'])
    },
    TEST_TIMEOUT,
  )

  describe('against a state text that the tool did not write', () => {
    const handState = JSON.stringify({
      componentType: SPRITE,
      props: { image: IMAGE_FIELD },
      secrets: ['fake-image'],
      wish: { text: 'Fetch an image.', by: 'agent' },
      wishCode: wishCodeMark('Fetch an image.', FETCHER),
    })
    const files = { 'scripts/Fetcher.script.json': handState, 'scripts/Fetcher.ts': FETCHER }
    const sidecarOf = (secrets: string[]) => ({
      componentType: SPRITE,
      props: { image: IMAGE_FIELD },
      secrets,
    })

    it(
      'gives unchanged for the same secrets as the state',
      async () => {
        const r = await rig({ productFiles: files })
        const result = await writeScript(r.context, { ...call(), sidecar: sidecarOf(['fake-image']) })
        expect(result).toMatchObject({ ok: true, value: { unchanged: true } })
        expect(r.hub.record()).toEqual([])
        expect(r.productCode()['scripts/Fetcher.script.json']).toBe(handState)
      },
      TEST_TIMEOUT,
    )

    it(
      'writes only the sidecar when only the secrets change',
      async () => {
        const r = await rig({ productFiles: files })
        const result = await writeScript(r.context, { ...call(), sidecar: sidecarOf(['fake-image', 'other-key']) })
        expect(result).toMatchObject({ ok: true, value: { files: ['scripts/Fetcher.script.json'] } })
        expect(r.hub.record()).toHaveLength(1)
        expect(writtenSidecar(r).secrets).toEqual(['fake-image', 'other-key'])
      },
      TEST_TIMEOUT,
    )
  })

  it.each([
    [
      'a name two times',
      ['fake-image', 'fake-image'],
      'Fetcher.script.json: the secret "fake-image" is in the list two times',
    ],
    ['a bad name', ['Fake_Image'], 'Fetcher.script.json: the secret name "Fake_Image" is not correct.'],
    [
      '17 names',
      Array.from({ length: 17 }, (_, index) => `fake-key-${String(index)}`),
      'Fetcher.script.json: the entry "secrets" is not a list of 1 to 16 secret names',
    ],
  ])(
    'refuses %s and sends no input',
    async (_label, secrets, text) => {
      const r = await rig()
      const result = await writeScript(r.context, call(secrets))
      expect(errorText(result)).toContain(text)
      expect(r.hub.record()).toEqual([])
      expect(r.productCode()).not.toHaveProperty('scripts/Fetcher.script.json')
    },
    TEST_TIMEOUT,
  )
})

describe('the check process of the file', () => {
  it(
    'is one process for the checks of two tests',
    async () => {
      const first = await rig()
      const second = await rig()
      expect(second.context.checker).toBe(first.context.checker)
      for (const r of [first, second]) {
        const result = await writeScript(r.context, { target: 'product', name: 'Count', code: COUNT_TEN })
        expect(result).toMatchObject({ ok: true })
      }
      expect(new Set(shared.started).size).toBe(1)
    },
    TEST_TIMEOUT,
  )
})

const FLIP = `import { stage } from '@thrashplay/wishem-scripts'
import type { Settings } from './Flip.script.gen.js'

export default stage<Settings>(async ({ input }, { bytes, png }) => {
  const pictures = []
  for (const picture of input) {
    const data = await bytes.get(picture.image)
    if (data === undefined) {
      throw new Error(\`The bytes of the picture \${picture.label ?? picture.image} are not in the store.\`)
    }
    const image = png.decode(data)
    const flipped = new Uint8Array(image.data.length)
    for (let y = 0; y < image.height; y += 1) {
      for (let x = 0; x < image.width; x += 1) {
        const from = (y * image.width + x) * 4
        const to = (y * image.width + (image.width - 1 - x)) * 4
        flipped.set(image.data.subarray(from, from + 4), to)
      }
    }
    pictures.push({ image: png.encode({ ...image, data: flipped }) })
  }
  return { pictures }
})
`

const CHANGED_ONLY = 'export default { changed: () => undefined }\n'
const NOT_STAGE = 'the script of a stage type is made with stage()'

describe('writeScript accepts the key stage of the sidecar', () => {
  const flipType = async (r: Rig) => {
    const result = await addStageType(r.context, { label: 'Flip', each: true, settings: [] })
    if (!result.ok) {
      throw new Error(result.text)
    }
    const { componentType, sidecar } = result.value as unknown as {
      componentType: string
      sidecar: { componentType: string; stage: Record<string, unknown> }
    }
    return { componentType, sidecar }
  }

  const sidecarOfFlip = (r: Rig): Record<string, unknown> =>
    JSON.parse((r.hub.read().code as Record<string, string>)['scripts/Flip.script.json'] ?? '{}') as Record<
      string,
      unknown
    >

  const write = (r: Rig, code: string, sidecar?: Parameters<typeof writeScript>[1]['sidecar']) =>
    writeScript(r.context, {
      target: 'workbench',
      name: 'Flip',
      code,
      wish: 'Flip each picture.',
      ...(sidecar === undefined ? {} : { sidecar }),
    })

  it(
    'writes a stage script of addStageType, and the type is then offered',
    async () => {
      const r = await rig()
      const { componentType, sidecar } = await flipType(r)

      expect(await write(r, FLIP, sidecar)).toMatchObject({ ok: true, value: { ok: true, warnings: [] } })

      expect(sidecarOfFlip(r)).toMatchObject({ componentType, stage: { each: true } })
      const files = Object.fromEntries(
        Object.entries(r.hub.read().code as Record<string, string>).flatMap(([path, text]) =>
          path.startsWith('scripts/') ? [[path.slice('scripts/'.length), text]] : [],
        ),
      )
      const types = stageTypesOf(files, (r.hub.read().store as Model).definitions, false)
      expect(types.find((type) => type.componentType === componentType)).toMatchObject({
        label: 'Flip',
        offered: true,
        cost: false,
        stage: { each: true },
      })
    },
    TEST_TIMEOUT,
  )

  it.each([
    ['only a handler changed', CHANGED_ONLY],
    ['a plain handler run', 'export default { run: () => undefined }\n'],
    [
      'a plain handler run in a typed variable',
      "import type { Script } from '@thrashplay/wishem-scripts'\n\nconst code: Script<object, 'run'> = { run: () => undefined }\n\nexport default code\n",
    ],
  ])(
    'refuses a stage script with %s, and writes nothing',
    async (_case, code) => {
      const r = await rig()
      const { sidecar } = await flipType(r)

      const result = await write(r, code, sidecar)

      expect(errorText(result)).toContain(NOT_STAGE)
      expect(NO_SET_FILES(r)).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'accepts a task as the handler run',
    async () => {
      const r = await rig()
      const { sidecar } = await flipType(r)
      const code =
        "import { task } from '@thrashplay/wishem-scripts'\nimport type { Handlers } from './Flip.script.gen.js'\n\nexport default { run: task(async () => undefined) } satisfies Handlers<'run'>\n"

      const result = await write(r, code, sidecar)

      expect(result.ok ? '' : result.text).toBe('')
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the same problem in checkScript',
    async () => {
      const r = await rig()
      const { sidecar } = await flipType(r)

      const result = await checkScript(r.context, { target: 'workbench', name: 'Flip', code: CHANGED_ONLY, sidecar })

      expect(result).toMatchObject({ ok: true, value: { passes: false } })
      expect(JSON.stringify(result.value)).toContain(NOT_STAGE)
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses the entry stage.run, also with no prop map',
    async () => {
      const r = await rig()
      const { componentType } = await flipType(r)

      const result = await write(r, FLIP, { componentType, stage: { run: 'run' } })

      expect(errorText(result)).toContain('the entry "stage.run" is not an entry of "stage"')
      expect(NO_SET_FILES(r)).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a component type with no standard field',
    async () => {
      const r = await rig()
      const bare = await addComponentType(r.context, { target: 'workbench', label: 'Bare', fields: [] })
      const { componentType } = (bare as unknown as { value: { componentType: string } }).value

      const result = await write(r, FLIP, { componentType, stage: {} })

      const text = errorText(result)
      expect(text).toContain('the component type has no field "name" of the type string')
      expect(text).toContain('the component type has no field "runs" of the type image-list')
      expect(NO_SET_FILES(r)).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it.each([
    ['no argument sidecar', false],
    ['a sidecar with no key stage', true],
  ])(
    'keeps the key stage in a later write with %s',
    async (_case, hasSidecar) => {
      const r = await rig()
      const { componentType, sidecar } = await flipType(r)
      await write(r, FLIP, sidecar)

      const result = await write(r, `${FLIP}\n// changed\n`, hasSidecar ? { componentType } : undefined)

      expect(result).toMatchObject({ ok: true })
      expect(sidecarOfFlip(r).stage).toEqual({ each: true })
    },
    TEST_TIMEOUT,
  )

  it(
    'replaces the key stage with the key of the argument',
    async () => {
      const r = await rig()
      const { componentType, sidecar } = await flipType(r)
      await write(r, FLIP, sidecar)

      await write(r, FLIP, { componentType, stage: { cost: 0.5 } })

      expect(sidecarOfFlip(r).stage).toEqual({ cost: 0.5 })
    },
    TEST_TIMEOUT,
  )

  it('keeps the key stage through the schema of the argument', () => {
    const args = { target: 'workbench', name: 'Flip', code: '', sidecar: { componentType: CT, stage: { run: 1 } } }

    expect(writeScriptSchema.parse(args).sidecar).toEqual(args.sidecar)
  })
})
