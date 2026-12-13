import { createStore, storeInputs, type Model } from '@thrashplay/wishem-core'
import { TIME_ID, createTime, startClock, timeInputs, type ClockTimer, type TimePart } from '@thrashplay/wishem-clock'
import { createHub, hubInputs, type Hub, type SubmitResult } from '@thrashplay/wishem-hub'
import type { LoadedScript, ScriptSet } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary } from './library.js'
import type { ScriptFault, UpdatePart } from './part.js'
import { attachScripts } from './scripts-port.js'
import { UPDATE_ID, UPDATE_RESUME, UPDATE_START, createUpdate } from './update.js'

const THING = 'ct_11111111-1111-4111-8111-111111111111'
const COUNT = 'fld_11111111-1111-4111-8111-111111111111'
const E1 = 'e_11111111-1111-4111-8111-111111111111'
const C1 = 'c_11111111-1111-4111-8111-111111111111'

const model: Model = {
  assets: [],
  definitions: [{ id: THING, label: 'Thing', fields: [{ id: COUNT, label: 'count', type: 'number' }] }],
  entities: [
    {
      id: E1,
      enabled: true,
      components: [{ id: C1, type: THING, enabled: true, fields: { [COUNT]: 0 } }],
    },
  ],
}

/**
 * Lets the queued inputs of the ports run.
 */
const flush = async () => {
  for (let i = 0; i < 10; i++) {
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0)
    })
  }
}

const build = (handlers: LoadedScript['handlers']) => {
  const script: LoadedScript = { name: 'Thing', componentType: THING, props: { count: COUNT }, handlers }
  const hub = createHub({
    subsystems: [createTime(), ...createUpdate({ store: createStore({ model }), scripts: [script] })],
    checkpointInterval: 1000,
  })
  const controls = hub.attach({ id: 'controls', kind: 'input' })
  hub.start()
  return { hub, controls }
}

const update = (hub: Hub) => hub.read()[UPDATE_ID] as UpdatePart
const time = (hub: Hub) => hub.read()[TIME_ID] as TimePart
const types = (hub: Hub) => hub.record().map((input) => `${input.source}:${input.type}`)

const failingAt = (ticks: number) => {
  let seen = 0
  const state = { broken: true }
  const handlers: LoadedScript['handlers'] = {
    'time/advance': () => {
      seen += 1
      if (state.broken && seen >= ticks) {
        throw new Error('boom')
      }
      return undefined
    },
  }
  return { handlers, state }
}

