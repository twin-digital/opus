// @vitest-environment node
import { resolve } from 'node:path'
import { createStore, storeInputs, type Model } from '@thrashplay/wishem-core'
import { createHub, type Hub } from '@thrashplay/wishem-hub'
import type { ScriptContext } from '@thrashplay/wishem-scripts'
import { loadScripts } from '@thrashplay/wishem-scripts/node'
import { generateScriptTypes } from '@thrashplay/wishem-scripts/script-types'
import { UPDATE_SEND, UPDATE_START, createUpdate } from '@thrashplay/wishem-update'
import { describe, expect, it } from 'vitest'
import definition from '../model/definitions/ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34.json' with { type: 'json' }
import state from '../model/state.json' with { type: 'json' }
import { scriptsFolder } from './index.js'

const TITLE = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const RENAMES = 'fld_9c4e7a21-5b36-4f08-a1d2-3e8b6c0f7d45'
const COMPONENT = 'c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05'

const folder = resolve(import.meta.dirname, '..', 'scripts')
const scripts = await loadScripts(folder)
const stateEntities = state.entities as unknown as Model['entities']

const modelOf = (fields: Record<string, string | number>): Model =>
  ({
    definitions: [definition],
    entities: stateEntities.map((entity) => ({
      ...entity,
      components: entity.components.map((component) => ({ ...component, fields })),
    })),
  }) as Model

const open = async (fields: Record<string, string | number> = { [TITLE]: 'Studio' }) => {
  const hub = createHub({ subsystems: [...createUpdate({ store: createStore({ model: modelOf(fields) }), scripts })] })
  hub.start()
  const input = hub.attach({ id: 'input', kind: 'input' })
  await input.submit({ type: UPDATE_START })
  return { hub, input }
}

const fieldsOf = (hub: Hub) =>
  (hub.read().store as Model).entities.flatMap((entity) => entity.components).find((c) => c.id === COMPONENT)?.fields

describe('The script AppBar of the workbench', () => {
  it('The loader gives AppBar with the handlers changed and reset-title', () => {
    expect(scripts.map((script) => script.name)).toEqual(['AppBar'])
    expect(Object.keys(scripts[0].handlers).sort()).toEqual(['changed', 'reset-title'])
  })

  it('A rename of the title gives renames the value 1', async () => {
    const { hub, input } = await open()
    await input.submit(storeInputs().setField({ component: COMPONENT, field: TITLE, value: 'Home' }))
    expect(fieldsOf(hub)).toEqual({ [TITLE]: 'Home', [RENAMES]: 1 })
  })

  it('A rename of the title adds 1 to renames', async () => {
    const { hub, input } = await open({ [TITLE]: 'Studio', [RENAMES]: 5 })
    await input.submit(storeInputs().setField({ component: COMPONENT, field: TITLE, value: 'Home' }))
    expect(fieldsOf(hub)).toEqual({ [TITLE]: 'Home', [RENAMES]: 6 })
  })

  it('A change event with no title writes nothing', () => {
    const changed = scripts[0].handlers.changed
    const context = { event: { type: 'changed', props: ['renames'] } } as unknown as ScriptContext
    expect(changed({ title: 'Studio', renames: 5 }, context)).toBeUndefined()
  })

  it('reset-title sets the title to Wishem and keeps renames', async () => {
    const { hub, input } = await open({ [TITLE]: 'Studio', [RENAMES]: 2 })
    const result = await input.submit({ type: UPDATE_SEND, payload: { component: COMPONENT, name: 'reset-title' } })
    expect(result.ok).toBe(true)
    expect(fieldsOf(hub)).toEqual({ [TITLE]: 'Wishem', [RENAMES]: 2 })
  })

  it('The handler of reset-title gives no renames', () => {
    const handler = scripts[0].handlers['reset-title']
    const context = { event: { type: 'reset-title', values: {} } } as unknown as ScriptContext
    expect(handler({ title: 'Studio' }, context)).toEqual({ title: 'Wishem' })
  })
})

describe('The folder of the scripts', () => {
  it('scriptsFolder is the absolute path of scripts/', () => {
    expect(scriptsFolder).toBe(folder)
  })

  it('The generated file is current', async () => {
    const result = await generateScriptTypes({
      definitions: [definition] as Model['definitions'],
      scripts: scriptsFolder,
      command: 'pnpm --filter @thrashplay/wishem-workbench-app generate',
      check: true,
    })
    expect(result.errors).toEqual([])
    expect(result.files.map(({ file, status }) => ({ file, status }))).toEqual([
      { file: 'AppBar.script.gen.ts', status: 'current' },
    ])
  })
})
