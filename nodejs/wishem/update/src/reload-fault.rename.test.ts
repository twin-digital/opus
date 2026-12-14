import { createStore, storeInputs, type Model } from '@thrashplay/wishem-core'
import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createHub, hubInputs } from '@thrashplay/wishem-hub'
import type { LoadedScript, ScriptSet } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary } from './library.js'
import type { UpdatePart } from './part.js'
import { UPDATE_ID, createUpdate } from './update.js'

const COLORED = 'ct_22222222-2222-4222-8222-222222222222'
const COLOR = 'fld_22222222-2222-4222-8222-222222222222'
const E1 = 'e_11111111-1111-4111-8111-111111111111'
const A = 'c_11111111-1111-4111-8111-111111111111'

const model = (): Model => ({
  assets: [],
  definitions: [{ id: COLORED, label: 'Colored', fields: [{ id: COLOR, label: 'color', type: 'string' }] }],
  entities: [
    { id: E1, enabled: true, components: [{ id: A, type: COLORED, enabled: true, fields: { [COLOR]: '#111' } }] },
  ],
})

const script = (prop: string, handlers: LoadedScript['handlers']): LoadedScript => ({
  name: 'Color',
  code: '',
  componentType: COLORED,
  props: { [prop]: COLOR },
  handlers,
})

const setOf = (label: string, ...scripts: LoadedScript[]): ScriptSet => ({
  scripts,
  digests: { Color: label },
  digest: label,
})

/**
 * Version 1 faults at the first tick. Version 2 renames the prop `color` to `tint` and logs `changed`.
 */
const libraryOf = (seen: string[]) => {
  const bad = script('color', {
    'time/advance': () => {
      throw new Error('boom')
    },
  })
  const library = createScriptLibrary(setOf('v1', bad))
  library.add(
    setOf(
      'v2',
      script('tint', {
        changed: (props, { event }) => {
          seen.push(`${(event as { props: readonly string[] }).props.join(',')}=${props.tint as string}`)
          return undefined
        },
      }),
    ),
  )
  return library
}

const open = (seen: string[], record?: Parameters<typeof createHub>[0]['record']) => {
  const hub = createHub({
    subsystems: [createTime(), ...createUpdate({ store: createStore({ model: model() }), library: libraryOf(seen) })],
    checkpointInterval: 1000,
    ...(record ? { record } : {}),
  })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  return { hub, input }
}

describe('a reload that renames a prop while a fault is held', () => {
  it('gives the names of the new prop map at the clear, in a live run, a replay, and a rewind', async () => {
    const live: string[] = []
    const { hub, input } = open(live)
    await input.submit({ type: 'update/start' })
    await input.submit(timeInputs.advance(50))
    expect((hub.read()[UPDATE_ID] as UpdatePart).fault).not.toBeNull()
    await input.submit(storeInputs().setField({ component: A, field: COLOR, value: '#222' }))
    await input.submit({ type: 'update/reload', payload: { version: 2, digest: 'v2' } })
    expect((hub.read()[UPDATE_ID] as UpdatePart).missed?.changed).toEqual({ [A]: ['tint'] })
    const held = hub.seq
    await input.submit(timeInputs.setRunning(true))
    expect(live).toEqual(['tint=#222'])
    const state = hub.read()

    const replayed: string[] = []
    const copy = open(replayed, { start: hub.recordStart(), inputs: hub.record() })
    expect(replayed).toEqual(live)
    expect(copy.hub.read()).toEqual(state)

    const rewound: string[] = []
    const back = open(rewound, { start: hub.recordStart(), inputs: hub.record() })
    rewound.length = 0
    await back.input.submit(hubInputs.rewind(held))
    expect((back.hub.read()[UPDATE_ID] as UpdatePart).missed?.changed).toEqual({ [A]: ['tint'] })
    await back.input.submit(timeInputs.setRunning(true))
    expect(rewound).toEqual(live)
  })
})

const SIZED = 'ct_33333333-3333-4333-8333-333333333333'
const SIZE = 'fld_33333333-3333-4333-8333-333333333333'
const SHADE = 'fld_44444444-4444-4444-8444-444444444444'
const B = 'c_22222222-2222-4222-8222-222222222222'

const twoTypes = (): Model => ({
  assets: [],
  definitions: [
    {
      id: COLORED,
      label: 'Colored',
      fields: [
        { id: COLOR, label: 'color', type: 'string' },
        { id: SHADE, label: 'shade', type: 'string' },
      ],
    },
    { id: SIZED, label: 'Sized', fields: [{ id: SIZE, label: 'size', type: 'number' }] },
  ],
  entities: [
    {
      id: E1,
      enabled: true,
      components: [
        { id: A, type: COLORED, enabled: true, fields: { [COLOR]: '#111', [SHADE]: '#999' } },
        { id: B, type: SIZED, enabled: true, fields: { [SIZE]: 1 } },
      ],
    },
  ],
})

const faulting = (name: string, componentType: string, props: LoadedScript['props']): LoadedScript => ({
  name,
  code: '',
  componentType,
  props,
  handlers: {
    'time/advance': () => {
      throw new Error('boom')
    },
  },
})

const named = (name: string, componentType: string, props: LoadedScript['props']): LoadedScript => ({
  name,
  code: '',
  componentType,
  props,
  handlers: {},
})

const heldOf = async (library: ReturnType<typeof createScriptLibrary>, reloads: readonly number[]) => {
  const hub = createHub({
    subsystems: [createTime(), ...createUpdate({ store: createStore({ model: twoTypes() }), library })],
    checkpointInterval: 1000,
  })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  await input.submit({ type: 'update/start' })
  await input.submit(timeInputs.advance(50))
  await input.submit(storeInputs().setField({ component: A, field: COLOR, value: '#222' }))
  await input.submit(storeInputs().setField({ component: B, field: SIZE, value: 2 }))
  for (const version of reloads) {
    await input.submit({ type: 'update/reload', payload: { version, digest: `v${String(version)}` } })
  }
  return (hub.read()[UPDATE_ID] as UpdatePart).missed?.changed
}

describe('the held names of two component types and two props', () => {
  it('swaps two props, renames the second type, and keeps each alias of a field', async () => {
    const library = createScriptLibrary({
      scripts: [faulting('Color', COLORED, { color: COLOR, shade: SHADE }), faulting('Size', SIZED, { size: SIZE })],
      digests: { Color: 'v1', Size: 'v1' },
      digest: 'v1',
    })
    library.add({
      scripts: [
        named('Color', COLORED, { color: SHADE, shade: COLOR }),
        named('Size', SIZED, { extent: SIZE, span: SIZE }),
      ],
      digests: { Color: 'v2', Size: 'v2' },
      digest: 'v2',
    })
    expect(await heldOf(library, [])).toEqual({ [A]: ['color'], [B]: ['size'] })
    expect(await heldOf(library, [2])).toEqual({ [A]: ['shade'], [B]: ['extent', 'span'] })
  })

  it('keeps the held names across a reload to code with no script and back', async () => {
    const library = createScriptLibrary({
      scripts: [faulting('Color', COLORED, { color: COLOR })],
      digests: { Color: 'v1' },
      digest: 'v1',
    })
    library.add({ scripts: [], digests: {}, digest: 'v2' })
    library.add({ scripts: [named('Color', COLORED, { color: COLOR })], digests: { Color: 'v3' }, digest: 'v3' })
    expect(await heldOf(library, [2, 3])).toEqual({ [A]: ['color'] })
  })
})