describe('attachScripts', () => {
  it('sends update/start from the source scripts as the first input', async () => {
    const { hub } = build({})
    attachScripts(hub)
    await flush()
    expect(types(hub)).toEqual(['scripts:update/start'])
    expect(update(hub).begun).toBe(true)
  })

  it('gives the fault of a start that throws to the option onFault, one time', async () => {
    const { hub } = build({
      start: () => {
        throw new Error('startboom')
      },
    })
    const faults: ScriptFault[] = []
    attachScripts(hub, { onFault: (fault) => faults.push(fault) })
    await flush()
    expect(faults).toHaveLength(1)
    expect(faults[0]).toMatchObject({ script: 'Thing', event: 'start', message: 'startboom' })
  })

  it('pauses the time after a new fault', async () => {
    const { handlers } = failingAt(3)
    const { hub, controls } = build(handlers)
    attachScripts(hub)
    await controls.submit(timeInputs.setRunning(true))
    for (let i = 0; i < 3; i++) {
      await controls.submit(timeInputs.advance(50))
    }
    await flush()
    expect(types(hub)).toEqual([
      'scripts:update/start',
      'controls:time/set-running',
      'controls:time/advance',
      'controls:time/advance',
      'controls:time/advance',
      'scripts:time/set-running',
    ])
    expect(time(hub)).toMatchObject({ ticks: 3, running: false })
    expect(update(hub).fault).not.toBeNull()
  })

  it('sends one pause and no more ticks after a fault at a late call', async () => {
    const { handlers } = failingAt(1)
    const { hub, controls } = build(handlers)
    attachScripts(hub)
    await flush()
    let tick = (): void => undefined
    let clockNow = 0
    const timer: ClockTimer = {
      start: (callback) => {
        tick = callback
        return () => undefined
      },
    }
    const clock = startClock(controls, { timer, now: () => clockNow })
    await controls.submit(timeInputs.setRunning(true))
    clockNow = 250
    tick()
    await flush()
    clockNow = 300
    tick()
    await flush()
    clock.stop()
    expect(types(hub).filter((entry) => entry.endsWith('time/advance'))).toHaveLength(1)
    expect(types(hub).filter((entry) => entry === 'scripts:time/set-running')).toHaveLength(1)
    expect(time(hub).running).toBe(false)
  })

  it('pauses after a rewind to a held fault with running true, and calls onFault no more', async () => {
    const { handlers } = failingAt(1)
    const { hub, controls } = build(handlers)
    const scripts = attachScripts(hub)
    const faults: ScriptFault[] = []
    scripts.onFault((fault) => faults.push(fault))
    await controls.submit(timeInputs.setRunning(true))
    await controls.submit(timeInputs.advance(50))
    await flush()
    const seq = update(hub).fault?.seq as number
    expect(faults).toHaveLength(1)
    expect(time(hub).running).toBe(false)
    await controls.submit(hubInputs.rewind(seq))
    await flush()
    expect(types(hub).slice(-2)).toEqual(['controls:hub/rewind', 'scripts:time/set-running'])
    expect(update(hub).fault?.seq).toBe(seq)
    expect(time(hub).running).toBe(false)
    expect(faults).toHaveLength(1)
  })

  it('sends no pause after Resume', async () => {
    const { handlers, state } = failingAt(1)
    const { hub, controls } = build(handlers)
    attachScripts(hub)
    await controls.submit(timeInputs.advance(50))
    await flush()
    state.broken = false
    await controls.submit(timeInputs.setRunning(true))
    await flush()
    expect(update(hub).fault).toBeNull()
    expect(time(hub).running).toBe(true)
    expect(types(hub).at(-1)).toBe('controls:time/set-running')
  })

  it('sends update/start again when a fault of update/start clears', async () => {
    const calls: string[] = []
    const state = { broken: true }
    const { hub, controls } = build({
      start: (_props, { self }) => {
        calls.push(self.component)
        if (state.broken) {
          throw new Error('boom')
        }
        return undefined
      },
    })
    attachScripts(hub)
    await flush()
    expect(update(hub)).toMatchObject({ begun: false })
    expect(update(hub).fault?.event).toBe('start')
    state.broken = false
    await controls.submit(timeInputs.setRunning(true))
    await flush()
    expect(types(hub).filter((entry) => entry === `scripts:${UPDATE_START}`)).toHaveLength(2)
    expect(update(hub)).toMatchObject({ begun: true, fault: null, started: [C1] })
    expect(calls).toEqual([C1, C1])
  })

  it('sends one pause for two events that apply before the pause', async () => {
    const { handlers } = failingAt(1)
    const { hub, controls } = build(handlers)
    let queued = false
    controls.subscribe((event) => {
      if (event.type === 'applied' && event.input.type === 'time/advance' && !queued) {
        queued = true
        void controls.submit(storeInputs().setField({ component: C1, field: COUNT, value: 1 }))
        void controls.submit(storeInputs().setField({ component: C1, field: COUNT, value: 2 }))
      }
    })
    attachScripts(hub)
    await controls.submit(timeInputs.setRunning(true))
    await controls.submit(timeInputs.advance(50))
    await flush()
    expect(types(hub).filter((entry) => entry === 'scripts:time/set-running')).toHaveLength(1)
  })

  it('sends one update/start for two Resume inputs in a row', async () => {
    const state = { broken: true }
    const { hub, controls } = build({
      start: () => {
        if (state.broken) {
          throw new Error('boom')
        }
        return undefined
      },
    })
    let queued = false
    controls.subscribe((event) => {
      if (event.type === 'applied' && event.input.type === 'time/set-running' && !state.broken && !queued) {
        queued = true
        void controls.submit(timeInputs.setRunning(true))
      }
    })
    attachScripts(hub)
    await flush()
    state.broken = false
    await controls.submit(timeInputs.setRunning(true))
    await flush()
    expect(types(hub).filter((entry) => entry === `scripts:${UPDATE_START}`)).toHaveLength(2)
  })

  it('calls onFault one time for each new fault', async () => {
    const { handlers } = failingAt(1)
    const { hub, controls } = build(handlers)
    const scripts = attachScripts(hub)
    const faults: ScriptFault[] = []
    const stop = scripts.onFault((fault) => faults.push(fault))
    await controls.submit(timeInputs.advance(50))
    await controls.submit(timeInputs.advance(50))
    await flush()
    expect(faults.map((fault) => fault.message)).toEqual(['boom'])
    await controls.submit(timeInputs.setRunning(true))
    await controls.submit(timeInputs.advance(50))
    await flush()
    expect(faults).toHaveLength(2)
    expect(faults[1]?.seq).toBeGreaterThan(faults[0]?.seq)
    stop()
    await controls.submit(timeInputs.setRunning(true))
    await controls.submit(timeInputs.advance(50))
    await flush()
    expect(faults).toHaveLength(2)
  })

  it('calls onFault when the hub refuses update/start', async () => {
    const { handlers } = failingAt(1)
    const { hub, controls } = build(handlers)
    const first = attachScripts(hub)
    await controls.submit(timeInputs.advance(50))
    await flush()
    first.close()
    const second = attachScripts(hub)
    const faults: ScriptFault[] = []
    second.onFault((fault) => faults.push(fault))
    await flush()
    expect(faults).toHaveLength(1)
    expect(faults[0]).toMatchObject({ event: UPDATE_START })
    expect(faults[0]?.message).toContain('A fault of the script Thing holds the construct.')
  })

  it('throws when the hub is not running', () => {
    const hub = createHub({ subsystems: [createTime(), ...createUpdate({ store: createStore({ model }) })] })
    expect(() => attachScripts(hub)).toThrow('The hub is not running.')
  })
})

