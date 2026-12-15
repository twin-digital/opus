import { createStore, type Model } from '@thrashplay/wishem-core'
import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createHub } from '@thrashplay/wishem-hub'
import type { LoadedScript, ScriptSet } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary } from './library.js'
import type { UpdatePart } from './part.js'
import { UPDATE_ID, createUpdate } from './update.js'

const COUNTER = 'ct_11111111-1111-4111-8111-111111111111'
const COLORED = 'ct_22222222-2222-4222-8222-222222222222'
const COUNT = 'fld_11111111-1111-4111-8111-111111111111'
const COLOR = 'fld_22222222-2222-4222-8222-222222222222'
const E1 = 'e_11111111-1111-4111-8111-111111111111'
const E2 = 'e_22222222-2222-4222-8222-222222222222'
const E3 = 'e_33333333-3333-4333-8333-333333333333'
const A1 = 'a_11111111-1111-4111-8111-111111111111'
const C1 = 'c_11111111-1111-4111-8111-111111111111'
const C2 = 'c_22222222-2222-4222-8222-222222222222'
const C3 = 'c_33333333-3333-4333-8333-333333333333'
const C4 = 'c_44444444-4444-4444-8444-444444444444'
const C5 = 'c_55555555-5555-4555-8555-555555555555'
const C6 = 'c_66666666-6666-4666-8666-666666666666'

const counter = (id: string, enabled = true) => ({ id, type: COUNTER, enabled, fields: { [COUNT]: 0 } })
const colored = (id: string) => ({ id, type: COLORED, enabled: true, fields: { [COLOR]: '#1d4ed8' } })

/**
 * E1 has two `Counter` components, E2 has two `Colored` components, and E3 has one `Counter` component.
 */
const model = (patch: Partial<Model> = {}): Model => ({
  assets: [],
  definitions: [
    { id: COUNTER, label: 'Counter', fields: [{ id: COUNT, label: 'count', type: 'number' }] },
    { id: COLORED, label: 'Colored', fields: [{ id: COLOR, label: 'color', type: 'string' }] },
  ],
  entities: [
    { id: E1, enabled: true, components: [counter(C1), counter(C2)] },
    { id: E2, enabled: true, components: [colored(C3), colored(C4)] },
    { id: E3, enabled: true, components: [counter(C5)] },
  ],
  ...patch,
})

type Handlers = LoadedScript['handlers']

const countScript = (handlers: Handlers): LoadedScript => ({
  name: 'Count',
  code: '',
  componentType: COUNTER,
  props: { count: COUNT },
  handlers,
})
const colorScript = (handlers: Handlers): LoadedScript => ({
  name: 'Color',
  code: '',
  componentType: COLORED,
  props: { color: COLOR },
  handlers,
})

/**
 * The digest of a script is the label and the name.
 */
const setOf = (label: string, ...scripts: LoadedScript[]): ScriptSet => ({
  scripts,
  digests: Object.fromEntries(scripts.map((script) => [script.name, `${label}:${script.name}`])),
  digest: label,
})

const addTo = (by: number): Handlers => ({
  'time/advance': (props) => ({ count: (props.count as number) + by }),
})

const open = (first: ScriptSet, start: Model = model()) => {
  const library = createScriptLibrary(first)
  const subsystems = [createTime(), ...createUpdate({ store: createStore({ model: start }), library })]
  const hub = createHub({ subsystems })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  const store = () => hub.read().store as Model
  const update = () => hub.read()[UPDATE_ID] as UpdatePart
  const counts = () =>
    store().entities.flatMap((entity) =>
      entity.components.filter((c) => c.type === COUNTER).map((c) => c.fields[COUNT] as number),
    )
  const color = (id: string) =>
    store()
      .entities.flatMap((entity) => entity.components)
      .find((c) => c.id === id)?.fields[COLOR]
  const tick = () => input.submit(timeInputs.advance(50))
  const start_ = () => input.submit({ type: 'update/start' })
  const reload = async (next: ScriptSet) => {
    const version = library.add(next)
    return input.submit({ type: 'update/reload', payload: { version, digest: next.digest } })
  }
  return { hub, input, library, store, update, counts, color, tick, start: start_, reload }
}

const problemsOf = (result: Awaited<ReturnType<ReturnType<typeof open>['tick']>>) =>
  result.ok ? [] : result.problems.map((problem) => problem.message)

