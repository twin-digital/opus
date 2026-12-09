import { copyFile, mkdtemp, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { TimePart } from '@thrashplay/wishem-clock'
import { createStore, storeInputs } from '@thrashplay/wishem-core'
import type { FieldValue, Model } from '@thrashplay/wishem-core'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { createHub, openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import type { Hub, Input, Port, RemoteLink } from '@thrashplay/wishem-hub'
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
import type { ConstructManager } from './construct-manager.js'
import { constructInputs, createConstructList } from './construct-list.js'
import type { ConstructEntry, ConstructList } from './construct-list.js'
import { childProcessLauncher, inProcessLauncher } from './launchers.js'
import type {
  ChildProcessLauncherOptions,
  LaunchedConstruct,
  LaunchHooks,
  ProductConstructLauncher,
} from './launchers.js'
import { processesOf, untilNone } from './script-host/host-test-support.js'
import { addPackage, makeLayout } from './script-packages-support.js'
import type { LayoutPackage } from './script-packages-support.js'

const MODEL_FOLDER = fileURLToPath(new URL('../../sample-product/model', import.meta.url))
const SIDECAR = fileURLToPath(new URL('../../sample-product/scripts/Count.script.json', import.meta.url))

/**
 * The limit of a wait: at least 3 times the expected time of less than 5 seconds.
 */
const WAIT_MS = 15_000
const TEST_MS = 120_000

const grain: LayoutPackage = { name: 'grain', side: 'product', code: 'export const grain = 1\n' }
const noise: LayoutPackage = { name: 'noise', side: 'product', code: 'export const step = () => 2\n' }

const COUNT_PLAIN = `export default { 'time/advance': ({ count }) => ({ count: count + 1 }) }\n`
const COUNT_NOISE = `import { step } from 'noise'
export default { 'time/advance': ({ count }) => ({ count: count + step() }) }
`

/**
 * A promise that rejects when the wait is longer than `WAIT_MS`.
 */
const within = async <T>(promise: Promise<T>, what: string): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`timeout: ${what}`))
        }, WAIT_MS)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

const onDisk = <T>(promise: Promise<T>): Promise<T> => within(promise, 'a file step')

let model: Model

beforeAll(async () => {
  model = (await onDisk(readModelFolder(MODEL_FOLDER))).data as Model
})

const until = (check: () => void) => vi.waitFor(check, { timeout: WAIT_MS, interval: 10 })

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

type State = Readonly<Record<string, unknown>>

const countOf = (state: State): FieldValue | undefined =>
  (state.store as Model).entities
    .find((entity) => entity.id === SAMPLE_ENTITY)
    ?.components.find((component) => component.type === COUNTER_TYPE)?.fields[COUNT_FIELD]

const colorOf = (state: State): FieldValue | undefined =>
  (state.store as Model).entities
    .find((entity) => entity.id === SAMPLE_ENTITY)
    ?.components.find((component) => component.type === COLOR_TYPE)?.fields[COLOR_FIELD]

const ticksOf = (state: State): number => (state.time as TimePart).ticks

const advance: Input = { type: 'time/advance', payload: { ms: 50 } }
const setRunning = (running: boolean): Input => ({ type: 'time/set-running', payload: { running } })
const setProductCount = (value: number): Input =>
  storeInputs('product').setField({ component: COUNTER_COMPONENT, field: COUNT_FIELD, value })
const setProductColor = (value: string): Input =>
  storeInputs('product').setField({ component: COLOR_COMPONENT, field: COLOR_FIELD, value })

/**
 * A hold of `holdServing` that waits only after `arm()`.
 */
const createHold = () => {
  let armed = false
  let reach: () => void = () => undefined
  let release: () => void = () => undefined
  const reached = new Promise<void>((resolve) => {
    reach = resolve
  })
  const released = new Promise<void>((resolve) => {
    release = resolve
  })
  return {
    arm: () => {
      armed = true
    },
    point: () => {
      if (!armed) {
        return Promise.resolve()
      }
      reach()
      return released
    },
    reached: () => within(reached, 'the hold'),
    release: () => {
      release()
    },
  }
}

