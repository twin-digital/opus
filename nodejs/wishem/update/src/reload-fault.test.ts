import { createStore, storeInputs, type Model } from '@thrashplay/wishem-core'
import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createHub } from '@thrashplay/wishem-hub'
import type { LoadedScript, ScriptSet } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary } from './library.js'
import type { UpdatePart } from './part.js'
import { UPDATE_ID, createUpdate } from './update.js'

const COLORED = 'ct_22222222-2222-4222-8222-222222222222'
const OTHER = 'ct_33333333-3333-4333-8333-333333333333'
const COLOR = 'fld_22222222-2222-4222-8222-222222222222'
const PTR = 'fld_44444444-4444-4444-8444-444444444444'
const E1 = 'e_11111111-1111-4111-8111-111111111111'
const A = 'c_11111111-1111-4111-8111-111111111111'
const B = 'c_22222222-2222-4222-8222-222222222222'
const BLUE = '#1d4ed8'
const BLACK = '#000000'

const colored = (id: string) => ({ id, type: COLORED, enabled: true, fields: { [COLOR]: BLUE } })

/**
 * One entity with the `Color` components `a` and `b`.
 */
const model = (): Model => ({
  assets: [],
  definitions: [
    { id: COLORED, label: 'Colored', fields: [{ id: COLOR, label: 'color', type: 'string' }] },
    { id: OTHER, label: 'Other', fields: [{ id: COLOR, label: 'color', type: 'string' }] },
  ],
  entities: [{ id: E1, enabled: true, components: [colored(A), colored(B)] }],
})

type Handlers = LoadedScript['handlers']

const colorScript = (handlers: Handlers): LoadedScript => ({
  name: 'Color',
  code: '',
  componentType: COLORED,
  props: { color: COLOR },
  handlers,
})

const otherScript = (handlers: Handlers): LoadedScript => ({
  name: 'Other',
  code: '',
  componentType: OTHER,
  props: { color: COLOR },
  handlers,
})

/**
 * The digest of a script is its name and the label.
 */
const setOf = (label: string, ...scripts: LoadedScript[]): ScriptSet => ({
  scripts,
  digests: Object.fromEntries(scripts.map((script) => [script.name, `${script.name}:${label}`])),
  digest: label,
})

const harness = async (first: ScriptSet, initial: Model = model()) => {
  const library = createScriptLibrary(first)
  const hub = createHub({
    subsystems: [createTime(), ...createUpdate({ store: createStore({ model: initial }), library })],
  })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  await input.submit({ type: 'update/start' })
  const update = () => hub.read()[UPDATE_ID] as UpdatePart
  const reload = (next: ScriptSet) => {
    const version = library.add(next)
    return input.submit({ type: 'update/reload', payload: { version, digest: next.digest } })
  }
  return {
    input,
    update,
    store: () => hub.read().store as Model,
    reload,
    tick: () => input.submit(timeInputs.advance(50)),
    resume: () => input.submit(timeInputs.setRunning(true)),
    set: (component: string, value: string) => input.submit(storeInputs().setField({ component, field: COLOR, value })),
  }
}

/**
 * A script set whose handlers write each event to `seen`.
 */
const watching = (label: string, seen: string[], extra: Handlers = {}): ScriptSet => {
  const log =
    (name: string): Handlers['start'] =>
    (props, { self }) => {
      seen.push(`${label}.${name}:${self.component === A ? 'a' : 'b'}:${props.color as string}`)
      return undefined
    }
  const set = setOf(
    label,
    colorScript({
      reload: log('reload'),
      changed: log('changed'),
      enable: log('enable'),
      disable: log('disable'),
      start: log('start'),
      ...extra,
    }),
    otherScript({ start: log('other.start') }),
  )
  return { ...set, digests: { ...set.digests, Other: 'Other:v1' } }
}

/**
 * The version 1 throws at the first tick, so the part holds a fault.
 */
const faulted = async (seen: string[], extra: Handlers = {}, initial: Model = model()) => {
  const bad = colorScript({
    'time/advance': () => {
      throw new Error('boom')
    },
  })
  const run = await harness(setOf('v1', bad, otherScript({})), initial)
  await run.tick()
  expect(run.update().fault).not.toBeNull()
  return { ...run, next: (label = 'v2') => watching(label, seen, extra) }
}

