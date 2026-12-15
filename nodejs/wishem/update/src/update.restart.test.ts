import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createStore, storeInputs, type Model } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import type { Handler, LoadedScript, PropValue, ScriptSet } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createRestartLibrary, createScriptLibrary, type ScriptDigests, type ScriptLibrary } from './library.js'
import type { UpdatePart } from './part.js'
import { UPDATE_ID, createUpdate, createUpdateSubsystem } from './update.js'

const COLORED = 'ct_11111111-1111-4111-8111-111111111111'
const COUNTER = 'ct_22222222-2222-4222-8222-222222222222'
const COLOR = 'fld_11111111-1111-4111-8111-111111111111'
const COUNT = 'fld_33333333-3333-4333-8333-333333333333'
const STEP = 'fld_44444444-4444-4444-8444-444444444444'
const E1 = 'e_11111111-1111-4111-8111-111111111111'
const C1 = 'c_11111111-1111-4111-8111-111111111111'
const C2 = 'c_22222222-2222-4222-8222-222222222222'

/**
 * No definition has the field `STEP`, so the script `Count` waits.
 */
const model: Model = {
  assets: [],
  definitions: [
    { id: COLORED, label: 'Color', fields: [{ id: COLOR, label: 'color', type: 'string' }] },
    { id: COUNTER, label: 'Count', fields: [{ id: COUNT, label: 'count', type: 'number' }] },
  ],
  entities: [
    {
      id: E1,
      enabled: true,
      components: [
        { id: C1, type: COLORED, enabled: true, fields: { [COLOR]: '#1d4ed8' } },
        { id: C2, type: COUNTER, enabled: true, fields: { [COUNT]: 0 } },
      ],
    },
  ],
}

const COUNT_WAITS = [{ script: 'Count', componentType: COUNTER, missing: [{ prop: 'step', field: STEP }] }]

const NOT_LOADED = 'The version 3 of the scripts is not loaded in this process.'
const OTHER_CODE = 'The version 3 of the scripts in this process is not the version of the record.'

interface Options {
  /**
   * Default: `Count` waits for a field that its type does not have.
   */
  countWaits?: boolean
  /**
   * The `reload` of the script `Color` of the new set throws.
   */
  broken?: boolean
}

/**
 * A hub at the version 3, and a restart that holds the versions 1 to 3 only by their digests.
 */
const open = async ({ countWaits = true, broken = false }: Options = {}) => {
  const calls: string[] = []
  const fail = { tick: false }
  const note =
    (name: string): Handler<Record<string, PropValue>> =>
    (_props, { event }) =>
      void calls.push(`${name}:${event.type}`)
  const color = (reload: Handler<Record<string, PropValue>>): LoadedScript => ({
    name: 'Color',
    code: '',
    componentType: COLORED,
    props: { color: COLOR },
    handlers: {
      start: note('Color'),
      reload,
      'time/advance': () => {
        if (fail.tick) {
          throw new Error('boom')
        }
        return undefined
      },
    },
  })
  const count: LoadedScript = {
    name: 'Count',
    code: '',
    componentType: COUNTER,
    props: countWaits ? { count: COUNT, step: STEP } : { count: COUNT },
    handlers: { start: note('Count'), reload: note('Count') },
  }
  const setOf = (digest: string, colorDigest: string, scripts: LoadedScript[]): ScriptSet => ({
    scripts,
    digests: Object.fromEntries(
      scripts.map(({ name }) => [name, name === 'Color' ? colorDigest : `${name}:same`] as const),
    ),
    digest,
  })
  const earlierSets = [1, 2, 3].map((version) =>
    setOf(`v${version}`, `Color:v${version}`, [color(note('Color')), count]),
  )
  const [first, ...later] = earlierSets as [ScriptSet, ...ScriptSet[]]
  let current: ScriptLibrary = createScriptLibrary(first)
  /**
   * The restart changes the library behind the same subsystem.
   */
  const library: ScriptLibrary = {
    get latest() {
      return current.latest
    },
    get: (version) => current.get(version),
    add: (set) => current.add(set),
    digestsOf: (version) => current.digestsOf?.(version),
  }
  const hub = createHub({
    subsystems: [createTime(), ...createUpdate({ store: createStore({ model }), library })],
  })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  await input.submit({ type: 'update/start' })
  const reload = (version: number, digest: string) =>
    input.submit({ type: 'update/reload', payload: { version, digest } })
  for (const set of later) {
    await reload(library.add(set), set.digest)
  }
  const update = () => hub.read()[UPDATE_ID] as UpdatePart
  expect(update().version).toBe(3)
  const restart = (next: ScriptSet, third = 'v3') => {
    const earlier = new Map<number, ScriptDigests>(
      earlierSets.map(({ digest, digests }, index) => [index + 1, { digest: index === 2 ? third : digest, digests }]),
    )
    current = createRestartLibrary(earlier, next)
    calls.length = 0
  }
  const next = setOf('v4', 'Color:v4', [
    color(
      broken ?
        () => {
          throw new Error('bad reload')
        }
      : note('Color'),
    ),
    count,
  ])
  return {
    input,
    update,
    calls,
    fail,
    reload,
    restart,
    next,
    tick: () => input.submit(timeInputs.advance(50)),
  }
}

