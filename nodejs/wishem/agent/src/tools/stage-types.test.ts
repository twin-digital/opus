import { createStore } from '@thrashplay/wishem-core'
import type { ComponentTypeDefinition, Model } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import type { Hub } from '@thrashplay/wishem-hub'
import { STAGE_FIELDS } from '@thrashplay/wishem-scripts'
import { afterEach, describe, expect, it } from 'vitest'
import { MODEL, toolContext } from '../test-support.js'
import { addStageTypeSchema } from './schemas.js'
import { addStageType } from './stage-types.js'
import type { ToolContext, ToolResult } from './types.js'

const hubs: Hub[] = []

afterEach(() => {
  for (const hub of hubs.splice(0)) {
    hub.stop()
  }
})

const setup = (): { hub: Hub; context: ToolContext } => {
  const hub = createHub({ subsystems: [createStore({ model: MODEL })] })
  hub.start()
  hubs.push(hub)
  return { hub, context: toolContext(hub) }
}

const call = (context: ToolContext, args: Record<string, unknown>) =>
  addStageType(context, addStageTypeSchema.parse(args))

const definitionsOf = (hub: Hub): readonly ComponentTypeDefinition[] => (hub.read().store as Model).definitions

interface Added {
  componentType: string
  fields: Record<string, string>
  sidecar: unknown
}

const added = (result: ToolResult): Added => {
  if (!result.ok) {
    throw new Error(result.text)
  }
  return result.value as unknown as Added
}

const STANDARD_TYPES = [
  ['name', 'string'],
  ['input', 'image-list'],
  ['output', 'image-list'],
  ['runs', 'image-list'],
  ['run', 'number'],
  ['made', 'string'],
  ['taken', 'image-list'],
  ['problem', 'string'],
  ['spent', 'number'],
]

describe('addStageType adds a stage type', () => {
  it('adds the standard fields and then the setting, as one input of the wish', async () => {
    const { hub, context } = setup()

    const result = added(
      await call(context, { label: 'Scale', each: true, settings: [{ label: 'factor', type: 'number' }] }),
    )

    const definition = definitionsOf(hub).find(({ id }) => id === result.componentType)
    expect(definition?.label).toBe('Scale')
    expect(definition?.fields.map((field) => [field.label, field.type])).toEqual([
      ...STANDARD_TYPES,
      ['factor', 'number'],
    ])
    expect(definition?.fields.map((field) => field.label).slice(0, 9)).toEqual([...STAGE_FIELDS])
    expect(result.fields).toEqual(
      Object.fromEntries((definition?.fields ?? []).map((field) => [field.label, field.id])),
    )
    expect(result.sidecar).toEqual({ componentType: result.componentType, stage: { each: true } })
    expect(hub.record().map((input) => [input.type, input.source])).toEqual([
      ['store/add-component-type', context.wish],
    ])
  })

  it('gives the price as the cost of the key stage', async () => {
    const { context } = setup()

    const result = added(await call(context, { label: 'Upscale', cost: 0.02 }))

    expect(result.sidecar).toEqual({ componentType: result.componentType, stage: { cost: 0.02 } })
  })

  it('gives an empty key stage with no each and no cost', async () => {
    const { context } = setup()

    const result = added(await call(context, { label: 'Flip' }))

    expect(result.sidecar).toEqual({ componentType: result.componentType, stage: {} })
  })

  it('keeps accept and requires of a setting', async () => {
    const { hub, context } = setup()

    const result = added(
      await call(context, {
        label: 'Mask',
        settings: [
          { label: 'mask', type: 'bytes', accept: ['image/*'] },
          { label: 'style', type: 'asset', requires: MODEL.definitions[0]?.id },
        ],
      }),
    )

    const fields = definitionsOf(hub).find(({ id }) => id === result.componentType)?.fields ?? []
    expect(fields.at(-2)).toMatchObject({ label: 'mask', accept: ['image/*'] })
    expect(fields.at(-1)).toMatchObject({ label: 'style', requires: MODEL.definitions[0]?.id })
  })

  it('takes no argument run and no target', () => {
    expect(Object.keys(addStageTypeSchema.shape)).toEqual(['label', 'cost', 'each', 'settings'])
  })
})

describe('the refusals of addStageType', () => {
  const refused = async (context: ToolContext, hub: Hub, args: Record<string, unknown>) => {
    const result = await call(context, args)
    expect(hub.record()).toEqual([])
    return result
  }

  it('refuses a setting with the label of a standard field', async () => {
    const { hub, context } = setup()

    expect(await refused(context, hub, { label: 'Flip', settings: [{ label: 'input', type: 'string' }] })).toEqual({
      ok: false,
      text: 'settings.0.label: "input" is a standard field of a stage.',
    })
  })

  it('names the place of the setting that it refuses', async () => {
    const { hub, context } = setup()

    const settings = [
      { label: 'factor', type: 'number' },
      { label: 'spent', type: 'number' },
    ]

    expect(await refused(context, hub, { label: 'Flip', settings })).toEqual({
      ok: false,
      text: 'settings.1.label: "spent" is a standard field of a stage.',
    })
  })

  it('refuses the label Result', async () => {
    const { hub, context } = setup()

    expect(await refused(context, hub, { label: 'Result' })).toEqual({
      ok: false,
      text: 'label: The name Result is the name of the result of the pipeline.',
    })
  })

  it('refuses a label that a component type of the workbench has', async () => {
    const { hub, context } = setup()

    expect(await refused(context, hub, { label: 'AppBar' })).toEqual({
      ok: false,
      text: 'label: The workbench has a component type with the label AppBar.',
    })
  })
})
