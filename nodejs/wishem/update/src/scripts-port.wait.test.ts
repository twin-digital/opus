import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createStore, storeInputs, type Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs } from '@thrashplay/wishem-hub'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import type { WaitingScript } from './part.js'
import { attachScripts } from './scripts-port.js'
import { createUpdate } from './update.js'

const COLORED = 'ct_11111111-1111-4111-8111-111111111111'
const COLOR = 'fld_11111111-1111-4111-8111-111111111111'
const PHASE = 'fld_22222222-2222-4222-8222-222222222222'

const definitions = (...fields: string[]): Model['definitions'] => [
  { id: COLORED, label: 'Color', fields: fields.map((id) => ({ id, label: id, type: 'number' })) },
]

const color: LoadedScript = {
  name: 'Color',
  code: '',
  componentType: COLORED,
  props: { color: COLOR, phase: PHASE },
  handlers: {},
}

const item = (...missing: [string, string][]): WaitingScript => ({
  script: 'Color',
  componentType: COLORED,
  missing: missing.map(([prop, field]) => ({ prop, field })),
})
const WAIT = item(['phase', PHASE])

const removePhase = storeInputs().replaceDefinitions({ definitions: definitions(COLOR) })
const addPhase = storeInputs().replaceDefinitions({ definitions: definitions(COLOR, PHASE) })

const open = (fields: string[] = [COLOR, PHASE]) => {
  const model: Model = { assets: [], definitions: definitions(...fields), entities: [] }
  const hub = createHub({
    subsystems: [createTime(), ...createUpdate({ store: createStore({ model }), scripts: [color] })],
  })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  return { hub, input }
}

describe('the scripts port tells each new wait', () => {
  it('calls the listener one time for a wait that lasts three ticks', async () => {
    const { hub, input } = open()
    const calls: WaitingScript[] = []
    const port = attachScripts(hub, { onWait: (waiting) => calls.push(waiting) })
    await input.submit(removePhase)
    for (let i = 0; i < 3; i++) {
      await input.submit(timeInputs.advance(50))
    }
    expect(calls).toEqual([WAIT])
    port.close()
  })

  it('gives a wait of update/start to the option, and not to a later listener', () => {
    const { hub } = open([COLOR])
    const calls: WaitingScript[] = []
    const later: WaitingScript[] = []
    const port = attachScripts(hub, { onWait: (waiting) => calls.push(waiting) })
    port.onWait((waiting) => later.push(waiting))
    expect(calls).toEqual([WAIT])
    expect(later).toEqual([])
    port.close()
  })

  it('calls the listener again for a new removal after the end of a wait', async () => {
    const { hub, input } = open()
    const port = attachScripts(hub)
    const calls: WaitingScript[] = []
    port.onWait((waiting) => calls.push(waiting))
    await input.submit(removePhase)
    await input.submit(addPhase)
    await input.submit(removePhase)
    expect(calls).toEqual([WAIT, WAIT])
    port.close()
  })

  it('calls the listener again when the missing fields of a waiting script change', async () => {
    const { hub, input } = open()
    const calls: WaitingScript[] = []
    const port = attachScripts(hub, { onWait: (waiting) => calls.push(waiting) })
    await input.submit(removePhase)
    await input.submit(storeInputs().replaceDefinitions({ definitions: definitions() }))
    expect(calls).toEqual([WAIT, item(['color', COLOR], ['phase', PHASE])])
    port.close()
  })

  it('makes no call after a rewind to a position with the same item', async () => {
    const { hub, input } = open()
    const calls: WaitingScript[] = []
    const port = attachScripts(hub, { onWait: (waiting) => calls.push(waiting) })
    await input.submit(removePhase)
    const position = hub.seq
    await input.submit(timeInputs.advance(50))
    expect(await input.submit(hubInputs.rewind(position))).toMatchObject({ ok: true })
    expect(calls).toEqual([WAIT])
    port.close()
  })

  it('calls the listener for a wait that a rewind restores', async () => {
    const { hub, input } = open()
    const calls: WaitingScript[] = []
    const port = attachScripts(hub, { onWait: (waiting) => calls.push(waiting) })
    await input.submit(removePhase)
    const position = hub.seq
    await input.submit(addPhase)
    expect(await input.submit(hubInputs.rewind(position))).toMatchObject({ ok: true })
    expect(calls).toEqual([WAIT, WAIT])
    port.close()
  })

  it('calls no listener that was removed', async () => {
    const { hub, input } = open()
    const port = attachScripts(hub)
    const calls: WaitingScript[] = []
    port.onWait((waiting) => calls.push(waiting))()
    await input.submit(removePhase)
    expect(calls).toEqual([])
    port.close()
  })
})