describe('a reload while a fault is held', () => {
  it('holds the names of the corrected scripts in sorted order', async () => {
    const first = { ...watching('v2', []), digest: 'v2', digests: { Color: 'Color:v1', Other: 'Other:v2' } }
    const { reload, update } = await faulted([])
    await reload(first)
    await reload(watching('v3', []))
    expect(update().missed?.corrected).toEqual(['Color', 'Other'])
  })

  it('runs a later handler of one component against the model that the earlier handler wrote', async () => {
    const RED = '#ff0000'
    const { set, reload, resume, next, store } = await faulted([], {
      reload: () => ({ color: BLACK }),
      changed: () => ({ color: RED }),
    })
    await set(A, RED)
    await reload(next())
    await resume()
    expect(store().entities[0]?.components.map((c) => c.fields[COLOR])).toEqual([RED, BLACK])
  })

  it('reads a reference that an earlier handler wrote in the same input', async () => {
    const RED = '#ff0000'
    const linked = model()
    linked.definitions[0]?.fields.push({
      id: PTR,
      label: 'ptr',
      type: 'component',
      requires: [{ name: 'color', type: 'string' }],
    })
    const { set, reload, resume, store } = await faulted([], {}, linked)
    const script = colorScript({
      reload: (_props, { self }) => (self.component === A ? { ptr: B } : undefined),
      changed: (_props, { ref }) => {
        const target = ref('ptr')
        return target ? { color: target.color } : undefined
      },
    })
    await set(A, RED)
    await reload(setOf('v2', { ...script, props: { color: COLOR, ptr: PTR } }, otherScript({})))
    await resume()
    expect(store().entities[0]?.components[0]?.fields[COLOR]).toBe(BLUE)
  })

  it('sets the code, keeps the fault, runs no handler, and holds the names of the changed scripts', async () => {
    const seen: string[] = []
    const { reload, next, update } = await faulted(seen)
    const result = await reload(next())
    expect(result.ok).toBe(true)
    expect(seen).toEqual([])
    expect(update()).toMatchObject({ version: 2, digest: 'v2', reloadError: null })
    expect(update().fault).toMatchObject({ script: 'Color', event: 'time/advance' })
    expect(update().missed?.reloaded).toEqual(['Color'])
    expect(update().missed?.corrected).toEqual(['Color'])
  })

  it('keeps the names of two reloads in the order of the names', async () => {
    const { reload, update } = await faulted([])
    await reload(setOf('v2', otherScript({})))
    await reload(setOf('v3', colorScript({}), otherScript({ start: () => undefined })))
    expect(update().missed?.reloaded).toEqual(['Color', 'Other'])
    expect(update().missed?.corrected).toEqual(['Color', 'Other'])
  })

  it('keeps the names of an earlier held reload when a later reload changes other scripts', async () => {
    const { reload, update } = await faulted([])
    const first = setOf('v2', colorScript({}), otherScript({}))
    await reload({ ...first, digests: { Color: 'Color:v2', Other: 'Other:v1' } })
    expect(update().missed?.corrected).toEqual(['Color'])
    const second = setOf('v3', colorScript({}), otherScript({}))
    await reload({ ...second, digests: { Color: 'Color:v2', Other: 'Other:v3' } })
    expect(update().missed?.reloaded).toEqual(['Color', 'Other'])
    expect(update().missed?.corrected).toEqual(['Color', 'Other'])
  })

  it('gives reload at the clear to the components of each script that a held reload changed', async () => {
    const seen: string[] = []
    const C = 'c_33333333-3333-4333-8333-333333333333'
    const withOther: Model = {
      ...model(),
      entities: [{ id: E1, enabled: true, components: [colored(A), colored(B), { ...colored(C), type: OTHER }] }],
    }
    const { reload, resume, update } = await faulted(seen, {}, withOther)
    const log =
      (name: string): Handlers['start'] =>
      (_props, { self }) => {
        seen.push(`${name}:${self.component}`)
        return undefined
      }
    const scripts = [colorScript({ reload: log('color') }), otherScript({ reload: log('other') })]
    const withDigests = (label: string, digests: Record<string, string>): ScriptSet => ({
      ...setOf(label, ...scripts),
      digests,
    })
    await reload(withDigests('v2', { Color: 'Color:v2', Other: 'Other:v1' }))
    await reload(withDigests('v3', { Color: 'Color:v2', Other: 'Other:v3' }))
    expect(update().missed?.reloaded).toEqual(['Color', 'Other'])
    await resume()
    expect(update().fault).toBeNull()
    expect(seen).toEqual([`color:${A}`, `color:${B}`, `other:${C}`])
  })

  it('refuses a version that is not loaded, and keeps the part', async () => {
    const { input, update } = await faulted([])
    const before = update()
    const result = await input.submit({ type: 'update/reload', payload: { version: 9, digest: 'x' } })
    expect(result).toMatchObject({ ok: false, reason: 'invalid' })
    expect(update()).toBe(before)
  })

  it('runs the handler of reload of the new code at the clear, and then the new handler of time/advance', async () => {
    const seen: string[] = []
    const ticks: string[] = []
    const { reload, next, resume, tick, update } = await faulted(seen, {
      'time/advance': (_props, { self }) => void ticks.push(self.component),
    })
    await reload(next())
    expect((await resume()).ok).toBe(true)
    expect(seen).toEqual([`v2.reload:a:${BLUE}`, `v2.reload:b:${BLUE}`])
    expect(update().fault).toBeNull()
    expect(update().missed).toBeNull()
    await tick()
    expect(ticks).toEqual([A, B])
  })

  it('gives disable of the new code to a component that was disabled, and no reload', async () => {
    const seen: string[] = []
    const { input, reload, next, resume } = await faulted(seen)
    await reload(next())
    await input.submit(storeInputs().setComponentEnabled({ component: A, enabled: false }))
    await resume()
    expect(seen).toEqual([`v2.disable:a:${BLUE}`, `v2.reload:b:${BLUE}`])
  })

  it('gives start of the script of the new type to a component that gets a different type, and no reload', async () => {
    const seen: string[] = []
    const { input, reload, next, resume } = await faulted(seen)
    await reload(next())
    const retyped: Model = {
      ...model(),
      entities: [{ id: E1, enabled: true, components: [{ ...colored(A), type: OTHER }, colored(B)] }],
    }
    await input.submit(storeInputs().replaceModel(retyped))
    await resume()
    expect(seen).toEqual([`v2.other.start:a:${BLUE}`, `v2.reload:b:${BLUE}`])
  })

  it('gives reload and then changed to a component, and the props hold the color of the input', async () => {
    const seen: string[] = []
    const { reload, next, set, resume } = await faulted(seen)
    await reload(next())
    await set(A, BLACK)
    await resume()
    expect(seen).toEqual([`v2.reload:a:${BLACK}`, `v2.changed:a:${BLACK}`, `v2.reload:b:${BLUE}`])
  })

  it('gives reload and changed of a, and then of b, for two components', async () => {
    const seen: string[] = []
    const { reload, next, set, resume } = await faulted(seen)
    await reload(next())
    await set(A, BLACK)
    await set(B, BLACK)
    await resume()
    expect(seen).toEqual([
      `v2.reload:a:${BLACK}`,
      `v2.changed:a:${BLACK}`,
      `v2.reload:b:${BLACK}`,
      `v2.changed:b:${BLACK}`,
    ])
  })

  it('gives changed and no reload for a changed field when no script changed', async () => {
    const seen: string[] = []
    const { reload, set, resume, update } = await faulted(seen)
    await reload({ ...watching('v2', seen), digests: { Color: 'Color:v1', Other: 'Other:v1' } })
    expect(update().missed?.reloaded).toEqual([])
    await set(A, BLACK)
    await resume()
    expect(seen).toEqual([`v2.changed:a:${BLACK}`])
  })
})

