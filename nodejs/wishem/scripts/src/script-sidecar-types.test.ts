// @vitest-environment node
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { generateScriptTypes, scriptSidecarTypes } from './script-types.js'

const COUNTER = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
const COUNT_FIELD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
const TARGET_FIELD = 'fld_6f7a8b9c-0d1e-4f2a-9b3c-5d6e7f809102'
const OTHER_FIELD = 'fld_7a8b9c0d-1e2f-4a3b-8c4d-6e7f80910213'
const COMMAND = 'checkScript'
const FILE = 'Counter.script.json'

const counter = (first = 'count', second?: string): ComponentTypeDefinition => ({
  id: COUNTER,
  label: 'Counter',
  fields: [
    { id: COUNT_FIELD, label: first, type: 'number' },
    ...(second === undefined ? [] : [{ id: OTHER_FIELD, label: second, type: 'string' as const }]),
  ],
})
const withComponent = {
  id: COUNTER,
  label: 'Counter',
  fields: [
    { id: COUNT_FIELD, label: 'count', type: 'number' },
    { id: TARGET_FIELD, label: 'target', type: 'component', requires: [{ name: 'image', type: 'string' }] },
  ],
} as ComponentTypeDefinition

describe('scriptSidecarTypes', () => {
  let folder = ''

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-script-sidecar-types-'))
  })
  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
  })

  const generated = async (text: string, definitions: ComponentTypeDefinition[]) => {
    writeFileSync(join(folder, FILE), text)
    await generateScriptTypes({ definitions, scripts: folder, command: COMMAND })
    return readFileSync(join(folder, 'Counter.script.gen.ts'), 'utf8')
  }

  it('gives the text that the generator writes', async () => {
    const text = JSON.stringify({ componentType: COUNTER, props: { count: COUNT_FIELD } })
    const result = scriptSidecarTypes(FILE, text, [counter()], COMMAND)
    expect(result).toMatchObject({
      isNewMap: false,
      hasDefinition: true,
      componentType: COUNTER,
      errors: [],
      warnings: [],
    })
    expect(result.props).toEqual({ count: COUNT_FIELD })
    expect(result.text).toBe(await generated(text, [counter()]))
  })

  it('gives the text that the generator writes for a component field with requirements', async () => {
    const text = JSON.stringify({ componentType: COUNTER, props: { count: COUNT_FIELD, target: TARGET_FIELD } })
    const result = scriptSidecarTypes(FILE, text, [withComponent], COMMAND)
    expect(result.text).toContain('readonly image: string | undefined')
    expect(result.text).toBe(await generated(text, [withComponent]))
  })

  it('makes the prop map of the labels for a sidecar with no props', async () => {
    const text = JSON.stringify({ componentType: COUNTER })
    const result = scriptSidecarTypes(FILE, text, [counter()], COMMAND)
    expect(result.isNewMap).toBe(true)
    expect(result.props).toEqual({ count: COUNT_FIELD })
    expect(result.text).toBe(await generated(text, [counter()]))
  })

  it('gives the type Secrets for a sidecar with secrets, with props', async () => {
    const text = JSON.stringify({ componentType: COUNTER, props: { count: COUNT_FIELD }, secrets: ['fake-image'] })
    const result = scriptSidecarTypes(FILE, text, [counter()], COMMAND)
    expect(result.errors).toEqual([])
    expect(result.text).toContain("export type Secrets = 'fake-image'\n")
    expect(result.text).toContain('= Script<Props, Custom, Refs, Secrets>\n')
    expect(result.text).toBe(await generated(text, [counter()]))
  })

  it('gives the type Secrets for a sidecar with secrets and no props', () => {
    const text = JSON.stringify({ componentType: COUNTER, secrets: ['fake-image', 'retro-diffusion'] })
    const result = scriptSidecarTypes(FILE, text, [counter()], COMMAND)
    expect(result.isNewMap).toBe(true)
    expect(result.text).toContain("export type Secrets = 'fake-image' | 'retro-diffusion'\n")
  })

  it('gives the error of the load for a bad secret name, with and without props', () => {
    const expected = [
      `${FILE}: the secret name "Bad_Name" is not correct. Use 1 to 64 characters: a to z, 0 to 9, and "-", with no "-" first.`,
    ]
    const bad = { componentType: COUNTER, secrets: ['Bad_Name'] }
    expect(scriptSidecarTypes(FILE, JSON.stringify(bad), [counter()], COMMAND).errors).toEqual(expected)
    const withProps = { ...bad, props: { count: COUNT_FIELD } }
    expect(scriptSidecarTypes(FILE, JSON.stringify(withProps), [counter()], COMMAND).errors).toEqual(expected)
  })

  it('gives an error for text that is not JSON', () => {
    const result = scriptSidecarTypes(FILE, '{', [counter()], COMMAND)
    expect(result.errors).toEqual([`${FILE}: the text is not valid JSON`])
    expect(result.text).toBeUndefined()
    expect(result.props).toBeUndefined()
    expect(result.hasDefinition).toBe(false)
  })

  it('gives an error for a sidecar with no component type', () => {
    const result = scriptSidecarTypes(FILE, '{"props":{}}', [counter()], COMMAND)
    expect(result.errors).toEqual([`${FILE}: the sidecar is not an object with a text "componentType"`])
    expect(result.text).toBeUndefined()
    expect(result.hasDefinition).toBe(false)
  })

  it('gives an error for the reserved name through', () => {
    const text = JSON.stringify({ componentType: COUNTER, props: { through: COUNT_FIELD } })
    const result = scriptSidecarTypes(FILE, text, [counter()], COMMAND)
    expect(result.errors).toEqual([`${FILE}: the prop map has the reserved name "through"`])
    expect(result.text).toBeUndefined()
  })

  it('gives an error for a label that gives the reserved name through', () => {
    const result = scriptSidecarTypes(FILE, JSON.stringify({ componentType: COUNTER }), [counter('through')], COMMAND)
    expect(result.errors).toEqual([
      `${FILE}: the label of the field ${COUNT_FIELD} of the component type ${COUNTER} gives the reserved name "through"`,
    ])
    expect(result.text).toBeUndefined()
  })

  it('gives no text and no warning when the component type has no definition', () => {
    const text = JSON.stringify({ componentType: COUNTER, props: { count: COUNT_FIELD } })
    const result = scriptSidecarTypes(FILE, text, [], COMMAND)
    expect(result).toEqual({
      componentType: COUNTER,
      isNewMap: false,
      hasDefinition: false,
      errors: [],
      warnings: [],
    })
  })

  it('gives a warning for a field that is not defined', () => {
    const text = JSON.stringify({ componentType: COUNTER, props: { count: COUNT_FIELD, size: OTHER_FIELD } })
    const result = scriptSidecarTypes(FILE, text, [counter()], COMMAND)
    expect(result.warnings).toEqual([
      `${FILE}: the prop "size" names the field ${OTHER_FIELD}, which the component type ${COUNTER} does not have, so the type Props has no member for it`,
    ])
    expect(result.text).toBeDefined()
  })

  it('gives the warning of a field that the map does not name apart from the other warnings', () => {
    const text = JSON.stringify({ componentType: COUNTER, props: { count: COUNT_FIELD } })
    const result = scriptSidecarTypes(FILE, text, [counter('count', 'extra')], COMMAND)
    expect(result.warnings).toEqual([])
    expect(result.unnamedFieldWarnings).toEqual([
      `${FILE}: the field ${OTHER_FIELD} ("extra") of the component type ${COUNTER} has no name in the prop map, so the script does not get it. Add a name to "props" to give it to the script.`,
    ])
  })

  it('gives an error for two labels with one name', () => {
    const result = scriptSidecarTypes(
      FILE,
      JSON.stringify({ componentType: COUNTER }),
      [counter('a b', 'a-b')],
      COMMAND,
    )
    expect(result.errors).toHaveLength(1)
    expect(result.errors[0]).toContain(
      `the fields ${COUNT_FIELD} and ${OTHER_FIELD} of the component type ${COUNTER} give the same name`,
    )
    expect(result.text).toBeUndefined()
  })

  it('gives an error for a label that gives a name with a digit first', () => {
    const result = scriptSidecarTypes(FILE, JSON.stringify({ componentType: COUNTER }), [counter('1st')], COMMAND)
    expect(result.errors).toHaveLength(1)
    expect(result.errors[0]).toContain(
      `the label of the field ${COUNT_FIELD} of the component type ${COUNTER} gives the name "`,
    )
    expect(result.errors[0]).toMatch(/", which starts with a digit$/)
  })
})
