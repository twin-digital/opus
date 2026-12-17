import { writeFile } from 'node:fs/promises'
import { codeInputs } from '@thrashplay/wishem-core'
import { hubInputs } from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import { CodeCheckError } from '../check/checker.js'
import { NOT_RUNNING } from './change.js'
import { viewTemplate } from './code-templates.js'
import { addField } from './definitions.js'
import { addProps, CODE_NEW_SOURCE, newCode } from './new-code.js'
import type { AddPropsArgs, NewCodeArgs } from './new-code.js'
import {
  BYTES_FIELD,
  COUNTER,
  HOLD_LIMIT_MS,
  IMAGE,
  SCRIPTS,
  SPRITE,
  TEST_TIMEOUT,
  VIEWS,
  failing,
  rig,
  tempDir,
  within,
} from './write-code-test-support.js'
import type { Setup } from './write-code-test-support.js'

const STOPPING = 'The workbench is stopping, so the files were not written.'
const PLAYER_VIEW = 'views/Player.view.json'

/**
 * The context of the new code: the port of the source `code-new`.
 */
const maker = async (setup: Setup = {}) => {
  const r = await rig(setup)
  const context = { ...r.context, port: r.hub.attach({ id: CODE_NEW_SOURCE, kind: 'input' }) }
  const make = (args: Partial<NewCodeArgs> = {}) =>
    newCode(context, { kind: 'script', componentType: IMAGE, name: 'Player', ...args })
  const add = (args: Partial<AddPropsArgs> = {}) =>
    addProps(context, { path: PLAYER_VIEW, fields: [BYTES_FIELD], ...args })
  const sets = () => r.hub.record().filter((input) => input.type.endsWith('/set-files'))
  const field = async (label: string, type = 'number' as const): Promise<string> => {
    const result = await addField(r.context, { target: 'product', componentType: IMAGE, label, type })
    if (!result.ok) {
      throw new Error(result.text)
    }
    return result.value.field as string
  }
  const person = r.hub.attach({ id: 'text-editor', kind: 'input' })
  return { r, context, make, add, sets, field, person }
}

const refusedText = (outcome: { status: string; text?: string }): string => {
  expect(outcome.status).toBe('refused')
  return outcome.text ?? ''
}

const sidecarOf = (text: string | undefined): Record<string, unknown> =>
  JSON.parse(text ?? 'null') as Record<string, unknown>

