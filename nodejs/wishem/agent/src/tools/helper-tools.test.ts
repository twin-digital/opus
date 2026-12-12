import { symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { codeInputs } from '@thrashplay/wishem-core'
import { hubInputs } from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import { CodeCheckError } from '../check/checker.js'
import { SESSION_CLOSED } from './change.js'
import { readHelper } from './read-helper.js'
import { readHelperSchema } from './schemas.js'
import {
  errorText,
  failing,
  HOLD_LIMIT_MS,
  NO_SET_FILES,
  rig,
  tempDir,
  TEST_TIMEOUT,
  VIEWS,
  WB_SCRIPTS,
  WB_VIEWS,
  WISH_SOURCE,
  wishInputs,
  within,
} from './write-code-test-support.js'
import { removeHelper, writeHelper } from './write-helper.js'

const RULES = 'export const step = 10\n'
const EDITED = 'export const step = 11\n'
const files = { 'scripts/rules.ts': RULES, 'views/picture.tsx': 'export const picture = 1\n' }

describe('readHelper', () => {
  it(
    'gives the file and the text of a helper file of the scripts folder',
    async () => {
      const r = await rig({ productFiles: files })
      expect(await readHelper(r.context, { target: 'product', folder: 'scripts', file: 'rules.ts' })).toEqual({
        ok: true,
        value: { file: 'rules.ts', code: RULES, changedBy: 'start', warnings: [] },
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the text of a helper file of the views folder',
    async () => {
      const r = await rig({ productFiles: files })
      expect(await readHelper(r.context, { target: 'product', folder: 'views', file: 'picture.tsx' })).toMatchObject({
        ok: true,
        value: { file: 'picture.tsx', code: files['views/picture.tsx'] },
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'names readScript for the code file of a script and readView for the code file of a view',
    async () => {
      const r = await rig({ productFiles: files })
      expect(await readHelper(r.context, { target: 'product', folder: 'scripts', file: 'Color.ts' })).toEqual({
        ok: false,
        text: 'The file Color.ts is the code file of the script Color. Use readScript.',
      })
      expect(await readHelper(r.context, { target: 'product', folder: 'views', file: 'Count.tsx' })).toEqual({
        ok: false,
        text: 'The file Count.tsx is the code file of the view Count. Use readView.',
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'lists the helper files for a file that does not exist, or says there is none',
    async () => {
      const r = await rig({ productFiles: files })
      expect(await readHelper(r.context, { target: 'product', folder: 'scripts', file: 'x.ts' })).toEqual({
        ok: false,
        text: 'The scripts folder of the product has no helper file x.ts. The helper files are: rules.ts.',
      })
      expect(await readHelper(r.context, { target: 'product', folder: 'views', file: 'x.ts' })).toMatchObject({
        text: 'The views folder of the product has no helper file x.ts. The helper files are: picture.tsx.',
      })
      const bare = await rig()
      expect(await readHelper(bare.context, { target: 'product', folder: 'scripts', file: 'x.ts' })).toEqual({
        ok: false,
        text: 'The scripts folder of the product has no helper file.',
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a file name with a path and reads no file',
    async () => {
      const r = await rig({ productFiles: files })
      const result = await readHelper(r.context, { target: 'product', folder: 'scripts', file: '../secret.ts' })
      expect(result.ok).toBe(false)
      expect(result.ok ? '' : result.text).toContain('A helper file name')
      expect(readHelperSchema.safeParse({ target: 'product', folder: 'scripts', file: '' }).success).toBe(false)
      expect(readHelperSchema.safeParse({ target: 'product', folder: 'tests', file: 'a.ts' }).success).toBe(false)
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the errors of the target',
    async () => {
      const r = await rig({ noProduct: true })
      expect(await readHelper(r.context, { target: 'product', folder: 'scripts', file: 'rules.ts' })).toEqual({
        ok: false,
        text: 'The workbench has no product.',
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'gives person and the warning for a hand edit after a write, and wish again after a rewind',
    async () => {
      const r = await rig({ productFiles: files })
      await r.context.port.submit(
        codeInputs('product-code').setFiles({ 'scripts/rules.ts': 'export const step = 12\n' }),
      )
      const person = r.hub.attach({ id: 'code-storage', kind: 'input' })
      await person.submit(codeInputs('product-code').setFiles({ 'scripts/rules.ts': EDITED }))
      expect(await readHelper(r.context, { target: 'product', folder: 'scripts', file: 'rules.ts' })).toEqual({
        ok: true,
        value: {
          file: 'rules.ts',
          code: EDITED,
          changedBy: 'person',
          warnings: [
            'The helper file rules.ts has a hand edit (input 2). Keep each hand edit that the wish does not change.',
          ],
        },
      })
      await person.submit(hubInputs.rewind(1))
      expect(await readHelper(r.context, { target: 'product', folder: 'scripts', file: 'rules.ts' })).toMatchObject({
        ok: true,
        value: { code: 'export const step = 12\n', changedBy: 'wish', warnings: [] },
      })
    },
    TEST_TIMEOUT,
  )
})

const OVERLAPS = 'export const overlaps = (a: number, b: number): boolean => a === b\n'
const TOUCHES = 'export const touches = (a: number, b: number): boolean => a === b\n'
const COUNT_IMPORT =
  "import type { Handlers } from './Count.script.gen.js'\nimport { overlaps } from './rules.ts'\n\nexport default {\n  'time/advance': ({ count }) => (typeof count === 'number' && overlaps(count, 1) ? { count: count + 1 } : undefined),\n} satisfies Handlers\n"
const COLOR_IMPORT =
  "import type { Handlers } from './Color.script.gen.js'\nimport { overlaps } from './rules.ts'\n\nexport default {\n  'time/advance': (_props, { event }) => ({ color: overlaps(event.ticks, 0) ? '#1d4ed8' : '#b91c1c' }),\n} satisfies Handlers\n"
const PICTURE = 'export const Label = ({ n }: { n: number }) => <b>{n}</b>\n'
const COUNT_VIEW =
  "import type { ViewTools } from '@thrashplay/wishem-renderer-react'\nimport { Label } from './picture.tsx'\n\ninterface Props {\n  count: number | undefined\n  wishem: ViewTools\n}\n\nconst Count = ({ count }: Props) => (count === undefined ? null : <Label n={count} />)\n\nexport default Count\n"

const imports = {
  'scripts/rules.ts': OVERLAPS,
  'scripts/Count.ts': COUNT_IMPORT,
  'scripts/Color.ts': COLOR_IMPORT,
  'views/picture.tsx': PICTURE,
  'views/Count.tsx': COUNT_VIEW,
}

const lines = (result: Parameters<typeof errorText>[0]): string[] => errorText(result).split('\n')

describe('writeHelper', () => {
  it(
    'writes a new helper file of the scripts folder as one input that holds only that file',
    async () => {
      const r = await rig()
      const result = await writeHelper(r.context, {
        target: 'product',
        folder: 'scripts',
        file: 'rules.ts',
        code: OVERLAPS,
      })
      const seq = (result as unknown as { value: { seq: number } }).value.seq
      expect(result).toEqual({ ok: true, value: { ok: true, seq, files: ['scripts/rules.ts'], warnings: [] } })
      const inputs = r.hub.record()
      expect(inputs).toHaveLength(1)
      expect(inputs[0]).toMatchObject({
        type: 'product-code/set-files',
        seq,
        payload: { files: { 'scripts/rules.ts': OVERLAPS } },
      })
      expect(inputs[0]?.source).toMatch(WISH_SOURCE)
      expect(Object.keys((inputs[0]?.payload as { files: object }).files)).toEqual(['scripts/rules.ts'])
      expect(r.productCode()['scripts/rules.ts']).toBe(OVERLAPS)
    },
    TEST_TIMEOUT,
  )

  it(
    'changes a helper file of the views folder as one input that holds only that file',
    async () => {
      const r = await rig({ productFiles: { 'views/picture.tsx': PICTURE } })
      const changed = 'export const Label = ({ n }: { n: number }) => <i>{n}</i>\n'
      const result = await writeHelper(r.context, {
        target: 'product',
        folder: 'views',
        file: 'picture.tsx',
        code: changed,
      })
      expect(result).toMatchObject({ ok: true, value: { ok: true, files: ['views/picture.tsx'] } })
      const inputs = r.hub.record()
      expect(inputs).toHaveLength(1)
      expect(Object.keys((inputs[0]?.payload as { files: object }).files)).toEqual(['views/picture.tsx'])
      expect(r.productCode()['views/picture.tsx']).toBe(changed)
    },
    TEST_TIMEOUT,
  )

  it(
    'gives unchanged and sends no input for code that equals the state',
    async () => {
      const r = await rig({ productFiles: { 'scripts/rules.ts': OVERLAPS } })
      const result = await writeHelper(r.context, {
        target: 'product',
        folder: 'scripts',
        file: 'rules.ts',
        code: OVERLAPS,
      })
      expect(result).toEqual({ ok: true, value: { ok: true, unchanged: true, warnings: [] } })
      expect(r.hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a change that breaks two importing scripts, gives a line for each, and sends no input',
    async () => {
      const r = await rig({ productFiles: imports })
      const result = await writeHelper(r.context, {
        target: 'product',
        folder: 'scripts',
        file: 'rules.ts',
        code: TOUCHES,
      })
      const text = lines(result)
      expect(text[0]).toBe('The check found problems, so the helper file rules.ts was not written.')
      expect(text).toHaveLength(3)
      expect(text[1]).toMatch(/^- Color\.ts:2:10 TS(?:2305|2724): /)
      expect(text[2]).toMatch(/^- Count\.ts:2:10 TS(?:2305|2724): /)
      expect(result).toMatchObject({ value: { ok: false, passes: false, more: 0 } })
      expect(r.hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'gives one line for a problem of the helper file that each check finds, and no line for an importer',
    async () => {
      const r = await rig({ productFiles: imports })
      const code = `${OVERLAPS}export const get = () => fetch('u')\n`
      const result = await writeHelper(r.context, { target: 'product', folder: 'scripts', file: 'rules.ts', code })
      const text = lines(result)
      expect(text[0]).toBe('The check found problems, so the helper file rules.ts was not written.')
      expect(text).toHaveLength(2)
      expect(text[1]).toMatch(/^- rules\.ts:2:\d+ TS2304: /)
      expect(r.hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'checks the view that imports a helper file of the views folder',
    async () => {
      const r = await rig({ productFiles: imports })
      const result = await writeHelper(r.context, {
        target: 'product',
        folder: 'views',
        file: 'picture.tsx',
        code: 'export const Other = () => null\n',
      })
      const text = lines(result)
      expect(text[0]).toBe('The check found problems, so the helper file picture.tsx was not written.')
      expect(text.slice(1)).toEqual([expect.stringMatching(/^- Count\.tsx:2:10 TS(?:2305|2724): /)])
      expect(r.hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'writes a change that keeps each importer correct',
    async () => {
      const r = await rig({ productFiles: imports })
      const code = `${OVERLAPS}export const extra = 1\n`
      const result = await writeHelper(r.context, { target: 'product', folder: 'scripts', file: 'rules.ts', code })
      expect(result).toMatchObject({ ok: true, value: { files: ['scripts/rules.ts'] } })
      expect(r.productCode()['scripts/rules.ts']).toBe(code)
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a file name with a path or with a suffix that a helper file cannot have, and sends no input',
    async () => {
      const r = await rig()
      for (const [folder, file] of [
        ['scripts', '../rules.ts'],
        ['scripts', 'rules.js'],
        ['scripts', 'rules.tsx'],
        ['scripts', 'a.b.ts'],
        ['views', 'rules.js'],
      ] as const) {
        const text = errorText(await writeHelper(r.context, { target: 'product', folder, file, code: OVERLAPS }))
        expect(text).toContain(`The file name "${file}" is not correct. A helper file name has the form <name>.ts`)
      }
      expect(r.hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses the code file of a script and the code file of a view, and names the tool to use',
    async () => {
      const r = await rig()
      expect(
        errorText(
          await writeHelper(r.context, { target: 'product', folder: 'scripts', file: 'Color.ts', code: OVERLAPS }),
        ),
      ).toBe(
        'The file Color.ts is the code file of the script Color, so the helper file was not written. Use writeScript.',
      )
      expect(
        errorText(
          await writeHelper(r.context, { target: 'product', folder: 'views', file: 'Count.tsx', code: PICTURE }),
        ),
      ).toBe(
        'The file Count.tsx is the code file of the view Count, so the helper file was not written. Use writeView.',
      )
      expect(r.hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the errors of the target and the folder',
    async () => {
      const none = await rig({ noProduct: true })
      expect(
        errorText(
          await writeHelper(none.context, { target: 'product', folder: 'scripts', file: 'rules.ts', code: OVERLAPS }),
        ),
      ).toBe('The workbench has no product.')
      const bare = await rig({ folders: { product: { views: VIEWS } } })
      expect(
        errorText(
          await writeHelper(bare.context, { target: 'product', folder: 'scripts', file: 'rules.ts', code: OVERLAPS }),
        ),
      ).toBe('The product has no scripts folder.')
      expect(none.hub.record()).toEqual([])
      expect(bare.hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a folder that is only read, with the text of the installed workbench for its views',
    async () => {
      const r = await rig({
        folders: { workbench: { views: WB_VIEWS, scripts: WB_SCRIPTS, readOnly: ['views', 'scripts'] } },
      })
      expect(
        errorText(
          await writeHelper(r.context, { target: 'workbench', folder: 'views', file: 'picture.tsx', code: PICTURE }),
        ),
      ).toBe(
        'The views folder of the workbench is only read (the views of the installed workbench), so the helper file picture.tsx was not written.',
      )
      expect(
        errorText(
          await writeHelper(r.context, { target: 'workbench', folder: 'scripts', file: 'rules.ts', code: OVERLAPS }),
        ),
      ).toBe('The scripts folder of the workbench is only read, so the helper file rules.ts was not written.')
      expect(r.hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a name that differs only in case from a file of the folder',
    async () => {
      const r = await rig({ productFiles: { 'scripts/rules.ts': OVERLAPS } })
      expect(
        errorText(
          await writeHelper(r.context, { target: 'product', folder: 'scripts', file: 'Rules.ts', code: OVERLAPS }),
        ),
      ).toBe(
        'The name Rules.ts differs only in case from the helper file rules.ts. Use the name rules.ts, or a different name.',
      )
      expect(
        errorText(
          await writeHelper(r.context, { target: 'product', folder: 'scripts', file: 'count.ts', code: OVERLAPS }),
        ),
      ).toBe(
        'The name count.ts differs only in case from the file Count.ts. Use the name Count.ts, or a different name.',
      )
      expect(r.hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a file on the disk that is not in the state, and changes no file',
    async () => {
      const folder = await tempDir()
      const outside = await tempDir()
      await writeFile(join(outside, 'target.ts'), 'export {}\n')
      await symlink(join(outside, 'target.ts'), join(folder, 'rules.ts'))
      const r = await rig({ folders: { product: { scripts: folder, views: VIEWS } } })
      expect(
        errorText(
          await writeHelper(r.context, { target: 'product', folder: 'scripts', file: 'rules.ts', code: OVERLAPS }),
        ),
      ).toBe(
        'The file scripts/rules.ts of the product is not in the state (for example a link, or a file that is not text or is too large), so the helper file rules.ts was not written. Remove or rename the file, and write the helper file again.',
      )
      expect(r.hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the text of a check limit and sends no input',
    async () => {
      const r = await rig({ checker: failing(new CodeCheckError('time', 'The check took more than 10 s.')) })
      expect(
        errorText(
          await writeHelper(r.context, { target: 'product', folder: 'scripts', file: 'rules.ts', code: OVERLAPS }),
        ),
      ).toBe('The check took more than 10 s.')
      expect(r.hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  describe('at the hold before the input', () => {
    const held = async (isOpen: () => boolean, during: (r: Awaited<ReturnType<typeof rig>>) => Promise<void>) => {
      let reached: () => void = () => undefined
      const holding = new Promise<void>((resolve) => {
        reached = resolve
      })
      let release: () => void = () => undefined
      const released = new Promise<void>((resolve) => {
        release = resolve
      })
      const r = await rig({
        isOpen,
        productFiles: { 'scripts/rules.ts': OVERLAPS },
        holdBeforeSubmit: async () => {
          reached()
          await released
        },
      })
      const call = writeHelper(r.context, { target: 'product', folder: 'scripts', file: 'rules.ts', code: TOUCHES })
      await within(holding, HOLD_LIMIT_MS)
      await during(r)
      release()
      return { r, result: await call }
    }

    it(
      'refuses the write when a person saves the helper file, and keeps the text of the person',
      async () => {
        const { r, result } = await held(
          () => true,
          async (rigged) => {
            const person = rigged.hub.attach({ id: 'person', kind: 'input' })
            const accepted = await person.submit(
              codeInputs('product-code').setFiles({ 'scripts/rules.ts': '// by hand\n' }),
            )
            expect(accepted.ok).toBe(true)
          },
        )
        expect(errorText(result)).toBe(
          'The helper file rules.ts changed while the check ran, so it was not written. Read it again, and keep each hand edit.',
        )
        expect(wishInputs(r)).toEqual([])
        expect(r.productCode()['scripts/rules.ts']).toBe('// by hand\n')
      },
      TEST_TIMEOUT,
    )

    it(
      'gives The wish session is closed. for a close before the input',
      async () => {
        let open = true
        const { r, result } = await held(
          () => open,
          () => {
            open = false
            return Promise.resolve()
          },
        )
        expect(errorText(result)).toBe(SESSION_CLOSED)
        expect(NO_SET_FILES(r)).toEqual([])
      },
      TEST_TIMEOUT,
    )
  })
})

describe('removeHelper', () => {
  const remove = (r: Awaited<ReturnType<typeof rig>>, file: string, folder: 'scripts' | 'views' = 'scripts') =>
    removeHelper(r.context, { target: 'product', folder, file })

  it(
    'removes a helper file that no file imports as one input that holds only that file',
    async () => {
      const r = await rig({ productFiles: { 'scripts/old.ts': OVERLAPS, 'scripts/Count.ts': COUNT_IMPORT } })
      const result = await remove(r, 'old.ts')
      const seq = (result as unknown as { value: { seq: number } }).value.seq
      expect(result).toEqual({ ok: true, value: { ok: true, seq, files: ['scripts/old.ts'], warnings: [] } })
      const inputs = r.hub.record()
      expect(inputs).toHaveLength(1)
      expect(inputs[0]).toMatchObject({
        type: 'product-code/set-files',
        seq,
        payload: { files: { 'scripts/old.ts': null } },
      })
      expect(inputs[0]?.source).toMatch(WISH_SOURCE)
      expect(Object.hasOwn(r.productCode(), 'scripts/old.ts')).toBe(false)
    },
    TEST_TIMEOUT,
  )

  it(
    'removes a helper file of the views folder',
    async () => {
      const r = await rig({ productFiles: { 'views/picture.tsx': PICTURE } })
      expect(await remove(r, 'picture.tsx', 'views')).toMatchObject({
        ok: true,
        value: { files: ['views/picture.tsx'] },
      })
      expect(Object.hasOwn(r.productCode(), 'views/picture.tsx')).toBe(false)
    },
    TEST_TIMEOUT,
  )

  it(
    'names each script that imports the helper file, and sends no input',
    async () => {
      const r = await rig({ productFiles: imports })
      expect(errorText(await remove(r, 'rules.ts'))).toBe(
        'The helper file rules.ts was not removed, because these files import it: Color.ts, Count.ts.',
      )
      expect(r.hub.record()).toEqual([])
      expect(r.productCode()['scripts/rules.ts']).toBe(OVERLAPS)
    },
    TEST_TIMEOUT,
  )

  it(
    'names the view that imports a helper file of the views folder',
    async () => {
      const r = await rig({ productFiles: imports })
      expect(errorText(await remove(r, 'picture.tsx', 'views'))).toBe(
        'The helper file picture.tsx was not removed, because these files import it: Count.tsx.',
      )
      expect(r.hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'names the helper file that imports it, and the script that reaches it through that file',
    async () => {
      const r = await rig({
        productFiles: {
          'scripts/rules.ts': OVERLAPS,
          'scripts/a.ts': "import { overlaps as o } from './rules.ts'\nexport const overlaps = o\n",
          'scripts/Color.ts': COLOR_IMPORT.replace("'./rules.ts'", "'./a.ts'"),
        },
      })
      expect(errorText(await remove(r, 'rules.ts'))).toBe(
        'The helper file rules.ts was not removed, because these files import it: Color.ts, a.ts.',
      )
      expect(r.hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'names the file in the error for a file that the folder does not hold, and sends no input',
    async () => {
      const r = await rig({ productFiles: imports })
      expect(errorText(await remove(r, 'gone.ts'))).toBe(
        'The scripts folder of the product has no helper file gone.ts.',
      )
      expect(r.hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a name with a path, a name of the wrong suffix, and the code file of a script',
    async () => {
      const r = await rig({ productFiles: imports })
      for (const [folder, file] of [
        ['scripts', '../rules.ts'],
        ['scripts', 'rules.js'],
        ['scripts', 'picture.tsx'],
      ] as const) {
        expect(errorText(await remove(r, file, folder))).toMatch(
          /^The file name ".*" is not correct\. A helper file name/,
        )
      }
      expect(errorText(await remove(r, 'Color.ts'))).toBe(
        'The file Color.ts is the code file of the script Color, so the helper file was not removed.',
      )
      expect(r.hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a name that differs only in case from a file of the folder',
    async () => {
      const r = await rig({ productFiles: imports })
      expect(errorText(await remove(r, 'Rules.ts'))).toBe(
        'The name Rules.ts differs only in case from the helper file rules.ts. Use the name rules.ts, or a different name.',
      )
      expect(r.hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a folder that is only read, and a target with no product',
    async () => {
      const r = await rig({
        folders: { workbench: { views: WB_VIEWS, scripts: WB_SCRIPTS, readOnly: ['views', 'scripts'] } },
      })
      expect(
        errorText(await removeHelper(r.context, { target: 'workbench', folder: 'views', file: 'picture.tsx' })),
      ).toBe(
        'The views folder of the workbench is only read (the views of the installed workbench), so the helper file picture.tsx was not removed.',
      )
      const none = await rig({ noProduct: true })
      expect(errorText(await remove(none, 'rules.ts'))).toBe('The workbench has no product.')
      expect(r.hub.record()).toEqual([])
      expect(none.hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  describe('at the hold before the input', () => {
    const held = async (isOpen: () => boolean, during: (r: Awaited<ReturnType<typeof rig>>) => Promise<void>) => {
      let reached: () => void = () => undefined
      const holding = new Promise<void>((resolve) => {
        reached = resolve
      })
      let release: () => void = () => undefined
      const released = new Promise<void>((resolve) => {
        release = resolve
      })
      const r = await rig({
        isOpen,
        productFiles: { 'scripts/rules.ts': OVERLAPS },
        holdBeforeSubmit: async () => {
          reached()
          await released
        },
      })
      const call = remove(r, 'rules.ts')
      await within(holding, HOLD_LIMIT_MS)
      await during(r)
      release()
      return { r, result: await call }
    }

    it(
      'refuses the removal when a person saves the helper file, and keeps the text of the person',
      async () => {
        const { r, result } = await held(
          () => true,
          async (rigged) => {
            const person = rigged.hub.attach({ id: 'person', kind: 'input' })
            const accepted = await person.submit(
              codeInputs('product-code').setFiles({ 'scripts/rules.ts': '// by hand\n' }),
            )
            expect(accepted.ok).toBe(true)
          },
        )
        expect(errorText(result)).toBe(
          'The helper file rules.ts changed while the check ran, so it was not removed. Read it again, and keep each hand edit.',
        )
        expect(wishInputs(r)).toEqual([])
        expect(r.productCode()['scripts/rules.ts']).toBe('// by hand\n')
      },
      TEST_TIMEOUT,
    )

    it(
      'gives The wish session is closed. for a close before the input',
      async () => {
        let open = true
        const { r, result } = await held(
          () => open,
          () => {
            open = false
            return Promise.resolve()
          },
        )
        expect(errorText(result)).toBe(SESSION_CLOSED)
        expect(NO_SET_FILES(r)).toEqual([])
      },
      TEST_TIMEOUT,
    )
  })
})

describe('a folder with a file that TypeScript cannot parse', () => {
  const deep = { 'scripts/deep.js': `export const deep = ${'['.repeat(1500)}\n` }

  it(
    'still reads, writes, and removes a helper file',
    async () => {
      const r = await rig({ productFiles: { ...files, ...deep, 'scripts/old.ts': OVERLAPS } })
      expect(await readHelper(r.context, { target: 'product', folder: 'scripts', file: 'rules.ts' })).toMatchObject({
        ok: true,
      })
      expect(
        await writeHelper(r.context, { target: 'product', folder: 'scripts', file: 'rules.ts', code: EDITED }),
      ).toMatchObject({ ok: true })
      expect(await removeHelper(r.context, { target: 'product', folder: 'scripts', file: 'old.ts' })).toMatchObject({
        ok: true,
      })
    },
    TEST_TIMEOUT,
  )
})