describe('the subsystems of the update', () => {
  it('wraps a store with a different ID and declares the inputs of a reload', () => {
    const [update, wrapped] = createUpdate({ store: createStore({ model: model(), id: 'product' }) })
    expect(update.id).toBe('update')
    expect(wrapped.id).toBe('product')
    expect(update.inputs.slice(-8)).toEqual([
      'time/advance',
      'time/set-running',
      'update/start',
      'update/reload',
      'update/reload-failed',
      'update/send',
      'update/resume',
      'tasks/result',
    ])
    expect(update.inputs).toEqual(wrapped.inputs)
  })

  it('has the first part with the version 1, the digest of the first set, and no error', () => {
    const [update] = createUpdate({ library: createScriptLibrary(setOf('d1')), store: createStore({ model: model() }) })
    expect(update.initial).toEqual({
      begun: false,
      started: [],
      fault: null,
      missed: null,
      writes: [],
      version: 1,
      digest: 'd1',
      reloadError: null,
      marks: [],
      taskResult: null,
      waiting: [],
    })
  })

  it('has the digest "" for the scripts of the option scripts', () => {
    const [update] = createUpdate({ scripts: [], store: createStore({ model: model() }) })
    expect(update.initial).toMatchObject({ version: 1, digest: '' })
  })

  it('refuses the options scripts and library together', () => {
    expect(() =>
      createUpdate({ scripts: [], library: createScriptLibrary(setOf('d1')), store: createStore({ model: model() }) }),
    ).toThrow(/library/)
  })

  it('holds the version and the digest of the first set after update/start', async () => {
    const { start, update } = open(setOf('d1', countScript(addTo(1))))
    await start()
    expect(update()).toMatchObject({ begun: true, version: 1, digest: 'd1', reloadError: null })
  })
})

describe('update/reload', () => {
  it('keeps the live state and runs the new code from the next tick', async () => {
    const { start, tick, reload, counts, update } = open(setOf('d1', countScript(addTo(1))))
    await start()
    for (let i = 0; i < 7; i++) {
      await tick()
    }
    expect(counts()).toEqual([7, 7, 7])
    const result = await reload(setOf('d2', countScript({ ...addTo(10), start: () => ({ count: 0 }) })))
    expect(result.ok).toBe(true)
    expect(counts()).toEqual([7, 7, 7])
    expect(update()).toMatchObject({ version: 2, digest: 'd2', started: [C1, C2, C3, C4, C5] })
    await tick()
    expect(counts()).toEqual([17, 17, 17])
  })

  it('refuses a version that the process did not load', async () => {
    const { start, input, update } = open(setOf('d1', countScript(addTo(1))))
    await start()
    const before = update()
    const result = await input.submit({ type: 'update/reload', payload: { version: 9, digest: 'x' } })
    expect(result).toMatchObject({ ok: false, reason: 'invalid' })
    expect(problemsOf(result)).toEqual(['The version 9 of the scripts is not loaded in this process.'])
    expect(update()).toEqual(before)
  })

  it('refuses a digest that differs', async () => {
    const { start, input, library, update } = open(setOf('d1', countScript(addTo(1))))
    await start()
    library.add(setOf('d2', countScript(addTo(10))))
    const before = update()
    const result = await input.submit({ type: 'update/reload', payload: { version: 2, digest: 'other' } })
    expect(result).toMatchObject({ ok: false, reason: 'invalid' })
    expect(problemsOf(result)).toEqual([
      'The version 2 of the scripts in this process is not the version of the record.',
    ])
    expect(update()).toEqual(before)
  })

  it('refuses a digest of the same length that differs', async () => {
    const { start, input, library, update } = open(setOf('d1', countScript(addTo(1))))
    await start()
    library.add(setOf('d2', countScript(addTo(10))))
    const before = update()
    const result = await input.submit({ type: 'update/reload', payload: { version: 2, digest: 'e2' } })
    expect(problemsOf(result)).toEqual([
      'The version 2 of the scripts in this process is not the version of the record.',
    ])
    expect(update()).toEqual(before)
  })

  it('refuses a digest that is not a string', async () => {
    const { start, input } = open(setOf('d1', countScript(addTo(1))))
    await start()
    const result = await input.submit({ type: 'update/reload', payload: { version: 1, digest: 1 } })
    expect(problemsOf(result)).toEqual(['The payload of update/reload has no number version and no string digest.'])
  })

  it('refuses a payload with no version and digest', async () => {
    const { input } = open(setOf('d1'))
    const result = await input.submit({ type: 'update/reload', payload: { version: 1 } })
    expect(result).toMatchObject({ ok: false, reason: 'invalid' })
  })

  it('runs no handler for the current version, and clears the error', async () => {
    const calls: string[] = []
    const { start, input, update } = open(setOf('d1', countScript({ ...addTo(1), reload: () => void calls.push('r') })))
    await start()
    await input.submit({ type: 'update/reload-failed', payload: { message: 'broken' } })
    expect(update().reloadError).not.toBeNull()
    await input.submit({ type: 'update/reload', payload: { version: 1, digest: 'd1' } })
    expect(update()).toMatchObject({ version: 1, reloadError: null })
    expect(calls).toEqual([])
  })

  it('sends no event before update/start, and update/start then runs the new start', async () => {
    const calls: string[] = []
    const { start, reload, update, counts } = open(setOf('d1', countScript({ reload: () => void calls.push('r') })))
    await reload(setOf('d2', countScript({ reload: () => void calls.push('r'), start: () => ({ count: 5 }) })))
    expect(calls).toEqual([])
    expect(update()).toMatchObject({ begun: false, version: 2 })
    await start()
    expect(counts()).toEqual([5, 5, 5])
    expect(calls).toEqual([])
  })
})