describe('the construct manager and a restart of a product construct', () => {
  let hub: Hub | undefined
  let tester: Port
  let manager: ConstructManager | undefined
  let lines: string[]
  let restarts: string[]
  let loads: string[]
  let root = ''
  let scripts = ''
  const clients: RemoteLink[] = []

  afterEach(async () => {
    try {
      for (const client of clients.splice(0)) {
        client.close()
      }
      await within(manager?.close() ?? Promise.resolve(), 'the close')
      expect(await untilNone(root, 9000)).toEqual([])
    } finally {
      manager = undefined
      for (const pid of processesOf(root)) {
        if (alive(pid)) {
          process.kill(pid, 'SIGKILL')
        }
      }
      if (hub?.status === 'running') {
        hub.stop()
      }
      await onDisk(rm(root, { recursive: true, force: true }))
    }
  }, 60_000)

  const save = async (code: string) => {
    const part = join(scripts, 'Count.part')
    await onDisk(writeFile(part, code))
    await onDisk(rename(part, join(scripts, 'Count.ts')))
  }

  const install = async () => {
    await onDisk(addPackage(root, noise))
    await onDisk(
      writeFile(
        join(root, 'product', 'package.json'),
        JSON.stringify({ type: 'module', dependencies: { grain: '1.0.0', noise: '1.0.0' } }),
      ),
    )
  }

  const attach = (launch: ProductConstructLauncher) => {
    lines = []
    restarts = []
    loads = []
    hub = createHub({ subsystems: [createStore(), createStore({ id: 'product', model }), createConstructList()] })
    hub.start()
    tester = hub.attach({ id: 'tester', kind: 'input' })
    manager = attachConstructManager({
      hub,
      launch,
      log: (line) => lines.push(line),
      onRestart: (id) => restarts.push(id),
      onLoaded: (id) => loads.push(id),
    })
  }

  const makeRoot = async () => {
    root = await onDisk(realpath(await onDisk(mkdtemp(join(tmpdir(), 'wishem-manager-restart-')))))
  }

  const setup = async (options: ChildProcessLauncherOptions = {}) => {
    await makeRoot()
    await onDisk(makeLayout(root, [grain]))
    scripts = join(root, 'product', 'scripts')
    await onDisk(copyFile(SIDECAR, join(scripts, 'Count.script.json')))
    await save(COUNT_PLAIN)
    attach(childProcessLauncher({ productScripts: scripts, ...options }))
  }

  const entry = (): ConstructEntry | undefined => (hub?.read().constructs as ConstructList).constructs.play

  const construct = () => {
    const found = manager?.running.get('play')
    if (!found) {
      throw new Error('The construct play does not run.')
    }
    return found
  }

  const stateOf = () => construct().reader.read()

  const start = async () => {
    expect((await within(tester.submit(constructInputs.start('play', { running: false })), 'the start')).ok).toBe(true)
    await until(() => {
      expect(entry()?.status).toBe('running')
    })
  }

  /**
   * Waits for the `lastSend` of the entry under the sequence number of the input.
   */
  const request = async (input: Input) => {
    const result = await within(tester.submit(input), input.type)
    expect(result.ok).toBe(true)
    const seq = result.ok ? result.seq : -1
    await until(() => {
      expect(entry()?.lastSend?.seq).toBe(seq)
    })
    return entry()?.lastSend?.result
  }

  const send = async (input: Input) => {
    expect(await request(constructInputs.send('play', input))).toMatchObject({ ok: true })
  }

  const rewind = (ticks: number) => request(constructInputs.rewind({ construct: 'play', ticks }))

  /**
   * The tick 40 and the count 57.
   */
  const prepare = async () => {
    for (let tick = 0; tick < 40; tick++) {
      expect(await within(construct().input.submit(advance), 'a tick')).toMatchObject({ ok: true })
    }
    await send(storeInputs().setField({ component: COUNTER_COMPONENT, field: COUNT_FIELD, value: 57 }))
  }

  const linesWith = (text: string) => lines.filter((line) => line.includes(text))

  it('moves the entry to the new process', { timeout: TEST_MS }, async () => {
    await setup()
    await start()
    await prepare()
    const old = construct()
    const before = entry()
    await install()
    await save(COUNT_NOISE)
    await until(() => {
      expect(restarts).toEqual(['play'])
    })

    const next = construct()
    expect(next.pid).not.toBe(old.pid)
    expect(linesWith('started again')).toEqual([
      `wishem: construct play started again in the process ${next.pid} to load noise.`,
    ])
    expect(entry()).toMatchObject({ status: 'running', link: before?.link, startSeq: before?.startSeq })
    expect(countOf(stateOf())).toBe(57)
    expect(ticksOf(stateOf())).toBe(40)

    // The time is paused, so the new process has no tick.
    expect(await rewind(1)).toMatchObject({
      ok: false,
      reason: 'invalid',
      problems: [{ message: 'The construct has no tick to step back.' }],
    })

    for (let tick = 0; tick < 3; tick++) {
      await send(advance)
    }
    expect(countOf(stateOf())).toBe(63)
    expect(ticksOf(stateOf())).toBe(43)
    expect(await rewind(10)).toMatchObject({ ok: true })
    expect(ticksOf(stateOf())).toBe(40)
    expect(countOf(stateOf())).toBe(57)

    expect((await within(tester.submit(setProductCount(81)), 'the change')).ok).toBe(true)
    await until(() => {
      expect(countOf(stateOf())).toBe(81)
    })

    await until(() => {
      expect(alive(old.pid)).toBe(false)
    })
    await send(advance)
    expect(countOf(stateOf())).toBe(83)
    expect(entry()?.status).toBe('running')
    expect(linesWith('failed')).toEqual([])
    expect(restarts).toEqual(['play'])
  })

  it('keeps the earlier process and its ticks after a failed restart', { timeout: TEST_MS }, async () => {
    await setup()
    await start()
    await prepare()
    await send(advance)
    const old = construct()
    await install()
    await save(`${COUNT_NOISE}export const broken = {\n`)
    await until(() => {
      expect(linesWith('did not start again')).toHaveLength(1)
    })

    expect(linesWith('did not start again')[0]).toMatch(
      /^wishem: construct play did not start again: Count\.ts: the code file cannot be loaded: .*[^.]\. The earlier process runs\.$/,
    )
    expect(construct()).toBe(old)
    expect(restarts).toEqual([])
    expect(entry()?.status).toBe('running')
    expect(await rewind(1)).toMatchObject({ ok: true })
    expect(countOf(stateOf())).toBe(57)
    expect(ticksOf(stateOf())).toBe(40)
  })

  it('prints that the earlier process ended when it ends during a failed restart', { timeout: TEST_MS }, async () => {
    const reachedAt: string[] = []
    const gates = new Map<string, () => void>()
    const gate = (point: string) =>
      new Promise<void>((resolve) => {
        gates.set(point, resolve)
        reachedAt.push(point)
      })
    await setup({
      holdRestart: async (point) => {
        if (point === 'serve' || point === 'thaw') {
          await gate(point)
        }
      },
    })
    try {
      await start()
      await prepare()
      const old = construct()
      await install()
      await save(COUNT_NOISE)
      // The new process fails after the freeze.
      await until(() => {
        expect(reachedAt).toContain('serve')
      })
      for (const pid of processesOf(root)) {
        if (pid !== old.pid && alive(pid)) {
          process.kill(pid, 'SIGKILL')
        }
      }
      gates.get('serve')?.()
      // The earlier process ends before the thaw.
      await until(() => {
        expect(reachedAt).toContain('thaw')
      })
      process.kill(old.pid, 'SIGKILL')
      await until(() => {
        expect(alive(old.pid)).toBe(false)
      })
      gates.get('thaw')?.()
      await until(() => {
        expect(linesWith('did not start again')).toHaveLength(1)
      })

      const line = linesWith('did not start again')[0]
      expect(line).toMatch(/^wishem: construct play did not start again: .*[^.]\. The earlier process ended\.$/)
      expect(line).not.toContain('The earlier process runs.')
      await until(() => {
        expect(entry()?.status).toBe('failed')
      })
    } finally {
      for (const release of gates.values()) {
        release()
      }
    }
  })

  it('leaves no process when it closes during a restart', { timeout: TEST_MS }, async () => {
    let reached = false
    let release: () => void = () => undefined
    const released = new Promise<void>((resolve) => {
      release = resolve
    })
    await setup({
      holdRestart: async (point) => {
        if (point === 'serve') {
          reached = true
          await released
        }
      },
    })
    await start()
    await install()
    await save(COUNT_NOISE)
    await until(() => {
      expect(reached).toBe(true)
    })

    const closing = manager?.close()
    release()
    await within(closing ?? Promise.resolve(), 'the close during a restart')

    expect(restarts).toEqual([])
    expect(await untilNone(root, 9000)).toEqual([])
  })

  it('keeps each tick of the new process from before the swap', { timeout: TEST_MS }, async () => {
    const hold = createHold()
    await setup({ holdServing: hold.point })
    await start()
    await prepare()
    await send(setRunning(true))
    const old = construct()
    const link = entry()?.link ?? ''
    hold.arm()
    await install()
    await save(COUNT_NOISE)
    await hold.reached()
    try {
      // The earlier process is frozen, so this is the state of the restart.
      const ticks = ticksOf(old.reader.read())
      const count = countOf(old.reader.read())

      const channel = await within(webSocketChannel(new WebSocket(link)), 'the channel of play')
      const client = await within(openLink(channel, [{ id: 'client', kind: 'input' }]), 'the link of play')
      clients.push(client)
      const port = client.ports.client
      await until(() => {
        expect(ticksOf(port.read())).toBeGreaterThanOrEqual(ticks + 3)
      })
      expect(await within(port.submit(setRunning(false)), 'the pause')).toMatchObject({ ok: true })
      hold.release()
      await until(() => {
        expect(restarts).toEqual(['play'])
      })

      expect(entry()?.time).toBe('paused')
      expect(await rewind(100_000)).toMatchObject({ ok: true })
      expect(ticksOf(stateOf())).toBe(ticks)
      expect(countOf(stateOf())).toBe(count)
    } finally {
      hold.release()
    }
  })

  it('compares a later change with the product model of the restart', { timeout: TEST_MS }, async () => {
    await setup()
    await start()
    const change = async (value: number) => {
      expect((await within(tester.submit(setProductCount(value)), 'the change')).ok).toBe(true)
      await until(() => {
        expect(countOf(stateOf())).toBe(value)
      })
    }
    await change(81)
    await send(advance)
    await change(90)
    // The step back removes the change to 90 from the history, and gives the value to the construct again.
    expect(await rewind(1)).toMatchObject({ ok: true })
    expect(countOf(stateOf())).toBe(90)
    await send(storeInputs().setField({ component: COUNTER_COMPONENT, field: COUNT_FIELD, value: 57 }))
    await install()
    await save(COUNT_NOISE)
    await until(() => {
      expect(restarts).toEqual(['play'])
    })

    // The target is before each tick and change of the new process.
    await send(setRunning(false))
    const target = entry()?.lastSend?.result as { seq: number }
    await send(advance)
    await send({ type: 'hub/rewind', payload: { seq: target.seq } })
    expect(countOf(stateOf())).toBe(57)

    expect((await within(tester.submit(setProductColor('#123456')), 'the change of the color')).ok).toBe(true)
    await until(() => {
      expect(colorOf(stateOf())).toBe('#123456')
    })
    // The manager sends this input after each input of the change.
    await send(setRunning(false))
    expect(countOf(stateOf())).toBe(57)
  })

  it('drops the listener and the message of the earlier construct', { timeout: TEST_MS }, async () => {
    await makeRoot()
    const inProcess = inProcessLauncher()
    let hooks: LaunchHooks | undefined
    let earlier: LaunchedConstruct | undefined
    attach(async (launchStart, launchHooks) => {
      hooks = launchHooks
      const first = await inProcess(launchStart, launchHooks)
      const second = await inProcess(launchStart, launchHooks)
      earlier = first
      return {
        ...first,
        // Each change of the product is refused.
        input: {
          ...first.input,
          submit: (input) =>
            input.type.startsWith('store/') ?
              Promise.resolve({ ok: false, reason: 'invalid', problems: [{ message: 'refused' }] })
            : first.input.submit(input),
        },
        restart: () =>
          Promise.resolve({ ok: true, construct: second, subscribe: (listener) => second.reader.subscribe(listener) }),
      }
    })
    await start()
    try {
      expect((await within(tester.submit(setProductCount(81)), 'the change')).ok).toBe(true)
      await until(() => {
        expect(entry()?.message).toBe('refused')
      })

      hooks?.onRestartWanted?.(['noise'])
      await until(() => {
        expect(restarts).toEqual(['play'])
      })
      expect(entry()?.message).toBeUndefined()

      // The earlier construct runs on here, so it can still give an event.
      expect(await within((earlier as LaunchedConstruct).input.submit(advance), 'a tick')).toMatchObject({ ok: true })
      expect(await rewind(1)).toMatchObject({ ok: false, reason: 'invalid' })
    } finally {
      // The manager closes only the new construct.
      await within((earlier as LaunchedConstruct).close(), 'the close of the earlier construct')
    }
  })

  it('calls onLoaded for a load that needs no new process', { timeout: TEST_MS }, async () => {
    await setup()
    await start()
    await save(`// again\n${COUNT_PLAIN}`)
    await until(() => {
      expect(loads).toEqual(['play'])
    })
    expect(restarts).toEqual([])
  })

  it('starts no restart of a construct that a client stops first', { timeout: TEST_MS }, async () => {
    await makeRoot()
    const restart = vi.fn(() => Promise.resolve({ ok: false as const, waiting: true as const }))
    const inProcess = inProcessLauncher()
    let hooks: LaunchHooks | undefined
    attach(async (launchStart, launchHooks) => {
      hooks = launchHooks
      return { ...(await inProcess(launchStart, launchHooks)), restart }
    })
    await start()

    const stopped = tester.submit(constructInputs.stop('play'))
    hooks?.onRestartWanted?.(['noise'])
    await within(stopped, 'the stop')
    await until(() => {
      expect(entry()?.status).toBe('stopped')
    })
    expect(restart).not.toHaveBeenCalled()
  })
})
