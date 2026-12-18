import { copyFile, mkdtemp, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { createServer as createHttpServer } from 'node:http'
import type { Server, ServerResponse } from 'node:http'
import { createServer } from 'node:net'
import type { AddressInfo, Server as NetServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { timeInputs } from '@thrashplay/wishem-clock'
import type { TimePart } from '@thrashplay/wishem-clock'
import { storeInputs } from '@thrashplay/wishem-core'
import type { ByteIndexPart, FieldValue, Model } from '@thrashplay/wishem-core'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { createByteStore } from '@thrashplay/wishem-host-nodejs/byte-store'
import {
  COLOR_COMPONENT,
  COLOR_FIELD,
  COLOR_TYPE,
  COUNT_FIELD,
  COUNTER_COMPONENT,
  COUNTER_TYPE,
  SAMPLE_ENTITY,
} from '@thrashplay/wishem-sample-product'
import type { TasksPart, UpdatePart } from '@thrashplay/wishem-update'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { recordingLimitTimer } from './limit-timer-support.js'
import { childProcessLauncher } from './node.js'
import type { ChildProcessLauncherOptions, LaunchedConstruct, RestartResult } from './node.js'
import { processesOf, untilNone } from './script-host/host-test-support.js'
import { addPackage, makeLayout } from './script-packages-support.js'
import type { LayoutPackage } from './script-packages-support.js'

const MODEL_FOLDER = fileURLToPath(new URL('../../sample-product/model', import.meta.url))
const SAMPLE_SCRIPTS = fileURLToPath(new URL('../../sample-product/scripts', import.meta.url))

/**
 * The limit of a wait: at least 3 times the expected time of less than 5 seconds.
 */
const WAIT_MS = 15_000
/**
 * The start limit of the tests with a restart that fails: at least 3 times the expected start of less than 3 seconds.
 */
const START_MS = 10_000
/**
 * The start limit of the tests that reach it: at least 3 times the expected start of less than 1.3 seconds.
 */
const SHORT_START_MS = 4000
/**
 * The limit of a restart that reaches `START_MS`: at least 3 times the expected time of 11 seconds with `START_MS`.
 */
const SLOW_RESTART_MS = 40_000
const TEST_MS = 120_000

const grain: LayoutPackage = { name: 'grain', side: 'product', code: 'export const grain = 1\n' }
const noiseOf = (version: string, step: number): LayoutPackage => ({
  name: 'noise',
  side: 'product',
  version,
  code: `export const step = () => ${String(step)}\n`,
})

/**
 * `Count` adds 1, and fails at the count 99.
 */
const COUNT_PLAIN = `export default {
  'time/advance': ({ count }) => {
    if (count === 99) throw new Error('boom')
    return { count: count + 1 }
  },
}
`

const countOfNoise = (note = ''): string => `// ${note}
import { step } from 'noise'
export default { 'time/advance': ({ count }) => ({ count: count + step() }) }
`

/**
 * A hold that the restart leaves before this limit.
 */
const heldForGood = () => within(new Promise<never>(() => undefined), 'the hold', SLOW_RESTART_MS)

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

const within = async <T>(promise: Promise<T>, what: string, limit = WAIT_MS): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`timeout: ${what}`))
        }, limit)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

const onDisk = <T>(promise: Promise<T>): Promise<T> => within(promise, 'a file step')

const until = (check: () => void) => vi.waitFor(check, { timeout: WAIT_MS, interval: 10 })

const componentOf = (construct: LaunchedConstruct, type: string) =>
  (construct.reader.read().store as Model).entities
    .find((entity) => entity.id === SAMPLE_ENTITY)
    ?.components.find((component) => component.type === type)

const countOf = (construct: LaunchedConstruct): FieldValue | undefined =>
  componentOf(construct, COUNTER_TYPE)?.fields[COUNT_FIELD]
const colorOf = (construct: LaunchedConstruct): FieldValue | undefined =>
  componentOf(construct, COLOR_TYPE)?.fields[COLOR_FIELD]
const timeOf = (construct: LaunchedConstruct): TimePart => construct.reader.read().time as TimePart
const updateOf = (construct: LaunchedConstruct): UpdatePart => construct.reader.read().update as UpdatePart
const portOf = (construct: LaunchedConstruct): number => Number(new URL(construct.linkUrl).port)

const submit = async (construct: LaunchedConstruct, input: { type: string; payload?: unknown }) => {
  expect(await within(construct.input.submit(input), input.type)).toMatchObject({ ok: true })
}

/**
 * The answer to an input comes after each message that the process sent before.
 */
const barrier = (construct: LaunchedConstruct) => submit(construct, timeInputs.setRunning(false))

const send = (construct: LaunchedConstruct, name: string) =>
  submit(construct, { type: 'update/send', payload: { component: COLOR_COMPONENT, name } })

const occupy = (port: number): Promise<NetServer> =>
  within(
    new Promise((resolve, reject) => {
      const server = createServer()
      server.once('error', reject)
      server.listen(port, '127.0.0.1', () => {
        resolve(server)
      })
    }),
    'the listen on the port',
  )