const countOf = (hub: Hub) => (hub.read().store as Model).entities[0]?.components[0]?.fields[COUNT]

const setOf = (label: string, handlers: LoadedScript['handlers']): ScriptSet => ({
  scripts: [{ name: 'Thing', componentType: THING, props: { count: COUNT }, handlers }],
  digests: { Thing: label },
  digest: label,
})

/**
 * A hub with no part `time`.
 */
const buildPlain = (first: ScriptSet) => {
  const library = createScriptLibrary(first)
  const hub = createHub({
    subsystems: [...createUpdate({ store: createStore({ model }), library })],
    checkpointInterval: 1000,
  })
  const controls = hub.attach({ id: 'controls', kind: 'input' })
  hub.start()
  return { hub, controls, library }
}

const boom: LoadedScript['handlers'] = {
  start: () => {
    throw new Error('startboom')
  },
}

describe('a construct with no part time', () => {
  it('pauses nothing, and gives the fault one time', async () => {
    const { hub, controls, library } = buildPlain(
      setOf('d1', {
        boom: () => {
          throw new Error('boom')
        },
      }),
    )
    const faults: ScriptFault[] = []
    attachScripts(hub, { library, onFault: (fault) => faults.push(fault) })
    await flush()
    await controls.submit({ type: 'update/send', payload: { component: C1, name: 'boom' } })
    await flush()
    expect(types(hub)).toEqual(['scripts:update/start', 'controls:update/send'])
    expect(faults).toHaveLength(1)
    expect(faults[0]).toMatchObject({ script: 'Thing', event: 'boom', message: 'boom' })
  })

  const steps: LoadedScript['handlers'] = {
    start: (props) => ({ count: (props.count as number) + 1 }),
    bump: (props) => ({ count: (props.count as number) + 10 }),
  }

  it('sends update/start after a rewind to the sequence number 0', async () => {
    const { hub, controls, library } = buildPlain(setOf('d1', steps))
    attachScripts(hub, { library })
    await flush()
    await controls.submit({ type: 'update/send', payload: { component: C1, name: 'bump' } })
    expect(countOf(hub)).toBe(11)
    await controls.submit(hubInputs.rewind(0))
    await flush()
    expect(types(hub).slice(-2)).toEqual(['controls:hub/rewind', 'scripts:update/start'])
    expect(update(hub).begun).toBe(true)
    expect(countOf(hub)).toBe(1)
  })

  it('sends no update/start after a rewind to a later state', async () => {
    const { hub, controls, library } = buildPlain(setOf('d1', steps))
    attachScripts(hub, { library })
    await flush()
    await controls.submit({ type: 'update/send', payload: { component: C1, name: 'bump' } })
    await controls.submit(hubInputs.rewind(1))
    await flush()
    expect(types(hub).slice(-1)).toEqual(['controls:hub/rewind'])
    expect(countOf(hub)).toBe(1)
  })

  it('sends no update/start and no fault after a rewind to a held fault of the start', async () => {
    const { hub, controls, library } = buildPlain(setOf('d1', boom))
    const faults: ScriptFault[] = []
    attachScripts(hub, { library, onFault: (fault) => faults.push(fault) })
    await flush()
    expect(faults).toHaveLength(1)
    await controls.submit({ type: 'update/reload', payload: { version: 1, digest: 'd1' } })
    await controls.submit(hubInputs.rewind(1))
    await flush()
    expect(types(hub).slice(-1)).toEqual(['controls:hub/rewind'])
    expect(update(hub).begun).toBe(false)
    expect(update(hub).fault).not.toBeNull()
    expect(faults).toHaveLength(1)
  })

  it('sends update/start after update/resume of a fault of the start, with the corrected code', async () => {
    const { hub, controls, library } = buildPlain(setOf('d1', boom))
    const port = attachScripts(hub, { library })
    await flush()
    expect(update(hub).fault).not.toBeNull()
    await port.reload(setOf('d2', steps))
    await controls.submit({ type: UPDATE_RESUME })
    await flush()
    expect(types(hub)).toEqual([
      'scripts:update/start',
      'scripts:update/reload',
      'controls:update/resume',
      'scripts:update/start',
    ])
    expect(update(hub).begun).toBe(true)
    expect(update(hub).fault).toBeNull()
    expect(countOf(hub)).toBe(1)
  })
})

