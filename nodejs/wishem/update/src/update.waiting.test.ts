import { TIME_ID, createTime, timeInputs, type TimePart } from '@thrashplay/wishem-clock'
import { createStore, storeInputs, type Model } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import { task, type Handler, type LoadedScript, type PropValue, type ScriptSet } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary } from './library.js'
import type { UpdatePart } from './part.js'
import { UPDATE_ID, createUpdate } from './update.js'

const COLORED = 'ct_11111111-1111-4111-8111-111111111111'
const COUNTER = 'ct_22222222-2222-4222-8222-222222222222'
const COLOR = 'fld_11111111-1111-4111-8111-111111111111'
const PHASE = 'fld_22222222-2222-4222-8222-222222222222'
const COUNT = 'fld_33333333-3333-4333-8333-333333333333'
const E1 = 'e_11111111-1111-4111-8111-111111111111'
const C1 = 'c_11111111-1111-4111-8111-111111111111'
const C2 = 'c_22222222-2222-4222-8222-222222222222'

const definitions = (phase: boolean): Model['definitions'] => [
  {
    id: COLORED,
    label: 'Color',
    fields: [
      { id: COLOR, label: 'color', type: 'string' },
      ...(phase ? [{ id: PHASE, label: 'phase', type: 'number' as const }] : []),
    ],
  },
  { id: COUNTER, label: 'Count', fields: [{ id: COUNT, label: 'count', type: 'number' }] },
]

const model: Model = {
  assets: [],
  definitions: definitions(true),
  entities: [
    {
      id: E1,
      enabled: true,
      components: [
        { id: C1, type: COLORED, enabled: true, fields: { [COLOR]: '#1d4ed8', [PHASE]: 1 } },
        { id: C2, type: COUNTER, enabled: true, fields: { [COUNT]: 0 } },
      ],
    },
  ],
}

const WAIT = [{ script: 'Color', componentType: COLORED, missing: [{ prop: 'phase', field: PHASE }] }]

const removePhase = storeInputs().replaceDefinitions({ definitions: definitions(false) })
const addPhase = storeInputs().replaceDefinitions({ definitions: definitions(true) })
const shuffle = { type: 'update/send', payload: { component: C1, name: 'shuffle' } }

/**
 * `LoadedScript.handlers` has no type for a task, so a test casts it.
 */
const asTask = (...args: Parameters<typeof task>) => task(...args) as unknown as Handler<Record<string, PropValue>>

const open = (colorHandlers?: LoadedScript['handlers']) => {
  const calls: string[] = []
  const broken = { count: false }
  const note =
    (name: string): Handler<Record<string, PropValue>> =>
    (_props, { event }) =>
      void calls.push(`${name}:${event.type}`)
  const color: LoadedScript = {
    name: 'Color',
    code: '',
    componentType: COLORED,
    props: { color: COLOR, phase: PHASE },
    handlers: colorHandlers ?? {
      start: note('Color'),
      'time/advance': note('Color'),
      reload: note('Color'),
      changed: note('Color'),
      shuffle: () => {
        calls.push('Color:shuffle')
        return { color: '#000000' }
      },
    },
  }
  const count: LoadedScript = {
    name: 'Count',
    code: '',
    componentType: COUNTER,
    props: { count: COUNT },
    handlers: {
      'time/advance': (props) => {
        if (broken.count) {
          throw new Error('boom')
        }
        calls.push('Count:time/advance')
        return { count: (props.count as number) + 1 }
      },
    },
  }
  const set = (label: string, scripts: LoadedScript[]): ScriptSet => ({
    scripts,
    digests: Object.fromEntries(scripts.map((script) => [script.name, `${label}:${script.name}`])),
    digest: label,
  })
  const library = createScriptLibrary(set('v1', [color, count]))
  const hub = createHub({
    subsystems: [createTime(), ...createUpdate({ store: createStore({ model }), library })],
  })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  const update = () => hub.read()[UPDATE_ID] as UpdatePart
  const tick = () => input.submit(timeInputs.advance(50))
  const reload = (label: string, next: LoadedScript) => {
    const loaded = set(label, [next, count])
    const version = library.add(loaded)
    return input.submit({ type: 'update/reload', payload: { version, digest: loaded.digest } })
  }
  /**
   * Starts the scripts, removes the field `PHASE`, and forgets the calls.
   */
  const wait = async () => {
    await input.submit({ type: 'update/start' })
    await input.submit(removePhase)
    calls.length = 0
  }
  return { hub, input, update, tick, reload, wait, calls, broken, color }
}