const free = (server: NetServer | undefined) =>
  within(
    new Promise<void>((resolve) => {
      if (server === undefined) {
        resolve()
        return
      }
      server.close(() => {
        resolve()
      })
    }),
    'the close of the port',
  )

/**
 * An HTTP server where the scripts wait. `arm(name)` holds the next request of `/<name>`.
 */
const startGate = async () => {
  const armed = new Map<string, (response: ServerResponse) => void>()
  const server: Server = createHttpServer((request, response) => {
    const name = (request.url ?? '').slice(1)
    const keep = armed.get(name)
    if (keep === undefined) {
      response.end('ok')
      return
    }
    armed.delete(name)
    keep(response)
  })
  await within(new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve)), 'the listen of the gate')
  return {
    url: `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`,
    arm: (name: string) => {
      let held: ServerResponse | undefined
      const reached = new Promise<void>((resolve) => {
        armed.set(name, (response) => {
          held = response
          resolve()
        })
      })
      return {
        reached: () => within(reached, `the request of ${name}`),
        release: () => {
          held?.end('ok')
        },
      }
    },
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections()
        server.close(() => {
          resolve()
        })
      }),
  }
}

describe('the restart of a product construct', () => {
  let model: Model
  let root = ''
  let scripts = ''
  let gate: Awaited<ReturnType<typeof startGate>>
  const pids: number[] = []
  const launched: LaunchedConstruct[] = []
  const servers: NetServer[] = []

  beforeAll(async () => {
    model = (await onDisk(readModelFolder(MODEL_FOLDER))).data as Model
  })

  afterEach(async () => {
    try {
      for (const construct of launched.splice(0)) {
        await within(construct.close(), 'the close')
      }
      expect(await untilNone(root, 9000)).toEqual([])
    } finally {
      for (const pid of [...pids.splice(0), ...processesOf(root)]) {
        if (alive(pid)) {
          process.kill(pid, 'SIGKILL')
        }
      }
      for (const server of servers.splice(0)) {
        if (server.listening) {
          await free(server)
        }
      }
      await within(gate.close(), 'the close of the gate')
      await onDisk(rm(root, { recursive: true, force: true }))
    }
  }, 40_000)

  /**
   * Writes a code file in one step, so the watch reads no part of a file.
   */
  const save = async (name: string, code: string) => {
    const part = join(scripts, `${name}.part`)
    await onDisk(writeFile(part, code))
    await onDisk(rename(part, join(scripts, name)))
  }

  const colorCode = () => `const task = (handler) =>
  Object.assign(handler, { [Symbol.for('wishem.task')]: { timeLimit: 60 } })
export default {
  go: task(async () => {
    await fetch('${gate.url}/task')
    return { color: 'done' }
  }),
  put: task(async (_props, { bytes }) => ({
    color: await bytes.put(new Uint8Array([5, 7, 9]), 'application/octet-stream'),
  })),
}
`

  const makeProject = async (packages: readonly LayoutPackage[] = [grain], count = COUNT_PLAIN) => {
    gate = await startGate()
    root = await onDisk(realpath(await onDisk(mkdtemp(join(tmpdir(), 'wishem-launch-restart-')))))
    await onDisk(makeLayout(root, packages))
    scripts = join(root, 'product', 'scripts')
    for (const file of ['Count.script.json', 'Color.script.json']) {
      await onDisk(copyFile(join(SAMPLE_SCRIPTS, file), join(scripts, file)))
    }
    await save('Count.ts', count)
    await save('Color.ts', colorCode())
  }

  /**
   * An install: the package gets a link in `product/node_modules` and an entry in `dependencies`.
   */
  const install = async (entry: LayoutPackage, ...names: string[]) => {
    await onDisk(rm(join(root, 'product', 'node_modules', entry.name), { force: true }))
    await onDisk(addPackage(root, entry))
    const dependencies = Object.fromEntries(['grain', entry.name, ...names].map((name) => [name, '1.0.0']))
    await onDisk(
      writeFile(
        join(root, 'product', 'package.json'),
        JSON.stringify({ name: 'product', private: true, type: 'module', dependencies }),
      ),
    )
  }

  const open = async (options: ChildProcessLauncherOptions = {}) => {
    const calls: (readonly string[])[] = []
    let loads = 0
    const construct = await within(
      childProcessLauncher({ productScripts: scripts, ...options })(
        { id: 'play', model, running: false, bytes: {} },
        { onProcess: (pid) => pids.push(pid), onRestartWanted: (names) => calls.push(names), onLoaded: () => loads++ },
      ),
      'the start',
      SLOW_RESTART_MS,
    )
    launched.push(construct)
    const applied: string[] = []
    construct.reader.subscribe((event) => {
      if (event.type === 'applied') {
        applied.push(event.input.type)
      }
    })
    return { construct, calls, applied, loads: () => loads }
  }

  const restart = async (construct: LaunchedConstruct, limit = WAIT_MS): Promise<RestartResult> => {
    expect(construct.restart).toBeDefined()
    const result = await within((construct.restart as () => Promise<RestartResult>)(), 'the restart', limit)
    if (result.ok) {
      launched.push(result.construct)
    }
    return result
  }

  const restarted = async (construct: LaunchedConstruct): Promise<LaunchedConstruct> => {
    const result = await restart(construct)
    expect(result).toMatchObject({ ok: true })
    return (result as { construct: LaunchedConstruct }).construct
  }

  /**
   * Installs `noise`, saves a `Count.ts` that imports it, and waits for the call of the hook.
   */
  const wantNoise = async (opened: Awaited<ReturnType<typeof open>>) => {
    await install(noiseOf('1.0.0', 2))
    await save('Count.ts', countOfNoise())
    await until(() => {
      expect(opened.calls).toEqual([['noise']])
    })
  }

  const advance = (construct: LaunchedConstruct) => submit(construct, timeInputs.advance(50))

  const setCount = (construct: LaunchedConstruct, value: number) =>
    submit(construct, storeInputs().setField({ component: COUNTER_COMPONENT, field: COUNT_FIELD, value }))

  /**
   * The tick 40 and the count 57.
   */
  const prepare = async (construct: LaunchedConstruct) => {
    for (let tick = 0; tick < 40; tick++) {
      await advance(construct)
    }
    await setCount(construct, 57)
  }

  const workingTask = (construct: LaunchedConstruct) =>
    (construct.reader.read().tasks as TasksPart)[COLOR_COMPONENT].status === 'working'

  /**
   * Runs one task, so the task process loads the scripts before a save. Then the color is `before`.
   */
  const warmTasks = async (construct: LaunchedConstruct) => {
    await send(construct, 'go')
    await until(() => {
      expect(colorOf(construct)).toBe('done')
    })
    await submit(construct, storeInputs().setField({ component: COLOR_COMPONENT, field: COLOR_FIELD, value: 'before' }))
  }

  it('calls onRestartWanted one time for a package that an install adds', { timeout: TEST_MS }, async () => {
    await makeProject()
    const opened = await open()
    await wantNoise(opened)

    await save('Count.ts', countOfNoise('again'))
    await until(() => {
      expect(opened.applied.filter((type) => type === 'update/reload-failed')).toHaveLength(2)
    })
    await barrier(opened.construct)

    expect(opened.calls).toEqual([['noise']])
  })

  it.each([
    ['a changed version', {}, false],
    ['a changed version with readPaths.all', { readPathsLimit: 1 }, false],
    ['a changed version in a slot that play reads', {}, true],
  ])('calls onRestartWanted for %s, and loads it', { timeout: TEST_MS }, async (_name, options, shared) => {
    const other: LayoutPackage = { name: 'other', side: 'product', code: '', imports: ['noise'] }
    await makeProject([grain, noiseOf('1.0.0', 2)], countOfNoise())
    if (shared) {
      const next = { ...noiseOf('2.0.0', 3), side: undefined }
      await onDisk(addPackage(root, next))
      await onDisk(addPackage(root, other, [next]))
      await onDisk(
        writeFile(
          join(root, 'product', 'package.json'),
          JSON.stringify({ type: 'module', dependencies: { grain: '1.0.0', noise: '1.0.0', other: '1.0.0' } }),
        ),
      )
    }
    const opened = await open(options)
    await prepare(opened.construct)

    await install(noiseOf('2.0.0', 3), ...(shared ? ['other'] : []))
    await save('Count.ts', countOfNoise('2'))
    await until(() => {
      expect(opened.calls).toEqual([['noise']])
    })

    const next = await restarted(opened.construct)
    const before = countOf(next) as number
    await advance(next)
    expect(countOf(next)).toBe(before + 3)
  })

  it('calls no onRestartWanted for a save with no new package', { timeout: TEST_MS }, async () => {
    await makeProject()
    const opened = await open()

    await save('Count.ts', `// again\n${COUNT_PLAIN}`)
    await until(() => {
      expect(updateOf(opened.construct).version).toBe(2)
    })
    await barrier(opened.construct)

    expect(opened.calls).toEqual([])
  })

  it('calls onLoaded only for a load with no task, fault, or package to load', { timeout: TEST_MS }, async () => {
    await makeProject()
    const opened = await open()
    const { construct, applied } = opened
    const loadsAfter = async (type: string, count: number) => {
      await until(() => {
        expect(applied.filter((item) => item === type)).toHaveLength(count)
      })
      await barrier(construct)
      return opened.loads()
    }

    await save('Count.ts', `// 2\n${COUNT_PLAIN}`)
    expect(await loadsAfter('update/reload', 1)).toBe(1)

    await save('Count.ts', 'export default {')
    expect(await loadsAfter('update/reload-failed', 1)).toBe(1)

    await setCount(construct, 99)
    await advance(construct)
    await save('Count.ts', `// 3\n${COUNT_PLAIN}`)
    expect(await loadsAfter('update/reload', 2)).toBe(1)
    await submit(construct, { type: 'update/resume', payload: {} })

    const task = gate.arm('task')
    await send(construct, 'go')
    await task.reached()
    await save('Count.ts', `// 4\n${COUNT_PLAIN}`)
    expect(await loadsAfter('update/reload', 3)).toBe(1)
    task.release()
    await until(() => {
      expect(colorOf(construct)).toBe('done')
    })

    // Only a new process has the installed version.
    await install({ ...grain, version: '2.0.0' })
    await save('Count.ts', `// 5\n${COUNT_PLAIN}`)
    expect(await loadsAfter('update/reload', 4)).toBe(1)
    expect(opened.calls).toEqual([['grain']])
  })

  /**
   * Saves a `Count.ts` that loads, and waits until the launcher has the `scanned` of the construct.
   */
  const loadIn = async (construct: LaunchedConstruct, code: string) => {
    const { version } = updateOf(construct)
    await save('Count.ts', code)
    await until(() => {
      expect(updateOf(construct).version).toBe(version + 1)
    })
    await barrier(construct)
  }

  it(
    'calls onRestartWanted for a package that a load in a task added, and an install then changed',
    { timeout: TEST_MS },
    async () => {
      await makeProject()
      const opened = await open({ readPathsLimit: 1 })
      const { construct, calls } = opened
      const task = gate.arm('task')
      await send(construct, 'go')
      await task.reached()
      await install(noiseOf('1.0.0', 2))
      await loadIn(construct, countOfNoise())
      task.release()
      await until(() => {
        expect(colorOf(construct)).toBe('done')
      })
      await barrier(construct)
      expect(calls).toEqual([])

      await install(noiseOf('2.0.0', 3))
      await save('Count.ts', countOfNoise('again'))
      await until(() => {
        expect(calls).toEqual([['noise']])
      })
    },
  )

  it('calls onLoaded for a load before the launch resolves', { timeout: TEST_MS }, async () => {
    await makeProject()
    const opened = await open({ holdServing: (construct) => loadIn(construct, `// early\n${COUNT_PLAIN}`) })

    await until(() => {
      expect(opened.loads()).toBe(1)
    })
  })

  it('calls no onLoaded when a later load before the launch resolves fails', { timeout: TEST_MS }, async () => {
    await makeProject()
    const opened = await open({
      holdServing: async (construct) => {
        await loadIn(construct, `// early\n${COUNT_PLAIN}`)
        await save('Count.ts', 'export default {')
        await until(() => {
          expect(updateOf(construct).reloadError).not.toBeNull()
        })
        await barrier(construct)
      },
    })
    await barrier(opened.construct)

    expect(opened.loads()).toBe(0)
  })

  it('calls onLoaded for a load of the new process before the restart ends', { timeout: TEST_MS }, async () => {
    await makeProject()
    let during: (construct: LaunchedConstruct) => Promise<void> = () => Promise.resolve()
    const opened = await open({ holdServing: (construct) => during(construct) })
    await wantNoise(opened)
    during = (construct) => loadIn(construct, countOfNoise('during'))

    await restarted(opened.construct)

    await until(() => {
      expect(opened.loads()).toBe(1)
    })
  })

  it('calls for a package that the new process finds before the restart ends', { timeout: TEST_MS }, async () => {
    await makeProject()
    let during: (construct: LaunchedConstruct) => Promise<void> = () => Promise.resolve()
    const opened = await open({ holdServing: (construct) => during(construct) })
    await wantNoise(opened)
    during = async (construct) => {
      await install({ ...grain, version: '2.0.0' }, 'noise')
      await loadIn(construct, countOfNoise('during'))
    }

    await restarted(opened.construct)

    await until(() => {
      expect(opened.calls).toEqual([['noise'], ['grain']])
    })
    expect(opened.loads()).toBe(0)
  })

  it('waits for the end of a task, and then calls with no save', { timeout: TEST_MS }, async () => {
    await makeProject()
    const opened = await open()
    const task = gate.arm('task')
    await send(opened.construct, 'go')
    await task.reached()

    await install(noiseOf('1.0.0', 2))
    await save('Count.ts', countOfNoise())
    await until(() => {
      expect(updateOf(opened.construct).reloadError?.message).toContain('noise')
    })
    await barrier(opened.construct)
    expect(opened.calls).toEqual([])

    task.release()
    await until(() => {
      expect(opened.calls).toEqual([['noise']])
    })
  })

  it('waits for the end of a held fault', { timeout: TEST_MS }, async () => {
    await makeProject()
    const opened = await open()
    await setCount(opened.construct, 99)
    await advance(opened.construct)
    expect(updateOf(opened.construct).fault?.message).toBe('boom')

    await install(noiseOf('1.0.0', 2))
    await save('Count.ts', countOfNoise())
    await until(() => {
      expect(updateOf(opened.construct).reloadError?.message).toContain('noise')
    })
    await barrier(opened.construct)
    expect(opened.calls).toEqual([])

    await submit(opened.construct, { type: 'update/resume', payload: {} })
    await until(() => {
      expect(opened.calls).toEqual([['noise']])
    })
  })

  it('starts again with the state and the link, and can start again', { timeout: TEST_MS }, async () => {
    await makeProject()
    const opened = await open()
    const old = opened.construct
    await prepare(old)
    await wantNoise(opened)

    const next = await restarted(old)

    expect(next.pid).not.toBe(old.pid)
    expect(next.linkUrl).toBe(old.linkUrl)
    expect(alive(old.pid)).toBe(false)
    expect(countOf(next)).toBe(57)
    expect(timeOf(next).ticks).toBe(40)
    expect(updateOf(next).reloadError).toBeNull()
    await advance(next)
    expect(countOf(next)).toBe(59)

    await install({ name: 'dust', side: 'product', code: 'export const dust = 4\n' }, 'noise')
    await save('Count.ts', `import { dust } from 'dust'\n${countOfNoise()}export const unused = dust\n`)
    await until(() => {
      expect(opened.calls).toEqual([['noise'], ['dust']])
    })
    const third = await restarted(next)
    expect(third.pid).not.toBe(next.pid)
    expect(third.linkUrl).toBe(old.linkUrl)
    expect(countOf(third)).toBe(59)
  })

  it('keeps the old process when the scripts do not load', { timeout: TEST_MS }, async () => {
    await makeProject()
    const opened = await open()
    const old = opened.construct
    await warmTasks(old)
    await prepare(old)
    await install(noiseOf('1.0.0', 2))
    await save('Count.ts', `${countOfNoise()}export const broken = {\n`)
    await until(() => {
      expect(opened.calls).toEqual([['noise']])
    })

    const result = await restart(old)

    expect(result).toMatchObject({ ok: false, message: expect.stringContaining('Count.ts') as string })
    expect(result).not.toHaveProperty('ended')
    expect(alive(old.pid)).toBe(true)
    await advance(old)
    expect(countOf(old)).toBe(58)

    // A task-done and a change of `update` start no second restart.
    await send(old, 'go')
    await until(() => {
      expect(colorOf(old)).toBe('done')
    })
    await setCount(old, 99)
    await advance(old)
    await submit(old, { type: 'update/resume', payload: {} })
    expect(updateOf(old).fault).toBeNull()
    await barrier(old)
    expect(opened.calls).toHaveLength(1)

    await save('Count.ts', countOfNoise('next'))
    await until(() => {
      expect(opened.calls).toEqual([['noise'], ['noise']])
    })
  })

  it('calls again after a failed restart for a load of the old process during it', { timeout: TEST_MS }, async () => {
    await makeProject()
    let port = 0
    let held: NetServer | undefined
    const opened = await open({
      holdRestart: async (point) => {
        if (point === 'serve') {
          held = await occupy(port)
          servers.push(held)
        } else if (point === 'thaw') {
          await free(held)
        }
      },
    })
    const old = opened.construct
    port = portOf(old)
    await wantNoise(opened)
    // Only the new process reaches the fetch: the old one cannot import `noise`.
    await save('Count.ts', `await fetch('${gate.url}/load')\n${countOfNoise()}`)
    await until(() => {
      expect(opened.applied.filter((type) => type === 'update/reload-failed')).toHaveLength(2)
    })

    const load = gate.arm('load')
    const pending = restart(old)
    await load.reached()
    await save('Count.ts', countOfNoise('during'))
    await until(() => {
      expect(opened.applied.filter((type) => type === 'update/reload-failed')).toHaveLength(3)
    })
    await barrier(old)
    load.release()

    expect(await pending).toMatchObject({ ok: false, message: expect.stringContaining('EADDRINUSE') as string })
    await until(() => {
      expect(opened.calls).toEqual([['noise'], ['noise']])
    })
  })

  it(
    'calls no more after a failed restart for a scan of the same scripts during it',
    { timeout: TEST_MS },
    async () => {
      await makeProject()
      let port = 0
      let held: NetServer | undefined
      const opened = await open({
        holdRestart: async (point) => {
          if (point === 'serve') {
            held = await occupy(port)
            servers.push(held)
          } else if (point === 'thaw') {
            await free(held)
          }
        },
      })
      const old = opened.construct
      port = portOf(old)
      await wantNoise(opened)
      const broken = `await fetch('${gate.url}/load')\n${countOfNoise()}`
      await save('Count.ts', broken)
      await until(() => {
        expect(opened.applied.filter((type) => type === 'update/reload-failed')).toHaveLength(2)
      })

      const load = gate.arm('load')
      const pending = restart(old)
      await load.reached()
      await save('Count.ts', broken)
      await until(() => {
        expect(opened.applied.filter((type) => type === 'update/reload-failed')).toHaveLength(3)
      })
      await barrier(old)
      load.release()

      expect(await pending).toMatchObject({ ok: false, message: expect.stringContaining('EADDRINUSE') as string })
      await setCount(old, 99)
      await advance(old)
      await submit(old, { type: 'update/resume', payload: {} })
      await barrier(old)
      expect(opened.calls).toEqual([['noise']])
    },
  )

  it('calls no more after a failed restart with no load during it', { timeout: TEST_MS }, async () => {
    await makeProject()
    const opened = await open()
    const old = opened.construct
    await install(noiseOf('1.0.0', 2))
    await save('Count.ts', `${countOfNoise()}export const broken = {\n`)
    await until(() => {
      expect(opened.calls).toEqual([['noise']])
    })

    expect(await restart(old)).toMatchObject({ ok: false })

    // A change of `update` checks the conditions again.
    await setCount(old, 99)
    await advance(old)
    await submit(old, { type: 'update/resume', payload: {} })
    await barrier(old)
    expect(opened.calls).toEqual([['noise']])
  })

  it('calls no onRestartWanted after a load that needs no new process', { timeout: TEST_MS }, async () => {
    await makeProject()
    const opened = await open()
    const task = gate.arm('task')
    await send(opened.construct, 'go')
    await task.reached()
    await install(noiseOf('1.0.0', 2))
    await save('Count.ts', countOfNoise())
    await until(() => {
      expect(updateOf(opened.construct).reloadError?.message).toContain('noise')
    })
    await barrier(opened.construct)

    await onDisk(rm(join(root, 'product', 'node_modules', 'noise'), { force: true }))
    await install(grain)
    await save('Count.ts', `// again\n${COUNT_PLAIN}`)
    await until(() => {
      expect(updateOf(opened.construct).reloadError).toBeNull()
    })
    await barrier(opened.construct)

    task.release()
    await until(() => {
      expect(colorOf(opened.construct)).toBe('done')
    })
    await barrier(opened.construct)
    expect(opened.calls).toEqual([])
  })

  it('thaws the old process when the port is in use', { timeout: TEST_MS }, async () => {
    await makeProject()
    let port = 0
    let held: NetServer | undefined
    const opened = await open({
      holdRestart: async (point) => {
        if (point === 'serve') {
          held = await occupy(port)
          servers.push(held)
        } else if (point === 'thaw') {
          await free(held)
        }
      },
    })
    const old = opened.construct
    port = portOf(old)
    await prepare(old)
    await wantNoise(opened)

    const result = await restart(old)

    expect(result).toMatchObject({ ok: false, message: expect.stringContaining('EADDRINUSE') as string })
    expect(alive(old.pid)).toBe(true)
    expect(processesOf(root)).toEqual([old.pid])
    expect((await within(fetch(`http://127.0.0.1:${String(port)}/`), 'the request')).status).toBe(404)
    // The scan at `thaw` loads the folder again, and starts no restart.
    await until(() => {
      expect(opened.applied.filter((type) => type === 'update/reload-failed')).toHaveLength(2)
    })
    await barrier(old)
    expect(opened.calls).toEqual([['noise']])
    await advance(old)
    expect(countOf(old)).toBe(58)
  })

  it('waits when a task starts while the new process loads', { timeout: TEST_MS }, async () => {
    await makeProject()
    let freezes = 0
    const opened = await open({
      holdFreeze: () => {
        freezes += 1
        return Promise.resolve()
      },
    })
    const old = opened.construct
    await install(noiseOf('1.0.0', 2))
    await save('Count.ts', `await fetch('${gate.url}/load')\n${COUNT_PLAIN}`)
    await until(() => {
      expect(updateOf(old).version).toBe(2)
    })

    const load = gate.arm('load')
    const task = gate.arm('task')
    const pending = restart(old)
    await load.reached()
    await send(old, 'go')
    await task.reached()
    load.release()

    expect(await pending).toEqual({ ok: false, waiting: true })
    expect(freezes).toBe(0)
    expect(alive(old.pid)).toBe(true)
    task.release()
    await until(() => {
      expect(colorOf(old)).toBe('done')
    })
  })

  it('waits when a task starts at the freeze, and calls again at its end', { timeout: TEST_MS }, async () => {
    await makeProject()
    let atFreeze: () => Promise<void> = () => Promise.resolve()
    const opened = await open({ holdFreeze: () => atFreeze() })
    const old = opened.construct
    await warmTasks(old)
    const running = processesOf(root).length
    await wantNoise(opened)
    const task = gate.arm('task')
    atFreeze = async () => {
      await send(old, 'go')
      await task.reached()
    }

    expect(await restart(old)).toEqual({ ok: false, waiting: true })

    expect(alive(old.pid)).toBe(true)
    expect(processesOf(root)).toHaveLength(running)
    await barrier(old)
    expect(opened.calls).toEqual([['noise']])
    task.release()
    await until(() => {
      expect(opened.calls).toEqual([['noise'], ['noise']])
    })
    expect(colorOf(old)).toBe('done')
    atFreeze = () => Promise.resolve()
    expect((await restarted(old)).pid).not.toBe(old.pid)
  })

  it('checks the conditions again after a restart that waits', { timeout: TEST_MS }, async () => {
    await makeProject()
    let atFreeze: () => Promise<void> = () => Promise.resolve()
    let atWaiting: () => Promise<void> = () => Promise.resolve()
    const opened = await open({ holdFreeze: () => atFreeze(), holdRestart: () => atWaiting() })
    const old = opened.construct
    await warmTasks(old)
    await wantNoise(opened)
    const task = gate.arm('task')
    atFreeze = async () => {
      await send(old, 'go')
      await task.reached()
    }
    // The task ends before the restart does.
    atWaiting = async () => {
      task.release()
      await until(() => {
        expect(colorOf(old)).toBe('done')
        expect(workingTask(old)).toBe(false)
      })
    }

    expect(await restart(old)).toEqual({ ok: false, waiting: true })

    await until(() => {
      expect(opened.calls).toEqual([['noise'], ['noise']])
    })
  })

  it('keeps the bytes and the paused time', { timeout: TEST_MS }, async () => {
    await makeProject()
    const store = createByteStore({ folder: join(root, 'product', 'model') })
    const opened = await open({
      writeBytes: (data) => store.write(data),
      readBytes: (hash) => store.read(hash),
    })
    const old = opened.construct
    await prepare(old)
    await send(old, 'put')
    await until(() => {
      expect(colorOf(old) as string).toMatch(/^sha256-/)
    })
    const hash = colorOf(old) as string
    await submit(old, timeInputs.setRunning(true))
    await until(() => {
      expect(timeOf(old).ticks).toBeGreaterThan(42)
    })
    await submit(old, timeInputs.setRunning(false))
    const { ticks } = timeOf(old)

    const next = await restarted(old)

    expect(Object.keys(next.reader.read().bytes as ByteIndexPart)).toContain(hash)
    const response = await within(fetch(`http://127.0.0.1:${String(portOf(old))}/bytes/${hash}`), 'the bytes')
    expect(new Uint8Array(await within(response.arrayBuffer(), 'the body'))).toEqual(new Uint8Array([5, 7, 9]))
    expect(timeOf(next)).toMatchObject({ running: false, ticks })
  })

  it('thaws the old process when it does not freeze in the start limit', { timeout: TEST_MS }, async () => {
    await makeProject()
    const timer = recordingLimitTimer()
    let frozen: () => void = () => undefined
    const reached = new Promise<void>((resolve) => {
      frozen = resolve
    })
    const opened = await open({
      limitTimer: timer,
      holdFreeze: () => {
        frozen()
        return new Promise<never>(() => undefined)
      },
    })
    const old = opened.construct
    await prepare(old)

    const restarting = restart(old, SLOW_RESTART_MS)
    await within(reached, 'the freeze hold')
    await within(timer.pending(10_000), 'the start timer')
    timer.fire(10_000)
    const result = await restarting

    expect(result).toEqual({ ok: false, message: 'The construct did not start in 10 seconds.' })
    expect(processesOf(root)).toEqual([old.pid])
    expect((await within(fetch(`http://127.0.0.1:${String(portOf(old))}/`), 'the request')).status).toBe(404)
    await submit(old, timeInputs.setRunning(true))
    await until(() => {
      expect(timeOf(old).ticks).toBeGreaterThan(42)
    })
  })

  it('kills an old process that does not thaw in the start limit', { timeout: TEST_MS }, async () => {
    await makeProject()
    let port = 0
    let oldPid = 0
    const timer = recordingLimitTimer()
    let held: () => void = () => undefined
    const reached = new Promise<void>((resolve) => {
      held = resolve
    })
    const opened = await open({
      limitTimer: timer,
      answerMs: 60_000,
      holdRestart: async (point) => {
        if (point === 'serve') {
          servers.push(await occupy(port))
        } else if (point === 'thaw') {
          process.kill(oldPid, 'SIGSTOP')
          held()
        }
      },
    })
    const old = opened.construct
    port = portOf(old)
    oldPid = old.pid

    const restarting = restart(old, SLOW_RESTART_MS)
    await within(reached, 'the thaw hold')
    await within(timer.pending(10_000), 'the thaw timer')
    timer.fire(10_000)
    const result = await restarting

    expect(result).toMatchObject({
      ok: false,
      message: expect.stringContaining('EADDRINUSE') as string,
      ended: true,
    })
    expect(await within(old.ended, 'the end')).toBe('The construct did not start again in 10 seconds.')
    expect(await untilNone(root, 9000)).toEqual([])
  })

  it('gives ended when the thaw limit kills the old process before its close', { timeout: TEST_MS }, async () => {
    await makeProject()
    let port = 0
    let oldPid = 0
    const opened = await open({
      startMs: START_MS,
      thawMs: 1000,
      answerMs: 60_000,
      holdRestart: async (point, earlier) => {
        if (point === 'serve') {
          servers.push(await occupy(port))
        } else if (point === 'thaw') {
          process.kill(oldPid, 'SIGSTOP')
          const kill = earlier.kill.bind(earlier)
          // A queued `serving` message arrives right after the kill, before the close.
          earlier.kill = (signal) => {
            const sent = kill(signal)
            earlier.emit('message', { t: 'serving' })
            return sent
          }
        }
      },
    })
    const old = opened.construct
    port = portOf(old)
    oldPid = old.pid

    const result = await restart(old, SLOW_RESTART_MS)

    expect(result).toMatchObject({
      ok: false,
      message: expect.stringContaining('EADDRINUSE') as string,
      ended: true,
    })
    expect(await within(old.ended, 'the end')).toBe('The construct did not start again in 1 second.')
    expect(await untilNone(root, 9000)).toEqual([])
  })

  it('gives ended when the old process answers thaw with failed before its close', { timeout: TEST_MS }, async () => {
    await makeProject()
    let port = 0
    let oldPid = 0
    const opened = await open({
      startMs: START_MS,
      answerMs: 60_000,
      holdRestart: async (point, earlier) => {
        if (point === 'serve') {
          servers.push(await occupy(port))
        } else if (point === 'thaw') {
          process.kill(oldPid, 'SIGSTOP')
          const send = earlier.send.bind(earlier) as (message: { t?: string }, ...rest: unknown[]) => boolean
          // The `failed` answer arrives right after the send of `thaw`, before the close.
          earlier.send = (message: { t?: string }, ...rest: unknown[]) => {
            const sent = send(message, ...rest)
            if (message.t === 'thaw') {
              earlier.emit('message', { t: 'failed', message: 'thaw failed' })
            }
            return sent
          }
        }
      },
    })
    const old = opened.construct
    port = portOf(old)
    oldPid = old.pid

    const result = await restart(old, SLOW_RESTART_MS)

    expect(result).toMatchObject({
      ok: false,
      message: expect.stringContaining('EADDRINUSE') as string,
      ended: true,
    })
    expect(await within(old.ended, 'the end')).toBe('thaw failed')
    expect(await untilNone(root, 9000)).toEqual([])
  })

  it('gives ended when the send of thaw fails', { timeout: TEST_MS }, async () => {
    await makeProject()
    let port = 0
    const opened = await open({
      holdRestart: async (point, earlier) => {
        if (point === 'serve') {
          servers.push(await occupy(port))
        } else if (point === 'thaw') {
          // The send of `thaw` runs after the disconnect and before the close of the process.
          const disconnected = new Promise((resolve) => earlier.once('disconnect', resolve))
          earlier.kill('SIGKILL')
          await disconnected
        }
      },
    })
    const old = opened.construct
    port = portOf(old)

    const result = await restart(old)

    expect(result).toMatchObject({ ok: false, message: expect.stringContaining('EADDRINUSE') as string, ended: true })
    expect(await within(old.ended, 'the end')).toContain('had an error')
    expect(await untilNone(root, 9000)).toEqual([])
  })

  it('gives ended when the old process ends after a disconnect before its close', { timeout: TEST_MS }, async () => {
    await makeProject()
    let port = 0
    const opened = await open({
      holdRestart: async (point, earlier) => {
        if (point === 'serve') {
          servers.push(await occupy(port))
        } else if (point === 'thaw') {
          earlier.disconnect()
          earlier.kill('SIGKILL')
        }
      },
    })
    const old = opened.construct
    port = portOf(old)

    const result = await restart(old)

    expect(result).toMatchObject({ ok: false, ended: true })
    await within(old.close(), 'the close', 5000)
    expect(await untilNone(root, 9000)).toEqual([])
  })

  it('leaves no new process when the old process ends during a restart', { timeout: TEST_MS }, async () => {
    await makeProject()
    let oldPid = 0
    const opened = await open({
      holdRestart: async (point) => {
        if (point === 'serve') {
          process.kill(oldPid, 'SIGKILL')
          await heldForGood()
        }
      },
    })
    oldPid = opened.construct.pid

    const result = await restart(opened.construct)

    const message = 'The process of the construct ended with the signal SIGKILL.'
    expect(result).toEqual({ ok: false, message, ended: true })
    expect(await within(opened.construct.ended, 'the end')).toBe(message)
    expect(await untilNone(root, 9000)).toEqual([])
  })

  it('gives ended when the old process has ended at the call', { timeout: TEST_MS }, async () => {
    await makeProject()
    const opened = await open()
    process.kill(opened.construct.pid, 'SIGKILL')
    const message = await within(opened.construct.ended, 'the end')

    const result = await restart(opened.construct)

    expect(result).toEqual({ ok: false, message: 'The construct is closed.', ended: true })
    expect(message).toBe('The process of the construct ended with the signal SIGKILL.')
    expect(await untilNone(root, 9000)).toEqual([])
  })

  it('leaves no process after a close during a restart', { timeout: TEST_MS }, async () => {
    await makeProject()
    let closed: Promise<void> | undefined
    const opened = await open({
      holdRestart: async (point) => {
        if (point === 'serve') {
          closed = opened.construct.close()
          await heldForGood()
        }
      },
    })

    const result = await restart(opened.construct)
    await within(closed as Promise<void>, 'the close')

    expect(result).toEqual({ ok: false, message: 'The construct is closed.' })
    expect(await untilNone(root, 9000)).toEqual([])
  })

  it('does not resolve ended when the old process ends while a close waits', { timeout: TEST_MS }, async () => {
    await makeProject()
    let closed: Promise<void> | undefined
    const opened = await open({
      holdRestart: async (point) => {
        if (point === 'serve') {
          closed = opened.construct.close()
          await heldForGood()
        } else if (point === 'close') {
          process.kill(opened.construct.pid, 'SIGKILL')
          // The task process ends after the launcher gets the end of the old process.
          expect(await untilNone(root, 9000)).toEqual([])
        }
      },
    })
    await warmTasks(opened.construct)
    expect(processesOf(root)).toHaveLength(2)
    let ended: string | undefined
    void opened.construct.ended.then((text) => {
      ended = text
    })

    const result = await restart(opened.construct)
    await within(closed as Promise<void>, 'the close')

    expect(result).toEqual({ ok: false, message: 'The construct is closed.' })
    expect(ended).toBeUndefined()
  })

  it('gives a play-test launch no restart', { timeout: TEST_MS }, async () => {
    await makeProject()
    const construct = await within(
      childProcessLauncher({ productScripts: scripts })({
        id: 'play-test-1',
        model,
        running: false,
        playTest: { input: 'wish-1' },
      }),
      'the start',
    )
    launched.push(construct)

    expect(construct.restart).toBeUndefined()
  })
})