describe('a reload-failed while a fault is held', () => {
  it('sets reloadError, keeps the fault, and runs no handler', async () => {
    const { input, update } = await faulted([])
    const fault = update().fault
    const result = await input.submit({ type: 'update/reload-failed', payload: { message: 'Color.ts: broken' } })
    expect(result.ok).toBe(true)
    expect(update().reloadError).toMatchObject({ message: 'Color.ts: broken' })
    expect(update().fault).toEqual(fault)
    expect(update().missed).not.toBeNull()
  })
})

describe('a fault that keeps the held reload', () => {
  it('holds the reload for each component after a handler of reload throws in a live reload', async () => {
    const seen: string[] = []
    const { update, reload, resume } = await harness(setOf('v1', colorScript({}), otherScript({})))
    await reload(
      watching('v2', seen, {
        reload: (_props, { self }) => {
          if (self.component === B) {
            throw new Error('bad reload')
          }
          return undefined
        },
      }),
    )
    expect(update().fault).toMatchObject({ script: 'Color', event: 'reload', component: B })
    expect(update().missed?.reloaded).toEqual(['Color'])
    expect(update().missed?.corrected).toEqual([])
    await reload(watching('v3', seen))
    expect(update().fault).not.toBeNull()
    expect(update().missed?.corrected).toEqual(['Color'])
    await resume()
    expect(seen).toEqual([`v3.reload:a:${BLUE}`, `v3.reload:b:${BLUE}`])
  })

  it('keeps missed.reloaded when the input of the clear faults', async () => {
    const seen: string[] = []
    const { reload, resume, update } = await faulted(seen)
    await reload(
      watching('v2', seen, {
        reload: () => {
          throw new Error('still bad')
        },
      }),
    )
    const result = await resume()
    expect(result.ok).toBe(true)
    expect(update().fault).toMatchObject({ event: 'reload' })
    expect(update().missed?.reloaded).toEqual(['Color'])
    expect(update().missed?.corrected).toEqual([])
  })
})
