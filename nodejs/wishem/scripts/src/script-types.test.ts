// @vitest-environment node
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, expectTypeOf, it } from 'vitest'
import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { generateScriptTypes, scriptTypesLines, type ScriptTypesResult } from './script-types.js'
import { STAGE_FIELDS } from './stage.js'
import type { HandlerResult, PropValue, Script } from './types.js'

const COLOR = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const COUNTER = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
const COLOR_FIELD = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'
const COUNT_FIELD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
const NEXT_FIELD = 'fld_6f7a8b9c-0d1e-4f2a-9b3c-5d6e7f809102'
const STEPS_FIELD = 'fld_7a8b9c0d-1e2f-4a3b-8c4d-6e7f80910213'
const IMAGES_FIELD = 'fld_9d0e1f2a-3b4c-4d5e-8f6a-7b8c9d0e1f2a'
const IMAGE_ITEM =
  '{ readonly image: string; readonly candidate?: string; readonly notes: Readonly<Record<string, string | number | boolean>> }'
const COMMAND = 'pnpm --filter @thrashplay/wishem-workbench-app generate'

const color = (label = 'color'): ComponentTypeDefinition => ({
  id: COLOR,
  label: 'Color',
  fields: [{ id: COLOR_FIELD, label, type: 'string' }],
})
const counter = (label = 'count'): ComponentTypeDefinition => ({
  id: COUNTER,
  label: 'Counter',
  fields: [{ id: COUNT_FIELD, label, type: 'number' }],
})

const EXPECTED_COLOR = `// Generated from Color.script.json and the definition of its component type. Do not edit.
// To write this file again: ${COMMAND}

import type { Script } from '@thrashplay/wishem-scripts'

/** The props of the component type "Color" (${COLOR}). */
export interface Props {
  /** The field "color" (${COLOR_FIELD}). */
  readonly color: string | undefined
}

/** The props of the target of each component field, by the names of its requirement. */
export type Refs = Record<string, never>

/** The handlers of a script of the component type "Color" (${COLOR}). */
export type Handlers<Custom extends string = never> = Script<Props, Custom, Refs>
`