describe('a removed script', () => {
  it('runs no handler of the script after the reload, and keeps the state of the other scripts', async () => {
    const calls: string[] = []
    const first = setOf(
      'd1',
      countScript({ ...addTo(1), reload: () => void calls.push('count') }),
      colorScript({ 'time/advance': () => ({ color: '#111111' }) }),
    )
    const { start, tick, reload, counts, color, update } = open(first)
    await start()
    await tick()
    await tick()
    expect(counts()).toEqual([2, 2, 2])
    const next = setOf('d2', colorScript({ 'time/advance': () => ({ color: '#222222' }) }))
    expect((await reload(next)).ok).toBe(true)
    expect(update()).toMatchObject({ version: 2, digest: 'd2' })
    await tick()
    await tick()
    expect(counts()).toEqual([2, 2, 2])
    expect(color(C3)).toBe('#222222')
    expect(calls).toEqual([])
  })
})

describe('a removed script', () => {
  it('runs no handler of the script after the reload, and keeps the state of the other scripts', async () => {
    const calls: string[] = []
    const first = setOf(
      'd1',
      countScript({ ...addTo(1), reload: () => void calls.push('count') }),
      colorScript({ 'time/advance': () => ({ color: '#111111' }) }),
    )
    const { start, tick, reload, counts, color, update } = open(first)
    await start()
    await tick()
    await tick()
    expect(counts()).toEqual([2, 2, 2])
    const next = setOf('d2', colorScript({ 'time/advance': () => ({ color: '#222222' }) }))
    expect((await reload(next)).ok).toBe(true)
    expect(update()).toMatchObject({ version: 2, digest: 'd2' })
    await tick()
    await tick()
    expect(counts()).toEqual([2, 2, 2])
    expect(color(C3)).toBe('#222222')
    expect(calls).toEqual([])
  })
})