describe('a product construct with a part time', () => {
  it('runs the handlers again after a step back to the first state', async () => {
    const { hub, controls } = build({ 'time/advance': (props) => ({ count: (props.count as number) + 1 }) })
    attachScripts(hub)
    await flush()
    await controls.submit(timeInputs.setRunning(true))
    for (let i = 0; i < 3; i++) {
      await controls.submit(timeInputs.advance(50))
    }
    expect(countOf(hub)).toBe(3)
    await controls.submit(hubInputs.rewind(0))
    await flush()
    expect(types(hub).slice(-2)).toEqual(['controls:hub/rewind', 'scripts:update/start'])
    expect(countOf(hub)).toBe(0)
    await controls.submit(timeInputs.advance(50))
    expect(countOf(hub)).toBe(1)
  })
})

describe('reloaded', () => {
  const setOf = (label: string): ScriptSet => ({
    scripts: [{ name: 'Thing', componentType: THING, props: { count: COUNT }, handlers: {} }],
    digests: { Thing: label },
    digest: label,
  })

  /**
   * A hub whose update subsystem has the sets d1 to d3, and a port with the library or without it.
   */
  const open = (withLibrary: boolean) => {
    const library = createScriptLibrary(setOf('d1'))
    library.add(setOf('d2'))
    library.add(setOf('d3'))
    const hub = createHub({
      subsystems: [createTime(), ...createUpdate({ store: createStore({ model }), library })],
      checkpointInterval: 1000,
    })
    const controls = hub.attach({ id: 'controls', kind: 'input' })
    hub.start()
    const port = attachScripts(hub, withLibrary ? { library } : {})
    return { hub, controls, port }
  }

  it('waits for update/start and sends update/reload with the version and the digest', async () => {
    const { hub, port } = open(false)
    const result = await port.reloaded(2, 'd2', ['AppBar'])
    expect(result).toEqual({ ok: true, version: 2, changed: ['AppBar'] })
    expect(types(hub)).toEqual(['scripts:update/start', 'scripts:update/reload'])
    expect(hub.record()[1]?.payload).toEqual({ version: 2, digest: 'd2' })
  })

  it('refuses a version that the update subsystem does not have', async () => {
    const { port } = open(false)
    expect(await port.reloaded(9, 'd9', [])).toMatchObject({ ok: false, reason: 'invalid' })
  })

  it('sends update/reload with the last version after a rewind, with a library', async () => {
    const { hub, controls, port } = open(true)
    await flush()
    const start = hub.seq
    await port.reloaded(2, 'd2', ['Thing'])
    await port.reloaded(3, 'd3', ['Thing'])
    expect(update(hub).version).toBe(3)
    await controls.submit(hubInputs.rewind(start))
    await flush()
    expect(types(hub).slice(-2)).toEqual(['controls:hub/rewind', 'scripts:update/reload'])
    expect(hub.record().at(-1)?.payload).toEqual({ version: 3, digest: 'd3' })
    expect(update(hub)).toMatchObject({ version: 3, digest: 'd3' })
  })

  it('sends update/reload with the last load after a rewind, with no library', async () => {
    const { hub, controls, port } = open(false)
    await flush()
    const start = hub.seq
    await port.reloaded(2, 'd2', ['Thing'])
    await controls.submit(hubInputs.rewind(start))
    await flush()
    expect(types(hub).slice(-2)).toEqual(['controls:hub/rewind', 'scripts:update/reload'])
    expect(hub.record().at(-1)?.payload).toEqual({ version: 2, digest: 'd2' })
    expect(update(hub)).toMatchObject({ version: 2, digest: 'd2' })
  })

  it('sends update/reload-failed with the message after a rewind, with no library', async () => {
    const { hub, controls, port } = open(false)
    await flush()
    const start = hub.seq
    await port.reloaded(2, 'd2', ['Thing'])
    await port.reloadFailed('Thing.ts: broken')
    await controls.submit(hubInputs.rewind(start))
    await flush()
    expect(types(hub).slice(-3)).toEqual([
      'controls:hub/rewind',
      'scripts:update/reload',
      'scripts:update/reload-failed',
    ])
    expect(update(hub)).toMatchObject({ version: 2, reloadError: { message: 'Thing.ts: broken' } })
  })

  it('sends only update/reload-failed after a rewind when no load came before it, with no library', async () => {
    const { hub, controls, port } = open(false)
    await flush()
    const start = hub.seq
    await port.reloadFailed('Thing.ts: broken')
    await controls.submit(hubInputs.rewind(start))
    await flush()
    expect(types(hub).slice(-2)).toEqual(['controls:hub/rewind', 'scripts:update/reload-failed'])
  })

  it('sends no input after a rewind with no library and no load', async () => {
    const { hub, controls } = open(false)
    await flush()
    await controls.submit(hubInputs.rewind(hub.seq))
    await flush()
    expect(types(hub).at(-1)).toBe('controls:hub/rewind')
  })
})

