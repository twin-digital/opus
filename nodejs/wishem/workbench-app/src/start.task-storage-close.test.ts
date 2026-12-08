// @vitest-environment node
/**
 * The stop and each failed start of the workbench close the task storage and wait for its writes.
 * Limits (expected): start 30 s (8 s), first write 10 s (2 s), input 5 s (1 s), stop wait 15 s (3 s), listen 5 s (1 s).
 * Test sums (timeout 90 s): stop 30+10+5+15+15 = 75 s; failed start with a port 5+30+15 = 50 s, with no port 45 s.
 * Hook sum (timeout 75 s): afterEach 30+15+15 = 60 s.
 */
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type AddressInfo, type Server } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TaskStorage } from '@thrashplay/wishem-construct-manager/node'
import { hubInputs, type Hub } from '@thrashplay/wishem-hub'
import { startWorkbench, type Workbench, type WorkbenchOptions } from '../scripts/start.js'

const seen = vi.hoisted(() => ({
  hub: undefined as Hub | undefined,
  storage: undefined as TaskStorage | undefined,
  /**
   * The end of the close of the storage, and the start of the close of the script host.
   */
  events: [] as string[],
  closeCalled: (): void => undefined,
  /**
   * The part whose attach throws.
   */
  fail: undefined as 'manager' | 'agent' | undefined,
}))

vi.mock('@thrashplay/wishem-construct-manager/node', async (importActual) => {
  const actual = await importActual<typeof import('@thrashplay/wishem-construct-manager/node')>()
  return {
    ...actual,
    attachTaskStorage: async (...args: Parameters<typeof actual.attachTaskStorage>) => {
      const storage = await actual.attachTaskStorage(...args)
      seen.hub = args[0] as Hub
      seen.storage = storage
      return {
        close: async () => {
          seen.closeCalled()
          await storage.close()
          seen.events.push('storage closed')
        },
      }
    },
    startScriptHost: async (...args: Parameters<typeof actual.startScriptHost>) => {
      const host = await actual.startScriptHost(...args)
      const close = host.close.bind(host)
      return Object.assign(host, {
        close: () => {
          seen.events.push('script host close')
          return close()
        },
      })
    },
    attachConstructManager: (...args: Parameters<typeof actual.attachConstructManager>) => {
      if (seen.fail === 'manager') {
        throw new Error('the test fails the construct manager')
      }
      return actual.attachConstructManager(...args)
    },
  }
})

vi.mock('@thrashplay/wishem-agent', async (importActual) => {
  const actual = await importActual<typeof import('@thrashplay/wishem-agent')>()
  return {
    ...actual,
    attachAgent: (...args: Parameters<typeof actual.attachAgent>) => {
      if (seen.fail === 'agent') {
        throw new Error('the test fails the agent subsystem')
      }
      return actual.attachAgent(...args)
    },
  }
})

const fixture = join(import.meta.dirname, '..', 'tests', 'fixtures', 'tasks-status')

const C = 'c_5e6f7a8b-9c0d-4e1f-8a2b-4c5d6e7f8a9b'
const ABSENT = 'c_00000000-0000-4000-8000-000000000000'
const FACT = { fields: ['fld_4d5e6f7a-8b9c-4d0e-9f1a-2b3c4d5e6f7a'], hash: 'h' }
const textOf = (facts: Record<string, unknown>) => `${JSON.stringify({ version: 1, facts })}\n`

const START_MS = 30_000
const WRITE_MS = 10_000
const INPUT_MS = 5000
const STOP_MS = 15_000
const LISTEN_MS = 5000

const within = <T>(promise: Promise<T>, what: string, ms: number) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`timeout: ${what}`))
    }, ms)
    promise.then(resolve, reject).finally(() => {
      clearTimeout(timer)
    })
  })