const refused = (message: string) => ({ ok: false, reason: 'invalid', problems: [{ message }] })

describe('a reload from a version of digests', () => {
  it('sends reload only to the components of the changed scripts', async () => {
    const { update, calls, reload, restart, next } = await open({ countWaits: false })
    restart(next)
    expect(await reload(4, 'v4')).toMatchObject({ ok: true })
    expect(update()).toMatchObject({ version: 4, digest: 'v4', fault: null, reloadError: null })
    expect(calls).toEqual(['Color:reload'])
  })

  it('takes the names of a removed script from the digests', async () => {
    const { update, reload, restart, next } = await open({ countWaits: false, broken: true })
    restart({ ...next, scripts: next.scripts.slice(0, 1), digests: { Color: 'Color:v4' } })
    await reload(4, 'v4')
    expect(update().fault).toMatchObject({ script: 'Color', event: 'reload' })
    expect(update().missed?.reloaded).toEqual(['Color', 'Count'])
  })

  it('keeps the waiting array when the script that waits does not change', async () => {
    const { update, reload, restart, next } = await open()
    const before = update().waiting
    expect(before).toEqual(COUNT_WAITS)
    restart(next)
    await reload(4, 'v4')
    expect(update().version).toBe(4)
    expect(update().waiting).toBe(before)
  })
})

describe('another input at a version of digests', () => {
  it('refuses time/advance and keeps the part', async () => {
    const { update, calls, tick, restart, next } = await open()
    const before = update()
    restart(next)
    expect(await tick()).toMatchObject(refused(NOT_LOADED))
    expect(update()).toBe(before)
    expect(update().waiting).toBe(before.waiting)
    expect(update().waiting).toEqual(COUNT_WAITS)
    expect(calls).toEqual([])
  })

  it('refuses an input of the store', async () => {
    const { input, update, restart, next } = await open()
    const before = update()
    restart(next)
    const result = await input.submit(storeInputs().setField({ component: C1, field: COLOR, value: '#000000' }))
    expect(result).toMatchObject(refused(NOT_LOADED))
    expect(update()).toBe(before)
  })

  it('refuses a reload while the part holds a fault', async () => {
    const { update, fail, tick, reload, restart, next } = await open()
    fail.tick = true
    await tick()
    const before = update()
    expect(before.fault).not.toBeNull()
    restart(next)
    expect(await reload(4, 'v4')).toMatchObject(refused(NOT_LOADED))
    expect(update()).toBe(before)
  })
})

describe('a digest that differs at a version of digests', () => {
  it('refuses the reload with the text of the other code', async () => {
    const { update, reload, restart, next } = await open()
    const before = update()
    restart(next, 'other')
    expect(await reload(4, 'v4')).toMatchObject(refused(OTHER_CODE))
    expect(update()).toBe(before)
  })
})

describe('the first part of a restart library', () => {
  const earlier = new Map([
    [1, { digest: 'v1', digests: {} }],
    [2, { digest: 'v2', digests: {} }],
  ])

  it('has the digest of the version 1 that the library holds by its digests', () => {
    const library = createRestartLibrary(earlier, { scripts: [], digests: {}, digest: 'v3' })
    const update = createUpdateSubsystem({ store: createStore({ model }), library })
    expect(update.initial).toMatchObject({ version: 1, digest: 'v1' })
  })
})
