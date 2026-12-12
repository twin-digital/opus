import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { codeInputs } from '@thrashplay/wishem-core'
import { describe, expect, it } from 'vitest'
import type { EditScriptArgs } from './schemas.js'
import { applyEdits, editScript, editView } from './write-code.js'
import {
  COUNTER,
  COUNT_FIELD,
  HOLD_LIMIT_MS,
  PULSE,
  SCRIPTS,
  TEST_TIMEOUT,
  WB_SCRIPTS,
  WB_VIEWS,
  errorText,
  recording,
  rig,
  wishInputs,
  within,
} from './write-code-test-support.js'

const COUNT_LINE = "  'time/advance': ({ count }) => (typeof count === 'number' ? { count: count + 1 } : undefined),"
const HAND_EDIT = '// hand edit\n'
const COUNT_VIEW = PULSE.replaceAll('Pulse', 'Count').replace('Count {count}', '{count}')
const COUNT_VIEW_TEXT = (tag: string) => COUNT_VIEW.replace('<p>', `<${tag}>`).replace('</p>', `</${tag}>`)

const countCode = (): Promise<string> => readFile(join(SCRIPTS, 'Count.ts'), 'utf8')

const NOT_IN_CODE = /^Edit 2: the text of old is not in the code/

describe('applyEdits', () => {
  it('applies one edit', () => {
    expect(applyEdits('a b c', [{ old: 'b', new: 'x' }], 'script', 'Count')).toEqual({ ok: true, code: 'a x c' })
  })

  it('applies two edits in order, the second on the text of the first', () => {
    const edits = [
      { old: 'one', new: 'two' },
      { old: 'two', new: 'three' },
    ]
    expect(applyEdits('one', edits, 'script', 'Count')).toEqual({ ok: true, code: 'three' })
  })

  it('refuses an old that an earlier edit removed, with the number of the edit', () => {
    const edits = [
      { old: 'a', new: 'b' },
      { old: 'a', new: 'c' },
    ]
    expect(applyEdits('a', edits, 'view', 'AppBar')).toEqual({
      ok: false,
      text: 'Edit 2: the text of old is not in the code of the view AppBar, so the view AppBar was not written. Read it again.',
    })
  })

  it('refuses an old that is not in the code', () => {
    expect(applyEdits('abc', [{ old: 'x', new: 'y' }], 'script', 'Count')).toEqual({
      ok: false,
      text: 'Edit 1: the text of old is not in the code of the script Count, so the script Count was not written. Read it again.',
    })
  })

  it('refuses an old that occurs two times', () => {
    expect(applyEdits('aXa', [{ old: 'a', new: 'y' }], 'script', 'Count')).toEqual({
      ok: false,
      text: 'Edit 1: the text of old occurs more than one time in the code of the script Count, so the script Count was not written. Give more text around it.',
    })
  })

  it('refuses an old that occurs two times with an overlap', () => {
    expect(applyEdits('aaa', [{ old: 'aa', new: 'y' }], 'script', 'Count')).toMatchObject({ ok: false })
  })

  it('keeps a $ pattern of new as text', () => {
    const edits = [{ old: 'b', new: "$& $1 $$ $` $'" }]
    expect(applyEdits('abc', edits, 'script', 'Count')).toEqual({ ok: true, code: "a$& $1 $$ $` $'c" })
  })

  it('matches \\r\\n text exactly, with no change of the line ends', () => {
    expect(applyEdits('a\r\nb\r\n', [{ old: 'a\r\nb', new: 'a\r\nc' }], 'script', 'Count')).toEqual({
      ok: true,
      code: 'a\r\nc\r\n',
    })
    expect(applyEdits('a\r\nb\r\n', [{ old: 'a\nb', new: 'x' }], 'script', 'Count')).toMatchObject({ ok: false })
  })
})

