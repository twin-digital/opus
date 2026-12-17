import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inProcessLauncher } from '@thrashplay/wishem-construct-manager/node'
import type { InProcessConstruct } from '@thrashplay/wishem-construct-manager/node'
import { RUN_HELD_MESSAGE } from '@thrashplay/wishem-construct-manager'
import { createByteIndex, createModelLoad, PRODUCT_LOADER_ID } from '@thrashplay/wishem-core'
import type { Model } from '@thrashplay/wishem-core'
import type { Input, SubmitResult } from '@thrashplay/wishem-hub'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  connect,
  COUNT_FIELD,
  COUNTER_COMPONENT,
  sampleProductModel,
  startFixture,
  wishemPath,
  within,
} from '../test-support.js'
import type { Connection, Fixture } from '../test-support.js'
import type { WishSession } from '../tool-server.js'
import { newWishId } from '../wish-id.js'
import type { PlayTestLauncher, PlayTestOptions, PlayTestResult } from './types.js'

const TEST_MS = 30_000
/**
 * The limit of each wait of a test.
 */
const WAIT_MS = 5000

const COLOR_COMPONENT = 'c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94'
const COUNTER_TYPE = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
const COLOR_TYPE = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const ENTITY = 'e_99969ed3-f499-4dbb-bf6d-958db4542884'
const UNKNOWN = 'c_00000000-0000-4000-8000-000000000000'
const CANNOT = 'This workbench cannot run a play-test.'
const BUSY = 'A play-test runs. Call playTest again after it ends.'

const COUNT_ADD = `export default {
  'time/advance': ({ count }) => ({ count: Number(count) + 1 }),
  add: ({ count }) => ({ count: Number(count) + 100 }),
}
`
const COUNT_THROWS = "export default { 'time/advance': () => { throw new Error('boom') } }\n"
const COUNT_START_THROWS = "export default { start: () => { throw new Error('bad start') } }\n"
const COUNT_START_THROWS_ONCE = `let calls = 0
export default {
  start: () => {
    calls += 1
    if (calls === 1) throw new Error('first start')
  },
  'time/advance': ({ count }) => ({ count: Number(count) + 1 }),
}
`
const COUNT_MOVE = `export default {
  move: ({ count }, { event }) => {
    const { by, side, held } = event.values
    return side === 'left' && held === true ? { count: Number(count) + by } : undefined
  },
  look: (_props, { event }) => ({ count: Object.keys(event.values).length === 0 ? 7 : -1 }),
}
`
const COLOR_TASK = `const task = (handler) => Object.assign(handler, { [Symbol.for('wishem.task')]: { timeLimit: 30 } })
export default { ping: task(async () => {}) }
`

interface Launch {
  id: string
  start: Parameters<PlayTestLauncher>[0]
  construct: InProcessConstruct
  closed: boolean
}

type Submit = (input: Input, send: (input: Input) => Promise<SubmitResult>) => Promise<SubmitResult>

interface Hooks {
  /**
   * Replaces the submit of the input port of the construct.
   */
  submit?: Submit
  ended?: Promise<string>
  /**
   * The launch waits for this promise.
   */
  gate?: Promise<void>
  onLaunch?: () => void
}

let scripts: string
let launches: Launch[]
let fixture: Fixture | undefined
let connections: Connection[]
let model: Model

beforeEach(async () => {
  scripts = await mkdtemp(join(tmpdir(), 'wishem-play-test-'))
  await cp(wishemPath('sample-product/scripts'), scripts, { recursive: true })
  model = await sampleProductModel()
  launches = []
  connections = []
})

afterEach(async () => {
  vi.restoreAllMocks()
  try {
    expect(launches.filter((launch) => !launch.closed).map((launch) => launch.id)).toEqual([])
  } finally {
    for (const connection of connections) {
      await connection.close().catch(() => undefined)
    }
    await fixture?.stop()
    fixture = undefined
    await rm(scripts, { recursive: true, force: true })
  }
})

