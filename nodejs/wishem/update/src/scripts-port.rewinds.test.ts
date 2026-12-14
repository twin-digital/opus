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

const scripts = (label = 'v1', value = 100, breaks = false): ScriptSet => {
  const script: LoadedScript = {
    name: 'Thing',
    code: '',
    componentType: THING,
    props: { count: COUNT },
    handlers: {
      start: () => {
        if (breaks) {
          throw new Error('boom')
        }
        return { count: value }
      },
    },
  }
  return { scripts: [script], digests: { Thing: label }, digest: label }
}

interface RunOptions {
  /**
   * Loads the version 2 before the rewinds.
   */
  reload?: boolean
  /**
   * The handler `start` throws.
   */
  breaks?: boolean
  /**
   * Submits the rewinds in the listener of the last advance, so that they queue in one drain.
   */
  inListener?: boolean
}

/**
 * Runs a real hub with three advances of different length, then submits the rewinds in one turn.
 */
const runFull = async (targets: readonly number[], options: RunOptions = {}) => {
  const library = createScriptLibrary(scripts('v1', 100, options.breaks))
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
  if (options.reload) {
    await port.reload(scripts('v2', 200))
  }
  await flush()
  if (options.inListener) {
    const stop = controls.subscribe((event) => {
      if (event.type === 'applied' && event.input.type === 'time/advance') {
        stop()
        targets.forEach((seq) => void controls.submit(hubInputs.rewind(seq)))
      }
    })
    await controls.submit(timeInputs.advance(40))
  } else {
    await Promise.all(targets.map((seq) => controls.submit(hubInputs.rewind(seq))))
  }
  await flush()
  const state = hub.read()
  const record = hub.record().map((input) => `${input.source}:${input.type}`)
  port.close()
  return { state, record }
}

const run = async (targets: readonly number[], options: RunOptions = {}) => (await runFull(targets, options)).state

/**
 * The state after one rewind to 0: the update subsystem is begun and has run the handler `start`.
 */
const afterOneRewind = async (options: RunOptions = {}) => {
  const one = await run([0], options)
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

  it('gives the state of one rewind to 0 after two and three rewinds to 0 with the version 2 loaded', async () => {
    const one = await afterOneRewind({ reload: true })
    expect(one[UPDATE_ID]).toMatchObject({ version: 2, digest: 'v2' })
    expect(one.store).toMatchObject({ entities: [{ components: [{ fields: { [COUNT]: 200 } }] }] })
    expect(await run([0, 0], { reload: true })).toEqual(one)
    expect(await run([0, 0, 0], { reload: true })).toEqual(one)
  })

  it('gives the state of one rewind to 0 after two rewinds to 0 that queue in one drain', async () => {
    const one = await afterOneRewind()
    expect(await run([0, 0], { inListener: true })).toEqual(one)
  })

  it('gives the store and the code of one rewind to 0 after rewinds to 0 that queue in one drain with the version 2 loaded', async () => {
    const one = await afterOneRewind({ reload: true })
    const many = await run([0, 0, 0], { inListener: true, reload: true })
    expect(many.store).toEqual(one.store)
    expect(many[UPDATE_ID]).toMatchObject({ begun: true, started: [C1], version: 2, digest: 'v2', fault: null })
  })

  it('sends one update/start after two rewinds to 0 with a fault of start', async () => {
    const { state, record } = await runFull([0, 0], { breaks: true })
    const one = await runFull([0], { breaks: true })
    expect(state[UPDATE_ID]).toMatchObject({ begun: false, started: [], fault: { event: 'start', message: 'boom' } })
    expect(state.time).toEqual(one.state.time)
    expect(state.store).toEqual(one.state.store)
    expect(record.slice(-3)).toEqual(['controls:hub/rewind', 'scripts:update/start', 'scripts:time/set-running'])
    expect(state.time).toMatchObject({ running: false })
  })

  it('sends one update/start after the rewinds 0, 2, 0 with a fault of start', async () => {
    const { state, record } = await runFull([0, 2, 0], { breaks: true })
    const one = await runFull([0], { breaks: true })
    expect(state[UPDATE_ID]).toMatchObject({ begun: false, started: [], fault: { event: 'start', message: 'boom' } })
    expect(state.time).toEqual(one.state.time)
    expect(state.store).toEqual(one.state.store)
    expect(record.slice(-3)).toEqual(['controls:hub/rewind', 'scripts:update/start', 'scripts:time/set-running'])
    expect(state.time).toMatchObject({ running: false })
  })
})