describe('editScript', () => {
  it(
    'changes one part of a script, sends one input of the wish with only the code file, and keeps the other lines',
    async () => {
      const r = await rig()
      const before = await countCode()
      const result = await editScript(r.context, {
        target: 'product',
        name: 'Count',
        edits: [{ old: 'count + 1', new: 'count + 5' }],
      })
      expect(result).toMatchObject({
        ok: true,
        value: { ok: true, files: ['scripts/Count.ts'], props: { count: COUNT_FIELD }, warnings: [] },
      })
      expect(r.productCode()['scripts/Count.ts']).toBe(before.replace('count + 1', 'count + 5'))
      expect(wishInputs(r)).toHaveLength(1)
      expect(r.hub.record().at(-1)?.type).toMatch(/set-files$/)
    },
    TEST_TIMEOUT,
  )

  it(
    'keeps a hand edit outside the edit',
    async () => {
      const before = await countCode()
      const r = await rig({ productFiles: { 'scripts/Count.ts': `${before}${HAND_EDIT}` } })
      const result = await editScript(r.context, {
        target: 'product',
        name: 'Count',
        edits: [{ old: 'count + 1', new: 'count + 5' }],
      })
      expect(result).toMatchObject({ ok: true })
      expect(r.productCode()['scripts/Count.ts']).toBe(`${before.replace('count + 1', 'count + 5')}${HAND_EDIT}`)
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses an old that a hand edit changed, sends no input, and keeps the hand edit',
    async () => {
      const handEdited = (await countCode()).replace(COUNT_LINE, COUNT_LINE.replace('count + 1', 'count + 2'))
      const r = await rig({ productFiles: { 'scripts/Count.ts': handEdited } })
      const result = await editScript(r.context, {
        target: 'product',
        name: 'Count',
        edits: [{ old: 'count + 1', new: 'count + 5' }],
      })
      expect(errorText(result)).toMatch(/^Edit 1: the text of old is not in the code/)
      expect(wishInputs(r)).toEqual([])
      expect(r.productCode()['scripts/Count.ts']).toBe(handEdited)
    },
    TEST_TIMEOUT,
  )

  it(
    'gives unchanged and sends no input for edits that give the code of the state',
    async () => {
      const r = await rig()
      const result = await editScript(r.context, {
        target: 'product',
        name: 'Count',
        edits: [{ old: 'count + 1', new: 'count + 1' }],
      })
      expect(result).toMatchObject({
        ok: true,
        value: { ok: true, unchanged: true, props: { count: COUNT_FIELD }, warnings: [] },
      })
      expect(r.hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'has call arguments under 1024 bytes for one edit in a script of 300 lines',
    async () => {
      const filler = Array.from({ length: 295 }, (_, index) => `// line ${String(index)}`).join('\n')
      const before = await countCode()
      const code = `${filler}\n${before}`
      expect(code.split('\n').length).toBeGreaterThanOrEqual(300)
      const r = await rig({ productFiles: { 'scripts/Count.ts': code } })
      const args: EditScriptArgs = { target: 'product', name: 'Count', edits: [{ old: 'count + 1', new: 'count + 5' }] }
      expect(Buffer.byteLength(JSON.stringify(args))).toBeLessThan(1024)
      const result = await editScript(r.context, args)
      expect(result).toMatchObject({ ok: true, value: { files: ['scripts/Count.ts'] } })
      expect(r.productCode()['scripts/Count.ts']).toBe(code.replace('count + 1', 'count + 5'))
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a new script, with the tool to use, and sends no input',
    async () => {
      const r = await rig()
      const result = await editScript(r.context, {
        target: 'product',
        name: 'Flame',
        edits: [{ old: 'a', new: 'b' }],
      })
      expect(errorText(result)).toBe(
        'The script Flame has no code in the state, so it was not changed. Use writeScript for a new script.',
      )
      expect(r.hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses text that occurs two times, and sends no input',
    async () => {
      const r = await rig()
      const result = await editScript(r.context, {
        target: 'product',
        name: 'Count',
        edits: [{ old: 'count', new: 'total' }],
      })
      expect(errorText(result)).toBe(
        'Edit 1: the text of old occurs more than one time in the code of the script Count, so the script Count was not written. Give more text around it.',
      )
      expect(r.hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses text that an earlier edit removed, and sends no input',
    async () => {
      const r = await rig()
      const result = await editScript(r.context, {
        target: 'product',
        name: 'Count',
        edits: [
          { old: 'count + 1', new: 'count + 5' },
          { old: 'count + 1', new: 'count + 2' },
        ],
      })
      expect(errorText(result)).toMatch(NOT_IN_CODE)
      expect(r.hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the problems of a write for edited code that has a type error, and sends no input',
    async () => {
      const r = await rig()
      const result = await editScript(r.context, {
        target: 'product',
        name: 'Count',
        edits: [{ old: 'count + 1', new: "count + 'a'" }],
      })
      expect(errorText(result)).toMatch(/^The check found problems, so the script Count was not written\.\n- /)
      expect(r.hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'checks the edited code, not the code of the state',
    async () => {
      const { checker, calls } = recording()
      const r = await rig({ checker })
      await editScript(r.context, {
        target: 'product',
        name: 'Count',
        edits: [{ old: 'count + 1', new: 'count + 5' }],
      })
      expect(calls).toHaveLength(1)
      expect(calls[0]?.[2]).toContain('count + 5')
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses the edit, sends no input, and keeps the hand edit when the storage takes a hand edit during the check',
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
      const call = editScript(r.context, {
        target: 'product',
        name: 'Count',
        edits: [{ old: 'count + 1', new: 'count + 5' }],
      })
      await within(holding, HOLD_LIMIT_MS)
      const person = r.hub.attach({ id: 'person', kind: 'input' })
      const accepted = await person.submit(codeInputs('product-code').setFiles({ 'scripts/Count.ts': HAND_EDIT }))
      expect(accepted.ok).toBe(true)
      release()
      expect(errorText(await call)).toBe(
        'The script Count changed while the check ran, so it was not written. Read it again, and keep each hand edit.',
      )
      expect(wishInputs(r)).toEqual([])
      expect(r.productCode()['scripts/Count.ts']).toBe(HAND_EDIT)
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses an edit that changes the code of a type with a stored wish of the agent, with no argument wish',
    async () => {
      const state = JSON.stringify({
        componentType: COUNTER,
        props: { count: COUNT_FIELD },
        wish: { text: 'Old.', by: 'agent' },
      })
      const r = await rig({ place: { kind: 'wish-box' }, productFiles: { 'scripts/Count.script.json': state } })
      const result = await editScript(r.context, {
        target: 'product',
        name: 'Count',
        edits: [{ old: 'count + 1', new: 'count + 5' }],
      })
      expect(errorText(result)).toBe(
        'The code of the script Count changes, so the stored wish of its component type must describe the new code. Give the argument wish, and the script Count was not written.',
      )
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a folder that is only read, with the text of a write',
    async () => {
      const r = await rig({ folders: { workbench: { views: WB_VIEWS, scripts: WB_SCRIPTS, readOnly: ['scripts'] } } })
      const result = await editScript(r.context, {
        target: 'workbench',
        name: 'AppBar',
        edits: [{ old: 'a', new: 'b' }],
      })
      expect(errorText(result)).toMatch(
        /^The scripts folder of the workbench is only read.*so the script AppBar was not written\.$/,
      )
      expect(r.hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )
})

describe('editView', () => {
  it(
    'changes two parts of a view in order, with one input of the code file',
    async () => {
      const r = await rig({ productFiles: { 'views/Count.tsx': COUNT_VIEW } })
      const result = await editView(r.context, {
        target: 'product',
        name: 'Count',
        edits: [
          { old: '<p>', new: '<h1>' },
          { old: '</p>', new: '</h1>' },
        ],
      })
      expect(result).toMatchObject({ ok: true, value: { ok: true, files: ['views/Count.tsx'] } })
      expect(r.productCode()['views/Count.tsx']).toBe(COUNT_VIEW_TEXT('h1'))
      expect(wishInputs(r)).toHaveLength(1)
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses text that is not in the code with the number of the second edit, and sends no input',
    async () => {
      const r = await rig({ productFiles: { 'views/Count.tsx': COUNT_VIEW } })
      const result = await editView(r.context, {
        target: 'product',
        name: 'Count',
        edits: [
          { old: '<p>', new: '<h1>' },
          { old: '<span>', new: '<b>' },
        ],
      })
      expect(errorText(result)).toBe(
        'Edit 2: the text of old is not in the code of the view Count, so the view Count was not written. Read it again.',
      )
      expect(r.hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a new view, with the tool to use',
    async () => {
      const r = await rig()
      const result = await editView(r.context, {
        target: 'product',
        name: 'Flame',
        edits: [{ old: 'a', new: 'b' }],
      })
      expect(errorText(result)).toBe(
        'The view Flame has no code in the state, so it was not changed. Use writeView for a new view.',
      )
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses the views folder of the workbench when it is only read',
    async () => {
      const r = await rig({ folders: { workbench: { views: WB_VIEWS, scripts: WB_SCRIPTS, readOnly: ['views'] } } })
      const result = await editView(r.context, {
        target: 'workbench',
        name: 'AppBar',
        edits: [{ old: '<p>', new: '<h1>' }],
      })
      expect(errorText(result)).toBe(
        'The views folder of the workbench is only read (the views of the installed workbench), so the view AppBar was not written.',
      )
      expect(r.hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )
})