const signal = () => {
  let resolve: () => void = () => undefined
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

describe('the close of the task storage by the workbench', { timeout: 90_000 }, () => {
  let folder = ''
  let held = signal()
  let written = signal()
  let closeCalled = signal()
  let workbench: Workbench | undefined
  let starting: Promise<unknown> | undefined
  let blocker: Server | undefined

  const factsFile = () => join(folder, 'workbench', 'model', '.wishem', 'tasks.json')

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'workbench-storage-close-'))
    cpSync(fixture, folder, { recursive: true })
    mkdirSync(join(folder, 'views'))
    // The restore ignores the fact of the absent component, so the start writes the file.
    mkdirSync(join(folder, 'workbench', 'model', '.wishem'), { recursive: true })
    writeFileSync(factsFile(), textOf({ [ABSENT]: FACT, [C]: FACT }))
    held = signal()
    written = signal()
    closeCalled = signal()
    seen.hub = undefined
    seen.storage = undefined
    seen.events = []
    seen.fail = undefined
    seen.closeCalled = closeCalled.resolve
  })

  afterEach(async () => {
    held.resolve()
    try {
      await within(starting ?? Promise.resolve(), 'the end of the start', START_MS)
      await within(workbench?.close() ?? Promise.resolve(), 'the close of the workbench', STOP_MS)
      await within(seen.storage?.close() ?? Promise.resolve(), 'the last writes', STOP_MS)
    } finally {
      workbench = undefined
      starting = undefined
      blocker?.close()
      blocker = undefined
      rmSync(folder, { recursive: true, force: true })
    }
  }, 75_000)

  const options = (more: WorkbenchOptions): WorkbenchOptions => ({
    model: join(folder, 'workbench', 'model'),
    scripts: join(folder, 'workbench', 'scripts'),
    views: join(folder, 'views'),
    viewTypes: false,
    port: 0,
    hubPort: 0,
    secretsFile: join(folder, 'secrets.json'),
    log: () => undefined,
    // The first write stays in flight until the test releases it.
    onTaskWrite: () => {
      written.resolve()
      return held.promise
    },
    ...more,
  })

  const portInUse = async () => {
    const server = createServer()
    blocker = server
    await within(
      new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve)),
      'the listen of the blocker',
      LISTEN_MS,
    )
    return (server.address() as AddressInfo).port
  }

  /**
   * Waits for the close of the storage, and gives the state at a time when the held write blocks that close.
   */
  const atClose = async (end: Promise<unknown>, ms: number) => {
    await within(
      Promise.race([
        closeCalled.promise,
        end.then(() => {
          throw new Error('the workbench ended and did not close the task storage')
        }),
      ]),
      'the close of the storage',
      ms,
    )
    const hub = seen.hub?.status
    // Each step that does not wait for the storage runs before this resolves.
    await new Promise((resolve) => setImmediate(resolve))
    return { hub, laterHub: seen.hub?.status, events: [...seen.events] }
  }

  it('closes it in the stop before the hub stops, and waits for the newest facts', async () => {
    starting = startWorkbench(options({})).then((started) => {
      workbench = started
    })
    await within(starting, 'the start', START_MS)
    await within(written.promise, 'the first write', WRITE_MS)
    const input = (seen.hub as Hub).attach({ id: 'test', kind: 'input' })
    expect((await within(input.submit(hubInputs.rewind(0)), 'the rewind', INPUT_MS)).ok).toBe(true)
    expect(readFileSync(factsFile(), 'utf8')).toBe(textOf({ [C]: FACT }))

    const closing = (workbench as Workbench).close()
    workbench = undefined
    starting = closing
    expect(await atClose(closing, STOP_MS)).toEqual({ hub: 'running', laterHub: 'running', events: [] })
    held.resolve()
    await within(closing, 'the close', STOP_MS)
    expect(seen.events).toEqual(['storage closed', 'script host close'])
    expect(readFileSync(factsFile(), 'utf8')).toBe(textOf({}))
  })

  it.each([
    // The construct stops the hub before it gives the error of its port.
    ['the port of the hub is in use', 'stopped', async () => ({ hubPort: await portInUse() })],
    [
      'the construct manager fails',
      'running',
      () => {
        seen.fail = 'manager'
        return Promise.resolve({ product: join(folder, 'product', 'model') })
      },
    ],
    ['the tool server cannot start', 'running', async () => ({ toolPort: await portInUse() })],
    [
      'the agent subsystem fails',
      'running',
      () => {
        seen.fail = 'agent'
        return Promise.resolve({})
      },
    ],
    ['the port of the page is in use', 'running', async () => ({ port: await portInUse() })],
  ])('closes it and waits for its write when %s', async (_name, status, arrange) => {
    const more: WorkbenchOptions = await arrange()
    const end = startWorkbench(options(more)).then(
      (started) => {
        workbench = started
        return 'started'
      },
      () => 'failed',
    )
    starting = end
    expect(await atClose(end, START_MS)).toEqual({ hub: status, laterHub: status, events: [] })
    held.resolve()
    expect(await within(end, 'the failed start', STOP_MS)).toBe('failed')
    expect(seen.events).toEqual(['storage closed', 'script host close'])
    expect(readFileSync(factsFile(), 'utf8')).toBe(textOf({ [C]: FACT }))
  })
})
