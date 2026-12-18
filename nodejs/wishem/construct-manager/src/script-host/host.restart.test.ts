import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ensurePackageFolders } from '@thrashplay/wishem-scripts/node'
import type { TaskEntry, UpdatePart } from '@thrashplay/wishem-update'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PNG, addPackage, makeLayout } from '../script-packages-support.js'
import { collector, writeWhole } from './attach-test-support.js'
import {
  C1,
  E1,
  MODEL,
  SIDECAR,
  context,
  input,
  makeScripts,
  processesOf,
  send,
  untilNone,
} from './host-test-support.js'
import { recordingLimitTimer } from '../limit-timer-support.js'
import { startScriptHost } from './host.js'
import type { HostScanMessage, ScriptHost, ScriptHostOptions } from './host.js'
import { alive, untilDead } from './test-support.js'

/**
 * The limit of one start of a script process: at least 3 times its expected time of less than 3 seconds.
 */
const START_MS = 9000
/**
 * The limit of one wait for a scan, a task, or the end of a process: shorter than the limit of a test.
 */
const WAIT_MS = 10_000
const TEST_MS = 60_000
/**
 * The limit of one wait for a restart that passes the start limit.
 */
const RESTART_MS = 30_000
const HOOK_MS = 30_000

const code = (count: number): string => `export default { go: () => ({ count: ${String(count)} }) }\n`

const pngCode = (add: number): string =>
  `import { bonus } from 'png'\nexport default { go: () => ({ count: bonus() + ${String(add)} }) }\n`

const BROKEN = 'export default {\n'

/**
 * A script whose load never ends. It holds a new process before `ready`.
 */
const HELD = `console.log('held')\nawait new Promise(() => {})\n${code(2)}`

/**
 * A script whose load ends its process.
 */
const EXITS = `process.exit(3)\n${code(2)}`

/**
 * A task that puts one byte, so that the byte service of the test holds it, and gives the PID of its process.
 */
const TASK_CODE = `
const task = (handler) => Object.assign(handler, { [Symbol.for('wishem.task')]: { timeLimit: 20 } })
export default {
  generate: task(async (_props, { bytes }) => {
    await bytes.put(new Uint8Array([1]), 'application/octet-stream')
    return { count: process.pid }
  }),
}
`

const within = async <T>(promise: Promise<T>, limitMs = WAIT_MS): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`no result in ${String(limitMs)} ms`))
        }, limitMs)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