describe('generateScriptTypes', () => {
  let folder = ''

  const sidecar = (name: string, componentType: string, props?: Record<string, string>, extra = {}) => {
    writeFileSync(
      join(folder, `${name}.script.json`),
      `${JSON.stringify({ componentType, ...(props === undefined ? {} : { props }), ...extra })}\n`,
    )
  }
  const text = (file: string) => readFileSync(join(folder, file), 'utf8')
  const run = (definitions: ComponentTypeDefinition[], options: { check?: boolean } = {}) =>
    generateScriptTypes({ definitions, scripts: folder, command: COMMAND, ...options })
  const files = (result: ScriptTypesResult) => result.files.map(({ file, status }) => ({ file, status }))

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-script-types-'))
  })

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
  })

  it('writes the text of the design for the script Color', async () => {
    sidecar('Color', COLOR, { color: COLOR_FIELD })
    const result = await run([color()])
    expect(text('Color.script.gen.ts')).toBe(EXPECTED_COLOR)
    expect(result).toEqual({
      files: [{ file: 'Color.script.gen.ts', status: 'written', addedProps: ['color'], removedProps: [] }],
      warnings: [],
      errors: [],
    })
  })

  it('gives the types of each field type, in the order of the map', async () => {
    sidecar('Task', COUNTER, {
      next: NEXT_FIELD,
      steps: STEPS_FIELD,
      count: COUNT_FIELD,
      done: 'fld_5e6f7a8b-9c0d-4e1f-8a2b-4c5d6e7f8091',
    })
    await run([
      {
        id: COUNTER,
        label: 'Task',
        fields: [
          { id: COUNT_FIELD, label: 'count', type: 'number' },
          { id: 'fld_5e6f7a8b-9c0d-4e1f-8a2b-4c5d6e7f8091', label: 'done', type: 'boolean' },
          { id: NEXT_FIELD, label: 'next', type: 'reference' },
          { id: STEPS_FIELD, label: 'steps', type: 'reference-list' },
        ],
      },
    ])
    const members = [...text('Task.script.gen.ts').matchAll(/^ {2}readonly (.*)$/gm)].map((match) => match[1])
    expect(members).toEqual([
      'next: string | undefined',
      'steps: readonly string[] | undefined',
      'count: number | undefined',
      'done: boolean | undefined',
    ])
  })

  it('gives a bytes field and an asset field as a string', async () => {
    const IMAGE_FIELD = 'fld_6f7a8b9c-0d1e-4f2a-8b3c-5d6e7f8091a2'
    const SHEET_FIELD = 'fld_7a8b9c0d-1e2f-4a3b-8c4d-6e7f8091a2b3'
    sidecar('Task', COUNTER, { image: IMAGE_FIELD, sheet: SHEET_FIELD })
    await run([
      {
        id: COUNTER,
        label: 'Task',
        fields: [
          { id: IMAGE_FIELD, label: 'image', type: 'bytes' },
          { id: SHEET_FIELD, label: 'sheet', type: 'asset' },
        ],
      },
    ])
    const members = [...text('Task.script.gen.ts').matchAll(/^ {2}readonly (.*)$/gm)].map((match) => match[1])
    expect(members).toEqual(['image: string | undefined', 'sheet: string | undefined'])
  })

  it('gives an asset-list field as a list of strings or no value', async () => {
    const OUTPUTS_FIELD = 'fld_a1b2c3d4-0e1f-4a2b-8c3d-9e0f1a2b3c4d'
    sidecar('Task', COUNTER, { outputs: OUTPUTS_FIELD })
    await run([{ id: COUNTER, label: 'Task', fields: [{ id: OUTPUTS_FIELD, label: 'outputs', type: 'asset-list' }] }])
    const members = [...text('Task.script.gen.ts').matchAll(/^ {2}readonly (.*)$/gm)].map((match) => match[1])
    expect(members).toEqual(['outputs: readonly string[] | undefined'])
  })

  it('gives a requirement item of the type asset-list as a list of strings or no value', async () => {
    const TARGET_FIELD = 'fld_8b9c0d1e-2f3a-4b4c-9d5e-7f8091a2b3c4'
    sidecar('Task', COUNTER, { target: TARGET_FIELD })
    await run([
      {
        id: COUNTER,
        label: 'Task',
        fields: [
          {
            id: TARGET_FIELD,
            label: 'target',
            type: 'component',
            requires: [{ name: 'outputs', type: 'asset-list' }],
          },
        ],
      },
    ])
    expect(text('Task.script.gen.ts')).toContain('readonly target: { readonly outputs: readonly string[] | undefined }')
  })

  it('gives an image-list field as a list of items or no value, with no new import', async () => {
    sidecar('Task', COUNTER, { images: IMAGES_FIELD })
    await run([{ id: COUNTER, label: 'Task', fields: [{ id: IMAGES_FIELD, label: 'images', type: 'image-list' }] }])
    const generated = text('Task.script.gen.ts')
    const members = [...generated.matchAll(/^ {2}readonly (.*)$/gm)].map((match) => match[1])
    expect(members).toEqual([`images: readonly ${IMAGE_ITEM}[] | undefined`])
    expect(generated.match(/^import .*$/gm)).toEqual(["import type { Script } from '@thrashplay/wishem-scripts'"])
  })

  it('gives a requirement item of the type image-list as a list of items or no value', async () => {
    const TARGET_FIELD = 'fld_8b9c0d1e-2f3a-4b4c-9d5e-7f8091a2b3c4'
    sidecar('Task', COUNTER, { target: TARGET_FIELD })
    await run([
      {
        id: COUNTER,
        label: 'Task',
        fields: [
          { id: TARGET_FIELD, label: 'target', type: 'component', requires: [{ name: 'images', type: 'image-list' }] },
        ],
      },
    ])
    const generated = text('Task.script.gen.ts')
    expect(generated).toContain(`readonly target: { readonly images: readonly ${IMAGE_ITEM}[] | undefined }`)
    expect(generated.match(/^import .*$/gm)).toEqual(["import type { Script } from '@thrashplay/wishem-scripts'"])
  })

  it('gives a component field as a string or no value', async () => {
    const TARGET_FIELD = 'fld_8b9c0d1e-2f3a-4b4c-9d5e-7f8091a2b3c4'
    sidecar('Task', COUNTER, { target: TARGET_FIELD })
    await run([{ id: COUNTER, label: 'Task', fields: [{ id: TARGET_FIELD, label: 'target', type: 'component' }] }])
    const props = text('Task.script.gen.ts').split('export interface Props {')[1].split('\n}')[0]
    const members = [...props.matchAll(/^ {2}readonly (.*)$/gm)].map((match) => match[1])
    expect(members).toEqual(['target: string | undefined'])
  })

  it('gives a component-list field as a list of strings or no value, with no member in Refs', async () => {
    sidecar('Task', COUNTER, { stages: STEPS_FIELD })
    await run([
      {
        id: COUNTER,
        label: 'Task',
        fields: [
          {
            id: STEPS_FIELD,
            label: 'stages',
            type: 'component-list',
            requires: [{ name: 'output', type: 'image-list' }],
          },
        ],
      },
    ])
    const generated = text('Task.script.gen.ts')
    expect(generated).toContain('  readonly stages: readonly string[] | undefined\n')
    expect(generated).toContain('export type Refs = Record<string, never>\n')
  })

  it('escapes the end of a comment in a label', async () => {
    sidecar('Color', COLOR, { color: COLOR_FIELD })
    await run([color('a */ b')])
    const generated = text('Color.script.gen.ts')
    expect(generated).toContain('/** The field "a *\\/ b" (')
    expect(generated).not.toContain('*/ b')
  })

  it('gives the type of a reference with the names of the requirement', async () => {
    const TARGET_FIELD = 'fld_8b9c0d1e-2f3a-4b4c-9d5e-7f8091a2b3c4'
    const OTHER_FIELD = 'fld_9c0d1e2f-3a4b-4c5d-8e6f-8091a2b3c4d5'
    sidecar('Task', COUNTER, { target: TARGET_FIELD, other: OTHER_FIELD })
    await run([
      {
        id: COUNTER,
        label: 'Task',
        fields: [
          {
            id: TARGET_FIELD,
            label: 'target',
            type: 'component',
            requires: [
              { name: 'image', type: 'bytes', accept: 'image/*' },
              { name: 'tags', type: 'reference-list' },
            ],
          },
          { id: OTHER_FIELD, label: 'other', type: 'component' },
        ],
      },
    ])
    expect(text('Task.script.gen.ts')).toContain(
      `/** The props of the target of each component field, by the names of its requirement. */
export interface Refs {
  /** The target of the field "target" (${TARGET_FIELD}). */
  readonly target: { readonly image: string | undefined; readonly tags: readonly string[] | undefined }
  /** The target of the field "other" (${OTHER_FIELD}). */
  readonly other: Record<string, never>
}

`,
    )
    expect(text('Task.script.gen.ts')).toContain('Script<Props, Custom, Refs>')
  })

  it('writes the command of the caller in the header', async () => {
    sidecar('Color', COLOR, { color: COLOR_FIELD })
    await generateScriptTypes({ definitions: [color()], scripts: folder, command: 'run it' })
    expect(text('Color.script.gen.ts')).toContain('// To write this file again: run it\n')
  })

  it('removes a generated file that has no sidecar', async () => {
    writeFileSync(join(folder, 'Old.script.gen.ts'), 'export interface Props {\n  readonly gone: string\n}\n')
    const result = await run([])
    expect(existsSync(join(folder, 'Old.script.gen.ts'))).toBe(false)
    expect(result.files).toEqual([
      { file: 'Old.script.gen.ts', status: 'removed', addedProps: [], removedProps: ['gone'] },
    ])
  })

  it('gives the added and the removed props of a file that changes', async () => {
    sidecar('Count', COUNTER, { count: COUNT_FIELD, next: NEXT_FIELD })
    writeFileSync(
      join(folder, 'Count.script.gen.ts'),
      'export interface Props {\n  readonly count: number\n  readonly gone: string\n}\n',
    )
    const definition: ComponentTypeDefinition = {
      id: COUNTER,
      label: 'Counter',
      fields: [
        { id: COUNT_FIELD, label: 'count', type: 'number' },
        { id: NEXT_FIELD, label: 'next', type: 'number' },
      ],
    }
    const result = await run([definition])
    expect(result.files).toEqual([
      { file: 'Count.script.gen.ts', status: 'changed', addedProps: ['next'], removedProps: ['gone'] },
    ])
  })

  it('reads the props of a file that has no closing brace', async () => {
    sidecar('Count', COUNTER, { count: COUNT_FIELD })
    writeFileSync(join(folder, 'Count.script.gen.ts'), 'export interface Props {\n  readonly gone: ')
    const result = await run([counter()])
    expect(result.files).toEqual([
      { file: 'Count.script.gen.ts', status: 'changed', addedProps: ['count'], removedProps: ['gone'] },
    ])
  })

  it('writes the status current for a file that is current', async () => {
    sidecar('Color', COLOR, { color: COLOR_FIELD })
    await run([color()])
    expect(files(await run([color()]))).toEqual([{ file: 'Color.script.gen.ts', status: 'current' }])
  })

  describe('the declared secrets', () => {
    it('exports the type Secrets with the names in the order of the sidecar', async () => {
      sidecar('Color', COLOR, { color: COLOR_FIELD }, { secrets: ['fake-image', 'retro-diffusion'] })
      await run([color()])
      const generated = text('Color.script.gen.ts')
      expect(generated).toBe(
        `${EXPECTED_COLOR.replace('Script<Props, Custom, Refs>', 'Script<Props, Custom, Refs, Secrets>')}\n/** The secrets that the sidecar declares. */\nexport type Secrets = 'fake-image' | 'retro-diffusion'\n`,
      )
    })

    it('writes a new sidecar with secrets and no props, and exports Secrets', async () => {
      sidecar('Color', COLOR, undefined, { secrets: ['fake-image'] })
      const result = await run([color()])
      expect(result.errors).toEqual([])
      expect(text('Color.script.gen.ts')).toContain("export type Secrets = 'fake-image'\n")
      expect(text('Color.script.gen.ts')).toContain(
        'export type Handlers<Custom extends string = never> = Script<Props, Custom, Refs, Secrets>\n',
      )
      expect(JSON.parse(text('Color.script.json'))).toEqual({
        componentType: COLOR,
        secrets: ['fake-image'],
        props: { color: COLOR_FIELD },
      })
    })

    it('gives the error of the load for a bad name, and writes no file', async () => {
      sidecar('Color', COLOR, undefined, { secrets: ['Bad_Name'] })
      const result = await run([color()])
      expect(result.errors).toEqual([
        'Color.script.json: the secret name "Bad_Name" is not correct. Use 1 to 64 characters: a to z, 0 to 9, and "-", with no "-" first.',
      ])
      expect(existsSync(join(folder, 'Color.script.gen.ts'))).toBe(false)
    })

    it('gives current in a check for a sidecar with no secrets, and no type Secrets', async () => {
      sidecar('Color', COLOR, { color: COLOR_FIELD })
      await run([color()])
      const result = await run([color()], { check: true })
      expect(files(result)).toEqual([{ file: 'Color.script.gen.ts', status: 'current' }])
      expect(text('Color.script.gen.ts')).not.toContain('Secrets')
      expect(text('Color.script.gen.ts')).toBe(EXPECTED_COLOR)
    })
  })

  describe('with check', () => {
    it('changes no file and gives not-current for a file that does not exist', async () => {
      sidecar('Color', COLOR, { color: COLOR_FIELD })
      const result = await run([color()], { check: true })
      expect(existsSync(join(folder, 'Color.script.gen.ts'))).toBe(false)
      expect(files(result)).toEqual([{ file: 'Color.script.gen.ts', status: 'not-current' }])
    })

    it('keeps a generated file that has no sidecar and gives not-current', async () => {
      writeFileSync(join(folder, 'Old.script.gen.ts'), 'x\n')
      const result = await run([], { check: true })
      expect(existsSync(join(folder, 'Old.script.gen.ts'))).toBe(true)
      expect(files(result)).toEqual([{ file: 'Old.script.gen.ts', status: 'not-current' }])
    })

    it('changes no sidecar that has no prop map', async () => {
      sidecar('Count', COUNTER)
      const before = text('Count.script.json')
      const result = await run([counter()], { check: true })
      expect(text('Count.script.json')).toBe(before)
      expect(result.files).toEqual([
        { file: 'Count.script.gen.ts', status: 'not-current', addedProps: ['count'], removedProps: [] },
        { file: 'Count.script.json', status: 'not-current', addedProps: ['count'], removedProps: [] },
      ])
    })
  })

  describe('a new sidecar', () => {
    it('gets the prop map of the labels, and keeps its other keys', async () => {
      sidecar('Count', COUNTER, undefined, { note: 'keep' })
      const result = await run([counter()])
      expect(text('Count.script.json')).toBe(
        `{\n  "componentType": "${COUNTER}",\n  "note": "keep",\n  "props": {\n    "count": "${COUNT_FIELD}"\n  }\n}\n`,
      )
      expect(result.files).toEqual([
        { file: 'Count.script.gen.ts', status: 'written', addedProps: ['count'], removedProps: [] },
        { file: 'Count.script.json', status: 'changed', addedProps: ['count'], removedProps: [] },
      ])
    })

    it('keeps the prop map after a new label', async () => {
      sidecar('Count', COUNTER)
      await run([counter()])
      const before = text('Count.script.json')
      const result = await run([counter('Total')])
      expect(text('Count.script.json')).toBe(before)
      expect(text('Count.script.gen.ts')).toContain('readonly count: number | undefined')
      expect(text('Count.script.gen.ts')).toContain('The field "Total"')
      expect(files(result)).toEqual([{ file: 'Count.script.gen.ts', status: 'changed' }])
    })

    it('gives an error for a label that gives the reserved name', async () => {
      sidecar('Pipe', COUNTER)
      const before = text('Pipe.script.json')
      const result = await run([counter('Through')])
      expect(result.errors).toEqual([
        `Pipe.script.json: the label of the field ${COUNT_FIELD} of the component type ${COUNTER} gives the reserved name "through"`,
      ])
      expect(text('Pipe.script.json')).toBe(before)
      expect(existsSync(join(folder, 'Pipe.script.gen.ts'))).toBe(false)
    })

    it('gives an error for a label that gives the reserved name of the new assets', async () => {
      sidecar('Pipe', COUNTER)
      const before = text('Pipe.script.json')
      const result = await run([counter('New assets')])
      expect(result.errors).toEqual([
        `Pipe.script.json: the label of the field ${COUNT_FIELD} of the component type ${COUNTER} gives the reserved name "newAssets"`,
      ])
      expect(text('Pipe.script.json')).toBe(before)
      expect(existsSync(join(folder, 'Pipe.script.gen.ts'))).toBe(false)
    })

    it('gives an error for a label with no usable name, and writes no map and no file', async () => {
      sidecar('Count', COUNTER)
      const before = text('Count.script.json')
      const result = await run([counter('***')])
      expect(result.errors).toEqual([
        `Count.script.json: the label of the field ${COUNT_FIELD} of the component type ${COUNTER} gives an empty name`,
      ])
      expect(text('Count.script.json')).toBe(before)
      expect(existsSync(join(folder, 'Count.script.gen.ts'))).toBe(false)
      expect(result.files).toEqual([])
    })

    it('does not write the map when the sidecar changed while the generator ran', async () => {
      sidecar('Count', COUNTER)
      const edited = `${JSON.stringify({ componentType: COUNTER, note: 'edit' })}\n`
      const result = await generateScriptTypes({
        definitions: [counter()],
        scripts: folder,
        command: COMMAND,
        beforeSidecarWrite: (file) => {
          writeFileSync(join(folder, file), edited)
        },
      })
      expect(text('Count.script.json')).toBe(edited)
      expect(result.errors).toEqual([
        'Count.script.json: the file changed while the generator ran, so the prop map is not written',
      ])
      expect(existsSync(join(folder, 'Count.script.gen.ts'))).toBe(false)
      expect(result.files).toEqual([])
    })
  })

  describe('a component type with no definition', () => {
    it('gives a warning and writes no file and no map', async () => {
      sidecar('Count', COUNTER)
      sidecar('Color', COLOR, { color: COLOR_FIELD })
      const result = await run([])
      expect(result.warnings).toEqual([
        `Color.script.json: the component type ${COLOR} has no definition, so the file is not written`,
        `Count.script.json: the component type ${COUNTER} has no definition, so the file is not written`,
      ])
      expect(result.errors).toEqual([])
      expect(result.files).toEqual([])
      expect(text('Count.script.json')).toBe(`${JSON.stringify({ componentType: COUNTER })}\n`)
      expect(existsSync(join(folder, 'Color.script.gen.ts'))).toBe(false)
    })

    it('keeps an existing generated file', async () => {
      sidecar('Color', COLOR, { color: COLOR_FIELD })
      await run([color()])
      const result = await run([])
      expect(existsSync(join(folder, 'Color.script.gen.ts'))).toBe(true)
      expect(result.files).toEqual([])
    })
  })

  describe('a prop map that exists', () => {
    it('gives a warning for a name whose field the definition does not have', async () => {
      sidecar('Color', COLOR, { color: COLOR_FIELD, gone: 'fld_00000000-0000-4000-8000-000000000000' })
      const result = await run([color()])
      expect(result.warnings).toEqual([
        `Color.script.json: the prop "gone" names the field fld_00000000-0000-4000-8000-000000000000, which the component type ${COLOR} does not have, so the type Props has no member for it`,
      ])
      expect(text('Color.script.gen.ts')).not.toContain('gone')
    })

    it('gives a warning for a field that has no name', async () => {
      sidecar('Color', COLOR, {})
      const result = await run([color()])
      expect(result.warnings).toEqual([
        `Color.script.json: the field ${COLOR_FIELD} ("color") of the component type ${COLOR} has no name in the prop map, so the script does not get it. Add a name to "props" to give it to the script.`,
      ])
    })

    it('gives the member names in the order of the map', async () => {
      sidecar('Both', COUNTER, { total: COUNT_FIELD, alpha: COLOR_FIELD })
      await run([
        {
          id: COUNTER,
          label: 'Both',
          fields: [
            { id: COLOR_FIELD, label: 'a', type: 'string' },
            { id: COUNT_FIELD, label: 'b', type: 'number' },
          ],
        },
      ])
      const members = [...text('Both.script.gen.ts').matchAll(/^ {2}readonly (\w+):/gm)].map((match) => match[1])
      expect(members).toEqual(['total', 'alpha'])
    })
  })

  describe('a sidecar that is not correct', () => {
    it('gives an error for text that is not JSON, and writes the other files', async () => {
      writeFileSync(join(folder, 'Broken.script.json'), '{ not json')
      sidecar('Color', COLOR, { color: COLOR_FIELD })
      const result = await run([color()])
      expect(result.errors).toEqual(['Broken.script.json: the text is not valid JSON'])
      expect(files(result)).toEqual([{ file: 'Color.script.gen.ts', status: 'written' }])
    })

    it('gives the error of the parse for a prop map with a name that is not correct', async () => {
      sidecar('Color', COLOR, { 'max-health': COLOR_FIELD })
      const result = await run([color()])
      expect(result.errors).toEqual(['Color.script.json: the entry "props" is not a map from names to field IDs'])
    })

    it('gives an error for a sidecar with no component type', async () => {
      writeFileSync(join(folder, 'Color.script.json'), '{}\n')
      const result = await run([color()])
      expect(result.errors).toEqual(['Color.script.json: the sidecar is not an object with a text "componentType"'])
    })

    it('keeps the generated file of a sidecar that has an error', async () => {
      sidecar('Color', COLOR, { color: COLOR_FIELD })
      await run([color()])
      sidecar('Color', COLOR, { 'max-health': COLOR_FIELD })
      await run([color()])
      expect(existsSync(join(folder, 'Color.script.gen.ts'))).toBe(true)
    })
  })

  it('gives an error for a folder that cannot be read', async () => {
    const missing = join(folder, 'missing')
    const result = await generateScriptTypes({ definitions: [], scripts: missing, command: COMMAND })
    expect(result.files).toEqual([])
    expect(result.errors).toHaveLength(1)
    expect(result.errors[0]).toContain(`${missing}: the folder of the scripts cannot be read`)
  })

  it('ignores a file that is not a sidecar and not a generated file', async () => {
    writeFileSync(join(folder, 'Color.ts'), 'export default {}\n')
    writeFileSync(join(folder, 'colors.ts'), 'export {}\n')
    writeFileSync(join(folder, 'package.json'), '{}\n')
    expect(await run([color()])).toEqual({ files: [], warnings: [], errors: [] })
  })
})