describe('the event reload', () => {
  const reloading = (name: string, calls: string[]): Handlers => ({
    reload: (_props, { self }) => void calls.push(`${name}:${self.component}`),
  })

  it('goes only to the components of the changed script, in the model order', async () => {
    const calls: string[] = []
    const first = setOf('d1', countScript(reloading('old', calls)), colorScript(reloading('oldColor', calls)))
    const { start, reload } = open(first)
    await start()
    const next: ScriptSet = {
      scripts: [countScript(reloading('Count', calls)), colorScript(reloading('Color', calls))],
      digests: { Count: 'd2:Count', Color: 'd1:Color' },
      digest: 'd2',
    }
    await reload(next)
    expect(calls).toEqual([`Count:${C1}`, `Count:${C2}`, `Count:${C5}`])
  })

  it('goes to the components of a new script, and not start', async () => {
    const calls: string[] = []
    const { start, reload, update } = open(setOf('d1'))
    await start()
    expect(update().started).toEqual([C1, C2, C3, C4, C5])
    await reload(setOf('d2', countScript({ ...reloading('Count', calls), start: () => void calls.push('start') })))
    expect(calls).toEqual([`Count:${C1}`, `Count:${C2}`, `Count:${C5}`])
  })

  it('does not go to a disabled component or a component of a disabled entity', async () => {
    const calls: string[] = []
    const start = model()
    const disabled: Model = {
      ...start,
      entities: [
        { id: E1, enabled: true, components: [counter(C1), counter(C2, false)] },
        start.entities[1],
        { ...start.entities[2], enabled: false },
      ],
    }
    const opened = open(setOf('d1', countScript({})), disabled)
    await opened.start()
    await opened.reload(setOf('d2', countScript(reloading('Count', calls))))
    expect(calls).toEqual([`Count:${C1}`])
  })

  it('does not go to a component of an asset', async () => {
    const withAsset = model({ assets: [{ id: A1, enabled: true, components: [counter(C6)] }] })
    const set = (by: number) =>
      countScript({ reload: (_props, { self }) => (self.entity === E1 ? { count: 100 } : undefined), ...addTo(by) })
    const opened = open(setOf('d1', set(1)), withAsset)
    await opened.start()
    await opened.reload(setOf('d2', set(1)))
    expect(opened.counts()).toEqual([100, 100, 0])
    const asset = opened.store().assets[0]?.components[0]
    expect(asset.fields[COUNT]).toBe(0)
  })

  it('writes the result of a handler, and names the script in writes', async () => {
    const opened = open(setOf('d1', colorScript({})))
    await opened.start()
    await opened.reload(setOf('d2', colorScript({ reload: () => ({ color: '#000000' }) })))
    expect(opened.color(C3)).toBe('#000000')
    expect(opened.color(C4)).toBe('#000000')
    const writes = opened.update().writes
    expect(writes.length).toBe(2)
    expect(writes.every((write) => write.script === 'Color')).toBe(true)
  })

  it('writes nothing again in the next input', async () => {
    const opened = open(setOf('d1', colorScript({})))
    await opened.start()
    await opened.reload(setOf('d2', colorScript({ reload: () => ({ color: '#000000' }) })))
    await opened.tick()
    expect(opened.update().writes).toEqual([])
  })

  it('gives a fault when a handler throws, and keeps the new version and no write', async () => {
    const opened = open(setOf('d1', colorScript({})))
    await opened.start()
    let seen = 0
    const result = await opened.reload(
      setOf(
        'd2',
        colorScript({
          reload: () => {
            if (seen++ === 1) {
              throw new Error('boom')
            }
            return { color: '#000000' }
          },
        }),
      ),
    )
    expect(result.ok).toBe(true)
    const part = opened.update()
    expect(part.version).toBe(2)
    expect(part.fault).toMatchObject({ script: 'Color', event: 'reload', message: 'boom', component: C4 })
    expect(opened.color(C3)).toBe('#1d4ed8')
    expect(part.writes).toEqual([])
    expect(part.missed).toMatchObject({ live: [C1, C2, C3, C4, C5].filter((id) => part.started.includes(id)) })
    expect(part.missed?.reloaded).toEqual(['Color'])
  })
})

describe('update/reload-failed', () => {
  it('records the message and the sequence number, and keeps the code', async () => {
    const { start, tick, input, update, counts, hub } = open(setOf('d1', countScript(addTo(1))))
    await start()
    await tick()
    const result = await input.submit({ type: 'update/reload-failed', payload: { message: 'Count.ts: SyntaxError' } })
    expect(result.ok).toBe(true)
    const seq = hub.record().at(-1)?.seq
    expect(update().reloadError).toEqual({ message: 'Count.ts: SyntaxError', seq })
    expect(update().version).toBe(1)
    await tick()
    expect(counts()).toEqual([2, 2, 2])
  })

  it('runs no handler in the input', async () => {
    const calls: string[] = []
    const { start, input } = open(setOf('d1', countScript({ 'time/advance': () => void calls.push('t') })))
    await start()
    await input.submit({ type: 'update/reload-failed', payload: { message: 'x' } })
    expect(calls).toEqual([])
  })

  it('applies no write of an earlier input again', async () => {
    const { start, tick, input, counts } = open(setOf('d1', countScript(addTo(1))))
    await start()
    await tick()
    await input.submit({ type: 'update/reload-failed', payload: { message: 'x' } })
    expect(counts()).toEqual([1, 1, 1])
  })

  it('refuses a payload with no message', async () => {
    const { input } = open(setOf('d1'))
    const result = await input.submit({ type: 'update/reload-failed', payload: {} })
    expect(result).toMatchObject({ ok: false, reason: 'invalid' })
  })

  it('is cleared by a later reload', async () => {
    const { start, input, reload, update } = open(setOf('d1', countScript(addTo(1))))
    await start()
    await input.submit({ type: 'update/reload-failed', payload: { message: 'x' } })
    expect(update().reloadError).not.toBeNull()
    await reload(setOf('d3', countScript(addTo(10))))
    expect(update()).toMatchObject({ reloadError: null, version: 2, digest: 'd3' })
  })
})
