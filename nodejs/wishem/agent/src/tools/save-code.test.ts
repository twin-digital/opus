import { codeInputs } from '@thrashplay/wishem-core'
import { describe, expect, it } from 'vitest'
import { CodeCheckError, checkSizes } from '../check/checker.js'
import { NOT_RUNNING } from './change.js'
import { readScript } from './read-code.js'
import { CODE_EDITOR_SOURCE, saveCode } from './save-code.js'
import type { SaveCodeArgs } from './save-code.js'
import {
  COUNT_TEN,
  TEST_TIMEOUT,
  WB_VIEWS,
  VIEWS,
  SCRIPTS,
  WB_SCRIPTS,
  failing,
  recording,
  rig,
} from './write-code-test-support.js'
import type { Rig, Setup } from './write-code-test-support.js'

const COUNT_PATH = 'scripts/Count.ts'
const TYPE_ERROR =
  "import type { Handlers } from './Count.script.gen.js'\nexport default {\n  'time/advance': () => ({ count: 'ten' }),\n} satisfies Handlers\n"
const SYNTAX_ERROR = "import type { Handlers } from './Count.script.gen.js'\nexport default {\n"

/**
 * The context of the save: the port of the source `code-editor`.
 */
const editor = async (setup: Setup = {}) => {
  const r = await rig(setup)
  const context = { ...r.context, port: r.hub.attach({ id: CODE_EDITOR_SOURCE, kind: 'input' }) }
  const text = (path = COUNT_PATH) => r.productCode()[path]
  const save = (args: Partial<SaveCodeArgs> = {}) =>
    saveCode(context, { target: 'product', path: COUNT_PATH, code: COUNT_TEN, base: text(args.path), ...args })
  const sets = () => r.hub.record().filter((input) => input.type.endsWith('/set-files'))
  return { r, context, text, save, sets }
}

const refusedText = (outcome: { status: string; text?: string }): string => {
  expect(outcome.status).toBe('refused')
  return outcome.text ?? ''
}