describe('attachScripts: the fault of a refused update/start', () => {
  it('gives the fault the seq of the hub', async () => {
    const { handlers } = failingAt(1)
    const { hub, controls } = build(handlers)
    const first = attachScripts(hub)
    await controls.submit(timeInputs.advance(50))
    await flush()
    first.close()
    const faults: ScriptFault[] = []
    attachScripts(hub, { onFault: (fault) => faults.push(fault) })
    await flush()
    expect(faults).toHaveLength(1)
    expect(faults[0]?.seq).toBe(hub.seq)
    expect(hub.seq).toBeGreaterThan(0)
  })
})

/**
 * A hub that shows a part `update` with no start, and a port that answers each submit with `submit`.
 */
const stubHub = (submit: () => Promise<SubmitResult>) => {
  const state = { [UPDATE_ID]: { begun: false, fault: null, waiting: [] } }
  const port = { read: () => state, submit, subscribe: () => () => undefined, close: () => undefined }
  return { status: 'running', seq: 3, read: () => state, attach: () => port } as unknown as Hub
}

const refusal = (reason: string, problems: readonly { message: string }[]) =>
  ({ ok: false, reason, problems }) as unknown as SubmitResult

describe('attachScripts: the message of a refused update/start', () => {
  const messageOf = async (submit: () => Promise<SubmitResult>) => {
    const faults: ScriptFault[] = []
    attachScripts(stubHub(submit), { onFault: (fault) => faults.push(fault) })
    await flush()
    return faults.map((fault) => fault.message)
  }

  it('joins the messages of the problems with a semicolon', async () => {
    const problems = [{ message: 'a' }, { message: 'b' }]
    expect(await messageOf(() => Promise.resolve(refusal('invalid', problems)))).toEqual(['a; b'])
  })

  it('gives the reason when the refusal has no problem', async () => {
    expect(await messageOf(() => Promise.resolve(refusal('invalid', [])))).toEqual(['invalid'])
  })

  it('gives the message of an error that the hub rejects with', async () => {
    expect(await messageOf(() => Promise.reject(new Error('lost')))).toEqual(['lost'])
  })

  it('gives the text of a value that the hub rejects with and that is not an error', async () => {
    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
    expect(await messageOf(() => Promise.reject('plain'))).toEqual(['plain'])
  })

  it('sends update/start one time when no rewind and no resume follows the refusal', async () => {
    let calls = 0
    await messageOf(() => {
      calls += 1
      return calls === 1 ?
          Promise.resolve(refusal('invalid', [{ message: 'a' }]))
        : new Promise<SubmitResult>(() => undefined)
    })
    expect(calls).toBe(1)
  })
})

