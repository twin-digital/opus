import { createStore, storeInputs, type Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs, type HubRecord, type ModelSubsystem } from '@thrashplay/wishem-hub'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import type { UpdatePart } from './part.js'
import { attachScripts } from './scripts-port.js'
import { UPDATE_ID, createUpdateSubsystem, createWritesStore } from './update.js'

const BAR = 'ct_11111111-1111-4111-8111-111111111111'
const TITLE = 'fld_11111111-1111-4111-8111-111111111111'
const RENAMES = 'fld_22222222-2222-4222-8222-222222222222'
const E1 = 'e_11111111-1111-4111-8111-111111111111'
const C1 = 'c_11111111-1111-4111-8111-111111111111'

const model: Model = {
  assets: [],
  definitions: [
    {
      id: BAR,
      label: 'AppBar',
      fields: [
        { id: TITLE, label: 'title', type: 'string' },
        { id: RENAMES, label: 'renames', type: 'number' },
      ],
    },
  ],
  entities: [
    { id: E1, enabled: true, components: [{ id: C1, type: BAR, enabled: true, fields: { [TITLE]: 'Wishem' } }] },
  ],
}

const script: LoadedScript = {
  name: 'AppBar',
  code: '',
  componentType: BAR,
  props: { title: TITLE, renames: RENAMES },
  handlers: { changed: (props) => ({ renames: ((props.renames as number | undefined) ?? 0) + 1 }) },
}

/**
 * The subsystems of the base workbench: no part `time`, the update subsystem, and the wrapped store.
 */
const subsystems = (): ModelSubsystem[] => {
  const store = createStore({ model })
  return [createUpdateSubsystem({ store, scripts: [script] }), createWritesStore(store)]
}

/**
 * A checkpoint interval that is larger than the number of inputs: no target of a rewind is a checkpoint.
 */
const open = (record?: HubRecord) => {
  const hub = createHub({ subsystems: subsystems(), checkpointInterval: 1000, ...(record ? { record } : {}) })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  const fields = () => (hub.read().store as Model).entities[0]?.components[0]?.fields ?? {}
  const part = () => hub.read()[UPDATE_ID] as UpdatePart
  return { hub, input, fields, part }
}

const rename = (title: string) => storeInputs('store').setField({ component: C1, field: TITLE, value: title })

/**
 * Lets the queued inputs of the port run.
 */
const flush = async () => {
  for (let i = 0; i < 10; i++) {
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0)
    })
  }
}

describe('the workbench scripts follow the record with no part time', () => {
  it('gives the title and the renames of each position after a rewind, and the same parts in a replay', async () => {
    const first = open()
    // This port is attached before the scripts port, so it sees the state of the rewind before the port sends `update/start`.
    const rewound: { begun: boolean; renames: unknown; title: unknown }[] = []
    first.input.subscribe((event) => {
      if (event.type === 'applied' && event.input.type === 'hub/rewind') {
        rewound.push({ begun: first.part().begun, renames: first.fields()[RENAMES], title: first.fields()[TITLE] })
      }
    })
    attachScripts(first.hub)
    await flush()
    await first.input.submit(rename('A'))
    const afterFirst = first.hub.seq
    await first.input.submit(rename('B'))
    expect(first.fields()).toMatchObject({ [TITLE]: 'B', [RENAMES]: 2 })

    const replay = open({ start: first.hub.recordStart(), inputs: first.hub.record() })
    expect(replay.hub.read()).toEqual(first.hub.read())

    await first.input.submit(hubInputs.rewind(afterFirst))
    expect(first.fields()).toMatchObject({ [TITLE]: 'A', [RENAMES]: 1 })

    await first.input.submit(hubInputs.rewind(0))
    expect(rewound).toEqual([
      { begun: true, renames: 1, title: 'A' },
      { begun: false, renames: undefined, title: 'Wishem' },
    ])
    await flush()
    expect(first.fields()[RENAMES]).toBeUndefined()
    expect(first.part().begun).toBe(true)
    expect(first.hub.record().at(-1)).toMatchObject({ source: 'scripts', type: 'update/start' })
  })
})