describe('the type Settings of a stage script', () => {
  const STAGE = 'ct_1b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d5e'
  const FACTOR_FIELD = 'fld_2c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f'
  let folder = ''

  const standard = STAGE_FIELDS.map((label, index) => ({
    id: `fld_00000000-0000-4000-8000-00000000000${index}`,
    label,
    type: 'string' as const,
  }))
  const standardProps = Object.fromEntries(standard.map(({ id, label }) => [label, id]))

  const generate = async (name: string, definition: ComponentTypeDefinition, sidecar: object) => {
    writeFileSync(join(folder, `${name}.script.json`), JSON.stringify({ componentType: definition.id, ...sidecar }))
    const result = await generateScriptTypes({ definitions: [definition], scripts: folder, command: COMMAND })
    expect(result.errors).toEqual([])
    return readFileSync(join(folder, `${name}.script.gen.ts`), 'utf8')
  }
  const scale: ComponentTypeDefinition = {
    id: STAGE,
    label: 'Scale',
    fields: [...standard, { id: FACTOR_FIELD, label: 'factor', type: 'number' }],
  }

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-script-settings-'))
  })

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
  })

  it('gives one member for the setting and no member for a standard field', async () => {
    const generated = await generate('Scale', scale, {
      props: { ...standardProps, factor: FACTOR_FIELD },
      stage: {},
    })
    expect(generated).toContain(
      `export interface Settings {\n  /** The field "factor" (${FACTOR_FIELD}). */\n  readonly factor: number | undefined\n}\n`,
    )
  })

  it('gives a type with no member for a stage type with only the standard fields', async () => {
    const flip = { id: STAGE, label: 'Flip', fields: standard }
    const generated = await generate('Flip', flip, { props: standardProps, stage: {} })
    expect(generated).toContain('export type Settings = Record<string, never>\n')
  })

  it('gives the type for a new sidecar with no prop map', async () => {
    const generated = await generate('Scale', scale, { stage: {} })
    expect(generated).toContain('export interface Settings {\n')
    expect(generated).toContain('  readonly factor: number | undefined\n}\n')
  })

  it('gives no type Settings for a script with no key stage', async () => {
    const generated = await generate('Scale', scale, { props: { ...standardProps, factor: FACTOR_FIELD } })
    expect(generated).not.toContain('Settings')
  })
})