const launcher = (hooks: Hooks = {}): PlayTestLauncher => {
  const inner = inProcessLauncher({ productScripts: scripts })
  return async (start, launchHooks) => {
    hooks.onLaunch?.()
    await hooks.gate
    const construct = (await inner(start, launchHooks)) as InProcessConstruct
    const launch: Launch = { id: start.id, start, construct, closed: false }
    launches.push(launch)
    const { input } = construct
    const { submit } = hooks
    return {
      input:
        submit === undefined ? input : { ...input, submit: (item) => submit(item, (value) => input.submit(value)) },
      ended: hooks.ended ?? construct.ended,
      close: async () => {
        await construct.close()
        launch.closed = true
      },
    }
  }
}

const open = async (options: Partial<PlayTestOptions> = {}, extra: Parameters<typeof startFixture>[0] = {}) => {
  fixture = await startFixture({
    product: model,
    playTest: { launch: launcher(), ...options },
    ...extra,
  })
  const session = fixture.server.openSession(newWishId())
  const connection = await connect(session)
  connections.push(connection)
  return { session, connection }
}

const call = async (connection: Connection, args: Record<string, unknown>) => {
  const result = await within(connection.client.callTool({ name: 'playTest', arguments: args }), WAIT_MS)
  const text = (result.content as { text: string }[])[0]?.text ?? ''
  return { isError: result.isError === true, text }
}

const run = async (connection: Connection, steps: unknown[], read: string[] = [COUNTER_COMPONENT]) => {
  const { isError, text } = await call(connection, { steps, read })
  if (isError) {
    throw new Error(text)
  }
  return JSON.parse(text) as PlayTestResult
}

const advance = (ticks: number) => ({ advance: { ticks } })
const send = (name: string, component = COUNTER_COMPONENT) => ({ send: { component, name } })
const set = (value: number) => ({ set: { component: COUNTER_COMPONENT, field: COUNT_FIELD, value } })

const valuesOf = (result: PlayTestResult, index: number) => {
  const step = result.steps.at(index)
  if (step?.kind !== 'advance') {
    throw new Error(`The step ${index} is not an advance.`)
  }
  return step.values
}

const countValue = (values: PlayTestResult['start']) =>
  values.find((item) => item.id === COUNTER_COMPONENT)?.fields[0]?.value

const writeScript = (name: string, code: string) => writeFile(join(scripts, `${name}.ts`), code)

/**
 * A promise with its resolve function.
 */