describe('the part update of a waiting script', () => {
  it('has no waiting script in the first part', () => {
    expect(open().update().waiting).toEqual([])
  })

  it('holds the script after the removal of its field, and its changed handler does not run', async () => {
    const { input, update, calls } = open()
    await input.submit({ type: 'update/start' })
    expect(update().waiting).toEqual([])
    calls.length = 0
    await input.submit(removePhase)
    expect(update().waiting).toEqual(WAIT)
    expect(calls).toEqual([])
  })

  it('holds no script after the field comes back, and the next tick runs its handler', async () => {
    const { input, update, tick, wait, calls } = open()
    await wait()
    await input.submit(addPhase)
    expect(update().waiting).toEqual([])
    expect(calls).toEqual([])
    await tick()
    expect(calls).toContain('Color:time/advance')
  })

  it('ends the wait at a reload with no map of the field, and sends reload', async () => {
    const { update, reload, wait, calls, color } = open()
    await wait()
    await reload('v2', { ...color, props: { color: COLOR } })
    expect(update().waiting).toEqual([])
    expect(calls).toEqual(['Color:reload'])
  })

  it('keeps the wait at a reload that still maps the field, and sends no reload', async () => {
    const { update, reload, wait, calls, color } = open()
    await wait()
    await reload('v2', color)
    expect(update().waiting).toEqual(WAIT)
    expect(calls).toEqual([])
  })

  it('keeps the same waiting object after a tick', async () => {
    const { update, tick, wait } = open()
    await wait()
    const before = update().waiting
    await tick()
    await tick()
    expect(update().waiting).toBe(before)
  })
})

describe('the events of a waiting script', () => {
  it('runs the other scripts at a tick, with no fault and a running time', async () => {
    const { hub, input, update, tick, wait, calls } = open()
    await wait()
    await input.submit(timeInputs.setRunning(true))
    await tick()
    expect(calls).toEqual(['Count:time/advance'])
    expect(update().fault).toBeNull()
    expect((hub.read()[TIME_ID] as TimePart).running).toBe(true)
  })

  it('accepts update/send, runs no handler, and writes nothing', async () => {
    const { input, update, wait, calls } = open()
    await wait()
    expect(await input.submit(shuffle)).toMatchObject({ ok: true })
    expect(calls).toEqual([])
    expect(update().writes).toEqual([])
  })

  it('sends no changed for a change during the wait, also after the end', async () => {
    const { input, wait, calls } = open()
    await wait()
    await input.submit(storeInputs().setField({ component: C1, field: COLOR, value: '#b91c1c' }))
    await input.submit(addPhase)
    expect(calls).toEqual([])
  })

  it('counts a component that gets start during the wait as started, and sends no start later', async () => {
    const { input, update, calls } = open()
    await input.submit(removePhase)
    await input.submit({ type: 'update/start' })
    expect(update().started).toEqual([C1, C2])
    await input.submit(addPhase)
    expect(calls).toEqual([])
  })

  it('makes no task mark', async () => {
    const { input, update, tick } = open({ 'time/advance': asTask(() => Promise.resolve(undefined)) })
    await input.submit({ type: 'update/start' })
    await tick()
    expect(update().marks).toHaveLength(1)
    await input.submit(removePhase)
    await tick()
    expect(update().marks).toEqual([])
  })

  it('drops the held event of the waiting script at the clear of a fault of an other script', async () => {
    const { input, update, tick, calls, broken } = open()
    await input.submit({ type: 'update/start' })
    broken.count = true
    await tick()
    expect(update().fault?.script).toBe('Count')
    await input.submit(removePhase)
    expect(update().waiting).toEqual(WAIT)
    expect(update().missed?.changed).toEqual({ [C1]: ['phase'] })
    broken.count = false
    calls.length = 0
    await input.submit(timeInputs.setRunning(true))
    expect(update().fault).toBeNull()
    expect(update().missed).toBeNull()
    expect(calls).toEqual([])
  })
})