describe('scriptTypesLines', () => {
  const file = (
    status: ScriptTypesResult['files'][number]['status'],
    added: string[] = [],
    removed: string[] = [],
  ) => ({
    file: 'Count.script.gen.ts',
    status,
    addedProps: added,
    removedProps: removed,
  })

  it('gives one line for each warning, each error, and each file that is not current', () => {
    const lines = scriptTypesLines({
      warnings: ['w'],
      errors: ['e'],
      files: [
        file('written', ['count']),
        file('changed', ['a'], ['b']),
        file('removed'),
        file('not-current', [], ['x']),
        file('current'),
      ],
    })
    expect(lines).toEqual([
      'wishem: warning: w',
      'wishem: error: e',
      'wishem: wrote Count.script.gen.ts: added count',
      'wishem: changed Count.script.gen.ts: added a, removed b',
      'wishem: removed Count.script.gen.ts',
      'wishem: Count.script.gen.ts is not current: removed x',
    ])
  })

  it('gives no text after the name when no prop changed', () => {
    expect(scriptTypesLines({ warnings: [], errors: [], files: [file('changed')] })).toEqual([
      'wishem: changed Count.script.gen.ts',
    ])
  })
})

describe('the types of an image-list prop', () => {
  interface Item {
    readonly image: string
    readonly candidate?: string
    readonly notes: Readonly<Record<string, string | number | boolean>>
  }
  interface Props {
    readonly images: readonly Item[] | undefined
  }

  it('accepts a list of items as a prop value', () => {
    expectTypeOf<readonly Item[]>().toExtend<PropValue>()
    const result: HandlerResult<Props> = { images: [{ image: 'H1', notes: { a: 1 } }] }
    expect(result.images).toHaveLength(1)
  })

  it('refuses a string for the list', () => {
    // @ts-expect-error -- `images` is a list of items
    const result = { start: () => ({ images: 'H1' }) } satisfies Script<Props>
    // @ts-expect-error -- an item needs `notes`
    const bare = { start: () => ({ images: [{ image: 'H1' }] }) } satisfies Script<Props>
    expect(result).toBeDefined()
    expect(bare).toBeDefined()
  })
})
