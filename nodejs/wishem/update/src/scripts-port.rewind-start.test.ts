import { createStore, type Model } from '@thrashplay/wishem-core'
import { createTime } from '@thrashplay/wishem-clock'
import { createHub, hubInputs, type Hub } from '@thrashplay/wishem-hub'
import type { LoadedScript, ScriptSet } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary } from './library.js'
import { attachScripts } from './scripts-port.js'
import { UPDATE_ID, createUpdate } from './update.js'

const THING = 'ct_11111111-1111-4111-8111-111111111111'
const COUNT = 'fld_11111111-1111-4111-8111-111111111111'
const E1 = 'e_11111111-1111-4111-8111-111111111111'
const C1 = 'c_11111111-1111-4111-8111-111111111111'

const model: Model = {
  assets: [],
  definitions: [{ id: THING, label: 'Thing', fields: [{ id: COUNT, label: 'count', type: 'number' }] }],
  entities: [{ id: E1, enabled: true, components: [{ id: C1, type: THING, enabled: true, fields: { [COUNT]: 0 } }] }],
}

const flush = async () => {
  for (let i = 0; i < 10; i++) {
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0)
    })
  }
}

/** The handler `start` writes `value` to `count`. */
const startsWith = (label: string, value: number, log: string[]): ScriptSet => {
  const script: LoadedScript = {
    name: 'Thing',
    componentType: THING,
    props: { count: COUNT },
    handlers: {
      start: () => {
        log.push(`${label}.start`)
        return { count: value }
      },
      reload: () => {
        log.push(`${label}.reload`)
        return undefined
      },
    },
  }
  return { scripts: [script], digests: { Thing: label }, digest: label }
}

const count = (hub: Hub) => (hub.read().store as Model).entities[0]?.components[0]?.fields[COUNT]

describe('a rewind to before update/start with a reloaded version', () => {
  it('runs start with the current code, and the rewind equals a run that began with that code', async () => {
    const log: string[] = []
    const library = createScriptLibrary(startsWith('v1', 1, log))
    const hub = createHub({
      subsystems: [createTime(), ...createUpdate({ store: createStore({ model }), library })],
      checkpointInterval: 1000,
    })
    const controls = hub.attach({ id: 'controls', kind: 'input' })
    hub.start()
    const port = attachScripts(hub, { library })
    await flush()
    await port.reload(startsWith('v2', 2, log))
    expect(count(hub)).toBe(1)
    log.length = 0
    await controls.submit(hubInputs.rewind(0))
    await flush()
    expect(log).toEqual(['v2.start'])
    expect(count(hub)).toBe(2)
    expect(
      hub
        .record()
        .slice(-3)
        .map((input) => input.type),
    ).toEqual(['hub/rewind', 'update/reload', 'update/start'])
    expect(hub.read()[UPDATE_ID]).toMatchObject({ version: 2, digest: 'v2', begun: true })
  })
})
