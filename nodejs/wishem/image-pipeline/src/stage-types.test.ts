import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { codeHash } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { stageTypesOf } from './index.js'

const definition = (id: string, label: string): ComponentTypeDefinition => ({ id, label, fields: [] })

const DEFINITIONS = [definition('ct_paint', 'Paint'), definition('ct_flip', 'Flip'), definition('ct_note', 'Note')]

const sidecar = (componentType: string, rest: Record<string, unknown> = {}) =>
  JSON.stringify({ componentType, props: { name: 'fld_1' }, ...rest })

const FILES: Readonly<Record<string, string>> = {
  'Flip.script.json': sidecar('ct_flip', { stage: { each: true, cost: 0.5 } }),
  'Flip.ts': 'export default {}\n',
  'Paint.script.json': sidecar('ct_paint', { secrets: ['pixellab'], stage: {} }),
  'Paint.ts': 'export default {}\n',
  'pixels.ts': 'export const W = 1\n',
}

describe('stageTypesOf', () => {
  it('gives the stage types of the files, in the order of the names, with cost from the secrets and with code', () => {
    expect(stageTypesOf(FILES, DEFINITIONS, false)).toStrictEqual([
      {
        componentType: 'ct_flip',
        label: 'Flip',
        builtIn: false,
        stage: { cost: 0.5, each: true },
        props: { name: 'fld_1' },
        cost: false,
        code: codeHash(FILES, 'Flip'),
        offered: true,
      },
      {
        componentType: 'ct_paint',
        label: 'Paint',
        builtIn: false,
        stage: {},
        props: { name: 'fld_1' },
        secrets: ['pixellab'],
        cost: true,
        code: codeHash(FILES, 'Paint'),
        offered: true,
      },
    ])
  })

  it('gives cost true and no secret names for a script with model true', () => {
    const files = {
      'Judge.script.json': sidecar('ct_note', { model: true, stage: { each: true } }),
      'Judge.ts': 'export default {}\n',
    }

    expect(stageTypesOf(files, DEFINITIONS, false)).toStrictEqual([
      {
        componentType: 'ct_note',
        label: 'Note',
        builtIn: false,
        stage: { each: true },
        props: { name: 'fld_1' },
        cost: true,
        code: codeHash(files, 'Judge'),
        offered: true,
      },
    ])
  })

  it('marks each type as built in for the files of Wishem', () => {
    expect(stageTypesOf(FILES, DEFINITIONS, true).map(({ builtIn }) => builtIn)).toEqual([true, true])
  })

  it('does not offer a script with no key stage, which gets an empty key', () => {
    const files = { 'Plain.script.json': sidecar('ct_note'), 'Plain.ts': 'export default {}\n' }

    expect(stageTypesOf(files, DEFINITIONS, false)).toStrictEqual([
      {
        componentType: 'ct_note',
        label: 'Note',
        builtIn: false,
        stage: {},
        props: { name: 'fld_1' },
        cost: false,
        code: codeHash(files, 'Plain'),
        offered: false,
      },
    ])
  })

  it('leaves out a type with no definition and a sidecar that is not correct', () => {
    const files = {
      'Lost.script.json': sidecar('ct_lost', { stage: {} }),
      'Run.script.json': sidecar('ct_flip', { stage: { run: 'manual' } }),
      'Text.script.json': 'not JSON',
      'notes.md': '',
    }
    expect(stageTypesOf(files, DEFINITIONS, false)).toEqual([])
  })

  it('has no type for a type with no script', () => {
    expect(stageTypesOf(FILES, DEFINITIONS, false).map(({ componentType }) => componentType)).not.toContain('ct_note')
  })
})