const deferred = <T = void>() => {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

const never = new Promise<SubmitResult>(() => undefined)

describe('playTest', { timeout: TEST_MS }, () => {
  it('gives the held message and launches no construct while the product model is not loaded', async () => {
    const { connection } = await open(
      {},
      { subsystems: [createModelLoad({ store: 'product', loader: PRODUCT_LOADER_ID, loaded: false })] },
    )

    expect(await call(connection, { steps: [advance(1)], read: [COUNTER_COMPONENT] })).toEqual({
      isError: true,
      text: RUN_HELD_MESSAGE,
    })
    expect(launches).toEqual([])
  })

  it('runs an advance of 3 ticks and gives the values in the order of read', async () => {
    const { connection } = await open()
    const result = await run(connection, [advance(3)], [COLOR_COMPONENT, COUNTER_COMPONENT])

    const item = (id: string, type: string, typeLabel: string, field: string, label: string, value: unknown) => ({
      id,
      entity: ENTITY,
      type,
      typeLabel,
      enabled: true,
      fields: [{ id: field, label, value }],
    })
    const color = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'
    expect(result).toEqual({
      construct: 'play-test-1',
      start: [
        item(COLOR_COMPONENT, COLOR_TYPE, 'Color', color, 'color', '#1d4ed8'),
        item(COUNTER_COMPONENT, COUNTER_TYPE, 'Counter', COUNT_FIELD, 'count', 0),
      ],
      steps: [
        {
          step: 1,
          kind: 'advance',
          ok: true,
          time: { ticks: 3, now: 150 },
          values: [
            item(COLOR_COMPONENT, COLOR_TYPE, 'Color', color, 'color', '#a16207'),
            item(COUNTER_COMPONENT, COUNTER_TYPE, 'Counter', COUNT_FIELD, 'count', 3),
          ],
        },
      ],
      faults: [],
      tasks: [],
    })
    expect((await run(connection, [])).construct).toBe('play-test-2')
  })

  it('starts the construct from the model and the byte index of the product, for the wish ID', async () => {
    const entries = { [`sha256-${'1'.repeat(64)}`]: { mediaType: 'image/png', size: 7 } }
    const { session, connection } = await open({}, { subsystems: [createByteIndex({ id: 'product-bytes', entries })] })
    await run(connection, [])

    expect(launches[0]?.start).toEqual({
      id: 'play-test-1',
      model,
      bytes: entries,
      running: false,
      playTest: { input: session.wish },
    })
  })

  it('records update/start and then one input of the wish for each set, send, and tick', async () => {
    await writeScript('Count', COUNT_ADD)
    const { session, connection } = await open()
    const result = await run(connection, [set(10), send('add'), advance(2)])

    const record = launches[0]?.construct.hub.record() ?? []
    expect(record.map((input) => input.type)).toEqual([
      'update/start',
      'store/set-field',
      'update/send',
      'time/advance',
      'time/advance',
    ])
    expect(record.slice(1).map((input) => input.source)).toEqual(Array(4).fill(session.wish))
    expect(result.steps.slice(0, 2)).toEqual([
      { step: 1, kind: 'set', ok: true },
      { step: 2, kind: 'send', ok: true },
    ])
    expect(countValue(valuesOf(result, 2))).toBe(112)
  })

  it('starts from the authored count', async () => {
    const [entity] = model.entities
    const [counter, color] = entity.components
    model = { ...model, entities: [{ ...entity, components: [{ ...counter, fields: { [COUNT_FIELD]: 5 } }, color] }] }
    const { connection } = await open()
    const result = await run(connection, [advance(1)])

    expect(countValue(result.start)).toBe(5)
    expect(countValue(valuesOf(result, 0))).toBe(6)
  })

  it('leaves out each field that has no value', async () => {
    const note = { id: 'fld_00000000-0000-4000-8000-000000000001', label: 'note', type: 'string' as const }
    model = {
      ...model,
      definitions: model.definitions.map((definition) =>
        definition.id === COUNTER_TYPE ? { ...definition, fields: [...definition.fields, note] } : definition,
      ),
    }
    const { connection } = await open()
    const result = await run(connection, [])

    expect(result.start[0]?.fields).toEqual([{ id: COUNT_FIELD, label: 'count', value: 0 }])
  })

  it('sets a value and then advances', async () => {
    const { connection } = await open()
    const result = await run(connection, [set(5), advance(1)])

    expect(result.steps[0]).toEqual({ step: 1, kind: 'set', ok: true })
    expect(countValue(valuesOf(result, 1))).toBe(6)
  })

  it('gives each fault, resumes, and continues', async () => {
    await writeScript('Count', COUNT_THROWS)
    const lines: [string, string][] = []
    const { connection } = await open({
      onLine: (construct, line) => {
        lines.push([construct, line])
      },
    })
    const result = await run(connection, [advance(2)])

    const fault = {
      step: 1,
      script: 'Count',
      event: 'time/advance',
      entity: ENTITY,
      component: COUNTER_COMPONENT,
      message: 'boom',
    }
    expect(result.faults).toEqual([fault, fault])
    expect(result.stopped).toBeUndefined()
    expect(countValue(valuesOf(result, 0))).toBe(0)
    expect(result.steps[0]).toMatchObject({ time: { ticks: 2, now: 100 } })
    expect(lines).toContainEqual(['play-test-1', 'the script Count failed at the event time/advance: boom'])
  })

  it('stops after 20 faults', async () => {
    await writeScript('Count', COUNT_THROWS)
    const { connection } = await open()
    const result = await run(connection, [advance(1), advance(30)])

    expect(result.faults).toHaveLength(20)
    expect(result.steps.map((step) => step.step)).toEqual([1])
    expect(result.stopped).toEqual({ step: 2, reason: 'faults', text: 'The play-test had 20 faults.' })
    expect(launches[0]?.construct.hub.record().filter((input) => input.type === 'time/advance')).toHaveLength(20)
  })

  it('gives a fault of the start with the step 0 and then continues', async () => {
    await writeScript('Count', COUNT_START_THROWS_ONCE)
    const { connection } = await open()
    const result = await run(connection, [advance(1)])

    expect(result.faults.map(({ step, event, message }) => ({ step, event, message }))).toEqual([
      { step: 0, event: 'start', message: 'first start' },
    ])
    expect(countValue(valuesOf(result, 0))).toBe(1)
  })

  it('stops at the step 0 when the start always faults', async () => {
    await writeScript('Count', COUNT_START_THROWS)
    const { connection } = await open()
    const result = await run(connection, [advance(1)])

    expect(result.faults).toHaveLength(20)
    expect(result.start).toEqual([])
    expect(result.steps).toEqual([])
    expect(result.stopped).toMatchObject({ step: 0, reason: 'faults' })
  })

  it('stops at a refused step with its problems and sends no other input', async () => {
    const { connection } = await open()
    const result = await run(connection, [advance(1), send('fly'), advance(1)])

    expect(countValue(valuesOf(result, 0))).toBe(1)
    expect(result.steps).toHaveLength(1)
    expect(result.stopped).toEqual({
      step: 2,
      reason: 'refused',
      text: 'The hub refused step 2.',
      problems: [{ message: 'The script Count has no handler "fly".', path: ['payload', 'name'] }],
    })
    expect(launches[0]?.construct.hub.record().map((input) => input.type)).toEqual(['update/start', 'time/advance'])
  })

  it('gives the values of a send step to the handler', async () => {
    await writeScript('Count', COUNT_MOVE)
    const { connection } = await open()
    const values = { by: 5, side: 'left', held: true }
    const move = { send: { component: COUNTER_COMPONENT, name: 'move', values } }
    const result = await run(connection, [move, advance(1)])

    expect(result.stopped).toBeUndefined()
    expect(countValue(valuesOf(result, 1))).toBe(5)
    const sent = launches[0]?.construct.hub.record().find((input) => input.type === 'update/send')
    expect(sent?.payload).toEqual({ component: COUNTER_COMPONENT, name: 'move', values })
  })

  it('sends no key values for a send step with no values', async () => {
    await writeScript('Count', COUNT_MOVE)
    const { connection } = await open()
    const result = await run(connection, [send('look'), advance(1)])

    expect(countValue(valuesOf(result, 1))).toBe(7)
    const sent = launches[0]?.construct.hub.record().find((input) => input.type === 'update/send')
    expect(Object.keys(sent?.payload as object)).toEqual(['component', 'name'])
  })

  it.each([
    [
      'an object in a value',
      { position: { x: 1 } },
      'The value "position" of the event is not a number, a text, or a boolean.',
      ['payload', 'values', 'position'],
    ],
    ['a list', [1, 0], 'The values of the event are not an object.', ['payload', 'values']],
    ['null', null, 'The values of the event are not an object.', ['payload', 'values']],
    [
      '17 values',
      Object.fromEntries(Array.from({ length: 17 }, (_, index) => [`v${index}`, index])),
      'The event has 17 values. The limit is 16.',
      ['payload', 'values'],
    ],
  ])('refuses a send step whose values are %s', async (_name, values, message, path) => {
    await writeScript('Count', COUNT_MOVE)
    const { connection } = await open()
    const move = { send: { component: COUNTER_COMPONENT, name: 'move', values } }
    const result = await run(connection, [move, advance(1)])

    expect(result.stopped).toEqual({
      step: 1,
      reason: 'refused',
      text: 'The hub refused step 1.',
      problems: [{ message, path }],
    })
    expect(launches[0]?.construct.hub.record().map((input) => input.type)).toEqual(['update/start'])
  })

  it('gives each task mark of the run and runs no task', async () => {
    await writeScript('Color', COLOR_TASK)
    const { connection } = await open()
    const result = await run(connection, [advance(1), send('ping', COLOR_COMPONENT), advance(2)])

    expect(result.tasks).toEqual([{ step: 2, component: COLOR_COMPONENT, script: 'Color', event: 'ping' }])
    expect(result.stopped).toBeUndefined()
  })

  it.each([
    ['an unknown component to read', { steps: [], read: [UNKNOWN] }, UNKNOWN],
    ['more than 200 steps', { steps: Array(201).fill(advance(1)), read: [] }, 'steps'],
    ['more than 20 components', { steps: [], read: Array(21).fill(COUNTER_COMPONENT) }, 'read'],
    ['0 ticks', { steps: [advance(0)], read: [] }, 'ticks'],
    ['1001 ticks', { steps: [advance(1001)], read: [] }, 'ticks'],
    ['a part of a tick', { steps: [advance(1.5)], read: [] }, 'steps.0'],
    ['a step of two kinds', { steps: [{ ...advance(1), ...send('add') }], read: [] }, 'steps'],
    ['more than 10000 ticks', { steps: [...Array(10).fill(advance(1000)), advance(1)], read: [] }, '10001'],
  ])('gives an error and starts no construct for %s', async (_name, args, part) => {
    const { connection } = await open()
    const result = await call(connection, args)

    expect(result.isError).toBe(true)
    expect(result.text).toContain(part)
    expect(launches).toEqual([])
  })

  it.each([
    ['a part of a tick', advance(1.5)],
    ['a set with no value', { set: { component: COUNTER_COMPONENT, field: COUNT_FIELD } }],
    ['an unknown kind of step', { wait: { ticks: 1 } }],
  ])('names the three forms of a step in the error for %s', async (_name, step) => {
    const { connection } = await open()
    const result = await call(connection, { steps: [step], read: [] })

    expect(result.isError).toBe(true)
    expect(result.text).toContain(
      'steps.0: A step is exactly one of { "set": { component, field, value } }, { "send": { component, name, values? } }, or { "advance": { ticks } } with an integer ticks from 1 to 1000.',
    )
    expect(launches).toEqual([])
  })

  it('cannot run with no product', async () => {
    fixture = await startFixture({ playTest: { launch: launcher() } })
    const connection = await connect(fixture.server.openSession(newWishId()))
    connections.push(connection)

    expect(await call(connection, { steps: [], read: [] })).toEqual({ isError: true, text: CANNOT })
    expect(launches).toEqual([])
  })

  it('cannot run with no option', async () => {
    fixture = await startFixture({ product: model })
    const connection = await connect(fixture.server.openSession(newWishId()))
    connections.push(connection)

    expect(await call(connection, { steps: [], read: [] })).toEqual({ isError: true, text: CANNOT })
  })

  it('refuses a second call during a run', async () => {
    const entered = deferred()
    const gate = deferred()
    const { connection } = await open({ launch: launcher({ onLaunch: entered.resolve, gate: gate.promise }) })
    const first = run(connection, [advance(1)])
    await within(entered.promise, WAIT_MS)

    expect(await call(connection, { steps: [], read: [] })).toEqual({ isError: true, text: BUSY })
    gate.resolve()
    expect((await first).construct).toBe('play-test-1')
    expect(launches).toHaveLength(1)
  })

  it('gives the message of a failed launch and can run again', async () => {
    let fail = true
    const inner = launcher()
    const { connection } = await open({
      launch: (start, hooks) => {
        if (fail) {
          fail = false
          return Promise.reject(new Error('The script Count does not load.'))
        }
        return inner(start, hooks)
      },
    })

    expect(await call(connection, { steps: [], read: [] })).toEqual({
      isError: true,
      text: 'The script Count does not load.',
    })
    expect((await run(connection, [])).construct).toBe('play-test-2')
  })

  it('stops with limit when a step does not end in the limit', async () => {
    const { connection } = await open({ launch: launcher({ submit: () => never }), limitMs: 200 })
    const result = await run(connection, [advance(1)])

    expect(countValue(result.start)).toBe(0)
    expect(result.stopped).toMatchObject({ step: 1, reason: 'limit' })
  })

  it('stops with limit when each submit settles before the timer of the limit can fire', async () => {
    const now = performance.now.bind(performance)
    let skew = 0
    vi.spyOn(performance, 'now').mockImplementation(() => now() + skew)
    const submit: Submit = (input, send) => {
      skew += 40_000
      return send(input)
    }
    const { connection } = await open({ launch: launcher({ submit }) })
    const result = await run(connection, [advance(1), advance(5)])

    expect(result.stopped).toEqual({ step: 2, reason: 'limit', text: 'The play-test took more than 60000 ms.' })
    expect(result.steps.map((step) => step.step)).toEqual([1])
    expect(launches[0]?.construct.hub.record().filter((input) => input.type === 'time/advance')).toHaveLength(2)
  })

  it('stops with ended when the construct ends', async () => {
    const ended = deferred<string>()
    const submit: Submit = () => {
      ended.resolve('The process of the construct ended with the signal SIGKILL.')
      return never
    }
    const { connection } = await open({ launch: launcher({ submit, ended: ended.promise }) })
    const result = await run(connection, [advance(1)])

    expect(result.stopped).toEqual({
      step: 1,
      reason: 'ended',
      text: 'The process of the construct ended with the signal SIGKILL.',
    })
  })

  it('gives the message of the end when a submit rejects before the end', async () => {
    const ended = deferred<string>()
    const submit: Submit = () => {
      setImmediate(() => {
        ended.resolve('The construct did not answer in 5 seconds.')
      })
      return Promise.reject(new Error('The link is closed.'))
    }
    const { connection } = await open({ launch: launcher({ submit, ended: ended.promise }) })
    const result = await run(connection, [advance(1)])

    expect(result.stopped).toEqual({ step: 1, reason: 'ended', text: 'The construct did not answer in 5 seconds.' })
  })

  it('gives the message of the end when the hub is not running before the end', async () => {
    const ended = deferred<string>()
    const submit: Submit = () => {
      setImmediate(() => {
        ended.resolve('The process of the construct ended with the exit code 1.')
      })
      return Promise.resolve({ ok: false, reason: 'not-running', problems: [] })
    }
    const { connection } = await open({ launch: launcher({ submit, ended: ended.promise }) })
    const result = await run(connection, [advance(1)])

    expect(result.stopped).toEqual({
      step: 1,
      reason: 'ended',
      text: 'The process of the construct ended with the exit code 1.',
    })
  })

  it('stops with ended when a submit rejects and the construct does not end', async () => {
    const submit: Submit = () => Promise.reject(new Error('The link is closed.'))
    const { connection } = await open({ launch: launcher({ submit }), stepWaitMs: 50 })
    const result = await run(connection, [advance(1)])

    expect(result.stopped).toEqual({ step: 1, reason: 'ended', text: 'The link is closed.' })
  })

  it('stops with ended when the construct does not apply an input', async () => {
    const submit: Submit = () => Promise.resolve({ ok: true, seq: 1000 })
    const { connection } = await open({ launch: launcher({ submit }), stepWaitMs: 50 })
    const result = await run(connection, [advance(1)])

    expect(result.stopped).toEqual({
      step: 1,
      reason: 'ended',
      text: 'The play-test construct did not apply step 1.',
    })
  })

  /**
   * Starts a run whose first step does not end, and waits for that step.
   */
  const startHeldRun = async () => {
    const held = deferred()
    const submit: Submit = () => {
      held.resolve()
      return never
    }
    const opened = await open({ launch: launcher({ submit }) })
    const pending = call(opened.connection, { steps: [advance(1)], read: [] }).catch((error: unknown) => ({
      isError: true,
      text: String(error),
    }))
    await within(held.promise, WAIT_MS)
    return { ...opened, pending }
  }

  it('closes the construct when the session closes', async () => {
    const { session, pending } = await startHeldRun()
    await session.close()

    expect(await within(pending, WAIT_MS)).toEqual({ isError: true, text: 'The wish session is closed.' })
    expect(launches[0]?.closed).toBe(true)
  })

  it('closes the construct before the close of the tool server ends', async () => {
    const { connection, pending } = await startHeldRun()
    await within(fixture!.server.close(), WAIT_MS)

    expect(launches[0]?.closed).toBe(true)
    await connection.close().catch(() => undefined)
    expect((await within(pending, WAIT_MS)).isError).toBe(true)
  })

  it('sends no input when the session closes during the launch', async () => {
    const entered = deferred()
    const gate = deferred()
    const opened = await open({ launch: launcher({ onLaunch: entered.resolve, gate: gate.promise }) })
    const session: WishSession = opened.session
    const pending = call(opened.connection, { steps: [advance(1)], read: [] })
    await within(entered.promise, WAIT_MS)
    await session.close()
    gate.resolve()

    expect(await within(pending, WAIT_MS)).toEqual({ isError: true, text: 'The wish session is closed.' })
    expect(launches[0]?.construct.hub.record().map((input) => input.type)).toEqual(['update/start'])
  })
})
