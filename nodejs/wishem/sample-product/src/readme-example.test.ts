import { resolve } from 'node:path'
import type { Model } from '@thrashplay/wishem-core'
import { expect, it } from 'vitest'
// The README example imports from the packages of Wishem.
import { createStore } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { loadScripts } from '@thrashplay/wishem-scripts/node'
import { attachScripts, createUpdate } from '@thrashplay/wishem-update'
import color from '../model/definitions/ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512.json' with { type: 'json' }
import counter from '../model/definitions/ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d.json' with { type: 'json' }
import state from '../model/state.json' with { type: 'json' }
import { COLOR_FIELD, COLOR_TYPE, COUNTER_TYPE, COUNT_FIELD, SAMPLE_ENTITY } from './index.js'

const model = { definitions: [color, counter], entities: state.entities }

it('runs the example of the README', async () => {
  const scripts = await loadScripts(resolve(import.meta.dirname, '..', 'scripts'))
  const hub = createHub({
    subsystems: [createTime(), ...createUpdate({ store: createStore({ model }), scripts })],
  })
  hub.start()
  attachScripts(hub)
  const controls = hub.attach({ id: 'controls', kind: 'input' })
  await controls.submit(timeInputs.advance(100))

  const entity = (hub.read().store as Model).entities.find((e) => e.id === SAMPLE_ENTITY)
  const fieldsOf = (type: string) => entity?.components.find((component) => component.type === type)?.fields
  expect(fieldsOf(COUNTER_TYPE)?.[COUNT_FIELD]).toBe(1)
  expect(fieldsOf(COLOR_TYPE)?.[COLOR_FIELD]).toBe('#b91c1c')
})
