import { expect, it } from 'vitest'
// The README example imports from '@thrashplay/wishem-update'.
import { createStore, type Model } from '@thrashplay/wishem-core'
import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createHub } from '@thrashplay/wishem-hub'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import { UPDATE_ID, attachScripts, createUpdate, type UpdatePart } from './index.js'

const COUNTER = 'ct_11111111-1111-4111-8111-111111111111'
const COUNT = 'fld_11111111-1111-4111-8111-111111111111'

it('runs the example of the README', async () => {
  const model: Model = {
    assets: [],
    definitions: [{ id: COUNTER, label: 'Counter', fields: [{ id: COUNT, label: 'count', type: 'number' }] }],
    entities: [
      {
        id: 'e_11111111-1111-4111-8111-111111111111',
        enabled: true,
        components: [
          { id: 'c_11111111-1111-4111-8111-111111111111', type: COUNTER, enabled: true, fields: { [COUNT]: 0 } },
        ],
      },
    ],
  }

  const count: LoadedScript = {
    name: 'Count',
    componentType: COUNTER,
    props: { count: COUNT },
    handlers: { 'time/advance': (props) => ({ count: (props.count as number) + 1 }) },
  }

  const subsystems = [createTime(), ...createUpdate({ store: createStore({ model }), scripts: [count] })] // `time` comes first.
  const hub = createHub({ subsystems })
  const controls = hub.attach({ id: 'controls', kind: 'input' })
  hub.start()
  const scripts = attachScripts(hub) // Sends `update/start`.

  await controls.submit(timeInputs.advance(50))
  await controls.submit(timeInputs.advance(50))
  // The count is 2.

  expect((hub.read().store as Model).entities[0]?.components[0]?.fields).toEqual({ [COUNT]: 2 })
  expect((hub.read()[UPDATE_ID] as UpdatePart).begun).toBe(true)
  scripts.close()
})
