import { createStore, storeInputs, type Model } from '@thrashplay/wishem-core'
import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createHub, type ModelSubsystem } from '@thrashplay/wishem-hub'
import type { LoadedScript, ScriptSet } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary } from './library.js'
import type { UpdatePart } from './part.js'
import { UPDATE_ID, createUpdateSubsystem, createWritesStore } from './update.js'

const H1 = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'

const GENERATOR = 'ct_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e'
const SPRITE = 'ct_7c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f'
const TARGET = 'fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f'
const PROMPT = 'fld_6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d'
const IMAGE = 'fld_8d2f3e4a-5b6c-4d7e-9f8a-0b1c2d3e4f5a'
const C_GENERATOR = 'c_11111111-1111-4111-8111-111111111111'
const C_GONE = 'c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b'

const workbench: Model = {
  assets: [],
  definitions: [
    {
      id: GENERATOR,
      label: 'Generator',
      fields: [
        {
          id: TARGET,
          label: 'target',
          type: 'component',
          requires: [{ name: 'image', type: 'bytes', accept: 'image/*' }],
        },
        { id: PROMPT, label: 'prompt', type: 'string' },
      ],
    },
  ],
  entities: [
    {
      id: 'e_11111111-1111-4111-8111-111111111111',
      enabled: true,
      components: [{ id: C_GENERATOR, type: GENERATOR, enabled: true, fields: { [TARGET]: C_GONE } }],
    },
  ],
}

const product: Model = {
  assets: [],
  definitions: [
    { id: SPRITE, label: 'Sprite', fields: [{ id: IMAGE, label: 'image', type: 'bytes', accept: ['image/*'] }] },
  ],
  entities: [],
}

type Handlers = LoadedScript['handlers']

const through: Handlers[string] = () => ({ through: { target: { image: H1 } } })
const throwing: Handlers[string] = () => {
  throw new Error('boom')
}

const generator = (handlers: Handlers): LoadedScript => ({
  name: 'Generator',
  code: '',
  componentType: GENERATOR,
  props: { target: TARGET, prompt: PROMPT },
  handlers,
})

const setOf = (label: string, handlers: Handlers): ScriptSet => ({
  scripts: [generator(handlers)],
  digests: { Generator: `${label}:Generator` },
  digest: label,
})

const open = (first: Handlers, mode: 'fault' | 'refuse' = 'refuse') => {
  const library = createScriptLibrary(setOf('v1', first))
  const store = createStore({ model: workbench })
  const productStore = createStore({ id: 'product', model: product })
  const update = createUpdateSubsystem({
    store,
    library,
    targets: [productStore],
    invalidReference: mode,
  })
  const subsystems: ModelSubsystem[] = [
    createTime(),
    update,
    createWritesStore(store),
    createWritesStore(productStore, { owner: 'store', inputs: update.inputs }),
  ]
  const hub = createHub({ subsystems, checkpointInterval: 1000 })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  const part = () => hub.read()[UPDATE_ID] as UpdatePart
  const reload = (next: ScriptSet) => {
    const version = library.add(next)
    return input.submit({ type: 'update/reload', payload: { version, digest: next.digest } })
  }
  return { hub, input, part, reload }
}

const onPrompt: Handlers[string] = (_props, { event }) =>
  event.type === 'changed' && event.props.includes('prompt') ? { through: { target: { image: H1 } } } : undefined

const setPrompt = (value: string) => storeInputs('store').setField({ component: C_GENERATOR, field: PROMPT, value })

const PROBLEM = `The script Generator cannot write through the reference "target" of the component ${C_GENERATOR}: no component has the ID ${C_GONE}.`

describe('the mode refuse', () => {
  it('refuses a change with the problem and its path, and records nothing', async () => {
    const { hub, input, part } = open({ changed: onPrompt })
    await input.submit({ type: 'update/start' })
    const before = hub.read()
    const count = hub.record().length
    const result = await input.submit(setPrompt('x'))
    expect(result).toMatchObject({
      ok: false,
      reason: 'invalid',
      problems: [{ message: PROBLEM, path: ['through', C_GENERATOR, 'target'] }],
    })
    expect(hub.record()).toHaveLength(count)
    expect(hub.read()).toEqual(before)
    expect(part().fault).toBeNull()
  })

  it('gives a fault with reference at update/start', async () => {
    const { input, part } = open({ start: through })
    expect((await input.submit({ type: 'update/start' })).ok).toBe(true)
    expect(part().fault).toMatchObject({
      script: 'Generator',
      event: 'start',
      reference: 'target',
      message: `The reference "target" is not valid: no component has the ID ${C_GONE}.`,
    })
  })

  it('refuses update/reload and keeps the version and the digest', async () => {
    const { input, part, reload } = open({})
    await input.submit({ type: 'update/start' })
    const before = part()
    const result = await reload(setOf('v2', { reload: through }))
    expect(result).toMatchObject({ ok: false, reason: 'invalid', problems: [{ message: PROBLEM }] })
    expect(part().version).toBe(before.version)
    expect(part().digest).toBe(before.digest)
  })

  it('refuses update/resume and keeps the fault', async () => {
    let broken = true
    const { input, part } = open({
      'time/advance': () => {
        if (broken) {
          throw new Error('boom')
        }
        return undefined
      },
      changed: onPrompt,
    })
    await input.submit({ type: 'update/start' })
    await input.submit(timeInputs.advance(50))
    expect(part().fault).toMatchObject({ message: 'boom' })
    await input.submit(setPrompt('x'))
    expect(part().missed?.changed[C_GENERATOR]).toEqual(['prompt'])
    broken = false
    const fault = part().fault
    const result = await input.submit({ type: 'update/resume' })
    expect(result).toMatchObject({ ok: false, reason: 'invalid', problems: [{ message: PROBLEM }] })
    expect(part().fault).toEqual(fault)
  })

  it('gives a fault for a different error', async () => {
    const { input, part } = open({ changed: throwing })
    await input.submit({ type: 'update/start' })
    expect((await input.submit(setPrompt('x'))).ok).toBe(true)
    expect(part().fault).toMatchObject({ message: 'boom', event: 'changed' })
    expect(part().fault).not.toHaveProperty('reference')
  })

  it('gives a fault with the default mode for the same change', async () => {
    const { input, part } = open({ changed: onPrompt }, 'fault')
    await input.submit({ type: 'update/start' })
    expect((await input.submit(setPrompt('x'))).ok).toBe(true)
    expect(part().fault).toMatchObject({ reference: 'target' })
  })
})
