// @vitest-environment node
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { generateViewTypes, viewSidecarTypes } from './view-types.js'

const APP_BAR = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const TITLE = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const OTHER = 'fld_0c44a1d2-6e3b-4f70-9a18-2b5d7c9e1f03'
const COMMAND = 'checkView'
const FILE = 'AppBar.view.json'

const appBar = (...labels: string[]): ComponentTypeDefinition => ({
  id: APP_BAR,
  label: 'AppBar',
  fields: labels.map((label, index) => ({ id: index === 0 ? TITLE : OTHER, label, type: 'string' as const })),
})
const json = (value: unknown) => JSON.stringify(value)

describe('viewSidecarTypes', () => {
  let folder = ''

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-view-sidecar-types-'))
  })
  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
  })

  const generated = async (text: string, definitions: ComponentTypeDefinition[]) => {
    writeFileSync(join(folder, FILE), text)
    await generateViewTypes({ definitions, views: folder, command: COMMAND })
    return readFileSync(join(folder, 'AppBar.view.gen.ts'), 'utf8')
  }

  it('gives the text that the generator writes, and the kind', async () => {
    const text = json({ kind: 'react', componentType: APP_BAR, props: { title: TITLE } })
    const result = viewSidecarTypes(FILE, text, [appBar('title')], COMMAND)
    expect(result).toMatchObject({
      kind: 'react',
      isNewMap: false,
      hasDefinition: true,
      componentType: APP_BAR,
      errors: [],
      warnings: [],
    })
    expect(result.props).toEqual({ title: TITLE })
    expect(result.text).toBe(await generated(text, [appBar('title')]))
  })

  it('makes the prop map of the labels for a sidecar with no props', async () => {
    const text = json({ kind: 'react', componentType: APP_BAR })
    const result = viewSidecarTypes(FILE, text, [appBar('title')], COMMAND)
    expect(result.isNewMap).toBe(true)
    expect(result.props).toEqual({ title: TITLE })
    expect(result.text).toBe(await generated(text, [appBar('title')]))
  })

  it('gives an error for text that is not JSON', () => {
    const result = viewSidecarTypes(FILE, '{', [appBar('title')], COMMAND)
    expect(result.errors).toEqual([`${FILE}: the text is not valid JSON`])
    expect(result.text).toBeUndefined()
    expect(result.kind).toBeUndefined()
    expect(result.hasDefinition).toBe(false)
  })

  it('gives an error for a sidecar with no kind or component type', () => {
    const result = viewSidecarTypes(FILE, json({ componentType: APP_BAR }), [appBar('title')], COMMAND)
    expect(result.errors).toEqual([`${FILE}: the sidecar needs a "kind" and a "componentType" that are text`])
    expect(result.text).toBeUndefined()
  })

  it('gives an error for a prop map that is not a map', () => {
    const result = viewSidecarTypes(
      FILE,
      json({ kind: 'react', componentType: APP_BAR, props: [] }),
      [appBar('title')],
      COMMAND,
    )
    expect(result.errors).toEqual([`${FILE}: the entry "props" is not a map from names to field IDs`])
  })

  it.each(['wishem', 'key'])('gives an error for the reserved name %s', (name) => {
    const text = json({ kind: 'react', componentType: APP_BAR, props: { [name]: TITLE } })
    const result = viewSidecarTypes(FILE, text, [appBar('title')], COMMAND)
    expect(result.errors).toEqual([`${FILE}: the prop map has the reserved name "${name}"`])
    expect(result.text).toBeUndefined()
  })

  it('keeps the warnings and the definition for a react map with a reserved name', () => {
    const text = json({ kind: 'react', componentType: APP_BAR, props: { wishem: TITLE } })
    const result = viewSidecarTypes(FILE, text, [appBar('title', 'size')], COMMAND)
    expect(result.hasDefinition).toBe(true)
    expect(result.componentType).toBe(APP_BAR)
    expect(result.kind).toBe('react')
    expect(result.unnamedFieldWarnings).toHaveLength(1)
    expect(result.unnamedFieldWarnings?.[0]).toContain(`the field ${OTHER} ("size")`)
  })

  it('gives an error for a label that gives a reserved name', () => {
    const result = viewSidecarTypes(FILE, json({ kind: 'react', componentType: APP_BAR }), [appBar('wishem')], COMMAND)
    expect(result.errors).toEqual([
      `${FILE}: the label of the field ${TITLE} of the component type ${APP_BAR} gives the reserved name "wishem"`,
    ])
    expect(result.hasDefinition).toBe(true)
  })

  it('gives an error for two labels with one name', () => {
    const result = viewSidecarTypes(
      FILE,
      json({ kind: 'react', componentType: APP_BAR }),
      [appBar('a b', 'a-b')],
      COMMAND,
    )
    expect(result.errors).toHaveLength(1)
    expect(result.errors[0]).toContain(
      `the fields ${TITLE} and ${OTHER} of the component type ${APP_BAR} give the same name`,
    )
  })

  it('gives a warning for a field that is not defined', () => {
    const text = json({ kind: 'react', componentType: APP_BAR, props: { title: TITLE, size: OTHER } })
    const result = viewSidecarTypes(FILE, text, [appBar('title')], COMMAND)
    expect(result.warnings).toEqual([
      `${FILE}: the prop "size" names the field ${OTHER}, which the component type ${APP_BAR} does not have, so the type Props has no member for it`,
    ])
    expect(result.text).toBeDefined()
  })

  it('gives the warning of a field that the map does not name apart from the other warnings', () => {
    const text = json({ kind: 'react', componentType: APP_BAR, props: { title: TITLE } })
    const result = viewSidecarTypes(FILE, text, [appBar('title', 'extra')], COMMAND)
    expect(result.warnings).toEqual([])
    expect(result.unnamedFieldWarnings).toEqual([
      `${FILE}: the field ${OTHER} ("extra") of the component type ${APP_BAR} has no name in the prop map, so the view does not get it. Add a name to "props" to give it to the view.`,
    ])
  })

  it('gives the text of an empty type, and no warning, for a React sidecar with no definition', async () => {
    const text = json({ kind: 'react', componentType: APP_BAR })
    const result = viewSidecarTypes(FILE, text, [], COMMAND)
    expect(result.hasDefinition).toBe(false)
    expect(result.props).toBeUndefined()
    expect(result.warnings).toEqual([])
    expect(result.errors).toEqual([])
    expect(result.text).toBe(await generated(text, []))
  })

  it('gives no text for a sidecar of the kind pixi, and the map', () => {
    const text = json({ kind: 'pixi', componentType: APP_BAR })
    const result = viewSidecarTypes(FILE, text, [appBar('title')], COMMAND)
    expect(result.kind).toBe('pixi')
    expect(result.text).toBeUndefined()
    expect(result.isNewMap).toBe(true)
    expect(result.props).toEqual({ title: TITLE })
  })

  it('gives no text and no warning for a sidecar of the kind pixi with no definition', () => {
    const result = viewSidecarTypes(FILE, json({ kind: 'pixi', componentType: APP_BAR }), [], COMMAND)
    expect(result).toEqual({
      kind: 'pixi',
      componentType: APP_BAR,
      isNewMap: false,
      hasDefinition: false,
      errors: [],
      warnings: [],
    })
  })
})