describe('attachScripts: the pause of a fault', () => {
  it('sends no pause when the part time does not run', () => {
    const fault = { script: 'Thing', event: 'start', entity: '', component: '', message: 'm', seq: 1 }
    const state = { [UPDATE_ID]: { begun: true, fault, waiting: [] }, [TIME_ID]: { running: false } }
    const sent: string[] = []
    let listener: ((event: unknown) => void) | undefined
    const port = {
      read: () => state,
      submit: (input: { type: string }) => {
        sent.push(input.type)
        return new Promise<SubmitResult>(() => undefined)
      },
      subscribe: (next: (event: unknown) => void) => {
        listener = next
        return () => undefined
      },
      close: () => undefined,
    }
    const hub = { status: 'running', seq: 3, read: () => state, attach: () => port } as unknown as Hub
    attachScripts(hub)
    listener?.({ type: 'applied', input: { seq: 1, source: 'other', type: 'x', payload: null } })
    expect(sent).toEqual([UPDATE_START])
  })
})

/**
 * A hub with a fixed state. `emit` gives an applied input to the listener of the port.
 * `sent` holds the type of each input that the port submits.
 */
const eventHub = (state: Record<string, unknown>, result: () => Promise<SubmitResult>) => {
  const sent: string[] = []
  const counts = { unsubscribed: 0, closed: 0 }
  let listener: ((event: unknown) => void) | undefined
  const port = {
    read: () => state,
    submit: (input: { type: string }) => {
      sent.push(input.type)
      return result()
    },
    subscribe: (next: (event: unknown) => void) => {
      listener = next
      return () => {
        counts.unsubscribed += 1
      }
    },
    close: () => {
      counts.closed += 1
    },
  }
  const hub = { status: 'running', seq: 3, read: () => state, attach: () => port } as unknown as Hub
  const emit = (source: string, type: string, payload: unknown = null) => {
    listener?.({ type: 'applied', input: { seq: 1, source, type, payload } })
  }
  return { hub, sent, counts, emit }
}