describe('newCode', () => {
  it(
    'writes the script and its sidecar as one input of the source code-new',
    async () => {
      const { r, make, sets } = await maker()
      const outcome = await make()
      expect(outcome).toMatchObject({ status: 'made', path: 'scripts/Player.ts', problems: [], more: 0 })
      const [input, ...others] = sets()
      expect(others).toEqual([])
      expect(input).toMatchObject({ source: 'code-new', type: 'product-code/set-files' })
      expect(Object.keys((input.payload as { files: object }).files)).toEqual([
        'scripts/Player.ts',
        'scripts/Player.script.json',
      ])
      expect(r.productCode()['scripts/Player.ts']).toContain("from './Player.script.gen.js'")
      expect(sidecarOf(r.productCode()['scripts/Player.script.json'])).toEqual({
        componentType: IMAGE,
        props: { bytes: BYTES_FIELD },
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'writes the view with a prop for each field, and the number for a reserved name',
    async () => {
      const { r, make, field } = await maker()
      const key = await field('Key')
      const outcome = await make({ kind: 'view' })
      expect(outcome).toMatchObject({ status: 'made', path: 'views/Player.tsx', problems: [] })
      expect(sidecarOf(r.productCode()['views/Player.view.json'])).toEqual({
        kind: 'react',
        componentType: IMAGE,
        props: { bytes: BYTES_FIELD, key2: key },
      })
      expect(r.productCode()['views/Player.tsx']).toBe(
        viewTemplate(
          'Image',
          [
            { name: 'bytes', label: 'bytes', type: 'bytes' },
            { name: 'key2', label: 'Key', type: 'number' },
          ],
          'Player',
        ),
      )
    },
    TEST_TIMEOUT,
  )

  it(
    'writes a script prop with the number for a reserved name',
    async () => {
      const { r, make, field } = await maker()
      const through = await field('Through')
      await make()
      expect(sidecarOf(r.productCode()['scripts/Player.script.json']).props).toEqual({
        bytes: BYTES_FIELD,
        through2: through,
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a name that is not a code name, with the text of write',
    async () => {
      const { make, sets } = await maker()
      for (const name of ['1Up', 'a b', '']) {
        expect(refusedText(await make({ name }))).toBe(
          `The name "${name}" is not correct. A name matches ^[A-Za-z][A-Za-z0-9]*$.`,
        )
      }
      expect(sets()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses when the workbench is stopping',
    async () => {
      const { make, sets } = await maker({ isOpen: () => false })
      expect(refusedText(await make())).toBe(STOPPING)
      expect(sets()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a type that is not in the product, and a product that is not there',
    async () => {
      const { make } = await maker()
      expect(refusedText(await make({ componentType: 'ct_9a9a9a9a-1111-4222-8333-444455556666' }))).toBe(
        'The component type ct_9a9a9a9a-1111-4222-8333-444455556666 is not in the product.',
      )
      const none = await maker({ noProduct: true })
      expect(refusedText(await none.make())).toBe('The workbench has no product.')
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a type that has a script, and a type that has a view',
    async () => {
      const { make, sets } = await maker()
      expect(await make({ componentType: COUNTER })).toEqual({
        status: 'refused',
        text: 'The component type Counter has a script.',
      })
      expect(await make({ kind: 'view', componentType: COUNTER })).toEqual({
        status: 'refused',
        text: 'The component type Counter has a view.',
      })
      expect(await make({ kind: 'view', componentType: SPRITE })).toEqual({
        status: 'refused',
        text: 'The component type Sprite has a view.',
      })
      expect(sets()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'gives name-used for a file of the name in any case, and for a file of the disk',
    async () => {
      const { make, sets } = await maker({ productFiles: { 'scripts/healthbar.ts': 'export {}\n' } })
      expect(await make({ name: 'HealthBar' })).toEqual({
        status: 'name-used',
        text: 'The name HealthBar is in use in the scripts folder.',
      })
      expect(await make({ kind: 'view', name: 'Count' })).toEqual({
        status: 'name-used',
        text: 'The name Count is in use in the views folder.',
      })
      expect(sets()).toEqual([])

      const dir = await tempDir()
      const disk = await maker({ folders: { product: { scripts: dir, views: VIEWS } } })
      await writeFile(`${dir}/Disk.ts`, 'export {}\n')
      expect(await disk.make({ name: 'Disk' })).toEqual({
        status: 'name-used',
        text: 'The name Disk is in use in the scripts folder.',
      })
      expect(disk.sets()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'gives name-used and sends no input when a file of the name arrives while the call is held',
    async () => {
      let arrive: () => Promise<void> = () => Promise.resolve()
      const { r, make, sets, person } = await maker({ holdBeforeSubmit: () => arrive() })
      arrive = async () => {
        await person.submit(codeInputs('product-code').setFiles({ 'scripts/player.ts': 'by hand\n' }))
      }
      const outcome = await within(make(), HOLD_LIMIT_MS)
      expect(outcome).toEqual({ status: 'name-used', text: 'The name Player is in use in the scripts folder.' })
      expect(sets()).toHaveLength(1)
      expect(r.productCode()['scripts/Player.ts']).toBeUndefined()
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a field with no prop name, and a folder that is only read',
    async () => {
      const { make, field, sets } = await maker()
      await field('!!')
      expect(refusedText(await make())).toBe('The field "!!" gives no prop name. Rename the field.')
      const readOnly = await maker({
        folders: { product: { scripts: SCRIPTS, views: VIEWS, readOnly: ['scripts'] } },
      })
      expect(refusedText(await readOnly.make())).toContain('is only read')
      expect(sets()).toEqual([])
      expect(readOnly.sets()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'writes with checkNote when the check cannot end in time',
    async () => {
      const { r, make, sets } = await maker({ checker: failing(new CodeCheckError('time', 'The check did not end.')) })
      const outcome = await make()
      expect(outcome).toMatchObject({
        status: 'made',
        problems: [],
        more: 0,
        checkNote: 'The check did not end.',
      })
      expect(sets()).toHaveLength(1)
      expect(r.productCode()['scripts/Player.ts']).toBeDefined()
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses when the check closes',
    async () => {
      const { make, sets } = await maker({
        checker: failing(new CodeCheckError('closed', 'The tool server is closing.')),
      })
      expect(refusedText(await make())).toBe(STOPPING)
      expect(sets()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'maps a refusal of the hub to the text of submit',
    async () => {
      let stop: () => void = () => undefined
      const { r, make } = await maker({
        holdBeforeSubmit: () => {
          stop()
          return Promise.resolve()
        },
      })
      stop = () => {
        r.hub.stop()
      }
      expect(refusedText(await make())).toBe(NOT_RUNNING)
    },
    TEST_TIMEOUT,
  )
})

const PLAYER_SIDECAR = (props: Record<string, string>, extra: Record<string, unknown> = {}): string =>
  `${JSON.stringify({ kind: 'react', componentType: IMAGE, props, ...extra }, null, 2)}\n`

describe('addProps', () => {
  it(
    'adds lives, and keeps each other key and its order',
    async () => {
      const text = `${JSON.stringify({ kind: 'react', componentType: IMAGE, props: { bytes: BYTES_FIELD }, note: 'keep' }, null, 2)}\n`
      const { r, add, sets, field } = await maker({ productFiles: { [PLAYER_VIEW]: text } })
      const lives = await field('Lives')
      const outcome = await add({ fields: [lives] })
      expect(outcome).toMatchObject({ status: 'added', names: ['lives'] })
      const object = sidecarOf(r.productCode()[PLAYER_VIEW])
      expect(Object.keys(object)).toEqual(['kind', 'componentType', 'props', 'note'])
      expect(object.props).toEqual({ bytes: BYTES_FIELD, lives })
      expect(r.productCode()[PLAYER_VIEW]).toBe(
        `${JSON.stringify({ kind: 'react', componentType: IMAGE, props: { bytes: BYTES_FIELD, lives }, note: 'keep' }, null, 2)}\n`,
      )
      expect(sets()).toHaveLength(1)
      expect(sets()[0]).toMatchObject({ source: 'code-new', seq: (outcome as { seq: number }).seq })
    },
    TEST_TIMEOUT,
  )

  it(
    'puts props last when the sidecar has none',
    async () => {
      const text = `${JSON.stringify({ kind: 'react', componentType: IMAGE }, null, 2)}\n`
      const { r, add } = await maker({ productFiles: { [PLAYER_VIEW]: text } })
      expect(await add()).toMatchObject({ status: 'added', names: ['bytes'] })
      expect(Object.keys(sidecarOf(r.productCode()[PLAYER_VIEW]))).toEqual(['kind', 'componentType', 'props'])
    },
    TEST_TIMEOUT,
  )

  it(
    'gives lives2 when the map has lives for a removed field',
    async () => {
      const text = PLAYER_SIDECAR({ lives: 'fld_00000000-0000-4000-8000-000000000000' })
      const { r, add, field } = await maker({ productFiles: { [PLAYER_VIEW]: text } })
      const lives = await field('Lives')
      expect(await add({ fields: [lives] })).toMatchObject({ status: 'added', names: ['lives2'] })
      expect(sidecarOf(r.productCode()[PLAYER_VIEW]).props).toEqual({
        lives: 'fld_00000000-0000-4000-8000-000000000000',
        lives2: lives,
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'gives unchanged for a field that the map names and for a field that the type does not have',
    async () => {
      const text = PLAYER_SIDECAR({ bytes: BYTES_FIELD })
      const { add, sets } = await maker({ productFiles: { [PLAYER_VIEW]: text } })
      expect(await add()).toEqual({ status: 'unchanged' })
      expect(await add({ fields: ['fld_9a9a9a9a-1111-4222-8333-444455556666'] })).toEqual({ status: 'unchanged' })
      expect(await add({ fields: [] })).toEqual({ status: 'unchanged' })
      expect(sets()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a path that is not a sidecar, and a sidecar that is not in the part',
    async () => {
      const { add } = await maker({ productFiles: { [PLAYER_VIEW]: PLAYER_SIDECAR({}) } })
      for (const path of ['views/Player.tsx', 'scripts/Count.ts', 'views/a/b.view.json', 'views/1x.view.json']) {
        expect(await add({ path })).toEqual({
          status: 'refused',
          text: `${path} is not the sidecar of a script or a view.`,
        })
      }
      expect(await add({ path: 'views/Nobody.view.json' })).toEqual({
        status: 'refused',
        text: 'views/Nobody.view.json is not the sidecar of a script or a view.',
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a sidecar that is not correct',
    async () => {
      const bad = {
        'views/A.view.json': 'not json',
        'views/B.view.json': '[]',
        'views/C.view.json': '{"kind":"react"}',
        'views/D.view.json': '{"componentType":"x","props":[]}',
        'views/E.view.json': `{"componentType":"${IMAGE}","props":{"a":1}}`,
      }
      const { add, sets } = await maker({ productFiles: bad })
      for (const path of Object.keys(bad)) {
        expect(await add({ path })).toEqual({ status: 'refused', text: `${path} is not a correct sidecar.` })
      }
      expect(sets()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a type that is not in the product, and a field with no prop name',
    async () => {
      const gone = 'ct_9a9a9a9a-1111-4222-8333-444455556666'
      const { add, field } = await maker({
        productFiles: {
          [PLAYER_VIEW]: PLAYER_SIDECAR({}),
          'views/Gone.view.json': `${JSON.stringify({ kind: 'react', componentType: gone, props: {} })}\n`,
        },
      })
      expect(await add({ path: 'views/Gone.view.json' })).toEqual({
        status: 'refused',
        text: `The component type ${gone} is not in the product.`,
      })
      const empty = await field('!!')
      expect(await add({ fields: [empty] })).toEqual({
        status: 'refused',
        text: 'The field "!!" gives no prop name. Rename the field.',
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses when the workbench is stopping, and maps a refusal of the hub',
    async () => {
      const closed = await maker({ isOpen: () => false, productFiles: { [PLAYER_VIEW]: PLAYER_SIDECAR({}) } })
      expect(refusedText(await closed.add())).toBe(STOPPING)

      let stop: () => void = () => undefined
      const held = await maker({
        productFiles: { [PLAYER_VIEW]: PLAYER_SIDECAR({}) },
        holdBeforeSubmit: () => {
          stop()
          return Promise.resolve()
        },
      })
      stop = () => {
        held.r.hub.stop()
      }
      expect(refusedText(await held.add())).toBe(NOT_RUNNING)
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses and sends no input when the sidecar changes while the call is held',
    async () => {
      let change: () => Promise<void> = () => Promise.resolve()
      const { r, add, sets, person } = await maker({
        productFiles: { [PLAYER_VIEW]: PLAYER_SIDECAR({}) },
        holdBeforeSubmit: () => change(),
      })
      const edited = PLAYER_SIDECAR({}, { note: 'by hand' })
      change = async () => {
        await person.submit(codeInputs('product-code').setFiles({ [PLAYER_VIEW]: edited }))
      }
      const outcome = await within(add(), HOLD_LIMIT_MS)
      expect(outcome).toEqual({
        status: 'refused',
        text: `${PLAYER_VIEW} changed while the props were added. Try again.`,
      })
      expect(r.productCode()[PLAYER_VIEW]).toBe(edited)
      expect(sets()).toHaveLength(1)
    },
    TEST_TIMEOUT,
  )

  it(
    'a rewind to the input before addProps gives the sidecar text without lives',
    async () => {
      const before = PLAYER_SIDECAR({ bytes: BYTES_FIELD })
      const { r, add, field, person } = await maker({ productFiles: { [PLAYER_VIEW]: before } })
      const lives = await field('Lives')
      const outcome = await add({ fields: [lives] })
      if (outcome.status !== 'added') {
        throw new Error('not added')
      }
      const after = r.productCode()[PLAYER_VIEW]
      expect(after).not.toBe(before)
      expect(after).toContain('lives')
      const rewound = await person.submit(hubInputs.rewind(outcome.seq - 1))
      expect(rewound.ok).toBe(true)
      expect(r.productCode()[PLAYER_VIEW]).toBe(before)
    },
    TEST_TIMEOUT,
  )
})
