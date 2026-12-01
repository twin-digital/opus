import { createStore, type Model } from '@thrashplay/wishem-core'
import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createHub, hubInputs } from '@thrashplay/wishem-hub'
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

const scripts = (): ScriptSet => {
  const script: LoadedScript = {
    name: 'Thing',
    componentType: THING,
    props: { count: COUNT },
    handlers: { start: () => ({ count: 100 }) },
  }
  return { scripts: [script], digests: { Thing: 'v1' }, digest: 'v1' }
}

/** Runs a real hub with three advances of different length, then submits the rewinds in one turn. */
const run = async (targets: readonly number[]) => {
  const library = createScriptLibrary(scripts())
  const hub = createHub({
    subsystems: [createTime(), ...createUpdate({ store: createStore({ model }), library })],
    checkpointInterval: 1000,
  })
  const controls = hub.attach({ id: 'controls', kind: 'input' })
  hub.start()
  const port = attachScripts(hub, { library })
  await flush()
  for (const ms of [10, 20, 30]) {
    await controls.submit(timeInputs.advance(ms))
  }
  await flush()
  await Promise.all(targets.map((seq) => controls.submit(hubInputs.rewind(seq))))
  await flush()
  const state = hub.read()
  port.close()
  return state
}

/** The state after one rewind to 0: the update subsystem is begun and has run the handler `start`. */
const afterOneRewind = async () => {
  const one = await run([0])
  expect(one[UPDATE_ID]).toMatchObject({ begun: true, started: [C1] })
  return one
}

describe('rewinds in one turn', () => {
  it('gives the state of one rewind to 0 after two rewinds to 0', async () => {
    expect(await run([0, 0])).toEqual(await afterOneRewind())
  })

  it('gives the state of one rewind to 0 after three rewinds to 0', async () => {
    expect(await run([0, 0, 0])).toEqual(await afterOneRewind())
  })

  it('gives the state of one rewind to 0 after the rewinds 0, 2, 0', async () => {
    expect(await run([0, 2, 0])).toEqual(await afterOneRewind())
  })

  it('gives the state of one rewind to 3 after the rewinds 0, 3', async () => {
    const one = await run([3])
    expect(one).not.toEqual(await run([0]))
    expect(one).toMatchObject({ time: { now: 30 } })
    expect(await run([0, 3])).toEqual(one)
  })
})