const pending = () => new Promise<SubmitResult>(() => undefined)

describe('attachScripts: the checks and the flags of the port', () => {
  it('throws when the hub has no update subsystem', () => {
    const hub = createHub({ subsystems: [createTime()] })
    hub.start()
    expect(() => attachScripts(hub)).toThrow('The hub has no subsystem "update".')
  })

  it('gives the refusal of update/start as a fault with no entity and no component', async () => {
    const faults: ScriptFault[] = []
    const { hub } = eventHub({ [UPDATE_ID]: { begun: false, fault: null, waiting: [] } }, () =>
      Promise.resolve(refusal('invalid', [{ message: 'a' }])),
    )
    attachScripts(hub, { onFault: (fault) => faults.push(fault) })
    await flush()
    expect(faults).toEqual([
      { script: UPDATE_ID, event: UPDATE_START, entity: '', component: '', message: 'a', seq: 3 },
    ])
  })

  it('calls the next listener when a listener throws', async () => {
    const { hub } = eventHub({ [UPDATE_ID]: { begun: false, fault: null, waiting: [] } }, () =>
      Promise.resolve(refusal('invalid', [{ message: 'a' }])),
    )
    const messages: string[] = []
    const port = attachScripts(hub, {
      onFault: () => {
        throw new Error('listener')
      },
    })
    port.onFault((fault) => messages.push(fault.message))
    await flush()
    expect(messages).toEqual(['a'])
  })

  it('sends no second update/start after a rewind while the first one has no applied input', async () => {
    const { hub, sent, emit } = eventHub({ [UPDATE_ID]: { begun: false, fault: null, waiting: [] } }, () =>
      Promise.resolve({ ok: true } as unknown as SubmitResult),
    )
    attachScripts(hub)
    await flush()
    emit('other', 'hub/rewind')
    expect(sent).toEqual([UPDATE_START])
  })

  it('keeps the pause flag when a different source pauses the time', () => {
    const fault = { script: 'Thing', event: 'start', entity: '', component: '', message: 'm', seq: 1 }
    const state = { [UPDATE_ID]: { begun: true, fault, waiting: [] }, [TIME_ID]: { running: true } }
    const { hub, sent, emit } = eventHub(state, pending)
    attachScripts(hub)
    emit('other', 'x')
    emit('other', 'time/set-running', { running: false })
    expect(sent.filter((type) => type === 'time/set-running')).toHaveLength(1)
  })

  it('removes its listener and closes its port on close', () => {
    const { hub, counts } = eventHub({ [UPDATE_ID]: { begun: false, fault: null, waiting: [] } }, pending)
    attachScripts(hub).close()
    expect(counts).toEqual({ unsubscribed: 1, closed: 1 })
  })

  it('names the missing library in the refusal of a reload', async () => {
    const { hub } = eventHub({ [UPDATE_ID]: { begun: false, fault: null, waiting: [] } }, pending)
    const port = attachScripts(hub)
    expect(await port.reload({ scripts: [], digests: {}, digest: 'd' })).toEqual({
      ok: false,
      reason: 'invalid',
      problems: [{ message: 'The scripts port has no library.' }],
    })
  })
})
