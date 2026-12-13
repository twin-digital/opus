import { newPropMap, type Component, type FieldValue } from '@thrashplay/wishem-core'
import { stage, type StageSidecar } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { componentMark } from './index.js'

const SIDECAR: StageSidecar = { run: 'automatic', state: ['pushed'] }

const PROPS = {
  input: 'f-input',
  output: 'f-output',
  made: 'f-made',
  text: 'f-text',
  unset: 'f-unset',
  target: 'f-target',
  pushed: 'f-pushed',
}

const componentOf = (fields: Record<string, FieldValue>): Component => ({
  id: 'c_1',
  type: 'ct_1',
  enabled: true,
  fields,
})

const FIELDS = {
  'f-input': [{ image: 'h1', notes: { run: 1, number: 1 } }],
  'f-text': 'a ship',
  'f-target': 'c_9',
}

const markOf = (fields: Record<string, FieldValue> = {}) =>
  componentMark(componentOf({ ...FIELDS, ...fields }), SIDECAR, PROPS)

describe('componentMark', () => {
  it('gives the mark of the settings, a slash, and the mark of the input', () => {
    expect(markOf()).toMatch(/^fnv1a64-[0-9a-f]{16}\/fnv1a64-[0-9a-f]{16}$/)
  })

  it('changes the first part for a changed setting', () => {
    const [settings, input] = markOf().split('/')
    const changed = markOf({ 'f-text': 'a boat' }).split('/')
    expect(changed[0]).not.toBe(settings)
    expect(changed[1]).toBe(input)
  })

  it('gives the same mark when the setting gets its old value', () => {
    const first = markOf()
    expect(markOf({ 'f-text': 'a boat' })).not.toBe(first)
    expect(markOf({ 'f-text': 'a ship' })).toBe(first)
  })

  it('changes the second part for a new input picture, and not for its notes', () => {
    const [settings, input] = markOf().split('/')
    expect(markOf({ 'f-input': [{ image: 'h1', notes: {} }] })).toBe(`${settings}/${input}`)
    expect(markOf({ 'f-input': [{ image: 'h2', notes: {} }] }).split('/')).toEqual([
      settings,
      expect.not.stringMatching(input),
    ])
  })

  it('leaves out a field of state and a standard field', () => {
    expect(markOf({ 'f-pushed': 'h9', 'f-made': 'old', 'f-output': [] })).toBe(markOf())
  })

  it('equals the mark that a run writes, with an unset setting, a state prop, and a component setting', async () => {
    const { props: propMap } = newPropMap({
      id: 'ct_1',
      label: 'Fake',
      fields: ['input', 'text', 'unset', 'target', 'pushed'].map((label) => ({
        id: `f-${label}`,
        label,
        type: 'string',
      })),
    })
    const component = componentOf({ ...FIELDS, 'f-pushed': 'h9' })
    const props = JSON.parse(
      JSON.stringify(Object.fromEntries(Object.entries(propMap).map(([name, id]) => [name, component.fields[id]]))),
    ) as Record<string, FieldValue>
    expect(Object.keys(props)).not.toContain('unset')
    const context = {
      sidecar: { props: Object.keys(propMap), stage: SIDECAR },
      event: { type: 'run', values: {} },
    }
    const run = stage(() => ({ pictures: [] })).run as unknown as (
      values: typeof props,
      fake: typeof context,
    ) => Promise<{ made: string }>

    const { made } = await run(props, context)

    expect(made).toBe(componentMark(component, SIDECAR, propMap))
  })
})
