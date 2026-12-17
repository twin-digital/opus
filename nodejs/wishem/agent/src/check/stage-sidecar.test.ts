import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { STANDARD_FIELDS } from '@thrashplay/wishem-image-pipeline/stage-types'
import { describe, expect, it } from 'vitest'
import { stageSidecarProblems } from './stage-sidecar.js'

const TYPE = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const idOf = (index: number) => `fld_00000000-0000-4000-8000-${String(index).padStart(12, '0')}`

const definition: ComponentTypeDefinition = {
  id: TYPE,
  label: 'Flip',
  fields: STANDARD_FIELDS.map(({ name, type }, index) => ({ id: idOf(index), label: name, type })),
}

const fullMap = Object.fromEntries(STANDARD_FIELDS.map(({ name }, index) => [name, idOf(index)]))

const problemsOf = (props: Record<string, string> | undefined) =>
  stageSidecarProblems({
    file: 'Flip.script.json',
    sidecar: { componentType: TYPE, stage: {} },
    componentType: TYPE,
    props,
    definitions: [definition],
  })

describe('the stage sidecar check', () => {
  it('passes a prop map that maps each standard field', () => {
    expect(problemsOf(fullMap)).toEqual([])
  })

  it('names each standard field that an empty prop map does not map', () => {
    const problems = problemsOf({})
    expect(problems).toHaveLength(STANDARD_FIELDS.length)
    for (const { name } of STANDARD_FIELDS) {
      expect(problems.some((problem) => problem.includes(`"${name}"`))).toBe(true)
    }
  })

  it('names only the standard field that the prop map leaves out', () => {
    const { input: _input, ...rest } = fullMap
    expect(problemsOf(rest)).toEqual([
      'Flip.script.json: the prop map does not map "input" to the standard field "input"',
    ])
  })

  it('names the standard field that the prop map maps to the ID of a different field of the type', () => {
    expect(problemsOf({ ...fullMap, input: idOf(STANDARD_FIELDS.length - 1) })).toEqual([
      'Flip.script.json: the prop map does not map "input" to the standard field "input"',
    ])
  })

  it('names the standard field that the prop map maps to an ID that the type does not have', () => {
    expect(problemsOf({ ...fullMap, input: idOf(999) })).toEqual([
      'Flip.script.json: the prop map does not map "input" to the standard field "input"',
    ])
  })
})