const deferred = () => {
  let resolve: () => void = () => undefined
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

describe('the restart of the script host', () => {
  const hosts: ScriptHost[] = []
  const roots: string[] = []

  afterEach(async () => {
    try {
      for (const host of hosts) {
        await host.close()
      }
      for (const root of roots) {
        expect(await untilNone(root, 9000)).toEqual([])
      }
    } finally {
      hosts.splice(0)
      for (const root of roots.splice(0)) {
        for (const pid of processesOf(root)) {
          try {
            process.kill(pid, 'SIGKILL')
          } catch {
            // The process is gone.
          }
        }
        await rm(root, { recursive: true, force: true })
      }
    }
  }, HOOK_MS)

  /**
   * A layout with the workbench script `Widget`.
   */
  const layout = async (text: string) => {
    const root = await realpath(await mkdtemp(join(tmpdir(), 'wishem-host-restart-')))
    roots.push(root)
    await makeLayout(root, [])
    ensurePackageFolders(root)
    const folder = join(root, 'workbench', 'scripts')
    await writeFile(join(folder, 'Widget.script.json'), SIDECAR)
    await writeFile(join(folder, 'Widget.ts'), text)
    const write = (next: string) => writeWhole(join(folder, 'Widget.ts'), next)
    return { root, folder, write }
  }

  const open = async (folder: string, options: Partial<ScriptHostOptions> = {}, defaultLimit = false) => {
    const lines: string[] = []
    const host = await startScriptHost({
      folder,
      ...(defaultLimit ? {} : { startTimeoutMs: START_MS }),
      onLine: (line) => lines.push(line),
      ...options,
    })
    hosts.push(host)
    const scans = collector<HostScanMessage>(WAIT_MS)
    host.onScan((scan) => {
      scans.push(scan)
    })
    const watched = collector<string>(WAIT_MS)
    host.onWatchLine((line) => {
      watched.push(line)
    })
    let part: UpdatePart = host.update.apply(host.update.initial, input('update/start'), context())
    const reload = (to: { version?: number; digest?: string }): UpdatePart => {
      part = host.update.apply(part, input('update/reload', { version: to.version, digest: to.digest }), context())
      return part
    }
    /**
     * Runs the handler `go` and gives the value that it writes.
     */
    const go = (): unknown => {
      const [write] = host.update.apply(part, send('go'), context()).writes
      return write.type === 'set-field' ? write.payload.value : write
    }
    /**
     * Waits for the scan of the version, applies its reload, and answers it.
     */
    const take = async (version: number) => {
      const scan = await scans.until((candidate) => candidate.version === version)
      reload(scan)
      host.scanned(scan.scan, { ok: true, version, changed: scan.changed })
      return scan
    }
    const failedLoad = () => scans.until((candidate) => candidate.error !== undefined)
    /**
     * Sets the part with no call of the proxy, as a rewind to a checkpoint does.
     */
    const restore = (earlier: UpdatePart): void => {
      part = earlier
    }
    const restart = () => host.restart(part.version)
    return { host, lines, scans, watched, reload, go, take, failedLoad, restore, restart, part: () => part }
  }

  it(
    'names an added package and a changed version as missing',
    async () => {
      const { root, folder } = await layout(code(1))
      await addPackage(root, PNG)
      const { host } = await open(folder)
      expect(host.missingPackages()).toEqual([])
      await addPackage(root, { name: 'extra', side: 'workbench', code: 'export default 1\n' })
      expect(host.missingPackages()).toEqual(['extra'])
      await rm(join(root, 'workbench', 'node_modules', 'png'))
      await addPackage(root, { ...PNG, version: '2.0.0' })
      expect(host.missingPackages()).toEqual(['extra', 'png'])
    },
    TEST_MS,
  )

  const PNG_2 = { ...PNG, version: '2.0.0', code: 'export const bonus = () => 20\n' }

  it.each([
    { reads: 'each package of the store', options: { readPathsLimit: 1 }, extra: [] },
    {
      reads: 'the slot of the new version',
      options: {},
      extra: [
        { ...PNG_2, side: undefined },
        { name: 'user', side: 'workbench' as const, code: 'export default 1\n', imports: ['png'] },
      ],
    },
  ])(
    'names a changed version as missing when the process reads $reads, and a new process loads it',
    async ({ options, extra }) => {
      const { root, folder, write } = await layout(pngCode(0))
      for (const entry of extra) {
        await addPackage(root, entry, [PNG_2])
      }
      await addPackage(root, PNG)
      const run = await open(folder, options)
      const { host } = run
      expect(run.go()).toBe(7)
      await rm(join(root, 'workbench', 'node_modules', 'png'))
      await addPackage(root, PNG_2)

      // A load in the same process keeps the earlier version.
      await write(pngCode(1))
      await run.take(2)
      expect(run.go()).toBe(8)
      expect(host.missingPackages()).toEqual(['png'])

      const next = await run.restart()
      run.reload(next)
      next.commit()
      expect(run.go()).toBe(21)
      expect(host.missingPackages()).toEqual([])
    },
    TEST_MS,
  )

  const CRC = { name: 'crc', side: 'workbench' as const, code: 'export default 1\n' }

  /**
   * Starts with `png`, so that the process reads each slot. Adds `crc` 1.0.0, takes the scan of a script change, and then changes `crc` to 2.0.0.
   * The scan of the first change is the only point that records the base: no call of `missingPackages()` before.
   */
  const changeAfterScan = async () => {
    const { root, folder, write } = await layout(code(1))
    await addPackage(root, PNG)
    const run = await open(folder, { readPathsLimit: 1 })
    await addPackage(root, CRC)
    await write(code(2))
    await run.take(2)
    await rm(join(root, 'workbench', 'node_modules', 'crc'))
    await addPackage(root, { ...CRC, version: '2.0.0' })
    return run
  }

  it(
    'takes the base version of a package that an install added from the scan of the process',
    async () => {
      const { host } = await changeAfterScan()
      expect(host.missingPackages()).toEqual(['crc'])
    },
    TEST_MS,
  )

  it(
    'gives a new process its own base versions',
    async () => {
      const run = await changeAfterScan()
      const next = await run.restart()
      run.reload(next)
      next.commit()
      expect(run.host.missingPackages()).toEqual([])
    },
    TEST_MS,
  )

  it(
    'names no missing package for a folder that is not in a project',
    async () => {
      const folder = await realpath(await makeScripts(code(1)))
      roots.push(folder)
      const { host } = await open(folder)
      expect(host.missingPackages()).toEqual([])
    },
    TEST_MS,
  )

  it(
    'starts a new process at the next version, which runs the new code and watches the folder',
    async () => {
      const { root, folder, write } = await layout(code(1))
      const run = await open(folder)
      const { host } = run
      await write(code(2))
      await run.take(2)
      await addPackage(root, PNG)
      await write(pngCode(0))
      const failed = await run.failedLoad()
      expect(failed.error).toContain('The package png was installed after the start')
      expect(host.isCurrentScan(failed.scan)).toBe(true)
      expect(host.reloadFromDigests(2)).toBeUndefined()

      const old = host.pid
      const next = await run.restart()
      expect(next).toMatchObject({ version: 3, changed: ['Widget'] })
      expect(host.pid).toBe(old)
      run.reload(next)
      next.commit()
      expect(host.pid).not.toBe(old)
      expect(host.isCurrentScan(failed.scan)).toBe(false)
      expect(run.part()).toMatchObject({ version: 3, digest: next.digest })
      await untilDead([old], WAIT_MS)
      expect(alive(old)).toBe(false)
      expect(run.go()).toBe(7)
      expect(host.missingPackages()).toEqual([])
      expect(host.reloadFromDigests(2)).toEqual({ version: 3, digest: next.digest, changed: ['Widget'] })
      expect(host.reloadFromDigests(3)).toBeUndefined()

      await write(pngCode(1))
      const scan = await run.take(4)
      expect(host.isCurrentScan(scan.scan)).toBe(true)
      expect(run.go()).toBe(8)
      await run.watched.until((line) => line === 'the scripts are loaded again (version 4): Widget')
      expect(host.reloadFromDigests(2)).toEqual({ version: 4, digest: scan.digest, changed: ['Widget'] })
    },
    TEST_MS,
  )

  it(
    'gives the next change a new version after a restart with the set of an earlier version',
    async () => {
      const { folder, write } = await layout(code(1))
      const run = await open(folder)
      const { host } = run
      const first = run.part().digest
      await write(code(2))
      // No answer to the scan holds the watch of the old process, so it adds no version for the next write.
      const second = await run.scans.until((scan) => scan.version === 2)
      run.reload(second)
      await write(code(1))

      const next = await run.restart()
      expect(next).toMatchObject({ version: 1, digest: first, changed: ['Widget'] })
      run.reload(next)
      next.commit()
      expect(run.go()).toBe(1)
      expect(host.reloadFromDigests(1)).toBeUndefined()

      await write(code(3))
      await run.take(3)
      expect(run.go()).toBe(3)
      await write(code(4))
      await run.take(4)
      expect(run.go()).toBe(4)
    },
    TEST_MS,
  )

  it(
    'rejects when the new process cannot load the scripts, and keeps the old process',
    async () => {
      const { root, folder, write } = await layout(code(1))
      const run = await open(folder)
      const { host } = run
      await write(BROKEN)
      await run.failedLoad()
      const old = host.pid
      await expect(run.restart()).rejects.toThrow('Widget.ts: the code file cannot be loaded')
      expect(host.pid).toBe(old)
      expect(run.go()).toBe(1)
      await untilCount(root, 1)
      await expect(run.restart()).rejects.toThrow('Widget.ts')
    },
    TEST_MS,
  )

  it(
    'compares with the version of the part after a rewind that calls the proxy for no input',
    async () => {
      const { folder, write } = await layout(code(1))
      const run = await open(folder)
      const { host } = run
      const first = run.part()
      await write(code(2))
      await run.take(2)
      run.restore(first)

      const next = await run.restart()
      expect(next).toMatchObject({ version: 2, changed: ['Widget'] })
      run.reload(next)
      next.commit()
      expect(host.reloadFromDigests(1)).toMatchObject({ version: 2, changed: ['Widget'] })
      expect(run.go()).toBe(2)
    },
    TEST_MS,
  )

  /**
   * Writes `text` so that only a new process loads it: the scan with no answer holds the watch of the old process.
   */
  const writeForNewProcess = async (
    run: Awaited<ReturnType<typeof open>>,
    write: (text: string) => Promise<void>,
    text: string,
  ): Promise<void> => {
    await write(code(2))
    await run.scans.until((scan) => scan.version === 2)
    await write(text)
  }

  it(
    'rejects when the new process passes the start limit, and keeps the old process',
    async () => {
      const { root, folder, write } = await layout(code(1))
      const timer = recordingLimitTimer()
      const run = await open(folder, { limitTimer: timer }, true)
      const { host } = run
      await writeForNewProcess(run, write, HELD)
      const old = host.pid
      const restarting = within(run.restart(), RESTART_MS)
      const rejected = expect(restarting).rejects.toThrow('the script process did not start in 20 seconds')
      await vi.waitFor(
        () => {
          expect(run.lines).toContain('held')
        },
        { timeout: WAIT_MS },
      )
      await within(timer.pending(20_000), WAIT_MS)
      timer.fire(20_000)
      await rejected
      expect(host.pid).toBe(old)
      expect(run.go()).toBe(1)
      await untilCount(root, 1)
    },
    TEST_MS,
  )

  it(
    'rejects when the new process ends before ready, and keeps the old process',
    async () => {
      const { root, folder, write } = await layout(code(1))
      const run = await open(folder)
      const { host } = run
      await writeForNewProcess(run, write, EXITS)
      const old = host.pid
      await expect(within(run.restart(), RESTART_MS)).rejects.toThrow('the script process ended before it started')
      expect(host.pid).toBe(old)
      expect(run.go()).toBe(1)
      await untilCount(root, 1)
    },
    TEST_MS,
  )

  it(
    'keeps the old process after a refused reload and abort',
    async () => {
      const { root, folder, write } = await layout(code(1))
      const run = await open(folder)
      const { host } = run
      await write(code(2))
      await run.scans.until((scan) => scan.version === 2)
      const old = host.pid

      const next = await run.restart()
      await expect(run.restart()).rejects.toThrow('A restart of the workbench script process runs.')
      expect(() => run.reload({ version: next.version, digest: 'other' })).toThrow()
      next.abort()
      expect(host.pid).toBe(old)
      expect(run.go()).toBe(1)
      await untilCount(root, 1)

      const again = await run.restart()
      again.abort()
      run.reload({ version: 2, digest: again.digest })
      expect(host.pid).toBe(old)
      expect(run.go()).toBe(2)
      await untilCount(root, 1)
    },
    TEST_MS,
  )

  it(
    'prints the warning of the read paths at each start',
    async () => {
      const { root, folder } = await layout(code(1))
      await addPackage(root, PNG)
      const warnings: string[] = []
      const run = await open(folder, { readPathsLimit: 1, onWarning: (line) => warnings.push(line) })
      const { host } = run
      expect(warnings).toHaveLength(1)
      const next = await run.restart()
      next.abort()
      expect(warnings).toEqual([warnings[0], warnings[0]])
      expect(host.missingPackages()).toEqual([])
    },
    TEST_MS,
  )

  it(
    'runs a task of the old task process to its end, and each later task in a new one',
    async () => {
      const { folder } = await layout(TASK_CODE)
      const arrived = deferred()
      const released = deferred()
      let puts = 0
      const run = await open(folder, {
        taskBytes: () =>
          Promise.resolve({
            put: async () => {
              puts += 1
              if (puts === 1) {
                arrived.resolve()
                await released.promise
              }
              return 'sha256-fake'
            },
            get: () => Promise.resolve(undefined),
          }),
      })
      const { host } = run
      const digest = run.part().digest
      const task = () => {
        const mark: TaskEntry = {
          entity: E1,
          script: 'Widget',
          event: { type: 'generate', values: {} },
          props: {},
          version: 1,
          digest,
          timeLimit: 20,
          seq: 1,
          path: [C1],
          pending: [],
          cycle: null,
          status: 'working',
          error: null,
          progress: null,
          made: null,
          outOfDate: false,
        }
        return host.tasks.execute(
          { component: C1, mark, state: { store: MODEL } },
          new AbortController().signal,
          () => undefined,
        )
      }
      const held = task()
      await within(arrived.promise)
      expect(host.tasks.running).toBe(1)

      const next = await run.restart()
      run.reload(next)
      next.commit()
      const later = (await within(task())) as { result: { count: number } }
      expect(host.tasks.running).toBe(1)
      released.resolve()
      const first = (await within(held)) as { result: { count: number } }
      expect(later.result.count).not.toBe(first.result.count)
      expect(host.tasks.running).toBe(0)
      await untilDead([first.result.count], WAIT_MS)
      expect(alive(first.result.count)).toBe(false)
      expect(alive(later.result.count)).toBe(true)
    },
    TEST_MS,
  )

  /**
   * A `holdStart` that holds only the second start, which is the restart.
   */
  const holdRestart = () => {
    const forked = deferred()
    const released = deferred()
    let starts = 0
    const holdStart = {
      then: (resolve: () => void) => {
        starts += 1
        if (starts === 1) {
          resolve()
          return
        }
        forked.resolve()
        void released.promise.then(resolve)
      },
    } as unknown as Promise<void>
    return { holdStart, forked: forked.promise, release: released.resolve }
  }

  it(
    'abandons the restart when the old process ends during it',
    async () => {
      const { root, folder } = await layout(code(1))
      const hold = holdRestart()
      const run = await open(folder, { holdStart: hold.holdStart })
      const { host } = run
      const down = deferred()
      host.onDown(down.resolve)
      const restarted = run.restart()
      const outcome = expect(restarted).rejects.toThrow('The workbench script process is not running.')
      await within(hold.forked)
      process.kill(host.pid, 'SIGKILL')
      await within(down.promise)
      hold.release()
      await within(outcome)
      await untilCount(root, 0)
    },
    TEST_MS,
  )

  it(
    'leaves no process when the host closes during a restart',
    async () => {
      const { root, folder } = await layout(code(1))
      const hold = holdRestart()
      const run = await open(folder, { holdStart: hold.holdStart })
      const { host } = run
      const outcome = expect(run.restart()).rejects.toThrow('closed')
      await within(hold.forked)
      const closed = host.close()
      hold.release()
      await within(outcome)
      await within(closed)
      await untilCount(root, 0)
    },
    TEST_MS,
  )

  /**
   * Waits until `count` processes of the layout stay.
   */
  const untilCount = async (root: string, count: number): Promise<void> => {
    await expect.poll(() => processesOf(root).length, { timeout: WAIT_MS, interval: 100 }).toBe(count)
  }
})
