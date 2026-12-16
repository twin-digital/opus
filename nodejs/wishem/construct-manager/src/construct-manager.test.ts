import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { TIME_ID, type ClockTimer, type TimePart } from '@thrashplay/wishem-clock'
import { createStore, type Asset, type Entity, type Model } from '@thrashplay/wishem-core'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { createHub, hubInputs, openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import type { Hub, HubEvent, Input, Port, RemoteLink, SubmitResult } from '@thrashplay/wishem-hub'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import { loadScripts } from '@thrashplay/wishem-scripts/node'
import {
  COLOR_COMPONENT,
  COLOR_FIELD,
  COLOR_TYPE,
  COUNT_FIELD,
  COUNTER_COMPONENT,
  COUNTER_TYPE,
  SAMPLE_ENTITY,
} from '@thrashplay/wishem-sample-product'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { attachConstructManager } from './construct-manager.js'
import type { ConstructManager, ConstructManagerOptions } from './construct-manager.js'
import { inProcessLauncher } from './launchers.js'
import type { InProcessConstruct, InProcessLauncherOptions, ProductConstructLauncher } from './launchers.js'
import { constructInputs, createConstructList } from './construct-list.js'
import type { ConstructEntry, ConstructList } from './construct-list.js'
import { CONSTRUCT_MANAGER_ID, CONSTRUCT_MANAGER_READER_ID } from './ids.js'

const MODEL_FOLDER = fileURLToPath(new URL('../../sample-product/model', import.meta.url))

let model: Model

beforeAll(async () => {
  model = (await readModelFolder(MODEL_FOLDER)).data as Model
})

/**
 * A timer that the test calls for each running clock, and a source of real time that the test sets.
 */
const makeClock = () => {
  const callbacks = new Set<() => void>()
  const intervals: number[] = []
  let time = 0
  const timer: ClockTimer = {
    start: (callback, intervalMs) => {
      callbacks.add(callback)
      intervals.push(intervalMs)
      return () => {
        callbacks.delete(callback)
      }
    },
  }
  return {
    timer,
    intervals,
    now: () => time,
    fire: (ms: number) => {
      time += ms
      for (const callback of [...callbacks]) {
        callback()
      }
    },
  }
}

const eventually = async (check: () => boolean, ms = 2000) => {
  await vi.waitFor(
    () => {
      if (!check()) {
        throw new Error('timeout')
      }
    },
    { timeout: ms, interval: 10 },
  )
}

// eslint-disable-next-line wishem/no-fixed-wait -- a quiet window after the awaited event, to catch an extra effect
const settle = () => new Promise((resolve) => setTimeout(resolve, 60))

const canListen = (port: number) =>
  new Promise<boolean>((resolve) => {
    const probe = createServer()
    probe.once('error', () => {
      resolve(false)
    })
    probe.listen(port, '127.0.0.1', () => {
      probe.close(() => {
        resolve(true)
      })
    })
  })

const portOf = (link: string) => Number(new URL(link).port)

const colorOf = (hub: Hub) =>
  (hub.read().store as Model).entities
    .find((e) => e.id === SAMPLE_ENTITY)
    ?.components.find((component) => component.type === COLOR_TYPE)?.fields[COLOR_FIELD]

const countOf = (hub: Hub) =>
  (hub.read().store as Model).entities
    .find((e) => e.id === SAMPLE_ENTITY)
    ?.components.find((component) => component.type === COUNTER_TYPE)?.fields[COUNT_FIELD]

const timeOf = (hub: Hub) => hub.read()[TIME_ID] as TimePart

const setColor = (value: string): Input => ({
  type: 'product/set-field',
  payload: { component: COLOR_COMPONENT, field: COLOR_FIELD, value },
})

const setCount = (store: string, value: number): Input => ({
  type: `${store}/set-field`,
  payload: { component: COUNTER_COMPONENT, field: COUNT_FIELD, value },
})

const SAMPLE_SCRIPTS = fileURLToPath(new URL('../../sample-product/scripts', import.meta.url))
const sampleScripts = await loadScripts(SAMPLE_SCRIPTS)

const START_FAILURE = 'The launcher of the test failed.'

const SECOND = 'e_22222222-2222-4222-8222-222222222222'
const THIRD = 'e_33333333-3333-4333-8333-333333333333'
const LINK_TYPE = 'ct_cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const TARGET_FIELD = 'fld_dddddddd-dddd-4ddd-8ddd-dddddddddddd'
const TARGETS_FIELD = 'fld_eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'

/**
 * The ID of the one component of an entity that `counter` or `linkTo` makes.
 */
const componentIdOf = (entity: string): string => `c_${entity.slice(2)}`

const counter = (id: string, count: number): Entity => ({
  id,
  enabled: true,
  components: [{ id: componentIdOf(id), type: COUNTER_TYPE, enabled: true, fields: { [COUNT_FIELD]: count } }],
})

const componentOfType = (entity: Entity, type: string) => {
  const found = entity.components.find((component) => component.type === type)
  if (found === undefined) {
    throw new Error(`The entity has no component of the type ${type}`)
  }
  return found
}

const linkTo = (id: string, other?: string): Entity => ({
  id,
  enabled: true,
  components: [
    {
      id: componentIdOf(id),
      type: LINK_TYPE,
      enabled: true,
      fields: other === undefined ? {} : { [TARGET_FIELD]: other, [TARGETS_FIELD]: [other] },
    },
  ],
})

const withEntities = (base: Model, ...entities: Entity[]): Model => ({ ...structuredClone(base), entities })

const idsOf = (hub: Hub) => (hub.read().store as Model).entities.map((e) => e.id)

const countOfEntity = (hub: Hub, id: string) =>
  (hub.read().store as Model).entities
    .find((e) => e.id === id)
    ?.components.find((component) => component.type === COUNTER_TYPE)?.fields[COUNT_FIELD]

const addEntity = (entity: Entity): Input => ({ type: 'product/add-entity', payload: { entity } })

const removeEntity = (id: string): Input => ({ type: 'product/remove-entity', payload: { entity: id } })

const replaceModel = (next: Model): Input => ({ type: 'product/replace-model', payload: { model: next } })

const setCountOf = (id: string, value: number): Input => ({
  type: 'store/set-field',
  payload: { component: componentIdOf(id), field: COUNT_FIELD, value },
})

const sampleEntity = (): Entity => structuredClone(model.entities.find((e) => e.id === SAMPLE_ENTITY) as Entity)

const linkModel = (): Model => ({
  ...structuredClone(model),
  definitions: [
    ...structuredClone(model.definitions),
    {
      id: LINK_TYPE,
      label: 'Link',
      fields: [
        { id: TARGET_FIELD, label: 'target', type: 'reference' },
        { id: TARGETS_FIELD, label: 'targets', type: 'reference-list' },
      ],
    },
  ],
})

/**
 * A script of the component type Color that throws an error from the read of its handlers after `fault.armed` is set.
 */
const fault = { armed: false }
const exploding: LoadedScript = {
  name: 'Explode',
  code: '',
  componentType: COLOR_TYPE,
  props: {},
  get handlers() {
    if (fault.armed) {
      throw new Error('boom')
    }
    return {}
  },
}

const REPORT_LIMIT = 500

/**
 * Stops the hub after `REPORT_LIMIT` reports, so that a loop of reports fails the test and does not hang it.
 */
const limitReports = (hub: Hub) => {
  const guard = { exceeded: false }
  let count = 0
  hub.attach({ id: 'report-limit', kind: 'output' }).subscribe((event) => {
    if (
      event.type === 'applied' &&
      event.input.type === 'constructs/report' &&
      ++count > REPORT_LIMIT &&
      !guard.exceeded
    ) {
      guard.exceeded = true
      hub.stop()
    }
  })
  return guard
}

interface StartFailures {
  /**
   * The number of the next starts that throw `START_FAILURE`.
   */
  remaining: number
}

type TestOptions = Partial<ConstructManagerOptions> &
  Pick<InProcessLauncherOptions, 'scripts' | 'stepMs'> & { failures?: StartFailures }

describe('attachConstructManager', () => {
  let clock: ReturnType<typeof makeClock>
  let hub: Hub
  let tester: Port
  let manager: ConstructManager
  let lines: string[]
  let sockets: WebSocket[]
  let links: RemoteLink[]
  let guard: { exceeded: boolean }

  const attachManager = ({ scripts = sampleScripts, stepMs, failures, ...rest }: TestOptions) => {
    const inner = inProcessLauncher({
      scripts,
      ...(stepMs === undefined ? {} : { stepMs }),
      timer: clock.timer,
      now: clock.now,
    })
    return attachConstructManager({
      hub,
      log: (line) => lines.push(line),
      launch: (start, hooks) => {
        if (failures !== undefined && failures.remaining > 0) {
          failures.remaining -= 1
          return Promise.reject(new Error(START_FAILURE))
        }
        return inner(start, hooks)
      },
      ...rest,
    })
  }

  const setup = (options: TestOptions = {}, productModel: Model = model) => {
    clock = makeClock()
    lines = []
    sockets = []
    links = []
    hub = createHub({
      subsystems: [createStore(), createStore({ id: 'product', model: productModel }), createConstructList()],
    })
    hub.start()
    guard = limitReports(hub)
    tester = hub.attach({ id: 'tester', kind: 'input' })
    manager = attachManager(options)
  }

  /**
   * Runs `prepare` on the hub before the construct manager attaches.
   */
  const setupLate = async (prepare: () => Promise<void>, options: () => TestOptions = () => ({})) => {
    clock = makeClock()
    lines = []
    sockets = []
    links = []
    hub = createHub({
      subsystems: [createStore(), createStore({ id: 'product', model }), createConstructList()],
    })
    hub.start()
    guard = limitReports(hub)
    tester = hub.attach({ id: 'tester', kind: 'input' })
    await prepare()
    manager = attachManager(options())
  }

  afterEach(async () => {
    for (const link of links) {
      link.close()
    }
    for (const socket of sockets) {
      socket.close()
    }
    await manager.close()
    if (guard.exceeded) {
      throw new Error(`The manager sent more than ${REPORT_LIMIT} reports.`)
    }
    hub.stop()
  })

  const entry = (id: string): ConstructEntry | undefined => (hub.read().constructs as ConstructList).constructs[id]

  const reports = () => hub.record().filter((input) => input.type === 'constructs/report')

  const construct = (id: string) => {
    const found = manager.running.get(id)
    if (!found) {
      throw new Error(`The construct ${id} does not run.`)
    }
    return found as InProcessConstruct
  }

  const start = async (id = 'play', running?: boolean) => {
    const result = await tester.submit(constructInputs.start(id, running === undefined ? {} : { running }))
    expect(result.ok).toBe(true)
    await eventually(() => {
      const status = entry(id)?.status
      return status === 'running' || status === 'failed'
    })
  }

  const send = async (input: Input, id = 'play') => {
    const result = await tester.submit(constructInputs.send(id, input))
    expect(result.ok).toBe(true)
    await eventually(() => entry(id)?.lastSend !== undefined && result.ok && entry(id)?.lastSend?.seq === result.seq)
    return result.ok ? result.seq : -1
  }

  const open = async (link: string) => {
    const socket = new WebSocket(link)
    sockets.push(socket)
    const remote = await openLink(await webSocketChannel(socket), [{ id: 'viewer', kind: 'output' }])
    links.push(remote)
    return remote.ports.viewer
  }

  it('attaches the subsystems construct-manager and construct-manager-reader', async () => {
    expect(CONSTRUCT_MANAGER_ID).toBe('construct-manager')
    expect(CONSTRUCT_MANAGER_READER_ID).toBe('construct-manager-reader')
    setup()
    expect(() => hub.attach({ id: CONSTRUCT_MANAGER_ID, kind: 'input' })).toThrow(/in use/)
    expect(() => hub.attach({ id: CONSTRUCT_MANAGER_READER_ID, kind: 'output' })).toThrow(/in use/)
    await start()
    expect(reports().length).toBeGreaterThan(0)
    expect(reports().every((input) => input.source === CONSTRUCT_MANAGER_ID)).toBe(true)
  })

  it('throws when an ID is in use and keeps no port', () => {
    setup()
    expect(() => attachConstructManager({ hub })).toThrow(/in use/)
    const other = createHub({
      subsystems: [createStore(), createStore({ id: 'product', model }), createConstructList()],
    })
    other.start()
    other.attach({ id: CONSTRUCT_MANAGER_READER_ID, kind: 'output' })
    expect(() => attachConstructManager({ hub: other })).toThrow(/in use/)
    expect(() => other.attach({ id: CONSTRUCT_MANAGER_ID, kind: 'input' })).not.toThrow()
    other.stop()
  })

  it('closes the input port when the reader port is in use', () => {
    setup()
    const other = createHub({
      subsystems: [createStore(), createStore({ id: 'product', model }), createConstructList()],
    })
    other.start()
    other.attach({ id: CONSTRUCT_MANAGER_READER_ID, kind: 'output' })
    expect(() => attachConstructManager({ hub: other })).toThrow(/in use/)
    expect(() => other.attach({ id: CONSTRUCT_MANAGER_ID, kind: 'input' })).not.toThrow()
    other.stop()
  })

  it('logs the error of a pass', async () => {
    setup()
    const bare = createHub({ subsystems: [createStore(), createStore({ id: 'product', model })] })
    bare.start()
    const bareLines: string[] = []
    const bareManager = attachConstructManager({ hub: bare, log: (line) => bareLines.push(line) })
    await eventually(() => bareLines.length > 0)
    await bareManager.close()
    bare.stop()
    expect(bareLines[0]).toMatch(/^wishem: construct manager: /)
  })

  it('starts the constructs that the list wants when it attaches', async () => {
    await setupLate(async () => {
      await tester.submit(constructInputs.start('play'))
    })
    await eventually(() => entry('play')?.status === 'running')
    expect(manager.running.has('play')).toBe(true)
  })

  it('reports stopped for an entry that is not wanted to run and has no construct', async () => {
    await setupLate(async () => {
      await tester.submit(constructInputs.start('play'))
      await tester.submit(constructInputs.stop('play'))
      expect(entry('play')).toMatchObject({ want: 'stopped', status: 'pending' })
    })
    await eventually(() => entry('play')?.status === 'stopped')
    expect(manager.running.size).toBe(0)
  })

  it('starts no construct after a close that comes while a start runs, and keeps none', async () => {
    let closing: Promise<void> | undefined
    await setupLate(
      async () => {
        await tester.submit(constructInputs.start('play'))
        await tester.submit(constructInputs.start('check'))
      },
      () => ({
        scripts: new Proxy([...sampleScripts], {
          get: (target, property, receiver) => {
            closing ??= manager.close()
            return Reflect.get(target, property, receiver) as unknown
          },
        }),
      }),
    )
    await eventually(() => closing !== undefined)
    await closing
    await settle()
    expect(manager.running.size).toBe(0)
  })

  it('launches no second construct after a close that comes while the first start runs', async () => {
    const launched: string[] = []
    let closing: Promise<void> | undefined
    await setupLate(
      async () => {
        await tester.submit(constructInputs.start('play'))
        await tester.submit(constructInputs.start('check'))
      },
      () => {
        const inner = inProcessLauncher({ scripts: sampleScripts, timer: clock.timer, now: clock.now })
        return {
          launch: (request, hooks) => {
            launched.push(request.id)
            closing ??= manager.close()
            return inner(request, hooks)
          },
        }
      },
    )
    await eventually(() => closing !== undefined)
    await closing
    expect(launched).toEqual(['play'])
  })

  it('sends no change of the product after a close', async () => {
    setup()
    await start()
    const play = construct('play')
    const submitted = tester.submit(setColor('#b91c1c'))
    const closed = manager.close()
    await submitted
    await closed
    expect(play.hub.record().filter((input) => input.type === 'store/set-field')).toHaveLength(0)
  })

  it('ignores a send that reaches a stopped construct, and logs no error', async () => {
    setup()
    await start()
    const pause: Input = { type: 'time/set-running', payload: { running: false } }
    await Promise.all([
      tester.submit(constructInputs.send('play', pause)),
      tester.submit(constructInputs.send('play', pause)),
      tester.submit(constructInputs.stop('play')),
    ])
    await eventually(() => entry('play')?.status === 'stopped')
    await settle()
    expect(lines.filter((line) => line.startsWith('wishem: construct manager:'))).toEqual([])
  })

  it('starts a construct that reports running with a link that a client can open', async () => {
    setup()
    await start()
    const play = entry('play')
    expect(play).toMatchObject({ want: 'running', status: 'running', time: 'running' })
    expect(play?.link).toMatch(/^ws:\/\/127\.0\.0.1:\d+\/link$/)
    const viewer = await open(play?.link ?? '')
    expect(viewer.read()).toEqual(construct('play').hub.read())
    expect(manager.running.size).toBe(1)
  })

  it('starts paused when the start says running false', async () => {
    setup()
    await start('play', false)
    expect(entry('play')?.time).toBe('paused')
    clock.fire(500)
    expect(timeOf(construct('play').hub).ticks).toBe(0)
  })

  it('runs two constructs with their own links, and an input to one changes only that one', async () => {
    setup()
    await start('play')
    await start('check')
    expect(entry('play')?.link).not.toBe(entry('check')?.link)
    await send(setCount('store', 100), 'play')
    expect(countOf(construct('play').hub)).toBe(100)
    expect(countOf(construct('check').hub)).toBe(0)
  })

  it('reports failed when the start fails, and the workbench continues', async () => {
    setup({ failures: { remaining: 1 } })
    await start()
    expect(entry('play')).toMatchObject({
      status: 'failed',
      message: START_FAILURE,
    })
    expect(entry('play')?.link).toBeUndefined()
    expect(manager.running.size).toBe(0)
    expect(hub.status).toBe('running')
    const result = await tester.submit(setColor('#b91c1c'))
    expect(result.ok).toBe(true)
    await eventually(() => reports().length >= 1)
    await settle()
    expect(reports()).toHaveLength(1)
  })

  it('starts a failed construct again after a stop and a start', async () => {
    const failures = { remaining: 1 }
    setup({ failures })
    await start()
    expect(entry('play')).toMatchObject({ want: 'running', status: 'failed' })
    expect((await tester.submit(constructInputs.stop('play'))).ok).toBe(true)
    expect((await tester.submit(constructInputs.start('play'))).ok).toBe(true)
    expect(entry('play')?.status).toBe('pending')
    await eventually(() => entry('play')?.status === 'running')
    const statuses = reports().map((input) => (input.payload as { status: string }).status)
    expect(statuses).toEqual(['failed', 'running'])
    expect(entry('play')?.link).toMatch(/^ws:\/\/127\.0\.0\.1:\d+\/link$/)
    expect(manager.running.has('play')).toBe(true)
  })

  it('keeps the new start when a stop and a start come while the end of the old construct is reported', async () => {
    clock = makeClock()
    lines = []
    sockets = []
    links = []
    hub = createHub({
      subsystems: [createStore(), createStore({ id: 'product', model }), createConstructList()],
    })
    hub.start()
    guard = limitReports(hub)
    tester = hub.attach({ id: 'tester', kind: 'input' })
    const inner = inProcessLauncher({ scripts: sampleScripts, timer: clock.timer, now: clock.now })
    let endNow: (message: string) => void = () => undefined
    let releaseClose: () => void = () => undefined
    let first = true
    manager = attachConstructManager({
      hub,
      log: (line) => lines.push(line),
      launch: async (startArgs, hooks) => {
        const launched = await inner(startArgs, hooks)
        if (!first) {
          return launched
        }
        first = false
        const gate = new Promise<void>((resolve) => {
          releaseClose = resolve
        })
        const ended = new Promise<string>((resolve) => {
          endNow = resolve
        })
        return {
          id: launched.id,
          linkUrl: launched.linkUrl,
          pid: launched.pid,
          input: launched.input,
          reader: launched.reader,
          ended,
          close: async () => {
            await gate
            await launched.close()
          },
        }
      },
    })
    await start()
    endNow('The process of the construct ended with the exit code 3.')
    await settle()
    expect((await tester.submit(constructInputs.stop('play'))).ok).toBe(true)
    expect((await tester.submit(constructInputs.start('play'))).ok).toBe(true)
    releaseClose()
    await eventually(() => entry('play')?.status === 'running')
    await settle()
    expect(entry('play')).toMatchObject({ want: 'running', status: 'running' })
    expect(manager.running.has('play')).toBe(true)
  })

  /**
   * Sets up the hub and a manager with a launcher that wraps `inProcessLauncher`.
   */
  const setupWrapped = (
    options: { closeRejects?: boolean; log?: (line: string) => void; hold?: Promise<void> } = {},
  ) => {
    clock = makeClock()
    lines = []
    sockets = []
    links = []
    hub = createHub({
      subsystems: [createStore(), createStore({ id: 'product', model }), createConstructList()],
    })
    hub.start()
    guard = limitReports(hub)
    tester = hub.attach({ id: 'tester', kind: 'input' })
    const inner = inProcessLauncher({ scripts: sampleScripts, timer: clock.timer, now: clock.now })
    const ends: ((message: string) => void)[] = []
    const calls = { launch: 0, close: 0 }
    const launch: ProductConstructLauncher = async (startArgs, hooks) => {
      calls.launch += 1
      if (options.hold !== undefined && calls.launch === 1) {
        await options.hold
      }
      const launched = await inner(startArgs, hooks)
      const ended = new Promise<string>((resolve) => {
        ends.push(resolve)
      })
      return {
        id: launched.id,
        linkUrl: launched.linkUrl,
        pid: launched.pid,
        input: launched.input,
        reader: launched.reader,
        ended,
        close: async () => {
          calls.close += 1
          await launched.close()
          if (options.closeRejects === true) {
            throw new Error('close broke')
          }
        },
      }
    }
    manager = attachConstructManager({
      hub,
      log: options.log ?? ((line) => lines.push(line)),
      launch,
    })
    return { ends, calls }
  }

  it('closes the construct, logs the end, and reports failed when the close of the ended construct rejects', async () => {
    const { ends, calls } = setupWrapped({ closeRejects: true })
    await start()
    ends[0]('gone')
    await eventually(() => entry('play')?.status === 'failed')
    expect(entry('play')).toMatchObject({ status: 'failed', message: 'gone' })
    expect(calls.close).toBe(1)
    expect(lines).toContain('wishem: construct play failed: gone')
    expect(manager.running.has('play')).toBe(false)
  })

  it('ignores the end of a construct that a stop and a start replaced', async () => {
    const { ends } = setupWrapped()
    await start()
    expect((await tester.submit(constructInputs.stop('play'))).ok).toBe(true)
    expect((await tester.submit(constructInputs.start('play'))).ok).toBe(true)
    await eventually(() => entry('play')?.status === 'running' && ends.length === 2)
    ends[0]('old end')
    await settle()
    expect(entry('play')).toMatchObject({ want: 'running', status: 'running' })
    expect(manager.running.has('play')).toBe(true)
    expect(lines.join('\n')).not.toContain('old end')
  })

  it('keeps the new start when a stop and a start come while the first start fails', async () => {
    let release: () => void = () => undefined
    const hold = new Promise<void>((_resolve, reject) => {
      release = () => {
        reject(new Error('late failure'))
      }
    })
    const { calls } = setupWrapped({ hold })
    expect((await tester.submit(constructInputs.start('play'))).ok).toBe(true)
    await eventually(() => calls.launch === 1)
    expect((await tester.submit(constructInputs.stop('play'))).ok).toBe(true)
    expect((await tester.submit(constructInputs.start('play'))).ok).toBe(true)
    release()
    await eventually(() => entry('play')?.status === 'running')
    expect(entry('play')?.message).toBeUndefined()
    expect(calls.launch).toBe(2)
    expect(lines).toContain('wishem: construct play failed: late failure')
  })

  it('goes on after an error in the handling of an end', async () => {
    let broken = true
    const { ends } = setupWrapped({
      log: (line) => {
        if (broken && line === 'wishem: construct play failed: gone') {
          broken = false
          throw new Error('log broke')
        }
        lines.push(line)
      },
    })
    await start()
    ends[0]('gone')
    await eventually(() => lines.includes('wishem: construct manager: log broke'))
    expect((await tester.submit(constructInputs.stop('play'))).ok).toBe(true)
    expect((await tester.submit(constructInputs.start('play'))).ok).toBe(true)
    await eventually(() => entry('play')?.status === 'running')
    expect(manager.running.has('play')).toBe(true)
  })

  it('sends one set-field for a changed value, and keeps the count that the ticks advanced', async () => {
    setup()
    await start()
    for (let i = 0; i < 3; i++) {
      clock.fire(50)
    }
    await tester.submit(setColor('#b91c1c'))
    await eventually(() => colorOf(construct('play').hub) === '#b91c1c')
    const changes = construct('play')
      .hub.record()
      .filter((input) => input.type === 'store/set-field')
    expect(changes).toHaveLength(1)
    expect(changes[0]?.source).toBe(CONSTRUCT_MANAGER_ID)
    expect(countOf(construct('play').hub)).toBe(3)
  })

  it('sends clear-field for a removed value, and keeps the count that a send set', async () => {
    setup()
    await start('play', false)
    await send(setCount('store', 25))
    await tester.submit({
      type: 'product/clear-field',
      payload: { component: COLOR_COMPONENT, field: COLOR_FIELD },
    })
    await eventually(() =>
      construct('play')
        .hub.record()
        .some((input) => input.type === 'store/clear-field'),
    )
    const record = construct('play').hub.record()
    const clears = record.filter((input) => input.type === 'store/clear-field')
    expect(clears).toHaveLength(1)
    expect(clears[0]?.source).toBe(CONSTRUCT_MANAGER_ID)
    expect(colorOf(construct('play').hub)).toBeUndefined()
    expect(countOf(construct('play').hub)).toBe(25)
  })

  it('sends clear-field and no replace-model for a hand edit that removes the color', async () => {
    setup()
    await start('play', false)
    const edited: Model = structuredClone(model)
    const sample = edited.entities.find((e) => e.id === SAMPLE_ENTITY)
    if (sample) {
      const color = componentOfType(sample, COLOR_TYPE)
      const { [COLOR_FIELD]: _color, ...rest } = color.fields
      color.fields = rest
    }
    await tester.submit({ type: 'product/replace-model', payload: { model: edited } })
    await eventually(() =>
      construct('play')
        .hub.record()
        .some((input) => input.source === CONSTRUCT_MANAGER_ID),
    )
    await settle()
    const record = construct('play').hub.record()
    const fromManager = record.filter((input) => input.source === CONSTRUCT_MANAGER_ID)
    expect(fromManager.map((input) => input.type)).toEqual(['store/clear-field'])
    expect(fromManager[0]?.payload).toEqual({ component: COLOR_COMPONENT, field: COLOR_FIELD })
    expect(record.some((input) => input.type === 'store/replace-model')).toBe(false)
  })

  it('sends set-field with the earlier value after a rewind past a clear', async () => {
    setup()
    await start()
    const before = hub.seq
    await tester.submit({
      type: 'product/clear-field',
      payload: { component: COLOR_COMPONENT, field: COLOR_FIELD },
    })
    await eventually(() => colorOf(construct('play').hub) === undefined)
    await tester.submit(hubInputs.rewind(before))
    await eventually(() => colorOf(construct('play').hub) !== undefined)
    const sets = construct('play')
      .hub.record()
      .filter((input) => input.type === 'store/set-field')
    expect(sets).toHaveLength(1)
    expect((sets[0]?.payload as { value: unknown }).value).toBe(
      model.entities.find((e) => e.id === SAMPLE_ENTITY)?.components.find((component) => component.type === COLOR_TYPE)
        ?.fields[COLOR_FIELD],
    )
  })

  it('sends clear-field after a rewind past a set of a new value', async () => {
    setup()
    await start()
    await tester.submit({
      type: 'product/clear-field',
      payload: { component: COLOR_COMPONENT, field: COLOR_FIELD },
    })
    await eventually(() => colorOf(construct('play').hub) === undefined)
    const before = hub.seq
    await tester.submit(setColor('#b91c1c'))
    await eventually(() => colorOf(construct('play').hub) === '#b91c1c')
    await tester.submit(hubInputs.rewind(before))
    await eventually(() => colorOf(construct('play').hub) === undefined)
    const clears = construct('play')
      .hub.record()
      .filter((input) => input.type === 'store/clear-field')
    expect(clears).toHaveLength(2)
    expect((clears[1].payload as { field: string }).field).toBe(COLOR_FIELD)
  })

  it('sends one replace-definitions for a change of a label, and keeps the count', async () => {
    setup()
    await start('play', false)
    await send(setCount('store', 25))
    const changed: Model = structuredClone(model)
    changed.definitions[0] = { ...changed.definitions[0], label: 'Renamed' }
    await tester.submit({ type: 'product/replace-model', payload: { model: changed } })
    await eventually(() => (construct('play').hub.read().store as Model).definitions[0]?.label === 'Renamed')
    const record = construct('play').hub.record()
    expect(record.filter((input) => input.type === 'store/replace-definitions')).toHaveLength(1)
    expect(record.filter((input) => input.type === 'store/replace-model')).toHaveLength(0)
    expect((construct('play').hub.read().store as Model).definitions).toEqual(changed.definitions)
    expect(countOf(construct('play').hub)).toBe(25)
  })

  it('sends the difference after a rewind of the workbench, and does not rewind the product construct', async () => {
    setup()
    await start()
    const before = hub.seq
    await tester.submit(setColor('#b91c1c'))
    await eventually(() => colorOf(construct('play').hub) === '#b91c1c')
    await tester.submit(hubInputs.rewind(before))
    await eventually(() => colorOf(construct('play').hub) !== '#b91c1c')
    const record = construct('play').hub.record()
    expect(record.filter((input) => input.type === 'store/set-field')).toHaveLength(2)
    expect(record.some((input) => input.type === 'hub/rewind')).toBe(false)
  })

  const componentOf = (hub: Hub, id: string) =>
    (hub.read().store as Model).entities.flatMap((e) => e.components).find((component) => component.id === id)

  it('sends one set-component-enabled for a disabled component, and keeps the count of a paused construct', async () => {
    setup()
    await start('play', false)
    await send(setCount('store', 25))
    await tester.submit({
      type: 'product/set-component-enabled',
      payload: { component: COUNTER_COMPONENT, enabled: false },
    })
    await eventually(() => componentOf(construct('play').hub, COUNTER_COMPONENT)?.enabled === false)
    const record = construct('play').hub.record()
    const flags = record.filter((input) => input.type === 'store/set-component-enabled')
    expect(flags).toHaveLength(1)
    expect(flags[0]?.source).toBe(CONSTRUCT_MANAGER_ID)
    expect(record.some((input) => input.type === 'store/replace-model')).toBe(false)
    expect(countOf(construct('play').hub)).toBe(25)
  })

  it('sends one set-entity-enabled for a hand edit of the flag of an entity, and keeps the count', async () => {
    setup()
    await start('play', false)
    await send(setCount('store', 25))
    const edited: Model = structuredClone(model)
    const sample = edited.entities.find((e) => e.id === SAMPLE_ENTITY)
    if (sample) {
      sample.enabled = false
    }
    await tester.submit({ type: 'product/replace-model', payload: { model: edited } })
    await eventually(
      () =>
        (construct('play').hub.read().store as Model).entities.find((e) => e.id === SAMPLE_ENTITY)?.enabled === false,
    )
    const record = construct('play').hub.record()
    const flags = record.filter((input) => input.type === 'store/set-entity-enabled')
    expect(flags).toHaveLength(1)
    expect(flags[0]?.source).toBe(CONSTRUCT_MANAGER_ID)
    expect(record.some((input) => input.type === 'store/replace-model')).toBe(false)
    expect(countOf(construct('play').hub)).toBe(25)
  })

  it('sends set-component-enabled with true after a rewind of the workbench', async () => {
    setup()
    await start()
    const before = hub.seq
    await tester.submit({
      type: 'product/set-component-enabled',
      payload: { component: COUNTER_COMPONENT, enabled: false },
    })
    await eventually(() => componentOf(construct('play').hub, COUNTER_COMPONENT)?.enabled === false)
    await tester.submit(hubInputs.rewind(before))
    await eventually(() => componentOf(construct('play').hub, COUNTER_COMPONENT)?.enabled === true)
    const flags = construct('play')
      .hub.record()
      .filter((input) => input.type === 'store/set-component-enabled')
    expect(flags.map((input) => (input.payload as { enabled: boolean }).enabled)).toEqual([false, true])
  })

  describe('the entities of the product model', () => {
    /**
     * The types of the store inputs that the construct got, from the record position `from`.
     */
    const storeTypes = (from = 0) =>
      construct('play')
        .hub.record()
        .slice(from)
        .map((recorded) => recorded.type)
        .filter((type) => type.startsWith('store/'))

    const recordLength = () => construct('play').hub.record().length

    const storeInputsOf = (type: string) =>
      construct('play')
        .hub.record()
        .filter((recorded) => recorded.type === type)

    /**
     * Starts a paused construct with the count 25.
     */
    const startWith25 = async (productModel?: Model) => {
      setup({}, productModel)
      await start('play', false)
      await send(setCount('store', 25))
    }

    const live = (ids: string[]) => eventually(() => idsOf(construct('play').hub).join() === ids.join())

    it('sends one add-entity for a new entity, keeps the count, and holds the new entity last', async () => {
      await startWith25()
      await tester.submit(addEntity(counter(SECOND, 1000)))
      await live([SAMPLE_ENTITY, SECOND])
      const adds = storeInputsOf('store/add-entity')
      expect(adds).toHaveLength(1)
      expect(adds[0]?.source).toBe(CONSTRUCT_MANAGER_ID)
      expect(storeInputsOf('store/replace-model')).toHaveLength(0)
      expect(countOf(construct('play').hub)).toBe(25)
      expect(countOfEntity(construct('play').hub, SECOND)).toBe(1000)
      await send({ type: 'time/advance', payload: { ms: 50 } })
      expect(countOf(construct('play').hub)).toBe(26)
      expect(countOfEntity(construct('play').hub, SECOND)).toBe(1001)
    })

    it('sends one remove-entity and no replace-model for a replace-model that removes an entity', async () => {
      await startWith25()
      await tester.submit(addEntity(counter(SECOND, 1000)))
      await live([SAMPLE_ENTITY, SECOND])
      await tester.submit(replaceModel(model))
      await live([SAMPLE_ENTITY])
      expect(storeInputsOf('store/remove-entity')).toHaveLength(1)
      expect(storeInputsOf('store/replace-model')).toHaveLength(0)
      expect(countOf(construct('play').hub)).toBe(25)
    })

    it('sends add-entity with the index 0 for an entity before the sample entity, in the order of the product', async () => {
      await startWith25()
      await tester.submit(replaceModel(withEntities(model, counter(SECOND, 1000), sampleEntity())))
      await live([SECOND, SAMPLE_ENTITY])
      const adds = storeInputsOf('store/add-entity')
      expect(adds).toHaveLength(1)
      expect((adds[0]?.payload as { index?: number }).index).toBe(0)
      expect(storeInputsOf('store/replace-model')).toHaveLength(0)
      expect(countOf(construct('play').hub)).toBe(25)
    })

    it('sends replace-model and holds the new entity when an entity changes its ID and keeps its component IDs', async () => {
      await startWith25()
      await tester.submit(replaceModel(withEntities(model, { ...sampleEntity(), id: SECOND })))
      await live([SECOND])
      expect(storeInputsOf('store/replace-model')).toHaveLength(1)
      expect(storeInputsOf('store/add-entity')).toHaveLength(0)
      expect(storeInputsOf('store/remove-entity')).toHaveLength(0)
      expect(entry('play')?.message).toBeUndefined()
    })

    it('puts a removed entity back at its index after a rewind, with the authored values and the live counts', async () => {
      await startWith25()
      await tester.submit(addEntity(counter(SECOND, 1000)))
      await tester.submit(addEntity(counter(THIRD, 2000)))
      await live([SAMPLE_ENTITY, SECOND, THIRD])
      await send(setCountOf(THIRD, 77))
      const before = hub.seq
      await tester.submit(removeEntity(SECOND))
      await live([SAMPLE_ENTITY, THIRD])
      await tester.submit(hubInputs.rewind(before))
      await live([SAMPLE_ENTITY, SECOND, THIRD])
      const last = storeInputsOf('store/add-entity').at(-1)?.payload as { entity: Entity; index?: number }
      expect(last.index).toBe(1)
      expect(last.entity).toEqual(counter(SECOND, 1000))
      expect(countOf(construct('play').hub)).toBe(25)
      expect(countOfEntity(construct('play').hub, THIRD)).toBe(77)
      expect(countOfEntity(construct('play').hub, SECOND)).toBe(1000)
    })

    it('sends remove-entity after a rewind past an addition', async () => {
      await startWith25()
      const before = hub.seq
      await tester.submit(addEntity(counter(SECOND, 1000)))
      await live([SAMPLE_ENTITY, SECOND])
      await tester.submit(hubInputs.rewind(before))
      await live([SAMPLE_ENTITY])
      expect(storeInputsOf('store/remove-entity')).toHaveLength(1)
      expect(countOf(construct('play').hub)).toBe(25)
    })

    it('sends add-entity, set-field, and remove-entity for one change with an addition, a removal, and a color', async () => {
      await startWith25()
      await tester.submit(addEntity(counter(SECOND, 1000)))
      await live([SAMPLE_ENTITY, SECOND])
      const from = recordLength()
      const changed = withEntities(model, sampleEntity(), counter(THIRD, 3000))
      componentOfType(changed.entities[0], COLOR_TYPE).fields = { [COLOR_FIELD]: '#b91c1c' }
      await tester.submit(replaceModel(changed))
      await live([SAMPLE_ENTITY, THIRD])
      await eventually(() => colorOf(construct('play').hub) === '#b91c1c')
      expect(storeTypes(from)).toEqual(['store/add-entity', 'store/set-field', 'store/remove-entity'])
      expect(countOf(construct('play').hub)).toBe(25)
    })

    it('sends one replace-model for a new order of the entities', async () => {
      await startWith25()
      await tester.submit(addEntity(counter(SECOND, 1000)))
      await live([SAMPLE_ENTITY, SECOND])
      await tester.submit(replaceModel(withEntities(model, counter(SECOND, 1000), sampleEntity())))
      await live([SECOND, SAMPLE_ENTITY])
      expect(storeInputsOf('store/replace-model')).toHaveLength(1)
    })

    it('sends one replace-definitions and then one add-entity for an addition with a new label of a component type', async () => {
      await startWith25()
      const from = recordLength()
      const changed = withEntities(model, sampleEntity(), counter(SECOND, 1000))
      changed.definitions[0] = { ...changed.definitions[0], label: 'Renamed' }
      await tester.submit(replaceModel(changed))
      await live([SAMPLE_ENTITY, SECOND])
      expect(storeTypes(from)).toEqual(['store/replace-definitions', 'store/add-entity'])
      expect(storeInputsOf('store/replace-model')).toHaveLength(0)
      expect(countOf(construct('play').hub)).toBe(25)
    })

    it('adds and removes two entities that name each other in a reference and a list, with no refusal', async () => {
      const base = linkModel()
      await startWith25(base)
      const from = recordLength()
      await tester.submit(
        replaceModel(withEntities(base, sampleEntity(), linkTo(SECOND, THIRD), linkTo(THIRD, SECOND))),
      )
      await live([SAMPLE_ENTITY, SECOND, THIRD])
      await eventually(() => storeTypes(from).length === 4)
      expect(storeTypes(from)).toEqual(['store/add-entity', 'store/add-entity', 'store/set-field', 'store/set-field'])
      const mark = recordLength()
      await tester.submit(replaceModel(base))
      await live([SAMPLE_ENTITY])
      expect(storeTypes(mark)).toEqual([
        'store/clear-field',
        'store/clear-field',
        'store/clear-field',
        'store/clear-field',
        'store/remove-entity',
        'store/remove-entity',
      ])
      expect(entry('play')?.message).toBeUndefined()
      expect(lines.filter((line) => line.includes('refused'))).toEqual([])
      expect(countOf(construct('play').hub)).toBe(25)
    })
  })

  describe('the assets of the product model', () => {
    const ASSET = 'a_44444444-4444-4444-8444-444444444444'
    const ASSET_COMPONENT = 'c_44444444-4444-4444-8444-444444444444'
    const BYTES_TYPE = 'ct_ffffffff-ffff-4fff-8fff-ffffffffffff'
    const HASH_FIELD = 'fld_ffffffff-ffff-4fff-8fff-ffffffffffff'
    const H1 = `sha256-${'e3b0c442'.padEnd(64, '0')}`
    const H2 = `sha256-${'ba7816bf'.padEnd(64, '0')}`

    const asset = (): Asset => ({
      id: ASSET,
      enabled: true,
      components: [{ id: ASSET_COMPONENT, type: BYTES_TYPE, enabled: true, fields: { [HASH_FIELD]: H1 } }],
    })

    /**
     * The sample model with the type Bytes, and the assets `assets`.
     */
    const assetModel = (...assets: Asset[]): Model => ({
      ...structuredClone(model),
      definitions: [
        ...structuredClone(model.definitions),
        {
          id: BYTES_TYPE,
          label: 'Bytes',
          fields: [{ id: HASH_FIELD, label: 'hash', type: 'bytes', accept: ['image/*'] }],
        },
      ],
      assets,
    })

    const setHash = (value: string): Input => ({
      type: 'product/set-field',
      payload: { component: ASSET_COMPONENT, field: HASH_FIELD, value },
    })

    const assetOf = (hub: Hub) => (hub.read().store as Model).assets.find((candidate) => candidate.id === ASSET)

    const hashOf = (hub: Hub) => assetOf(hub)?.components[0]?.fields[HASH_FIELD]

    /**
     * The store inputs that the construct manager sent to the construct for the product, not for a `constructs/send`.
     */
    const sent = (type: string) =>
      construct('play')
        .hub.record()
        .filter(
          (recorded) =>
            recorded.type === type &&
            recorded.source === CONSTRUCT_MANAGER_ID &&
            [undefined, ASSET_COMPONENT].includes((recorded.payload as { component?: string }).component),
        )

    const replaces = () =>
      construct('play')
        .hub.record()
        .filter((recorded) => recorded.type === 'store/replace-model')

    /**
     * Starts a paused construct with the count 25.
     */
    const startWith25 = async (productModel: Model) => {
      setup({}, productModel)
      await start('play', false)
      await send(setCount('store', 25))
    }

    it('sends one set-field for a new hash, and keeps the count', async () => {
      await startWith25(assetModel(asset()))
      await tester.submit(setHash(H2))
      await eventually(() => hashOf(construct('play').hub) === H2)
      expect(sent('store/set-field')).toHaveLength(1)
      expect(replaces()).toEqual([])
      expect(countOf(construct('play').hub)).toBe(25)
    })

    it('sends one add-asset for an added asset, and keeps the count', async () => {
      await startWith25(assetModel())
      await tester.submit({ type: 'product/add-asset', payload: { asset: asset() } })
      await eventually(() => assetOf(construct('play').hub) !== undefined)
      expect(sent('store/add-asset')).toHaveLength(1)
      expect(replaces()).toEqual([])
      expect(countOf(construct('play').hub)).toBe(25)
    })

    it('sends one remove-asset for a removed asset, and keeps the count', async () => {
      await startWith25(assetModel(asset()))
      await tester.submit(replaceModel(assetModel()))
      await eventually(() => assetOf(construct('play').hub) === undefined)
      expect(sent('store/remove-asset')).toHaveLength(1)
      expect(replaces()).toEqual([])
      expect(countOf(construct('play').hub)).toBe(25)
    })

    it('sends one set-asset-enabled for a disabled asset, and keeps the count', async () => {
      await startWith25(assetModel(asset()))
      await tester.submit({ type: 'product/set-asset-enabled', payload: { asset: ASSET, enabled: false } })
      await eventually(() => assetOf(construct('play').hub)?.enabled === false)
      const flags = sent('store/set-asset-enabled')
      expect(flags).toHaveLength(1)
      expect((flags[0]?.payload as { enabled: boolean }).enabled).toBe(false)
      expect(replaces()).toEqual([])
      expect(countOf(construct('play').hub)).toBe(25)
    })

    it('sends set-field with the earlier hash after a rewind of the workbench', async () => {
      setup({}, assetModel(asset()))
      await start()
      const before = hub.seq
      await tester.submit(setHash(H2))
      await eventually(() => hashOf(construct('play').hub) === H2)
      await tester.submit(hubInputs.rewind(before))
      await eventually(() => hashOf(construct('play').hub) === H1)
      expect(sent('store/set-field').map((input) => (input.payload as { value: unknown }).value)).toEqual([H2, H1])
      expect(replaces()).toEqual([])
    })
  })

  describe('the definitions and the components of the product model', () => {
    const SPEED_TYPE = 'ct_00000000-0000-4000-8000-000000000917'
    const STEP_FIELD = 'fld_00000000-0000-4000-8000-000000000917'
    const SECOND_COLOR = 'c_00000000-0000-4000-8000-000000000917'

    const storeOf = () => construct('play').hub.read().store as Model

    const storeInputsOf = (type: string) =>
      construct('play')
        .hub.record()
        .filter((recorded) => recorded.type === type)

    const typeOf = (id: string) => storeOf().definitions.find((definition) => definition.id === id)

    const componentIds = () =>
      (storeOf().entities.find((e) => e.id === SAMPLE_ENTITY)?.components ?? []).map((c) => c.id)

    const secondColor = (): Input => ({
      type: 'product/add-component',
      payload: {
        entity: SAMPLE_ENTITY,
        component: { id: SECOND_COLOR, type: COLOR_TYPE, enabled: true, fields: { [COLOR_FIELD]: '#b91c1c' } },
      },
    })

    const addSpeed = (): Input => ({
      type: 'product/add-component-type',
      payload: { componentType: { id: SPEED_TYPE, label: 'Speed', fields: [] } },
    })

    const addStep = (): Input => ({
      type: 'product/add-field',
      payload: { componentType: COUNTER_TYPE, field: { id: STEP_FIELD, label: 'step', type: 'number' } },
    })

    /**
     * Starts a paused construct with the count 25.
     */
    const startWith25 = async (productModel?: Model) => {
      setup({}, productModel)
      await start('play', false)
      await send(setCount('store', 25))
    }

    /**
     * Checks that the construct got no replace-model and refused no input, and that the count is `count`.
     */
    const expectKept = (count?: number) => {
      expect(storeInputsOf('store/replace-model')).toHaveLength(0)
      expect(lines.filter((line) => line.includes('was refused'))).toEqual([])
      expect(entry('play')?.message).toBeUndefined()
      if (count !== undefined) {
        expect(countOf(construct('play').hub)).toBe(count)
      }
    }

    const withSpeed = (): Model => ({
      ...structuredClone(model),
      definitions: [...structuredClone(model.definitions), { id: SPEED_TYPE, label: 'Speed', fields: [] }],
    })

    it('keeps the count of a paused construct for a new component type', async () => {
      await startWith25()
      await tester.submit(addSpeed())
      await eventually(() => typeOf(SPEED_TYPE) !== undefined)
      expect(storeInputsOf('store/replace-definitions')).toHaveLength(1)
      expectKept(25)
    })

    it('keeps the count for a new field, which has no value', async () => {
      await startWith25()
      await tester.submit(addStep())
      await eventually(() => typeOf(COUNTER_TYPE)?.fields.some((field) => field.id === STEP_FIELD) === true)
      const counterComponent = storeOf().entities[0].components.find((component) => component.id === COUNTER_COMPONENT)
      expect(counterComponent?.fields[STEP_FIELD]).toBeUndefined()
      expect(storeInputsOf('store/replace-definitions')).toHaveLength(1)
      expectKept(25)
    })

    it('keeps the count for a new component', async () => {
      await startWith25()
      await tester.submit(secondColor())
      await eventually(() => componentIds().includes(SECOND_COLOR))
      expect(storeInputsOf('store/add-component')).toHaveLength(1)
      expect(componentIds().at(-1)).toBe(SECOND_COLOR)
      expectKept(25)
    })

    it('keeps the count for a removed component', async () => {
      await startWith25()
      await tester.submit({ type: 'product/remove-component', payload: { component: COLOR_COMPONENT } })
      await eventually(() => !componentIds().includes(COLOR_COMPONENT))
      expect(storeInputsOf('store/remove-component')).toHaveLength(1)
      expectKept(25)
    })

    it('keeps the count for a removed field, and removes its value', async () => {
      await startWith25()
      await tester.submit({
        type: 'product/remove-field',
        payload: { componentType: COLOR_TYPE, field: COLOR_FIELD },
      })
      await eventually(() => colorOf(construct('play').hub) === undefined && typeOf(COLOR_TYPE)?.fields.length === 0)
      expect(storeInputsOf('store/replace-definitions')).toHaveLength(1)
      expectKept(25)
    })

    it('keeps the count for a removed component type that no component has', async () => {
      await startWith25(withSpeed())
      await tester.submit({ type: 'product/remove-component-type', payload: { componentType: SPEED_TYPE } })
      await eventually(() => typeOf(SPEED_TYPE) === undefined)
      expect(storeInputsOf('store/replace-definitions')).toHaveLength(1)
      expectKept(25)
    })

    it('gives the authored value to a field with a new type, and keeps the count', async () => {
      await startWith25()
      const changed = structuredClone(model)
      const colorType = changed.definitions.find((definition) => definition.id === COLOR_TYPE)
      if (colorType) {
        colorType.fields[0] = { ...colorType.fields[0], type: 'number' }
      }
      componentOfType(changed.entities[0], COLOR_TYPE).fields = { [COLOR_FIELD]: 7 }
      await tester.submit(replaceModel(changed))
      await eventually(() => colorOf(construct('play').hub) === 7)
      expectKept(25)
    })

    it('keeps the count of 30 after an undo of a new component type', async () => {
      await startWith25()
      const before = hub.seq
      await tester.submit(addSpeed())
      await eventually(() => typeOf(SPEED_TYPE) !== undefined)
      await send(setCount('store', 30))
      await tester.submit(hubInputs.rewind(before))
      await eventually(() => typeOf(SPEED_TYPE) === undefined)
      expect(storeInputsOf('store/replace-definitions')).toHaveLength(2)
      expectKept(30)
    })

    it('keeps the count of 30 after an undo of a removed component', async () => {
      await startWith25()
      const before = hub.seq
      await tester.submit({ type: 'product/remove-component', payload: { component: COLOR_COMPONENT } })
      await eventually(() => !componentIds().includes(COLOR_COMPONENT))
      await send(setCount('store', 30))
      await tester.submit(hubInputs.rewind(before))
      await eventually(() => componentIds().includes(COLOR_COMPONENT))
      expect(colorOf(construct('play').hub)).toBe('#1d4ed8')
      expectKept(30)
    })

    it('keeps the count of 30 after an undo of a new type with its component, in three inputs', async () => {
      await startWith25()
      const before = hub.seq
      const changed = structuredClone(model)
      changed.definitions.push({ id: SPEED_TYPE, label: 'Speed', fields: [] })
      changed.entities[0].components.push({ id: SECOND_COLOR, type: SPEED_TYPE, enabled: true, fields: {} })
      await tester.submit(replaceModel(changed))
      await eventually(() => componentIds().includes(SECOND_COLOR))
      await send(setCount('store', 30))
      const recorded = construct('play').hub.record().length
      await tester.submit(hubInputs.rewind(before))
      await eventually(() => typeOf(SPEED_TYPE) === undefined)
      const storeTypes = construct('play')
        .hub.record()
        .slice(recorded)
        .map((input) => input.type)
        .filter((type) => type.startsWith('store/') && type !== 'store/set-field')
      expect(storeTypes).toEqual(['store/replace-definitions', 'store/remove-component', 'store/replace-definitions'])
      expect(componentIds()).not.toContain(SECOND_COLOR)
      expectKept(30)
    })

    it('keeps a count that ticks raised while one change of a definition and a component goes through', async () => {
      setup({ stepMs: 1 })
      await start()
      const interval = setInterval(() => {
        clock.fire(1)
      }, 1)
      try {
        await eventually(() => (countOf(construct('play').hub) as number) >= 5)
        const changed = structuredClone(model)
        changed.definitions
          .find((definition) => definition.id === COUNTER_TYPE)
          ?.fields.push({
            id: STEP_FIELD,
            label: 'step',
            type: 'number',
          })
        changed.entities[0].components.push({
          id: SECOND_COLOR,
          type: COLOR_TYPE,
          enabled: true,
          fields: { [COLOR_FIELD]: '#b91c1c' },
        })
        const reached = countOf(construct('play').hub) as number
        await tester.submit(replaceModel(changed))
        await eventually(() => componentIds().includes(SECOND_COLOR))
        const count = countOf(construct('play').hub) as number
        expect(count).toBeGreaterThanOrEqual(reached)
        expect(count).not.toBe(0)
        expect(storeInputsOf('store/replace-definitions')).toHaveLength(1)
        expect(storeInputsOf('store/add-component')).toHaveLength(1)
        expectKept()
      } finally {
        clearInterval(interval)
      }
    })

    it('keeps a count that ticks raised while an undo of a new component goes through', async () => {
      setup({ stepMs: 1 })
      await start()
      const interval = setInterval(() => {
        clock.fire(1)
      }, 1)
      try {
        await eventually(() => (countOf(construct('play').hub) as number) >= 5)
        const before = hub.seq
        await tester.submit(secondColor())
        await eventually(() => componentIds().includes(SECOND_COLOR))
        const reached = countOf(construct('play').hub) as number
        await tester.submit(hubInputs.rewind(before))
        await eventually(() => !componentIds().includes(SECOND_COLOR))
        const count = countOf(construct('play').hub) as number
        expect(count).toBeGreaterThanOrEqual(reached)
        expect(count).not.toBe(0)
        expect(storeInputsOf('store/remove-component')).toHaveLength(1)
        expectKept()
      } finally {
        clearInterval(interval)
      }
    })
  })

  it('reports the message of a refused change and sends the next change', async () => {
    setup()
    await start()
    await send({ type: 'store/remove-entity', payload: { entity: SAMPLE_ENTITY } })
    await tester.submit(setColor('#b91c1c'))
    await eventually(() => entry('play')?.message !== undefined)
    const refusal = `No component has the ID "${COLOR_COMPONENT}"`
    expect(entry('play')?.message).toBe(refusal)
    expect(lines).toContain(`wishem: construct play: the change of the product was refused: ${refusal}`)
    await send({ type: 'store/replace-model', payload: { model } })
    await tester.submit(setColor('#15803d'))
    await eventually(() => colorOf(construct('play').hub) === '#15803d')
  })

  it('runs the scripts: the count of a construct grows with the ticks', async () => {
    setup()
    await start()
    for (let i = 0; i < 3; i++) {
      clock.fire(50)
    }
    expect(countOf(construct('play').hub)).toBe(3)
  })

  it('keeps the count of the model with no scripts, and the part time advances', async () => {
    setup({ scripts: [] })
    await start()
    clock.fire(50)
    clock.fire(50)
    expect(countOf(construct('play').hub)).toBe(0)
    expect(timeOf(construct('play').hub).ticks).toBe(2)
  })

  it('runs a script of the test in the construct', async () => {
    const counter: LoadedScript = {
      name: 'Counter',
      code: '',
      componentType: COUNTER_TYPE,
      props: { count: COUNT_FIELD },
      handlers: { 'time/advance': ({ count }) => ({ count: Number(count) + 7 }) },
    }
    setup({ scripts: [counter] })
    await start()
    clock.fire(50)
    clock.fire(50)
    expect(countOf(construct('play').hub)).toBe(14)
  })

  it('logs one line for a fault of a script, after the text of the construct', async () => {
    const broken: LoadedScript = {
      name: 'Counter',
      code: '',
      componentType: COUNTER_TYPE,
      props: { count: COUNT_FIELD },
      handlers: {
        'time/advance': () => {
          throw new Error('it broke')
        },
      },
    }
    setup({ scripts: [broken] })
    await start()
    const result = await send({ type: 'time/advance', payload: { ms: 50 } })
    expect(entry('play')?.lastSend?.result).toMatchObject({ ok: true })
    expect(result).toBeGreaterThan(0)
    await eventually(() => !timeOf(construct('play').hub).running)
    expect(lines.filter((line) => line.includes('failed at the event'))).toEqual([
      'wishem: construct play: the script Counter failed at the event time/advance: it broke',
    ])
  })

  it('passes a pause, and reports the time state and the result under the sequence number', async () => {
    setup()
    await start()
    const seq = await send({ type: 'time/set-running', payload: { running: false } })
    expect(timeOf(construct('play').hub).running).toBe(false)
    expect(entry('play')).toMatchObject({ time: 'paused', lastSend: { seq, result: { ok: true } } })
    clock.fire(500)
    expect(timeOf(construct('play').hub).ticks).toBe(0)
  })

  it('reports the problem of a refused change that names the component', async () => {
    setup()
    await start()
    await send({ type: 'store/replace-model', payload: { model: { definitions: [], entities: [] } } })
    await tester.submit(setColor('#b91c1c'))
    await eventually(() => entry('play')?.message !== undefined)
    expect(entry('play')?.message).toBe(`No component has the ID "${COLOR_COMPONENT}"`)
  })

  it('joins the problems of a refused change with "; "', async () => {
    setup()
    await start()
    await send({ type: 'store/replace-model', payload: { model: { definitions: [], entities: [] } } })
    const two: Entity = {
      id: SECOND,
      enabled: true,
      components: [
        { id: 'c_00000000-0000-4000-8000-0000000000b1', type: COUNTER_TYPE, enabled: true, fields: {} },
        { id: 'c_00000000-0000-4000-8000-0000000000b2', type: COLOR_TYPE, enabled: true, fields: {} },
      ],
    }
    await tester.submit(addEntity(two))
    await eventually(() => entry('play')?.message !== undefined)
    const message = entry('play')?.message ?? ''
    expect(message.split('; ')).toHaveLength(2)
    expect(message).toContain(COUNTER_TYPE)
    expect(message).toContain(COLOR_TYPE)
  })

  it('reports the reason of a refused change that has no problem', async () => {
    setup()
    await start()
    construct('play').hub.stop()
    await tester.submit(setColor('#b91c1c'))
    await eventually(() => entry('play')?.message !== undefined)
    expect(entry('play')?.message).toBe('not-running')
  })

  it('reports the error of a pass that throws', async () => {
    setup({ scripts: [...sampleScripts, exploding] })
    await start()
    fault.armed = true
    await send({ type: 'time/advance', payload: { ms: 50 } })
    fault.armed = false
    expect(entry('play')?.lastSend?.result).toEqual({ ok: false, reason: 'error', message: 'boom' })
  })

  it('gives the step of the clock to each construct', async () => {
    setup({ stepMs: 25 })
    await start()
    expect(clock.intervals).toEqual([25])
  })

  it('logs an error of the product construct', async () => {
    setup()
    await start()
    construct('play')
      .hub.attach({ id: 'probe', kind: 'output' })
      .subscribe(() => {
        throw new Error('listener failed')
      })
    clock.fire(50)
    expect(lines).toContain('wishem: construct play: listener failed')
  })

  it('passes a step to a paused construct', async () => {
    setup()
    await start('play', false)
    await send({ type: 'time/advance', payload: { ms: 50 } })
    expect(countOf(construct('play').hub)).toBe(1)
  })

  it('passes a rewind to a product construct and changes no file', async () => {
    setup()
    await start()
    for (let i = 0; i < 4; i++) {
      clock.fire(50)
    }
    await send({ type: 'hub/rewind', payload: { seq: 2 } })
    expect(timeOf(construct('play').hub).ticks).toBe(1)
    expect(countOf(construct('play').hub)).toBe(1)
  })

  it('reports an unknown type', async () => {
    setup()
    await start()
    await send({ type: 'sound/play', payload: {} })
    expect(entry('play')?.lastSend?.result).toMatchObject({ ok: false, reason: 'unknown-type' })
  })

  it('reports the time state when running changes in the product construct, and nothing for a tick', async () => {
    setup()
    await start()
    const before = reports().length
    for (let i = 0; i < 5; i++) {
      clock.fire(50)
    }
    await settle()
    expect(reports()).toHaveLength(before)
    const client = await openInput(entry('play')?.link ?? '')
    await client.submit({ type: 'time/set-running', payload: { running: false } })
    await eventually(() => entry('play')?.time === 'paused')
    expect(reports()).toHaveLength(before + 1)
  })

  const openInput = async (link: string) => {
    const socket = new WebSocket(link)
    sockets.push(socket)
    const remote = await openLink(await webSocketChannel(socket), [{ id: 'client', kind: 'input' }])
    links.push(remote)
    return remote.ports.client
  }

  it('passes nothing again after a rewind of the workbench past a send', async () => {
    setup()
    await start()
    const before = hub.seq
    await send({ type: 'time/set-running', payload: { running: false } })
    const length = construct('play').hub.record().length
    await tester.submit(hubInputs.rewind(before))
    await eventually(() => entry('play')?.time === 'paused' && hub.seq > before)
    await settle()
    expect(construct('play').hub.record()).toHaveLength(length)
  })

  describe('a component field of the product model', () => {
    const LINK_TYPE = 'ct_eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
    const TARGET_FIELD = 'fld_eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
    const LINK_COMPONENT = 'c_eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
    const LINK_ENTITY = 'e_eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'

    /**
     * The sample model with an entity that has a component of the type Link, and no value.
     */
    const linkedModel = (target?: string): Model => ({
      ...structuredClone(model),
      definitions: [
        ...structuredClone(model.definitions),
        { id: LINK_TYPE, label: 'Link', fields: [{ id: TARGET_FIELD, label: 'target', type: 'component' }] },
      ],
      entities: [
        ...structuredClone(model.entities),
        {
          id: LINK_ENTITY,
          enabled: true,
          components: [
            {
              id: LINK_COMPONENT,
              type: LINK_TYPE,
              enabled: true,
              fields: target === undefined ? {} : { [TARGET_FIELD]: target },
            },
          ],
        },
      ],
    })

    it('sends one set-field and no replace-model for a value of a component field', async () => {
      setup({}, linkedModel())
      await start('play', false)
      await tester.submit({
        type: 'product/set-field',
        payload: { component: LINK_COMPONENT, field: TARGET_FIELD, value: COLOR_COMPONENT },
      })
      await eventually(() =>
        construct('play')
          .hub.record()
          .some((input) => input.type === 'store/set-field' && input.source === CONSTRUCT_MANAGER_ID),
      )
      const record = construct('play').hub.record()
      const sets = record.filter((input) => input.type === 'store/set-field' && input.source === CONSTRUCT_MANAGER_ID)
      expect(sets).toHaveLength(1)
      expect(sets[0]?.payload).toEqual({ component: LINK_COMPONENT, field: TARGET_FIELD, value: COLOR_COMPONENT })
      expect(record.some((input) => input.type === 'store/replace-model')).toBe(false)
    })

    it('sends one add-entity with the value and no set-field for an added entity', async () => {
      setup({}, linkedModel())
      await start('play', false)
      const added = structuredClone(linkedModel(COLOR_COMPONENT).entities.at(-1) as Entity)
      added.id = 'e_ffffffff-ffff-4fff-8fff-ffffffffffff'
      added.components[0].id = 'c_ffffffff-ffff-4fff-8fff-ffffffffffff'
      await tester.submit(addEntity(added))
      await eventually(() =>
        construct('play')
          .hub.record()
          .some((input) => input.type === 'store/add-entity' && input.source === CONSTRUCT_MANAGER_ID),
      )
      await settle()
      const record = construct('play').hub.record()
      const fromManager = record.filter((input) => input.source === CONSTRUCT_MANAGER_ID).map((input) => input.type)
      expect(fromManager).toEqual(['store/add-entity'])
      const addInput = record.find(
        (input) => input.type === 'store/add-entity' && input.source === CONSTRUCT_MANAGER_ID,
      )
      expect(JSON.stringify(addInput?.payload)).toContain(`"${TARGET_FIELD}":"${COLOR_COMPONENT}"`)
      expect(record.some((input) => input.type === 'store/replace-model')).toBe(false)
    })
  })

  describe('a step back', () => {
    const tickSeqs = () =>
      construct('play')
        .hub.record()
        .filter((recorded) => recorded.type === 'time/advance')
        .map((recorded) => recorded.seq)

    /**
     * Fires `count` ticks, then pauses through `constructs/send`.
     */
    const runPaused = async (count: number) => {
      await start()
      for (let i = 0; i < count; i++) {
        clock.fire(50)
      }
      await send({ type: 'time/set-running', payload: { running: false } })
    }

    /**
     * Sends `constructs/rewind` and waits for its result in the list.
     */
    const back = async (ticks: number) => {
      const result = await tester.submit(constructInputs.rewind({ construct: 'play', ticks }))
      expect(result.ok).toBe(true)
      const seq = result.ok ? result.seq : -1
      await eventually(() => entry('play')?.lastSend?.seq === seq)
      return seq
    }

    it('steps back one tick and reports ok under the sequence number of the input', async () => {
      setup()
      await runPaused(12)
      expect(timeOf(construct('play').hub).ticks).toBe(12)
      const seq = await back(1)
      expect(timeOf(construct('play').hub).ticks).toBe(11)
      expect(countOf(construct('play').hub)).toBe(11)
      expect(entry('play')?.lastSend).toMatchObject({ seq, result: { ok: true } })
    })

    it('steps back to tick 0 when the count is larger than the history', async () => {
      setup()
      await runPaused(3)
      await back(10)
      expect(timeOf(construct('play').hub).ticks).toBe(0)
      expect(countOf(construct('play').hub)).toBe(0)
    })

    it('steps back two times', async () => {
      setup()
      await runPaused(12)
      await back(1)
      await back(1)
      expect(timeOf(construct('play').hub).ticks).toBe(10)
    })

    it('steps back after a step', async () => {
      setup()
      await runPaused(12)
      await send({ type: 'time/advance', payload: { ms: 50 } })
      expect(timeOf(construct('play').hub).ticks).toBe(13)
      await back(1)
      expect(timeOf(construct('play').hub).ticks).toBe(12)
    })

    it('reports invalid and changes nothing when the construct has no tick', async () => {
      setup()
      await start('play', false)
      const length = construct('play').hub.record().length
      await back(1)
      expect(entry('play')?.lastSend?.result).toMatchObject({
        ok: false,
        reason: 'invalid',
        problems: [{ message: 'The construct has no tick to step back.', path: ['payload', 'ticks'] }],
      })
      expect(construct('play').hub.record()).toHaveLength(length)
    })

    it('keeps the pause: no tick comes after the step back', async () => {
      setup()
      await runPaused(5)
      await back(1)
      expect(timeOf(construct('play').hub).running).toBe(false)
      for (let i = 0; i < 20; i++) {
        clock.fire(50)
      }
      await settle()
      expect(timeOf(construct('play').hub).ticks).toBe(4)
    })

    it('keeps a change of the product and the count before the last tick', async () => {
      setup()
      await runPaused(12)
      await tester.submit(setColor('#b91c1c'))
      await eventually(() => colorOf(construct('play').hub) === '#b91c1c')
      await back(1)
      expect(colorOf(construct('play').hub)).toBe('#b91c1c')
      expect(countOf(construct('play').hub)).toBe(11)
      expect(timeOf(construct('play').hub).ticks).toBe(11)
    })

    /**
     * A launcher that holds the events of the reader until the next submit of the manager, as a link can.
     */
    const holdingLauncher = (gate: { holding: boolean }): ProductConstructLauncher => {
      return async (start, hooks) => {
        const launched = await inProcessLauncher({ scripts: sampleScripts, timer: clock.timer, now: clock.now })(
          start,
          hooks,
        )
        const held: (() => void)[] = []
        const release = () => {
          gate.holding = false
          held.splice(0).forEach((deliver) => {
            deliver()
          })
        }
        return {
          ...launched,
          reader: {
            ...launched.reader,
            read: () => launched.reader.read(),
            subscribe: (listener) =>
              launched.reader.subscribe((event) => {
                if (gate.holding) {
                  held.push(() => {
                    listener(event)
                  })
                } else {
                  listener(event)
                }
              }),
          },
          input: {
            ...launched.input,
            submit: (input) => {
              release()
              return launched.input.submit(input)
            },
          },
        }
      }
    }

    it('restores a change of the product that the construct manager sent after a tick that it applied before', async () => {
      const gate = { holding: false }
      setup({ launch: holdingLauncher(gate) })
      await start()
      for (let i = 0; i < 3; i++) {
        clock.fire(50)
      }
      await eventually(() => timeOf(construct('play').hub).ticks === 3)
      const original = colorOf(construct('play').hub)
      gate.holding = true
      clock.fire(50)
      expect(timeOf(construct('play').hub).ticks).toBe(4)
      await tester.submit(setColor('#b91c1c'))
      await eventually(() => colorOf(construct('play').hub) === '#b91c1c')
      await send({ type: 'time/set-running', payload: { running: false } })
      await back(1)
      expect(timeOf(construct('play').hub).ticks).toBe(3)
      expect(original).not.toBe('#b91c1c')
      expect(colorOf(construct('play').hub)).toBe('#b91c1c')
    })

    it(
      'changes nothing and sends no change when the target is before the record of the construct',
      { timeout: 180000 },
      async () => {
        setup()
        await start()
        for (let i = 0; i < 100300; i++) {
          clock.fire(50)
        }
        await send({ type: 'time/set-running', payload: { running: false } })
        await tester.submit(setColor('#b91c1c'))
        await eventually(() => colorOf(construct('play').hub) === '#b91c1c')
        const ticks = timeOf(construct('play').hub).ticks
        const from = construct('play').hub.record().length
        await back(200000)
        expect(entry('play')?.lastSend?.result).toMatchObject({ ok: false, reason: 'invalid' })
        const types = construct('play')
          .hub.record()
          .slice(from)
          .map((recorded) => recorded.type)
        expect(types).not.toContain('store/set-field')
        expect(timeOf(construct('play').hub).ticks).toBe(ticks)
        expect(timeOf(construct('play').hub).running).toBe(false)
        expect(colorOf(construct('play').hub)).toBe('#b91c1c')
      },
    )

    it('uses the model of the target for the next change after a passed hub/rewind', async () => {
      setup()
      await start()
      for (let i = 0; i < 2; i++) {
        clock.fire(50)
      }
      await tester.submit(setColor('#b91c1c'))
      await eventually(() => colorOf(construct('play').hub) === '#b91c1c')
      clock.fire(50)
      await tester.submit(addEntity(counter(SECOND, 1000)))
      await eventually(() => idsOf(construct('play').hub).length === 2)
      clock.fire(50)
      const third = tickSeqs()[2]
      await send({ type: 'hub/rewind', payload: { seq: third } })
      expect(idsOf(construct('play').hub)).toEqual([SAMPLE_ENTITY])
      await tester.submit({ ...setCountOf(SECOND, 7), type: 'product/set-field' })
      await eventually(() => idsOf(construct('play').hub).length === 2)
      expect(countOfEntity(construct('play').hub, SECOND)).toBe(7)
      expect(entry('play')?.message).toBeUndefined()
    })

    /**
     * The types that the construct recorded after the record length `from`.
     */
    const typesFrom = (from: number) =>
      construct('play')
        .hub.record()
        .slice(from)
        .map((recorded) => recorded.type)

    /**
     * A launcher whose construct refuses each input for which `refuses` gives true.
     */
    const refusing =
      (refuses: (input: Input) => boolean): ProductConstructLauncher =>
      async (request, hooks) => {
        const launched = await inProcessLauncher({ scripts: sampleScripts, timer: clock.timer, now: clock.now })(
          request,
          hooks,
        )
        const refusal: SubmitResult = {
          ok: false,
          reason: 'invalid',
          problems: [{ message: 'Refused by the test.', path: [] }],
        }
        const submit = (input: Input) => (refuses(input) ? Promise.resolve(refusal) : launched.input.submit(input))
        return { ...launched, input: { ...launched.input, submit } }
      }

    const refusalLines = () => lines.filter((line) => line.includes('the change of the product was refused'))

    /**
     * The construct loses the sample entity, so it refuses the change of the color.
     */
    const refuseColor = async () => {
      await send({ type: 'store/remove-entity', payload: { entity: SAMPLE_ENTITY } })
      await tester.submit(setColor('#b91c1c'))
      await eventually(() => entry('play')?.message !== undefined)
    }

    it('uses the model at the start for the next change after a hub/rewind to before the first change', async () => {
      setup()
      await start()
      const original = colorOf(construct('play').hub) as string
      const target = construct('play').hub.seq
      await tester.submit(setColor('#b91c1c'))
      await eventually(() => colorOf(construct('play').hub) === '#b91c1c')
      await send({ type: 'hub/rewind', payload: { seq: target } })
      expect(colorOf(construct('play').hub)).toBe(original)
      const from = construct('play').hub.record().length
      await tester.submit(setColor(original))
      await settle()
      expect(typesFrom(from)).not.toContain('store/set-field')
    })

    it('uses the model at the start for the next tick after a hub/rewind to before the first change', async () => {
      setup()
      await start()
      const target = construct('play').hub.seq
      await tester.submit(setColor('#b91c1c'))
      await eventually(() => colorOf(construct('play').hub) === '#b91c1c')
      await send({ type: 'hub/rewind', payload: { seq: target } })
      clock.fire(50)
      await eventually(() => timeOf(construct('play').hub).ticks === 1)
      const from = construct('play').hub.record().length
      await back(1)
      expect(typesFrom(from)).not.toContain('store/set-field')
    })

    it('keeps the model that the construct manager gave after a send that the construct accepts', async () => {
      setup()
      await start()
      await refuseColor()
      await send({ type: 'store/replace-model', payload: { model } })
      const from = construct('play').hub.record().length
      await tester.submit(addEntity(counter(SECOND, 1000)))
      await eventually(() => idsOf(construct('play').hub).length === 2)
      expect(typesFrom(from)).not.toContain('store/set-field')
    })

    it('keeps the model that the construct manager gave after a hub/rewind that the construct refuses', async () => {
      const gate = { refuse: false }
      setup({ launch: refusing((input) => gate.refuse && input.type === 'hub/rewind') })
      await start()
      await refuseColor()
      await send({ type: 'store/replace-model', payload: { model } })
      gate.refuse = true
      await send({ type: 'hub/rewind', payload: { seq: construct('play').hub.seq } })
      expect(entry('play')?.lastSend?.result).toMatchObject({ ok: false })
      const from = construct('play').hub.record().length
      await tester.submit(addEntity(counter(SECOND, 1000)))
      await eventually(() => idsOf(construct('play').hub).length === 2)
      expect(typesFrom(from)).not.toContain('store/set-field')
    })

    it('records the last accepted input of a change that has a later refused input', async () => {
      setup()
      await start()
      await send({ type: 'store/remove-entity', payload: { entity: SAMPLE_ENTITY } })
      const next = structuredClone(model)
      componentOfType(next.entities.find((e) => e.id === SAMPLE_ENTITY) as Entity, COLOR_TYPE).fields[COLOR_FIELD] =
        '#b91c1c'
      next.entities.push(counter(SECOND, 1000))
      await tester.submit(replaceModel(next))
      await eventually(() => idsOf(construct('play').hub).length === 1)
      await eventually(() => refusalLines().length === 1)
      await send({ type: 'hub/rewind', payload: { seq: construct('play').hub.seq } })
      const later = structuredClone(next)
      later.entities.push(counter(THIRD, 5))
      await tester.submit(replaceModel(later))
      await eventually(() => idsOf(construct('play').hub).length === 2)
      expect(refusalLines()).toHaveLength(1)
    })

    it('keeps a change that the construct holds when a hub/rewind targets a seq between a tick and a later tick', async () => {
      setup()
      await runPaused(3)
      await tester.submit(addEntity(counter(SECOND, 1000)))
      await eventually(() => idsOf(construct('play').hub).length === 2)
      const target = construct('play').hub.seq
      await send({ type: 'time/advance', payload: { ms: 50 } })
      await send({ type: 'hub/rewind', payload: { seq: target } })
      expect(idsOf(construct('play').hub)).toEqual([SAMPLE_ENTITY, SECOND])
      await tester.submit({ ...setCountOf(SECOND, 7), type: 'product/set-field' })
      await eventually(() => countOfEntity(construct('play').hub, SECOND) === 7)
      expect(entry('play')?.message).toBeUndefined()
    })

    it('keeps a change that the construct holds when a hub/rewind targets the last seq', async () => {
      setup()
      await runPaused(3)
      await tester.submit(addEntity(counter(SECOND, 1000)))
      await eventually(() => idsOf(construct('play').hub).length === 2)
      await send({ type: 'hub/rewind', payload: { seq: construct('play').hub.seq } })
      await tester.submit({ ...setCountOf(SECOND, 7), type: 'product/set-field' })
      await eventually(() => countOfEntity(construct('play').hub, SECOND) === 7)
      expect(entry('play')?.message).toBeUndefined()
    })

    it(
      'keeps the construct running and reports invalid for a refused step back of a running construct',
      { timeout: 180000 },
      async () => {
        setup()
        await start()
        for (let i = 0; i < 100300; i++) {
          clock.fire(50)
        }
        await eventually(() => timeOf(construct('play').hub).ticks === 100300)
        for (let i = 0; i < 4; i++) {
          await tester.submit(setColor(`#b91c1${i}`))
        }
        await eventually(() => colorOf(construct('play').hub) === '#b91c13')
        const ticks = timeOf(construct('play').hub).ticks
        await back(200000)
        expect(entry('play')?.lastSend?.result).toMatchObject({ ok: false, reason: 'invalid' })
        expect(entry('play')?.status).toBe('running')
        expect(timeOf(construct('play').hub).running).toBe(true)
        expect(timeOf(construct('play').hub).ticks).toBe(ticks)
        clock.fire(50)
        await eventually(() => timeOf(construct('play').hub).ticks === ticks + 1)
      },
    )

    it('keeps running when the construct runs', async () => {
      setup()
      await start()
      for (let i = 0; i < 5; i++) {
        clock.fire(50)
      }
      await back(1)
      expect(timeOf(construct('play').hub).running).toBe(true)
      expect(timeOf(construct('play').hub).ticks).toBe(4)
      clock.fire(50)
      await eventually(() => timeOf(construct('play').hub).ticks === 5)
    })

    it('keeps running after a step back across a paused stretch', async () => {
      setup()
      await start()
      clock.fire(50)
      await send({ type: 'time/set-running', payload: { running: false } })
      await send({ type: 'time/advance', payload: { ms: 50 } })
      await send({ type: 'time/advance', payload: { ms: 50 } })
      await send({ type: 'time/set-running', payload: { running: true } })
      for (let i = 0; i < 3; i++) {
        clock.fire(50)
      }
      await eventually(() => timeOf(construct('play').hub).ticks === 6)
      await back(4)
      expect(timeOf(construct('play').hub).running).toBe(true)
      expect(entry('play')?.time).toBe('running')
      clock.fire(50)
      await eventually(() => timeOf(construct('play').hub).ticks === 3)
    })

    it('sends only the difference of the product after a rewind of the workbench past a step back', async () => {
      setup()
      await runPaused(4)
      const original = colorOf(construct('play').hub)
      const before = hub.seq
      await tester.submit(setColor('#b91c1c'))
      await eventually(() => colorOf(construct('play').hub) === '#b91c1c')
      await back(1)
      const length = construct('play').hub.record().length
      await tester.submit(hubInputs.rewind(before))
      await eventually(() => construct('play').hub.record().length > length)
      await settle()
      const types = construct('play')
        .hub.record()
        .slice(length)
        .map((recorded) => recorded.type)
      expect(types).toEqual(['store/set-field'])
      expect(colorOf(construct('play').hub)).toBe(original)
    })

    it('removes the ticks after the target of a hub/rewind that constructs/send passes', async () => {
      setup()
      await runPaused(6)
      const third = tickSeqs()[2]
      await send({ type: 'hub/rewind', payload: { seq: third } })
      expect(timeOf(construct('play').hub).ticks).toBe(3)
      await back(1)
      expect(timeOf(construct('play').hub).ticks).toBe(2)
    })

    it('logs no error of the construct manager when the construct has no tick', async () => {
      setup()
      await start('play', false)
      await back(1)
      await settle()
      expect(lines.filter((line) => line.includes('construct manager:'))).toEqual([])
    })

    it('sends no change when the product did not change after the last tick', async () => {
      setup()
      await start()
      await tester.submit(setColor('#b91c1c'))
      await eventually(() => colorOf(construct('play').hub) === '#b91c1c')
      await settle()
      for (let i = 0; i < 3; i++) {
        clock.fire(50)
      }
      await send({ type: 'time/set-running', payload: { running: false } })
      const from = construct('play').hub.record().length
      await back(1)
      const types = construct('play')
        .hub.record()
        .slice(from)
        .map((recorded) => recorded.type)
      expect(types).toEqual(['hub/rewind', 'time/set-running', 'time/set-running'])
    })

    it('logs a change after the step back that the construct refuses', async () => {
      setup()
      await start()
      await send({ type: 'store/remove-entity', payload: { entity: SAMPLE_ENTITY } })
      for (let i = 0; i < 3; i++) {
        clock.fire(50)
      }
      await send({ type: 'time/set-running', payload: { running: false } })
      await tester.submit(setColor('#b91c1c'))
      await eventually(() => entry('play')?.message !== undefined)
      await back(1)
      expect(lines).toContain(
        `wishem: construct play: a change after the step back was refused: No component has the ID "${COLOR_COMPONENT}"`,
      )
    })

    it('reports the error of a step back that throws', async () => {
      setup({ scripts: [...sampleScripts, exploding] })
      await runPaused(3)
      fault.armed = true
      await back(1)
      fault.armed = false
      expect(entry('play')?.lastSend?.result).toEqual({ ok: false, reason: 'error', message: 'boom' })
    })

    it('logs the refusal of the pause of a step back', async () => {
      const gate = { refuse: false }
      setup({
        launch: refusing(
          (input) =>
            gate.refuse && input.type === 'time/set-running' && !(input.payload as { running: boolean }).running,
        ),
      })
      await start()
      for (let i = 0; i < 3; i++) {
        clock.fire(50)
      }
      gate.refuse = true
      await back(1)
      expect(lines).toContain('wishem: construct play: a change after the step back was refused: Refused by the test.')
    })

    it('adds an entity after a step back, with the count before the last tick and the new entity last', async () => {
      setup()
      await runPaused(5)
      await tester.submit(addEntity(counter(SECOND, 1000)))
      await eventually(() => idsOf(construct('play').hub).length === 2)
      const from = construct('play').hub.record().length
      await back(1)
      const types = construct('play')
        .hub.record()
        .slice(from)
        .map((recorded) => recorded.type)
      expect(types.slice(0, 4)).toEqual(['hub/rewind', 'time/set-running', 'store/add-entity', 'time/set-running'])
      expect(timeOf(construct('play').hub).ticks).toBe(4)
      expect(countOf(construct('play').hub)).toBe(4)
      expect(idsOf(construct('play').hub)).toEqual([SAMPLE_ENTITY, SECOND])
    })

    it('applies the rewind, the changes, and the pause with no tick between them', async () => {
      setup()
      await runPaused(5)
      await tester.submit(setColor('#b91c1c'))
      await eventually(() => colorOf(construct('play').hub) === '#b91c1c')
      const spy = construct('play').hub.attach({ id: 'spy', kind: 'output' })
      let fired = 0
      spy.subscribe((event) => {
        if (event.type === 'applied' && fired++ < 5) {
          queueMicrotask(() => {
            clock.fire(50)
          })
        }
      })
      const from = construct('play').hub.record().length
      await back(1)
      await eventually(() => construct('play').hub.record().length - from >= 4)
      await settle()
      const types = construct('play')
        .hub.record()
        .slice(from)
        .map((recorded) => recorded.type)
      expect(types.slice(0, 4)).toEqual(['hub/rewind', 'time/set-running', 'store/set-field', 'time/set-running'])
      expect(timeOf(construct('play').hub).ticks).toBe(4)
    })
  })

  it('stops a construct: stopping to the links, a free port, the status stopped', async () => {
    setup()
    await start()
    const link = entry('play')?.link ?? ''
    const viewer = await open(link)
    const events: HubEvent['type'][] = []
    viewer.subscribe((event) => events.push(event.type))
    await tester.submit(constructInputs.stop('play'))
    await eventually(() => entry('play')?.status === 'stopped')
    expect(events).toContain('stopping')
    expect(await canListen(portOf(link))).toBe(true)
    expect(entry('play')?.link).toBeUndefined()
    expect(manager.running.size).toBe(0)
  })

  it('starts a new construct from the product model after a stop and a start', async () => {
    setup()
    await start()
    for (let i = 0; i < 3; i++) {
      clock.fire(50)
    }
    expect(countOf(construct('play').hub)).toBe(3)
    await tester.submit(constructInputs.stop('play'))
    await eventually(() => entry('play')?.status === 'stopped')
    await start()
    expect(countOf(construct('play').hub)).toBe(0)
    expect(construct('play').hub.seq).toBe(1)
  })

  it('logs the error of a close and goes on with the stop', async () => {
    setup()
    await start()
    const play = construct('play')
    const close = play.close.bind(play)
    play.close = async () => {
      await close()
      throw new Error('close failed')
    }
    await tester.submit(constructInputs.stop('play'))
    await eventually(() => entry('play')?.status === 'stopped')
    expect(lines).toContain('wishem: construct play: close failed')
    expect(lines).toContain('wishem: construct play stopped')
  })

  it('reports the link of the live construct after a rewind to a report with an old link', async () => {
    setup()
    await start()
    const first = entry('play')?.link ?? ''
    const seq = reports().find((input) => (input.payload as { link?: string }).link === first)?.seq ?? -1
    await tester.submit(constructInputs.stop('play'))
    await eventually(() => entry('play')?.status === 'stopped')
    await start()
    const second = construct('play')
    await tester.submit(hubInputs.rewind(seq))
    await eventually(() => hub.seq > seq && manager.running.get('play') !== second)
    await eventually(
      () => entry('play')?.status === 'running' && entry('play')?.link === manager.running.get('play')?.linkUrl,
    )
    expect(entry('play')).toMatchObject({ want: 'running', status: 'running', link: construct('play').linkUrl })
    expect(entry('play')?.link).not.toBe(second.linkUrl)
  })

  const startSeqs = () =>
    hub
      .record()
      .filter((input) => input.type === 'constructs/start')
      .map((input) => input.seq)

  it('starts a new construct when a stop and a start are applied in one pass', async () => {
    setup()
    await start('play', false)
    for (let i = 0; i < 3; i++) {
      clock.fire(50)
    }
    const old = construct('play')
    const oldLink = old.linkUrl
    const viewer = await open(oldLink)
    const events: HubEvent['type'][] = []
    viewer.subscribe((event) => events.push(event.type))
    const results = await Promise.all([
      tester.submit(constructInputs.stop('play')),
      tester.submit(constructInputs.start('play', { running: false })),
    ])
    expect(results.every((result) => result.ok)).toBe(true)
    await eventually(() => manager.running.get('play') !== undefined && manager.running.get('play') !== old)
    await eventually(() => entry('play')?.status === 'running' && entry('play')?.link !== oldLink)
    const fresh = construct('play')
    expect(fresh.linkUrl).not.toBe(oldLink)
    expect(entry('play')?.link).toBe(fresh.linkUrl)
    expect(events).toContain('stopping')
    expect(await canListen(portOf(oldLink))).toBe(true)
    expect(fresh.hub.seq).toBe(1)
    expect(timeOf(fresh.hub)).toMatchObject({ ticks: 0, running: false })
    expect(countOf(fresh.hub)).toBe(0)
    const stopped = lines.indexOf('wishem: construct play stopped')
    expect(stopped).toBeGreaterThan(-1)
    expect(lines.slice(stopped + 1).some((line) => line.startsWith('wishem: construct play runs, link at '))).toBe(true)
    expect(lines.filter((line) => line.startsWith('wishem: construct play runs, '))).toHaveLength(2)
  })

  it('starts a new construct after a rewind to a different start', async () => {
    setup()
    await start()
    const [first] = startSeqs()
    const oldLink = construct('play').linkUrl
    await tester.submit(constructInputs.stop('play'))
    await eventually(() => entry('play')?.status === 'stopped')
    await start()
    const second = construct('play')
    expect(entry('play')?.startSeq).not.toBe(first)
    await tester.submit(hubInputs.rewind(first))
    await eventually(() => entry('play')?.startSeq === first && manager.running.get('play') !== second)
    await eventually(() => entry('play')?.status === 'running' && entry('play')?.link === construct('play').linkUrl)
    expect(construct('play')).not.toBe(second)
    expect(construct('play').linkUrl).not.toBe(second.linkUrl)
    expect(construct('play').linkUrl).not.toBe(oldLink)
    expect(entry('play')?.startSeq).toBe(first)
  })

  it('keeps one live construct for the last start when a stop and a start reach a running start', async () => {
    setup()
    await tester.submit(constructInputs.start('play'))
    await tester.submit(constructInputs.stop('play'))
    await tester.submit(constructInputs.start('play'))
    const last = startSeqs().at(-1)
    await eventually(
      () => entry('play')?.status === 'running' && entry('play')?.link === manager.running.get('play')?.linkUrl,
    )
    await settle()
    expect(manager.running.size).toBe(1)
    expect(entry('play')).toMatchObject({ startSeq: last, status: 'running', want: 'running' })
    expect(entry('play')?.link).toBe(construct('play').linkUrl)
  })

  it('keeps the same construct for two starts with no stop', async () => {
    const failures = { remaining: 0 }
    setup({ failures })
    await start()
    const before = construct('play')
    failures.remaining = 1
    await tester.submit(constructInputs.start('play'))
    await settle()
    // A second launch would use the failure
    expect(failures.remaining).toBe(1)
    expect(construct('play')).toBe(before)
    expect(lines.filter((line) => line.startsWith('wishem: construct play runs, '))).toHaveLength(1)
  })

  it('stops a construct after a rewind of the workbench before its start, and sends no report for it', async () => {
    setup()
    await start()
    await tester.submit(hubInputs.rewind(0))
    await eventually(() => manager.running.size === 0)
    await settle()
    expect(entry('play')).toBeUndefined()
    expect(hub.record().at(-1)?.type).toBe('hub/rewind')
  })

  it('reports the real status after a rewind to a false status', async () => {
    setup()
    await start()
    await tester.submit(constructInputs.stop('play'))
    await eventually(() => entry('play')?.status === 'stopped')
    const seq = hub.record().find((input) => input.type === 'constructs/stop')?.seq ?? -1
    await tester.submit(hubInputs.rewind(seq))
    await eventually(() => hub.seq > seq && hub.record().at(-1)?.type === 'constructs/report')
    await settle()
    expect(entry('play')).toMatchObject({ want: 'stopped', status: 'stopped' })
  })

  it('reports the time state after a hub/rewind that the input port of the construct gets', async () => {
    setup()
    await start()
    const direct = construct('play').input
    const target = construct('play').hub.seq
    expect((await direct.submit({ type: 'time/set-running', payload: { running: false } })).ok).toBe(true)
    await eventually(() => entry('play')?.time === 'paused')
    expect((await direct.submit(hubInputs.rewind(target))).ok).toBe(true)
    await eventually(() => entry('play')?.time === 'running')
  })

  it('stops a construct that a stop reaches while the start runs', async () => {
    setup()
    await tester.submit(constructInputs.start('play'))
    await tester.submit(constructInputs.stop('play'))
    await eventually(() => entry('play')?.status === 'stopped')
    const statuses = reports().map((input) => (input.payload as { status: string }).status)
    expect(statuses).toEqual(['running', 'stopped'])
    expect(manager.running.size).toBe(0)
  })

  it('stops each construct on close, frees the ports, and sends no report after it', async () => {
    setup()
    await start('play')
    await start('check')
    const ports = [entry('play')?.link ?? '', entry('check')?.link ?? ''].map(portOf)
    const length = hub.record().length
    const first = manager.close()
    expect(manager.close()).toBe(first)
    await first
    expect(manager.running.size).toBe(0)
    for (const port of ports) {
      expect(await canListen(port)).toBe(true)
    }
    const input = hub.attach({ id: CONSTRUCT_MANAGER_ID, kind: 'input' })
    const reader = hub.attach({ id: CONSTRUCT_MANAGER_READER_ID, kind: 'output' })
    input.close()
    reader.close()
    await settle()
    expect(hub.record()).toHaveLength(length)
  })

  it('closes the new construct when close runs while the start runs', async () => {
    setup()
    await tester.submit(constructInputs.start('play'))
    await manager.close()
    expect(manager.running.size).toBe(0)
    expect(reports().filter((input) => (input.payload as { status: string }).status === 'running')).toHaveLength(0)
  })

  it('prints a line for a start, a stop, a failed start, and a refused change', async () => {
    setup()
    await start()
    const link = entry('play')?.link ?? ''
    expect(lines).toContain(`wishem: construct play runs, link at ${link}`)
    await send({ type: 'store/remove-entity', payload: { entity: SAMPLE_ENTITY } })
    await tester.submit(setColor('#b91c1c'))
    await eventually(() => lines.some((line) => line.includes('the change of the product was refused')))
    await tester.submit(constructInputs.stop('play'))
    await eventually(() => entry('play')?.status === 'stopped')
    expect(lines).toContain('wishem: construct play stopped')
  })

  it('prints the line of a failed start', async () => {
    setup({ failures: { remaining: 1 } })
    await start()
    expect(lines).toContain(`wishem: construct play failed: ${START_FAILURE}`)
  })
})
