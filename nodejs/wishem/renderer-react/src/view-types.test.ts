// @vitest-environment node
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import {
  generateViewTypes,
  renderViewTypes,
  viewTypesLines,
  type ViewTypesFile,
  type ViewTypesResult,
} from './view-types.js'

const APP_BAR = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const TITLE = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const FIELD_A = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const FIELD_B = 'fld_0c44a1d2-6e3b-4f70-9a18-2b5d7c9e1f03'
const COMMAND = 'pnpm --filter my-product generate'

const SOURCE_FOLDER = fileURLToPath(new URL('./', import.meta.url))

/**
 * The errors of a type check of files that exist only in memory, in the folder of the source files.
 */
const typeErrors = (files: Record<string, string>): string[] => {
  const config = ts.getParsedCommandLineOfConfigFile(join(SOURCE_FOLDER, '..', 'tsconfig.json'), undefined, {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: (diagnostic) => {
      throw new Error(ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'))
    },
  })
  if (!config) {
    throw new Error('The config is not readable.')
  }
  const virtual = new Map(Object.entries(files).map(([name, text]) => [join(SOURCE_FOLDER, name), text]))
  const host = ts.createCompilerHost(config.options)
  const fileExists = host.fileExists.bind(host)
  const readFile = host.readFile.bind(host)
  host.fileExists = (file) => virtual.has(file) || fileExists(file)
  host.readFile = (file) => virtual.get(file) ?? readFile(file)
  const program = ts.createProgram([...virtual.keys()], { ...config.options, noEmit: true }, host)
  return ts
    .getPreEmitDiagnostics(program)
    .filter((diagnostic) => !diagnostic.file || virtual.has(diagnostic.file.fileName))
    .map((diagnostic) => ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'))
}

const definition = (id: string, label: string, ...fields: [string, string][]): ComponentTypeDefinition => ({
  id,
  label,
  fields: fields.map(([fieldId, fieldLabel]) => ({ id: fieldId, label: fieldLabel, type: 'string' })),
})

const appBar = (...labels: string[]) =>
  definition(
    APP_BAR,
    'AppBar',
    ...labels.map((label, index): [string, string] => [index === 0 ? TITLE : FIELD_B, label]),
  )

const EXPECTED_APP_BAR = `// Generated from AppBar.view.json and the definition of its component type. Do not edit.
// To write this file again: ${COMMAND}

import type { ViewTools } from '@thrashplay/wishem-renderer-react'

/** The values that \`wishem.setField\` takes for the component type "AppBar" (${APP_BAR}). */
export interface Values {
  /** The field "title" (${TITLE}). */
  readonly title: string
}

/** The fields of the component type "AppBar" (${APP_BAR}). */
export interface Props {
  /** The field "title" (${TITLE}). */
  readonly title: string | undefined
  /** Sends inputs for this component. */
  readonly wishem: ViewTools<Values>
}
`

const EXPECTED_EMPTY = `// Generated from Header.view.json and the definition of its component type. Do not edit.
// To write this file again: ${COMMAND}

import type { ViewTools } from '@thrashplay/wishem-renderer-react'

export type Values = object

export interface Props {
  /** Sends inputs for this component. */
  readonly wishem: ViewTools<Values>
}
`

describe('renderViewTypes', () => {
  it('gives the text of the design for the definition of AppBar', () => {
    expect(renderViewTypes('AppBar.view.json', APP_BAR, COMMAND, appBar('title'))).toBe(EXPECTED_APP_BAR)
  })

  it('gives the members of the prop map, with the current label in the comment', () => {
    const text = renderViewTypes('AppBar.view.json', APP_BAR, COMMAND, appBar('Heading'), { name: TITLE })
    expect(text).toContain(`/** The field "Heading" (${TITLE}). */\n  readonly name: string | undefined\n`)
    expect(text).not.toContain('readonly heading')
    expect(text).not.toContain('readonly title')
  })

  it('gives Props with only wishem, and Values with no member, when there is no definition', () => {
    expect(renderViewTypes('Header.view.json', APP_BAR, COMMAND)).toBe(EXPECTED_EMPTY)
  })

  it('gives the type of each field type', () => {
    const text = renderViewTypes('Task.view.json', APP_BAR, COMMAND, {
      id: APP_BAR,
      label: 'Task',
      fields: [
        { id: FIELD_A, label: 'Title', type: 'string' },
        { id: FIELD_B, label: 'Points', type: 'number' },
        { id: 'fld_5e6f7a8b-9c0d-4e1f-8a2b-4c5d6e7f8091', label: 'Done', type: 'boolean' },
      ],
    })
    const [values, props] = text.split('export interface Props')
    expect(values).toContain('readonly title: string\n')
    expect(values).toContain('readonly points: number\n')
    expect(values).toContain('readonly done: boolean\n')
    expect(props).toContain('readonly title: string | undefined\n')
    expect(props).toContain('readonly points: number | undefined\n')
    expect(props).toContain('readonly done: boolean | undefined\n')
    expect(props).toContain('readonly wishem: ViewTools<Values>\n')
  })

  describe('a bytes field and an asset field', () => {
    const IMAGE = 'fld_7a8b9c0d-1e2f-4a3b-8c4d-6e7f80910213'
    const pictureOf = (): ComponentTypeDefinition => ({
      id: APP_BAR,
      label: 'Picture',
      fields: [
        { id: FIELD_A, label: 'Bytes', type: 'bytes', accept: ['image/*'] },
        { id: IMAGE, label: 'Image', type: 'asset' },
      ],
    })

    it('gives a string in Values and a string or no value in Props', () => {
      const text = renderViewTypes('Picture.view.json', APP_BAR, COMMAND, pictureOf())
      const [values, props] = text.split('export interface Props')
      expect(values).toContain('readonly bytes: string\n')
      expect(values).toContain('readonly image: string\n')
      expect(props).toContain('readonly bytes: string | undefined\n')
      expect(props).toContain('readonly image: string | undefined\n')
    })

    it('gives no type that is a field type name, and no import of react', () => {
      const text = renderViewTypes('Picture.view.json', APP_BAR, COMMAND, pictureOf())
      expect(text).not.toMatch(/: (bytes|asset)\b/)
      expect(text).not.toContain("from 'react'")
    })

    it('gives a string for each bytes and asset member next to a ReactNode for a reference member', () => {
      const mixed = pictureOf()
      mixed.fields.push({ id: 'fld_8b9c0d1e-2f3a-4b4c-9d5e-7f8091021324', label: 'Next', type: 'reference' })
      const text = renderViewTypes('Picture.view.json', APP_BAR, COMMAND, mixed)
      const [values, props] = text.split('export interface Props')
      expect(text).toContain("import type { ReactNode } from 'react'\n")
      expect(values).toContain('readonly bytes: string\n')
      expect(values).toContain('readonly image: string\n')
      expect(values).toContain('readonly next: string\n')
      expect(props).toContain('readonly bytes: string | undefined\n')
      expect(props).toContain('readonly image: string | undefined\n')
      expect(props).toContain('readonly next: ReactNode\n')
    })
  })

  describe('a component field', () => {
    const TARGET = 'fld_9a0b1c2d-3e4f-4a5b-8c6d-7e8f90a1b2c3'
    const targetOf = (): ComponentTypeDefinition => ({
      id: APP_BAR,
      label: 'Target',
      fields: [{ id: TARGET, label: 'Target', type: 'component' }],
    })

    it('gives a string or no value in Props and a string in Values', () => {
      const text = renderViewTypes('Target.view.json', APP_BAR, COMMAND, targetOf())
      const [values, props] = text.split('export interface Props')
      expect(values).toContain('readonly target: string\n')
      expect(props).toContain('readonly target: string | undefined\n')
    })

    it('gives no type that is a field type name, and no import of react', () => {
      const text = renderViewTypes('Target.view.json', APP_BAR, COMMAND, targetOf())
      expect(text).not.toMatch(/: component\b/)
      expect(text).not.toContain("from 'react'")
    })
  })

  describe('a reference field', () => {
    const NEXT = 'fld_6f7a8b9c-0d1e-4f2a-9b3c-5d6e7f809102'
    const list = (): ComponentTypeDefinition => ({
      id: APP_BAR,
      label: 'List',
      fields: [
        { id: FIELD_A, label: 'Title', type: 'string' },
        { id: NEXT, label: 'First', type: 'reference' },
      ],
    })

    it('gives a ReactNode in Props and a string in Values, with the comment of the field', () => {
      const text = renderViewTypes('List.view.json', APP_BAR, COMMAND, list())
      const [values, props] = text.split('export interface Props')
      expect(values).toContain(`/** The field "First" (${NEXT}). */\n  readonly first: string\n`)
      expect(props).toContain(
        `/** The picture of the entity that the field "First" (${NEXT}) names. */\n  readonly first: ReactNode\n`,
      )
      expect(props).toContain('readonly title: string | undefined\n')
    })

    it('imports ReactNode from react', () => {
      const text = renderViewTypes('List.view.json', APP_BAR, COMMAND, list())
      expect(text).toContain("import type { ReactNode } from 'react'\n")
      expect(text).toContain("import type { ViewTools } from '@thrashplay/wishem-renderer-react'\n")
    })

    it('gives no import of react for a definition with no reference field', () => {
      expect(renderViewTypes('AppBar.view.json', APP_BAR, COMMAND, appBar('title'))).not.toContain("from 'react'")
      expect(renderViewTypes('Header.view.json', APP_BAR, COMMAND)).not.toContain("from 'react'")
    })

    describe('a reference-list field', () => {
      const STEPS = 'fld_7a8b9c0d-1e2f-4a3b-8c4d-6e7f80910213'
      const steps = (): ComponentTypeDefinition => ({
        id: APP_BAR,
        label: 'Steps',
        fields: [{ id: STEPS, label: 'Steps', type: 'reference-list' }],
      })

      it('gives a list of ReactNode in Props and a list of strings in Values, with the comment of the field', () => {
        const text = renderViewTypes('Steps.view.json', APP_BAR, COMMAND, steps())
        const [values, props] = text.split('export interface Props')
        expect(values).toContain(`/** The field "Steps" (${STEPS}). */\n  readonly steps: readonly string[]\n`)
        expect(props).toContain(
          `/** The pictures of the entities that the field "Steps" (${STEPS}) names, in the order of the list. */\n  readonly steps: readonly ReactNode[] | undefined\n`,
        )
      })

      it('imports ReactNode when the only other field is a list', () => {
        expect(renderViewTypes('Steps.view.json', APP_BAR, COMMAND, steps())).toContain(
          "import type { ReactNode } from 'react'\n",
        )
      })

      it('gives each field type its own member', () => {
        const text = renderViewTypes('All.view.json', APP_BAR, COMMAND, {
          id: APP_BAR,
          label: 'All',
          fields: [
            { id: FIELD_A, label: 'Title', type: 'string' },
            { id: NEXT, label: 'Next', type: 'reference' },
            { id: STEPS, label: 'Steps', type: 'reference-list' },
          ],
        })
        expect(text).toContain('readonly title: string | undefined\n')
        expect(text).toContain('readonly next: ReactNode\n')
        expect(text).toContain('readonly steps: readonly ReactNode[] | undefined\n')
      })
    })

    describe('an asset-list field', () => {
      const FRAMES = 'fld_8b9c0d1e-2f3a-4b4c-9d5e-7f8091a2b3c4'
      const frames = (): ComponentTypeDefinition => ({
        id: APP_BAR,
        label: 'Frames',
        fields: [
          { id: FIELD_A, label: 'Title', type: 'string' },
          { id: FRAMES, label: 'Frames', type: 'asset-list' },
        ],
      })

      it('gives a list of strings in Props and in Values, and no import of ReactNode', () => {
        const text = renderViewTypes('Frames.view.json', APP_BAR, COMMAND, frames())
        const [values, props] = text.split('export interface Props')
        expect(values).toContain(`/** The field "Frames" (${FRAMES}). */\n  readonly frames: readonly string[]\n`)
        expect(props).toContain(
          `/** The field "Frames" (${FRAMES}). */\n  readonly frames: readonly string[] | undefined\n`,
        )
        expect(text).not.toContain('ReactNode')
      })
    })

    describe('a component-list field', () => {
      const STAGES = 'fld_8b9c0d1e-2f3a-4b4c-9d5e-7f8091a2b3c4'

      it('gives a list of strings in Props and in Values, and no import of ReactNode', () => {
        const text = renderViewTypes('Stages.view.json', APP_BAR, COMMAND, {
          id: APP_BAR,
          label: 'Pipeline',
          fields: [{ id: STAGES, label: 'stages', type: 'component-list' }],
        })
        const [values, props] = text.split('export interface Props')
        expect(values).toContain('  readonly stages: readonly string[]\n')
        expect(props).toContain('  readonly stages: readonly string[] | undefined\n')
        expect(text).not.toContain('ReactNode')
      })
    })

    describe('an image-list field', () => {
      const IMAGES = 'fld_9d0e1f2a-3b4c-4d5e-8f6a-7b8c9d0e1f2a'
      const ITEM =
        '{ readonly image: string; readonly candidate?: string; readonly notes: Readonly<Record<string, string | number | boolean>> }'
      const gallery = (): ComponentTypeDefinition => ({
        id: APP_BAR,
        label: 'Gallery',
        fields: [
          { id: FIELD_A, label: 'Title', type: 'string' },
          { id: IMAGES, label: 'Images', type: 'image-list' },
        ],
      })

      it('gives a list of items in Props and in Values, and no import of ReactNode', () => {
        const text = renderViewTypes('Gallery.view.json', APP_BAR, COMMAND, gallery())
        const [values, props] = text.split('export interface Props')
        expect(values).toContain(`/** The field "Images" (${IMAGES}). */\n  readonly images: readonly ${ITEM}[]\n`)
        expect(props).toContain(
          `/** The field "Images" (${IMAGES}). */\n  readonly images: readonly ${ITEM}[] | undefined\n`,
        )
        expect(text).not.toContain('ReactNode')
        expect(text.match(/^import .*$/gm)).toEqual([
          "import type { ViewTools } from '@thrashplay/wishem-renderer-react'",
        ])
      })

      it('gives a setField that takes a list of items and refuses a hash', () => {
        const check = `import type { Props } from './virtual.view.gen.js'

export const check = ({ wishem }: Props) => {
  void wishem.setField('images', [{ image: 'sha256-00', notes: {} }])
  // @ts-expect-error The field takes a list of items.
  void wishem.setField('images', 'sha256-00')
}
`
        const generated = renderViewTypes('Gallery.view.json', APP_BAR, COMMAND, gallery())
        expect(typeErrors({ 'virtual.view.gen.ts': generated, 'virtual-check.ts': check })).toEqual([])
      }, 30_000) // A full program build is slow on a loaded CI runner.
    })

    it('names the field in the added props', async () => {
      const dir = mkdtempSync(join(tmpdir(), 'wishem-ref-'))
      try {
        writeFileSync(join(dir, 'List.view.json'), JSON.stringify({ kind: 'react', componentType: APP_BAR }))
        const result = await generateViewTypes({ definitions: [list()], views: dir, command: COMMAND })
        expect(result.files[0]?.addedProps).toEqual(['title', 'first'])
      } finally {
        rmSync(dir, { recursive: true })
      }
    })
  })

  it('gives one member for each field, in the order of the definition', () => {
    const text = renderViewTypes('AppBar.view.json', APP_BAR, COMMAND, appBar('title', 'subtitle'))
    expect(text).toBe(
      EXPECTED_APP_BAR.replace(
        '  readonly title: string\n',
        `  readonly title: string\n  /** The field "subtitle" (${FIELD_B}). */\n  readonly subtitle: string\n`,
      ).replace(
        '  readonly title: string | undefined\n',
        `  readonly title: string | undefined\n  /** The field "subtitle" (${FIELD_B}). */\n  readonly subtitle: string | undefined\n`,
      ),
    )
  })

  it('escapes the end of a comment in a label', () => {
    const text = renderViewTypes(
      'AppBar.view.json',
      APP_BAR,
      COMMAND,
      definition(APP_BAR, 'App */ Bar', [TITLE, 'a */ b']),
    )
    expect(text).toContain('"App *\\/ Bar"')
    expect(text).toContain('"a *\\/ b"')
    expect(text).not.toContain('*/ ')
  })

  it('gives a Props type with only the member wishem when there is no definition', () => {
    const text = renderViewTypes('Header.view.json', APP_BAR, COMMAND)
    expect(text).toContain('export type Values = object')
    expect(text).toContain('export interface Props {')
    expect(text.match(/readonly /g)).toHaveLength(1)
    expect(text).toContain('readonly wishem: ViewTools<Values>')
  })
})

describe('generateViewTypes', () => {
  let views = ''

  const MAP = { title: TITLE }
  const COLOR_TYPE = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
  const COLOR = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'
  const color = (): ComponentTypeDefinition => definition(COLOR_TYPE, 'Color', [COLOR, 'color'])

  const sidecar = (name: string, content: unknown = { kind: 'react', componentType: APP_BAR, props: MAP }) => {
    writeFileSync(join(views, `${name}.view.json`), typeof content === 'string' ? content : JSON.stringify(content))
  }
  /**
   * A sidecar with no prop map.
   */
  const bare = (name: string, kind = 'react', componentType = APP_BAR) => {
    sidecar(name, { kind, componentType })
  }
  const generated = (name: string) => join(views, `${name}.view.gen.ts`)
  const text = (name: string) => readFileSync(join(views, `${name}.view.json`), 'utf8')
  const run = (definitions: ComponentTypeDefinition[], check = false) =>
    generateViewTypes({ definitions, views, command: COMMAND, check })
  const entry = (
    file: string,
    status: ViewTypesFile['status'],
    addedProps: string[] = [],
    removedProps: string[] = [],
  ) => ({ file, status, addedProps, removedProps })

  beforeEach(() => {
    views = mkdtempSync(join(tmpdir(), 'wishem-view-types-'))
  })

  afterEach(() => {
    rmSync(views, { recursive: true, force: true })
  })

  it('gives one error that names a views folder that does not exist', async () => {
    const missing = join(views, 'typo')
    const result = await generateViewTypes({ definitions: [appBar('title')], views: missing, command: COMMAND })
    expect(result.files).toEqual([])
    expect(result.errors).toHaveLength(1)
    expect(result.errors[0]).toContain(`${missing}: the views folder cannot be read`)
  })

  it('writes a file on a first run', async () => {
    sidecar('AppBar')
    const result = await run([appBar('title')])
    expect(result.files).toEqual([
      entry('AppBar.view.gen.ts', 'written', ['title']),
      entry('AppBar.view.json', 'current'),
    ])
    expect(result.errors).toEqual([])
    expect(readFileSync(generated('AppBar'), 'utf8')).toBe(EXPECTED_APP_BAR)
  })

  it('names the command of the caller in the header of each file that it writes', async () => {
    sidecar('AppBar')
    sidecar('Header', { kind: 'react', componentType: 'ct_cccccccc-0000-4000-8000-000000000003', props: {} })
    await generateViewTypes({ definitions: [appBar('title')], views, command: 'pnpm --filter other-product regen' })
    for (const name of ['AppBar', 'Header']) {
      expect(readFileSync(generated(name), 'utf8')).toContain(
        '// To write this file again: pnpm --filter other-product regen\n',
      )
    }
  })

  it('finds a file that names a different command not current', async () => {
    sidecar('AppBar')
    await run([appBar('title')])
    const result = await generateViewTypes({
      definitions: [appBar('title')],
      views,
      command: 'pnpm --filter other-product regen',
      check: true,
    })
    expect(result.files.map((file) => file.status)).toEqual(['not-current', 'current'])
  })

  it('reads the names of a generated file that has no end of Props', async () => {
    sidecar('AppBar')
    writeFileSync(generated('AppBar'), 'export interface Props {\n  readonly title: string | undefined\n')
    const result = await run([appBar('title')])
    expect(result.files).toContainEqual(entry('AppBar.view.gen.ts', 'changed'))
  })

  it('writes nothing on a second run, and keeps the file time', async () => {
    sidecar('AppBar')
    await run([appBar('title')])
    const old = new Date('2020-01-01T00:00:00Z')
    utimesSync(generated('AppBar'), old, old)
    const result = await run([appBar('title')])
    expect(result.files).toEqual([entry('AppBar.view.gen.ts', 'current'), entry('AppBar.view.json', 'current')])
    expect(statSync(generated('AppBar')).mtimeMs).toBe(old.getTime())
  })

  it('names only field props of a file of the old form that has no wishem', async () => {
    sidecar('AppBar')
    writeFileSync(
      generated('AppBar'),
      '// Generated\nexport interface Props {\n  readonly title: string | undefined\n}\n',
    )
    const result = await run([appBar('title')])
    expect(result.files[0]).toMatchObject({ status: 'changed', addedProps: [], removedProps: [] })
  })

  it('removes a generated file that has no sidecar', async () => {
    writeFileSync(generated('Header'), renderViewTypes('Header.view.json', APP_BAR, COMMAND, appBar('title')))
    const result = await run([appBar('title')])
    expect(result.files).toEqual([entry('Header.view.gen.ts', 'removed', [], ['title'])])
    expect(existsSync(generated('Header'))).toBe(false)
  })

  describe('the prop map of a new sidecar', () => {
    it.each(['react', 'pixi', 'godot'])('writes the map of a sidecar of the kind %s', async (kind) => {
      sidecar('ClearColor', { note: 'keep', kind, componentType: COLOR_TYPE, other: [1] })
      const result = await run([color()])
      expect(text('ClearColor')).toBe(
        `{\n  "note": "keep",\n  "kind": "${kind}",\n  "componentType": "${COLOR_TYPE}",\n  "other": [\n    1\n  ],\n  "props": {\n    "color": "${COLOR}"\n  }\n}\n`,
      )
      expect(result.errors).toEqual([])
      expect(result.files.find((file) => file.file === 'ClearColor.view.json')).toEqual(
        entry('ClearColor.view.json', 'changed', ['color']),
      )
      expect(existsSync(generated('ClearColor'))).toBe(kind === 'react')
      expect(result.files.some((file) => file.file === 'ClearColor.view.gen.ts')).toBe(kind === 'react')
    })

    it('writes the map and the generated file of the app bar, in the order of the files', async () => {
      bare('Header')
      const result = await run([appBar('title')])
      expect(text('Header')).toBe(
        `{\n  "kind": "react",\n  "componentType": "${APP_BAR}",\n  "props": {\n    "title": "${TITLE}"\n  }\n}\n`,
      )
      expect(result.files).toEqual([
        entry('Header.view.gen.ts', 'written', ['title']),
        entry('Header.view.json', 'changed', ['title']),
      ])
      expect(viewTypesLines(result)).toEqual([
        'wishem: wrote Header.view.gen.ts: added title',
        'wishem: changed Header.view.json: added title',
      ])
    })

    it('gives one name for each field, in the order of the fields', async () => {
      bare('Header')
      await run([appBar('title', 'sub title')])
      const { props } = JSON.parse(text('Header')) as { props: Record<string, string> }
      expect(props).toEqual({ title: TITLE, subTitle: FIELD_B })
      expect(Object.keys(props)).toEqual(['title', 'subTitle'])
    })

    it('changes no file on a second run, and gives the sidecar as current', async () => {
      bare('Header')
      await run([appBar('title')])
      const before = text('Header')
      const old = new Date('2020-01-01T00:00:00Z')
      utimesSync(join(views, 'Header.view.json'), old, old)
      const result = await run([appBar('title')])
      expect(result.files).toEqual([entry('Header.view.gen.ts', 'current'), entry('Header.view.json', 'current')])
      expect(text('Header')).toBe(before)
      expect(statSync(join(views, 'Header.view.json')).mtimeMs).toBe(old.getTime())
    })

    it('gives the name of a label that has the form of a name', async () => {
      bare('Header')
      await run([appBar('maxHealth')])
      expect(JSON.parse(text('Header'))).toMatchObject({ props: { maxHealth: TITLE } })
    })
  })

  describe('a prop map that exists', () => {
    it('does not change after a new label, and the label is only in the comment', async () => {
      sidecar('AppBar')
      await run([appBar('title')])
      const before = text('AppBar')
      const result = await run([appBar('heading')])
      expect(text('AppBar')).toBe(before)
      expect(result.errors).toEqual([])
      expect(result.warnings).toEqual([])
      expect(result.files).toEqual([entry('AppBar.view.gen.ts', 'changed'), entry('AppBar.view.json', 'current')])
      expect(viewTypesLines(result)).toEqual(['wishem: changed AppBar.view.gen.ts'])
      const generatedText = readFileSync(generated('AppBar'), 'utf8')
      expect(generatedText).toContain(`/** The field "heading" (${TITLE}). */\n  readonly title: string | undefined\n`)
      expect(generatedText).not.toContain('readonly heading')
    })

    it('does not change after a new field, and warns about the field', async () => {
      sidecar('AppBar')
      await run([appBar('title')])
      const before = text('AppBar')
      const result = await run([appBar('title', 'subtitle')])
      expect(text('AppBar')).toBe(before)
      expect(result.errors).toEqual([])
      expect(result.warnings).toEqual([
        `AppBar.view.json: the field ${FIELD_B} ("subtitle") of the component type ${APP_BAR} has no name in the prop map, so the view does not get it. Add a name to "props" to give it to the view.`,
      ])
      expect(result.files).toEqual([entry('AppBar.view.gen.ts', 'current'), entry('AppBar.view.json', 'current')])
      expect(readFileSync(generated('AppBar'), 'utf8')).not.toContain('subtitle')
    })

    it('does not change after a removed field, and warns about the name', async () => {
      sidecar('AppBar', { kind: 'react', componentType: APP_BAR, props: { title: TITLE, subtitle: FIELD_B } })
      const before = text('AppBar')
      const result = await run([appBar('title')])
      expect(text('AppBar')).toBe(before)
      expect(result.errors).toEqual([])
      expect(result.warnings).toEqual([
        `AppBar.view.json: the prop "subtitle" names the field ${FIELD_B}, which the component type ${APP_BAR} does not have, so the type Props has no member for it`,
      ])
      const generatedText = readFileSync(generated('AppBar'), 'utf8')
      expect(generatedText).not.toContain('subtitle')
      expect(generatedText).toContain('readonly title: string | undefined')
    })

    it('gives the warnings of unnamed fields before the warnings of names with no field', async () => {
      const gone = 'fld_00000000-0000-4000-8000-000000000000'
      sidecar('AppBar', { kind: 'react', componentType: APP_BAR, props: { gone } })
      const result = await run([appBar('title')])
      expect(result.warnings).toHaveLength(2)
      expect(result.warnings[0]).toContain('has no name in the prop map')
      expect(result.warnings[1]).toContain(`the prop "gone" names the field ${gone}`)
    })

    it('writes the members of Props and Values in the order of the map', async () => {
      sidecar('AppBar', { kind: 'react', componentType: APP_BAR, props: { sub: FIELD_B, title: TITLE } })
      await run([appBar('Heading', 'Subheading')])
      const [values, props] = readFileSync(generated('AppBar'), 'utf8').split('export interface Props')
      const order = (part: string) => [...part.matchAll(/readonly (\w+):/g)].map((match) => match[1])
      expect(order(values)).toEqual(['sub', 'title'])
      expect(order(props)).toEqual(['sub', 'title', 'wishem'])
      expect(values).toContain(`/** The field "Subheading" (${FIELD_B}). */\n  readonly sub: string\n`)
      expect(values).toContain(`/** The field "Heading" (${TITLE}). */\n  readonly title: string\n`)
    })

    it('gives two members for two names of one field', async () => {
      sidecar('AppBar', { kind: 'react', componentType: APP_BAR, props: { title: TITLE, heading: TITLE } })
      await run([appBar('title')])
      const generatedText = readFileSync(generated('AppBar'), 'utf8')
      expect(generatedText).toContain('readonly title: string | undefined')
      expect(generatedText).toContain('readonly heading: string | undefined')
    })

    it('gives no error for labels that give no usable name', async () => {
      sidecar('AppBar')
      for (const bad of [
        definition(APP_BAR, 'AppBar', [TITLE, 'Max health'], [FIELD_B, 'max-health']),
        definition(APP_BAR, 'AppBar', [TITLE, '2nd line']),
        definition(APP_BAR, 'AppBar', [TITLE, 'Wishem']),
        definition(APP_BAR, 'AppBar', [TITLE, '???']),
      ]) {
        const result = await run([bad])
        expect(result.errors).toEqual([])
        expect(result.files.map((file) => file.file)).toEqual(['AppBar.view.gen.ts', 'AppBar.view.json'])
        expect(readFileSync(generated('AppBar'), 'utf8')).toContain('readonly title: string | undefined')
      }
    })
  })

  describe('a prop map that is not correct', () => {
    it.each([
      ['an array', []],
      ['null', null],
      ['a name that starts with a digit', { '2ndLine': TITLE }],
      ['a name with an underscore', { max_health: TITLE }],
      ['an empty name', { '': TITLE }],
      ['a value that is not text', { title: 3 }],
    ])('gives an error for %s, and writes no file for the sidecar', async (_name, props) => {
      sidecar('AppBar', { kind: 'react', componentType: APP_BAR, props })
      const before = text('AppBar')
      const result = await run([appBar('title')])
      expect(result.errors).toEqual(['AppBar.view.json: the entry "props" is not a map from names to field IDs'])
      expect(result.files).toEqual([])
      expect(existsSync(generated('AppBar'))).toBe(false)
      expect(text('AppBar')).toBe(before)
    })

    it('keeps the generated file of the sidecar', async () => {
      sidecar('AppBar')
      await run([appBar('title')])
      sidecar('AppBar', { kind: 'react', componentType: APP_BAR, props: [] })
      const result = await run([appBar('title')])
      expect(result.errors).toHaveLength(1)
      expect(result.files).toEqual([])
      expect(readFileSync(generated('AppBar'), 'utf8')).toBe(EXPECTED_APP_BAR)
    })

    it.each(['wishem', 'key'])('gives an error for the reserved name %s in a react map', async (name) => {
      sidecar('AppBar', { kind: 'react', componentType: APP_BAR, props: { [name]: TITLE } })
      const result = await run([appBar('title')])
      expect(result.errors).toHaveLength(1)
      expect(result.errors[0]).toContain('AppBar.view.json')
      expect(result.errors[0]).toContain(`"${name}"`)
      expect(result.errors[0]).toContain('reserved')
      expect(existsSync(generated('AppBar'))).toBe(false)
    })

    it('gives no error for a reserved name in the map of a pixi sidecar', async () => {
      sidecar('ClearColor', { kind: 'pixi', componentType: COLOR_TYPE, props: { key: COLOR } })
      const result = await run([color()])
      expect(result.errors).toEqual([])
    })
  })

  describe('a prop map of a sidecar of another kind', () => {
    it('warns about a field that the map does not name, and writes no generated file', async () => {
      sidecar('ClearColor', { kind: 'pixi', componentType: COLOR_TYPE, props: {} })
      const result = await run([color()])
      expect(result.warnings).toHaveLength(1)
      expect(result.warnings[0]).toContain(`the field ${COLOR} ("color")`)
      expect(result.files).toEqual([entry('ClearColor.view.json', 'current')])
      expect(existsSync(generated('ClearColor'))).toBe(false)
    })

    it('removes the generated file of a sidecar of another kind that has a map', async () => {
      sidecar('ClearColor', { kind: 'pixi', componentType: COLOR_TYPE, props: { color: COLOR } })
      writeFileSync(generated('ClearColor'), renderViewTypes('ClearColor.view.json', COLOR_TYPE, COMMAND, color()))
      const result = await run([color()])
      expect(existsSync(generated('ClearColor'))).toBe(false)
      expect(result.files).toEqual([
        entry('ClearColor.view.gen.ts', 'removed', [], ['color']),
        entry('ClearColor.view.json', 'current'),
      ])
    })

    it('gives no file to a sidecar of an unknown kind that has a map', async () => {
      sidecar('AppBar', { kind: 'vue', componentType: APP_BAR, props: MAP })
      const result = await run([appBar('title')])
      expect(result.errors).toEqual([])
      expect(result.warnings).toEqual([])
      expect(existsSync(generated('AppBar'))).toBe(false)
    })
  })

  describe('a component type that has no definition', () => {
    it('writes an empty type and no map, and warns once', async () => {
      bare('Header')
      const before = text('Header')
      const result = await run([])
      expect(result.errors).toEqual([])
      expect(result.warnings).toHaveLength(1)
      expect(result.warnings[0]).toContain('Header.view.json')
      expect(result.warnings[0]).toContain(APP_BAR)
      expect(text('Header')).toBe(before)
      expect(readFileSync(generated('Header'), 'utf8')).toBe(EXPECTED_EMPTY)
      expect(result.files.map((file) => file.file)).toEqual(['Header.view.gen.ts'])
    })

    it('writes no map and warns once for a sidecar of the kind pixi', async () => {
      bare('ClearColor', 'pixi', COLOR_TYPE)
      const before = text('ClearColor')
      const result = await run([])
      expect(result.warnings).toHaveLength(1)
      expect(result.warnings[0]).toContain('ClearColor.view.json')
      expect(text('ClearColor')).toBe(before)
      expect(result.files).toEqual([])
    })

    it('gives no warning for a sidecar of the kind pixi that has a map', async () => {
      sidecar('ClearColor', { kind: 'pixi', componentType: COLOR_TYPE, props: { color: COLOR } })
      const result = await run([])
      expect(result.warnings).toEqual([])
      expect(result.errors).toEqual([])
    })

    it('writes the map when the definition is added later', async () => {
      bare('Header')
      await run([])
      const result = await run([appBar('title')])
      expect(result.warnings).toEqual([])
      expect(JSON.parse(text('Header'))).toMatchObject({ props: MAP })
      expect(readFileSync(generated('Header'), 'utf8')).toBe(
        EXPECTED_APP_BAR.replace('AppBar.view.json', 'Header.view.json'),
      )
    })
  })

  describe('a label that gives no usable name in a new prop map', () => {
    const expectNothingWritten = (name: string, before: string) => {
      expect(text(name)).toBe(before)
      expect(existsSync(generated(name))).toBe(false)
    }

    it('gives an error for two labels with one name', async () => {
      bare('AppBar')
      const before = text('AppBar')
      const bad = definition(APP_BAR, 'AppBar', [FIELD_A, 'Max health'], [FIELD_B, 'max-health'])
      const result = await run([bad])
      expect(result.errors).toEqual([
        `AppBar.view.json: the fields ${FIELD_A} and ${FIELD_B} of the component type ${APP_BAR} give the same name "maxHealth"`,
      ])
      expect(result.files).toEqual([])
      expectNothingWritten('AppBar', before)
    })

    it('gives an error for a name that starts with a digit', async () => {
      bare('AppBar')
      const before = text('AppBar')
      const result = await run([definition(APP_BAR, 'AppBar', [FIELD_A, '2nd line'])])
      expect(result.errors).toHaveLength(1)
      for (const part of ['AppBar.view.json', APP_BAR, FIELD_A]) {
        expect(result.errors[0]).toContain(part)
      }
      expectNothingWritten('AppBar', before)
    })

    it('gives an error for a reserved name', async () => {
      bare('AppBar')
      const before = text('AppBar')
      const result = await run([definition(APP_BAR, 'AppBar', [FIELD_A, 'Wishem'])])
      expect(result.errors).toHaveLength(1)
      for (const part of ['AppBar.view.json', APP_BAR, FIELD_A, '"wishem"', 'reserved']) {
        expect(result.errors[0]).toContain(part)
      }
      expect(result.files).toEqual([])
      expectNothingWritten('AppBar', before)
    })

    it('gives an error for the label Key', async () => {
      bare('AppBar')
      const result = await run([definition(APP_BAR, 'AppBar', [FIELD_A, 'Key'])])
      expect(result.errors).toHaveLength(1)
      expect(result.errors[0]).toContain('"key"')
    })

    it('gives one error for each label that gives no usable name', async () => {
      bare('AppBar')
      const result = await run([definition(APP_BAR, 'AppBar', [FIELD_A, '2nd line'], [FIELD_B, '--'])])
      expect(result.errors).toHaveLength(2)
      expect(result.errors[0]).toContain(FIELD_A)
      expect(result.errors[1]).toContain(FIELD_B)
    })

    it('gives an error for an empty name', async () => {
      bare('AppBar')
      const before = text('AppBar')
      const result = await run([definition(APP_BAR, 'AppBar', [FIELD_A, '--'])])
      expect(result.errors).toEqual([
        `AppBar.view.json: the label of the field ${FIELD_A} of the component type ${APP_BAR} gives an empty name`,
      ])
      expectNothingWritten('AppBar', before)
    })

    it('gives the error and writes no file for a sidecar of the kind pixi', async () => {
      bare('ClearColor', 'pixi', APP_BAR)
      const before = text('ClearColor')
      const result = await run([definition(APP_BAR, 'AppBar', [FIELD_A, '--'])])
      expect(result.errors).toHaveLength(1)
      expect(text('ClearColor')).toBe(before)
    })

    it('keeps the generated file of a sidecar that has an error', async () => {
      sidecar('AppBar')
      await run([appBar('title')])
      bare('AppBar')
      const result = await run([definition(APP_BAR, 'AppBar', [FIELD_A, 'a b'], [FIELD_B, 'A-B'])])
      expect(result.errors).toHaveLength(1)
      expect(readFileSync(generated('AppBar'), 'utf8')).toBe(EXPECTED_APP_BAR)
    })
  })

  describe('a sidecar that changes while the generator runs', () => {
    const edited = `{ "kind": "react", "componentType": "${APP_BAR}", "note": "edit" }\n`

    it('is not written, and gives the error', async () => {
      bare('Header')
      const result = await generateViewTypes({
        definitions: [appBar('title')],
        views,
        command: COMMAND,
        beforeSidecarWrite: (file) => {
          writeFileSync(join(views, file), edited)
        },
      })
      expect(text('Header')).toBe(edited)
      expect(result.errors).toEqual([
        'Header.view.json: the file changed while the generator ran, so the prop map is not written',
      ])
      expect(existsSync(generated('Header'))).toBe(false)
      expect(result.files).toEqual([])
    })

    it('is not written, and gives the error, when the file cannot be read again', async () => {
      bare('Header')
      const result = await generateViewTypes({
        definitions: [appBar('title')],
        views,
        command: COMMAND,
        beforeSidecarWrite: (file) => {
          rmSync(join(views, file))
          mkdirSync(join(views, file))
        },
      })
      expect(result.errors).toHaveLength(1)
      expect(result.errors[0]).toContain('Header.view.json: the file cannot be written')
      expect(existsSync(generated('Header'))).toBe(false)
      expect(result.files).toEqual([])
    })

    it('is written by the next run', async () => {
      bare('Header')
      await generateViewTypes({
        definitions: [appBar('title')],
        views,
        command: COMMAND,
        beforeSidecarWrite: (file) => {
          writeFileSync(join(views, file), edited)
        },
      })
      const result = await run([appBar('title')])
      expect(result.errors).toEqual([])
      expect(JSON.parse(text('Header'))).toMatchObject({ note: 'edit', props: MAP })
    })
  })

  it('gives an error for a sidecar that is not valid JSON, and writes the other files', async () => {
    sidecar('Broken', '{ not json')
    sidecar('AppBar')
    const result = await run([appBar('title')])
    expect(result.errors).toHaveLength(1)
    expect(result.errors[0]).toContain('Broken.view.json')
    expect(result.files.map((file) => file.file)).toEqual(['AppBar.view.gen.ts', 'AppBar.view.json'])
    expect(existsSync(generated('Broken'))).toBe(false)
  })

  it('gives an error that says the file cannot be read for a sidecar that is not a file', async () => {
    mkdirSync(join(views, 'Dir.view.json'))
    const result = await run([appBar('title')])
    expect(result.errors).toHaveLength(1)
    expect(result.errors[0]).toContain('Dir.view.json: the file cannot be read')
  })

  it('keeps the generated file of a sidecar that cannot be read', async () => {
    mkdirSync(join(views, 'Dir.view.json'))
    writeFileSync(generated('Dir'), 'old text')
    const result = await run([appBar('title')])
    expect(readFileSync(generated('Dir'), 'utf8')).toBe('old text')
    expect(result.files).toEqual([])
  })

  it('keeps the generated file of a sidecar that is not valid JSON', async () => {
    sidecar('AppBar')
    await run([appBar('title')])
    sidecar('AppBar', '{ not json')
    const result = await run([appBar('title')])
    expect(result.errors).toHaveLength(1)
    expect(result.files).toEqual([])
    expect(readFileSync(generated('AppBar'), 'utf8')).toBe(EXPECTED_APP_BAR)
  })

  it('keeps the generated file of a sidecar that has no componentType', async () => {
    sidecar('AppBar')
    await run([appBar('title')])
    sidecar('AppBar', { kind: 'react' })
    const result = await run([appBar('title')])
    expect(result.errors).toHaveLength(1)
    expect(result.files).toEqual([])
    expect(readFileSync(generated('AppBar'), 'utf8')).toBe(EXPECTED_APP_BAR)
  })

  it('lists the files in the order of their names', async () => {
    sidecar('Zed')
    writeFileSync(generated('Alpha'), 'export type Props = object\n')
    const result = await run([appBar('title')])
    expect(result.files.map((file) => [file.file, file.status])).toEqual([
      ['Alpha.view.gen.ts', 'removed'],
      ['Zed.view.gen.ts', 'written'],
      ['Zed.view.json', 'current'],
    ])
  })

  it('gives an error for a generated file that cannot be read when it checks', async () => {
    sidecar('AppBar')
    mkdirSync(generated('AppBar'))
    const result = await run([appBar('title')], true)
    expect(result.errors).toHaveLength(1)
    expect(result.errors[0]).toContain('AppBar.view.gen.ts')
    expect(result.files).toEqual([entry('AppBar.view.json', 'current')])
  })

  it('gives an error for a sidecar with no componentType', async () => {
    sidecar('AppBar', { kind: 'react' })
    const result = await run([appBar('title')])
    expect(result.errors).toEqual(['AppBar.view.json: the sidecar needs a "kind" and a "componentType" that are text'])
  })

  describe('with check', () => {
    it('changes no file and finds a file that is not current', async () => {
      sidecar('AppBar')
      await run([appBar('title')])
      const result = await run([appBar('heading')], true)
      expect(result.files).toEqual([entry('AppBar.view.gen.ts', 'not-current'), entry('AppBar.view.json', 'current')])
      expect(readFileSync(generated('AppBar'), 'utf8')).toBe(EXPECTED_APP_BAR)
    })

    it('does not write a missing file', async () => {
      sidecar('AppBar')
      const result = await run([appBar('title')], true)
      expect(result.files[0]?.status).toBe('not-current')
      expect(existsSync(generated('AppBar'))).toBe(false)
    })

    it('does not remove a file that has no sidecar', async () => {
      writeFileSync(generated('Header'), 'export type Props = object\n')
      const result = await run([], true)
      expect(result.files[0]).toMatchObject({ file: 'Header.view.gen.ts', status: 'not-current' })
      expect(existsSync(generated('Header'))).toBe(true)
    })

    it('finds each file current', async () => {
      sidecar('AppBar')
      await run([appBar('title')])
      const result = await run([appBar('title')], true)
      expect(result.files.map((file) => file.status)).toEqual(['current', 'current'])
    })

    it('finds a sidecar with no map not current, and changes no file', async () => {
      bare('Footer')
      const before = text('Footer')
      const result = await run([appBar('heading')], true)
      expect(result.files).toEqual([
        entry('Footer.view.gen.ts', 'not-current', ['heading']),
        entry('Footer.view.json', 'not-current', ['heading']),
      ])
      expect(viewTypesLines(result)).toEqual([
        'wishem: Footer.view.gen.ts is not current: added heading',
        'wishem: Footer.view.json is not current: added heading',
      ])
      expect(text('Footer')).toBe(before)
      expect(existsSync(generated('Footer'))).toBe(false)
    })

    it('finds a sidecar of the kind pixi with no map not current', async () => {
      bare('ClearColor', 'pixi', COLOR_TYPE)
      const result = await run([color()], true)
      expect(result.files).toEqual([entry('ClearColor.view.json', 'not-current', ['color'])])
      expect(text('ClearColor')).not.toContain('props')
    })

    it('finds a sidecar with a map current after a new label', async () => {
      sidecar('AppBar')
      await run([appBar('title')])
      await run([appBar('heading')])
      const result = await run([appBar('heading')], true)
      expect(result.files.map((file) => file.status)).toEqual(['current', 'current'])
    })
  })

  describe('with types false', () => {
    const runWithoutTypes = (definitions: ComponentTypeDefinition[], check = false) =>
      generateViewTypes({ definitions, views, command: COMMAND, check, types: false })

    it('writes only the prop map of a new sidecar', async () => {
      bare('Header')
      const result = await runWithoutTypes([appBar('title')])
      expect(text('Header')).toBe(
        `{\n  "kind": "react",\n  "componentType": "${APP_BAR}",\n  "props": {\n    "title": "${TITLE}"\n  }\n}\n`,
      )
      expect(existsSync(generated('Header'))).toBe(false)
      expect(result.errors).toEqual([])
      expect(result.files).toEqual([entry('Header.view.json', 'changed', ['title'])])
    })

    it('writes the map of a sidecar of the kind pixi', async () => {
      bare('ClearColor', 'pixi', COLOR_TYPE)
      const result = await runWithoutTypes([color()])
      expect(JSON.parse(text('ClearColor'))).toMatchObject({ props: { color: COLOR } })
      expect(result.files).toEqual([entry('ClearColor.view.json', 'changed', ['color'])])
    })

    it('changes no file on a second run, and gives the sidecar as current', async () => {
      bare('Header')
      await runWithoutTypes([appBar('title')])
      const before = text('Header')
      const old = new Date('2020-01-01T00:00:00Z')
      utimesSync(join(views, 'Header.view.json'), old, old)
      const result = await runWithoutTypes([appBar('title')])
      expect(result.files).toEqual([entry('Header.view.json', 'current')])
      expect(text('Header')).toBe(before)
      expect(statSync(join(views, 'Header.view.json')).mtimeMs).toBe(old.getTime())
    })

    it('keeps each generated file as it is, and names none', async () => {
      sidecar('AppBar')
      const appBarText = renderViewTypes('AppBar.view.json', APP_BAR, COMMAND, appBar('title'), MAP)
      writeFileSync(generated('AppBar'), appBarText)
      writeFileSync(generated('Old'), 'old text\n')
      const result = await runWithoutTypes([appBar('title')])
      expect(readFileSync(generated('AppBar'), 'utf8')).toBe(appBarText)
      expect(readFileSync(generated('Old'), 'utf8')).toBe('old text\n')
      expect(result.files).toEqual([entry('AppBar.view.json', 'current')])
    })

    it('warns for a react sidecar with no map and no definition, and changes no file', async () => {
      bare('Ghost')
      const before = text('Ghost')
      const result = await runWithoutTypes([])
      expect(result.warnings).toEqual([
        `Ghost.view.json: the component type ${APP_BAR} has no definition, so the prop map is not written`,
      ])
      expect(result.errors).toEqual([])
      expect(result.files).toEqual([])
      expect(text('Ghost')).toBe(before)
      expect(existsSync(generated('Ghost'))).toBe(false)
    })

    it('gives no warning for a react sidecar with a map and no definition', async () => {
      sidecar('Ghost')
      const result = await runWithoutTypes([])
      expect(result.warnings).toEqual([])
      expect(result.files).toEqual([])
    })

    it('gives the same errors as types true for a label with no usable name', async () => {
      bare('Header')
      const result = await runWithoutTypes([appBar('???')])
      expect(result.errors).toEqual((await run([appBar('???')])).errors)
      expect(result.errors).toHaveLength(1)
    })

    it('with check, finds a sidecar with no map not current, and changes no file', async () => {
      bare('Header')
      writeFileSync(generated('Old'), 'old text\n')
      const before = text('Header')
      const result = await runWithoutTypes([appBar('title')], true)
      expect(result.files).toEqual([entry('Header.view.json', 'not-current', ['title'])])
      expect(text('Header')).toBe(before)
      expect(existsSync(generated('Header'))).toBe(false)
      expect(readFileSync(generated('Old'), 'utf8')).toBe('old text\n')
    })
  })
})

describe('viewTypesLines', () => {
  const result = (overrides: Partial<ViewTypesResult>): ViewTypesResult => ({
    files: [],
    warnings: [],
    errors: [],
    ...overrides,
  })

  it('gives no line for a result with no file and no message', () => {
    expect(viewTypesLines(result({}))).toEqual([])
  })

  it('gives no line for a current file', () => {
    expect(
      viewTypesLines(
        result({ files: [{ file: 'A.view.gen.ts', status: 'current', addedProps: [], removedProps: [] }] }),
      ),
    ).toEqual([])
  })

  it('gives one line for a written file, with the added props', () => {
    const lines = viewTypesLines(
      result({
        files: [{ file: 'A.view.gen.ts', status: 'written', addedProps: ['title', 'icon'], removedProps: [] }],
      }),
    )
    expect(lines).toEqual(['wishem: wrote A.view.gen.ts: added title, icon'])
  })

  it('gives one line for a changed file, with the added and the removed props', () => {
    const lines = viewTypesLines(
      result({
        files: [{ file: 'A.view.gen.ts', status: 'changed', addedProps: ['heading'], removedProps: ['title'] }],
      }),
    )
    expect(lines).toEqual(['wishem: changed A.view.gen.ts: added heading, removed title'])
  })

  it('gives the removed props of a changed file in a list with commas', () => {
    const lines = viewTypesLines(
      result({
        files: [{ file: 'A.view.gen.ts', status: 'changed', addedProps: [], removedProps: ['title', 'icon'] }],
      }),
    )
    expect(lines).toEqual(['wishem: changed A.view.gen.ts: removed title, icon'])
  })

  it('gives one line for a removed file, with no list of props', () => {
    const lines = viewTypesLines(
      result({ files: [{ file: 'A.view.gen.ts', status: 'removed', addedProps: [], removedProps: ['title'] }] }),
    )
    expect(lines).toEqual(['wishem: removed A.view.gen.ts'])
  })

  it('gives one line for a file that is not current', () => {
    const lines = viewTypesLines(
      result({ files: [{ file: 'A.view.gen.ts', status: 'not-current', addedProps: [], removedProps: ['title'] }] }),
    )
    expect(lines).toEqual(['wishem: A.view.gen.ts is not current: removed title'])
  })

  it('gives no list of props after a written file that has no change of props', () => {
    const lines = viewTypesLines(
      result({ files: [{ file: 'A.view.gen.ts', status: 'written', addedProps: [], removedProps: [] }] }),
    )
    expect(lines).toEqual(['wishem: wrote A.view.gen.ts'])
  })

  it('gives a line for a warning and a line for an error, before the lines of the files', () => {
    const lines = viewTypesLines(
      result({
        warnings: ['first warning'],
        errors: ['first error'],
        files: [{ file: 'A.view.gen.ts', status: 'removed', addedProps: [], removedProps: [] }],
      }),
    )
    expect(lines).toEqual([
      'wishem: warning: first warning',
      'wishem: error: first error',
      'wishem: removed A.view.gen.ts',
    ])
  })
})