describe('saveCode', () => {
  it(
    'writes code with a type error and gives the problem of its line',
    async () => {
      const { r, save, sets } = await editor()
      const outcome = await save({ code: TYPE_ERROR })
      expect(outcome).toMatchObject({ status: 'saved', more: 0 })
      if (outcome.status !== 'saved') {
        throw new Error('not saved')
      }
      expect(outcome.problems.some((problem) => problem.line === 3)).toBe(true)
      expect(r.productCode()[COUNT_PATH]).toBe(TYPE_ERROR)
      expect(sets()).toHaveLength(1)
      expect(Object.keys((sets()[0]?.payload as { files: object }).files)).toEqual([COUNT_PATH])
      expect(sets()[0]?.seq).toBe(outcome.seq)
    },
    TEST_TIMEOUT,
  )

  it(
    'writes code with a syntax error',
    async () => {
      const { r, save } = await editor()
      const outcome = await save({ code: SYNTAX_ERROR })
      expect(outcome.status).toBe('saved')
      expect(r.productCode()[COUNT_PATH]).toBe(SYNTAX_ERROR)
    },
    TEST_TIMEOUT,
  )

  it(
    'sends the input with the source code-editor, so readScript gives changedBy person',
    async () => {
      const { r, save, sets } = await editor()
      const outcome = await save()
      expect(outcome.status).toBe('saved')
      expect(sets()[0]?.source).toBe('code-editor')
      const read = await readScript(r.context, { target: 'product', name: 'Count' })
      expect(read).toMatchObject({
        ok: true,
        value: {
          changedBy: 'person',
          warnings: [
            `The script Count has a hand edit (input ${String((outcome as { seq: number }).seq)}). Keep each hand edit that the wish does not change.`,
          ],
        },
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'writes a view of the product and leaves the sidecar alone',
    async () => {
      const { r, save, sets } = await editor()
      const path = 'views/Count.tsx'
      const before = r.productCode()['views/Count.view.json']
      const code = `${r.productCode()[path] ?? ''}\n`
      const outcome = await save({ path, code })
      expect(outcome.status).toBe('saved')
      expect(r.productCode()[path]).toBe(code)
      expect(r.productCode()['views/Count.view.json']).toBe(before)
      expect(Object.keys((sets()[0]?.payload as { files: object }).files)).toEqual([path])
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a sidecar path, a path that is not a script or a view, and a code file with no sidecar',
    async () => {
      const { save, sets } = await editor()
      for (const path of [
        'scripts/Count.script.json',
        'views/Count.view.json',
        'scripts/a/b.ts',
        'tests/Count.ts',
        'scripts/Nope.ts',
      ]) {
        expect(refusedText(await save({ path, base: '' }))).toBe(
          `${path} is not a script or a view of a component type.`,
        )
      }
      expect(sets()).toHaveLength(0)
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a helper file with the text of the write tools',
    async () => {
      const { save, sets } = await editor({ productFiles: { 'scripts/Helper.ts': 'export const x = 1\n' } })
      expect(refusedText(await save({ path: 'scripts/Helper.ts', base: 'export const x = 1\n' }))).toContain(
        'is a helper file',
      )
      expect(sets()).toHaveLength(0)
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a read-only folder and the views folder of the workbench',
    async () => {
      const readOnly = await editor({
        folders: {
          workbench: { views: WB_VIEWS, scripts: WB_SCRIPTS, readOnly: ['views'] },
          product: { views: VIEWS, scripts: SCRIPTS, readOnly: ['scripts'] },
        },
      })
      expect(refusedText(await readOnly.save())).toContain('The scripts folder of the product is only read')
      const text = readOnly.r.productCode()
      expect(text[COUNT_PATH]).toBeDefined()
      const workbench = await readOnly.save({
        target: 'workbench',
        path: 'views/AppBar.tsx',
        code: 'x',
        base: (readOnly.r.hub.read().code as Record<string, string>)['views/AppBar.tsx'],
      })
      expect(refusedText(workbench)).toContain('(the views of the installed workbench)')
      expect(readOnly.sets()).toHaveLength(0)
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses the name of a type of Wishem in the workbench and writes no file',
    async () => {
      const { save, sets } = await editor()
      const outcome = await save({ target: 'workbench', path: 'scripts/File.ts', code: 'x', base: '' })
      expect(refusedText(outcome)).toContain('comes with Wishem and cannot be changed')
      expect(sets()).toHaveLength(0)
    },
    TEST_TIMEOUT,
  )

  it(
    'gives changed, runs no check, and sends no input when the base differs before the check',
    async () => {
      const { checker, calls } = recording()
      const { save, sets } = await editor({ checker })
      const outcome = await save({ base: 'another text' })
      expect(outcome).toEqual({ status: 'changed', text: `${COUNT_PATH} changed outside the editor.` })
      expect(calls).toHaveLength(0)
      expect(sets()).toHaveLength(0)
    },
    TEST_TIMEOUT,
  )

  it(
    'gives changed, and keeps the text of the hand edit, when a text editor writes during the check',
    async () => {
      const { r, context, save, sets } = await editor()
      const other = r.hub.attach({ id: 'text-editor', kind: 'input' })
      const real = context.checker
      const handEdit = `${COUNT_TEN}// by hand\n`
      const waiting = {
        ...real,
        checkCode: async (...args: Parameters<typeof real.checkCode>) => {
          const check = await real.checkCode(...args)
          const sent = await other.submit(codeInputs('product-code').setFiles({ [COUNT_PATH]: handEdit }))
          expect(sent.ok).toBe(true)
          return check
        },
      }
      const outcome = await saveCode(
        { ...context, checker: waiting },
        { target: 'product', path: COUNT_PATH, code: TYPE_ERROR, base: r.productCode()[COUNT_PATH] },
      )
      expect(outcome).toEqual({ status: 'changed', text: `${COUNT_PATH} changed outside the editor.` })
      expect(r.productCode()[COUNT_PATH]).toBe(handEdit)
      expect(sets().filter((input) => input.source === 'code-editor')).toHaveLength(0)
      expect(await save({ base: 'x' })).toMatchObject({ status: 'changed' })
    },
    TEST_TIMEOUT,
  )

  it(
    'gives changed when a text editor writes between the check and the input',
    async () => {
      let edit: () => Promise<void> = () => Promise.resolve()
      const { r, save, sets } = await editor({ holdBeforeSubmit: () => edit() })
      const other = r.hub.attach({ id: 'text-editor', kind: 'input' })
      edit = async () => {
        await other.submit(codeInputs('product-code').setFiles({ [COUNT_PATH]: 'by hand\n' }))
      }
      const outcome = await save()
      expect(outcome).toEqual({ status: 'changed', text: `${COUNT_PATH} changed outside the editor.` })
      expect(r.productCode()[COUNT_PATH]).toBe('by hand\n')
      expect(sets()).toHaveLength(1)
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses code above the size limit with the text of checkSizes',
    async () => {
      const { save, sets } = await editor()
      const code = 'a'.repeat(1_000_000)
      let expected = ''
      try {
        checkSizes(code)
      } catch (error) {
        expected = (error as Error).message
      }
      expect(expected).not.toBe('')
      expect(refusedText(await save({ code }))).toBe(expected)
      expect(sets()).toHaveLength(0)
    },
    TEST_TIMEOUT,
  )

  it(
    'writes with a checkNote and no problems when the check ends with the reason time',
    async () => {
      const { r, save } = await editor({ checker: failing(new CodeCheckError('time', 'The check took too long.')) })
      const outcome = await save()
      expect(outcome).toMatchObject({ status: 'saved', problems: [], more: 0, checkNote: 'The check took too long.' })
      expect(r.productCode()[COUNT_PATH]).toBe(COUNT_TEN)
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses and writes nothing when the check ends with the reason closed',
    async () => {
      const { save, sets } = await editor({
        checker: failing(new CodeCheckError('closed', 'The tool server is closing.')),
      })
      expect(refusedText(await save())).toBe('The workbench is stopping, so the code was not saved.')
      expect(sets()).toHaveLength(0)
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses when the tool server is already closed',
    async () => {
      const { save, sets } = await editor({ isOpen: () => false })
      expect(refusedText(await save())).toBe('The workbench is stopping, so the code was not saved.')
      expect(sets()).toHaveLength(0)
    },
    TEST_TIMEOUT,
  )

  it(
    'gives unchanged, with the problems, and sends no input for the text of the state',
    async () => {
      const { save, sets, text } = await editor()
      const outcome = await save({ code: text() })
      expect(outcome).toMatchObject({ status: 'unchanged', problems: [], more: 0 })
      expect(sets()).toHaveLength(0)
    },
    TEST_TIMEOUT,
  )

  it(
    'maps a refusal of the hub to the text of submit',
    async () => {
      let stop: () => void = () => undefined
      const { r, save } = await editor({
        holdBeforeSubmit: () => {
          stop()
          return Promise.resolve()
        },
      })
      stop = () => {
        r.hub.stop()
      }
      expect(refusedText(await save())).toBe(NOT_RUNNING)
    },
    TEST_TIMEOUT,
  )
})

export type { Rig }
