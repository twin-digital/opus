import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { codeInputs, createStore, storeInputs } from '@thrashplay/wishem-core'
import type { CodePart } from '@thrashplay/wishem-core'
import { createTime } from '@thrashplay/wishem-clock'
import { createHub, hubInputs } from '@thrashplay/wishem-hub'
import type { Port, SubmitResult } from '@thrashplay/wishem-hub'
import { ensurePackageFolders } from '@thrashplay/wishem-scripts/node'
import { createScriptLibrary, createUpdate, createVersionLibrary } from '@thrashplay/wishem-update'
import type { UpdatePart } from '@thrashplay/wishem-update'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { attachScriptHost } from './attach.js'
import { PNG, addPackage, makeLayout } from '../script-packages-support.js'
import type { LayoutPackage } from '../script-packages-support.js'
import {
  C1,
  RENAMES,
  SIDECAR,
  TITLE,
  collector,
  makeModel,
  startWorkbench,
  untilApplied,
  writeWhole,
} from './attach-test-support.js'
import type { Workbench } from './attach-test-support.js'
import type { HostScan, HostScanMessage, ScriptHost } from './host.js'
import { processesOf, untilNone } from './host-test-support.js'
import { alive, untilDead } from './test-support.js'

/**
 * The limit of one start of a script process: at least 3 times its expected time of less than 3 seconds.
 */
const START_MS = 9000
/**
 * The limit of one wait: a restart takes less than 4 seconds.
 */
const WAIT_MS = 15_000
const TEST_MS = 90_000
const HOOK_MS = 30_000

const RESTARTED = 'wishem: the workbench scripts started again in the process '
const FAILED = 'wishem: the workbench scripts did not start again: '

/**
 * A script that adds `add` to `renames`. Its task `generate` puts one byte, so that the byte service of a test holds it.
 */
const code = (add: string, head = ''): string => `${head}
const task = (handler) => Object.assign(handler, { [Symbol.for('wishem.task')]: { timeLimit: 60 } })
export default {
  changed: (props) => ({ renames: (props.renames ?? 0) + ${add} }),
  boom: () => {
    throw new Error('boom')
  },
  generate: task(async (_props, { bytes }) => {
    await bytes.put(new Uint8Array([1]), 'application/octet-stream')
    return {}
  }),
}
`

const pngCode = (add = 'bonus() + 4'): string => code(add, "import { bonus } from 'png'")

type Scan = HostScan & { submitted?: Promise<unknown> }

const deferred = () => {
  let resolve: () => void = () => undefined
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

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

describe('the restart of the workbench script process', () => {
  const benches: Workbench[] = []
  const roots: string[] = []
  const folders: string[] = []
  const releases: (() => void)[] = []

  afterEach(async () => {
    for (const release of releases.splice(0)) {
      release()
    }
    try {
      for (const bench of benches.splice(0)) {
        await bench.construct.close()
        await bench.host.close()
      }
      for (const root of roots) {
        expect(await untilNone(root, 9000)).toEqual([])
      }
    } finally {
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
      for (const folder of folders.splice(0)) {
        await rm(folder, { recursive: true, force: true })
      }
    }
  }, HOOK_MS)

  /**
   * Starts a workbench whose scripts folder is in a project with the packages.
   */
  const open = async (
    first: string,
    packages: readonly LayoutPackage[] = [],
    options: { code?: boolean; readPathsLimit?: number } = {},
  ) => {
    const root = await realpath(await mkdtemp(join(tmpdir(), 'wishem-attach-restart-')))
    roots.push(root)
    await makeLayout(root, packages)
    ensurePackageFolders(root)
    const scripts = join(root, 'workbench', 'scripts')
    await writeFile(join(scripts, 'AppBar.script.json'), SIDECAR)
    await writeFile(join(scripts, 'AppBar.ts'), first)
    const model = await makeModel()
    folders.push(model)

    const lines = collector<string>(WAIT_MS)
    const scans = collector<Scan>(WAIT_MS)
    const arrived = deferred()
    const released = deferred()
    releases.push(released.resolve)
    let restarts = 0
    let loads = 0
    // The mirror stands for the code storage: it writes the files of the part `code` to the disk.
    const files: CodePart = { 'scripts/AppBar.script.json': SIDECAR, 'scripts/AppBar.ts': first }
    const written: string[] = []
    let disk = first
    let gate = Promise.resolve()
    let writing = Promise.resolve()
    let onRewind: (() => void) | undefined
    const bench = await startWorkbench({
      ...(options.code === true ?
        {
          code: files,
          onHub: (hub) => {
            const watcher = hub.attach({ id: 'mirror', kind: 'output' })
            watcher.subscribe((event) => {
              if (event.type !== 'applied') {
                return
              }
              if (event.input.type === 'hub/rewind') {
                onRewind?.()
              } else if (event.input.type !== 'code/set-files') {
                return
              }
              const text = (watcher.read().code as CodePart)['scripts/AppBar.ts']
              if (text !== disk) {
                disk = text
                written.push(text)
                const held = gate
                writing = writing.then(() => held).then(() => writeWhole(join(scripts, 'AppBar.ts'), text))
              }
            })
          },
        }
      : {}),
      scripts,
      model,
      tasks: true,
      host: {
        startTimeoutMs: START_MS,
        ...(options.readPathsLimit === undefined ? {} : { readPathsLimit: options.readPathsLimit }),
        taskBytes: () =>
          Promise.resolve({
            put: async () => {
              arrived.resolve()
              await released.promise
              return 'sha256-fake'
            },
            get: () => Promise.resolve(undefined),
          }),
      },
      onLine: (line) => {
        lines.push(line)
      },
      attach: {
        onScan: (scan) => {
          scans.push(scan)
        },
        onRestart: () => {
          restarts += 1
        },
        onLoaded: () => {
          loads += 1
        },
      },
    })
    benches.push(bench)
    const { hub } = bench.construct
    const client = hub.attach({ id: 'client', kind: 'input' })

    const write = (text: string) => {
      disk = text
      return writeWhole(join(scripts, 'AppBar.ts'), text)
    }
    const part = () => client.read().update as UpdatePart
    const renames = () => fieldOf(client, RENAMES) ?? 0
    let titles = 0
    /**
     * Changes the title, and gives what the handler `changed` adds to `renames`.
     */
    const rename = async (): Promise<number> => {
      const before = renames() as number
      titles += 1
      const result = await client.submit(
        storeInputs().setField({ component: C1, field: TITLE, value: `title ${String(titles)}` }),
      )
      expect(result).toMatchObject({ ok: true })
      return (renames() as number) - before
    }
    const reloads = () =>
      hub
        .record()
        .filter((input) => input.type === 'update/reload')
        .map((input) => (input.payload as { version: number }).version)
    /**
     * Writes the code, and waits for the line of the load of the version.
     */
    const load = async (text: string, version: number) => {
      await write(text)
      await lines.until((line) => line === `wishem: the scripts are loaded again (version ${String(version)}): AppBar`)
    }
    /**
     * The first scan after the first `index` scans that matches, after its submit.
     */
    const scanAfter = async (index: number, matches: (scan: Scan) => boolean) => {
      const scan = await scans.until((candidate) => scans.items.indexOf(candidate) >= index && matches(candidate))
      await within(scan.submitted ?? Promise.resolve())
      return scan
    }
    return {
      root,
      bench,
      hub,
      client,
      host: bench.host,
      lines,
      scans,
      write,
      load,
      part,
      renames,
      rename,
      reloads,
      scanAfter,
      restarts: () => restarts,
      loads: () => loads,
      written,
      /**
       * Changes the code in the state, which the mirror writes, and waits for the line of the load of the version.
       */
      edit: async (text: string, version: number) => {
        const result = await client.submit(codeInputs('code').setFiles({ 'scripts/AppBar.ts': text }))
        expect(result).toMatchObject({ ok: true })
        await lines.until(
          (line) => line === `wishem: the scripts are loaded again (version ${String(version)}): AppBar`,
        )
      },
      /**
       * Holds each later write of the mirror until the function that it gives.
       */
      holdWrites: () => {
        const hold = deferred()
        releases.push(hold.resolve)
        gate = hold.promise
        return hold.resolve
      },
      onRewind: (listener: () => void) => {
        onRewind = listener
      },
      task: {
        start: async () => {
          const result = await client.submit({ type: 'update/send', payload: { component: C1, name: 'generate' } })
          expect(result).toMatchObject({ ok: true })
          await within(arrived.promise)
        },
        release: async () => {
          released.resolve()
          await untilApplied(hub, (input) => input.type === 'tasks/result', WAIT_MS)
        },
      },
    }
  }

  const fieldOf = (client: Port, id: string) =>
    (client.read().store as { entities: { components: { fields: Record<string, unknown> }[] }[] }).entities[0]
      ?.components[0]?.fields[id]

  const failedScan = (scan: Scan) => scan.error !== undefined

  const unchangedScan = (scan: Scan) => scan.error === undefined && scan.version === undefined

  const restartLines = (items: readonly string[]) => items.filter((line) => line.startsWith(RESTARTED))

  it(
    'starts a new process for an added package at the next version, and keeps it for the next change',
    async () => {
      const run = await open(code('1'))
      const { host } = run
      await run.load(code('2'), 2)
      await run.load(code('3'), 3)
      const old = host.pid
      await addPackage(run.root, PNG)
      await run.write(pngCode())

      await run.lines.until((line) => line === 'wishem: the scripts are loaded again (version 4): AppBar')
      expect(host.pid).not.toBe(old)
      expect(restartLines(run.lines.items)).toEqual([`${RESTARTED}${String(host.pid)} to load png.`])
      expect(run.lines.items.indexOf(`${RESTARTED}${String(host.pid)} to load png.`)).toBeLessThan(
        run.lines.items.indexOf('wishem: the scripts are loaded again (version 4): AppBar'),
      )
      expect(run.restarts()).toBe(1)
      expect(run.reloads()).toEqual([2, 3, 4])
      expect(run.part()).toMatchObject({ version: 4, reloadError: null })
      await untilDead([old], WAIT_MS)
      expect(alive(old)).toBe(false)
      expect(await run.rename()).toBe(11)

      const next = host.pid
      await run.load(pngCode('bonus()'), 5)
      expect(host.pid).toBe(next)
      expect(run.reloads()).toEqual([2, 3, 4, 5])
      expect(run.part().version).toBe(5)
      expect(await run.rename()).toBe(7)
      expect(run.restarts()).toBe(1)
    },
    TEST_MS,
  )

  it(
    'starts a new process at a save with the same text after a changed version, which imports it',
    async () => {
      const text = pngCode('bonus()')
      const run = await open(text, [PNG])
      const { host } = run
      expect(await run.rename()).toBe(7)
      const old = host.pid
      await rm(join(run.root, 'workbench', 'node_modules', 'png'))
      await addPackage(run.root, { ...PNG, version: '2.0.0', code: 'export const bonus = () => 20\n' })
      await run.write(text)

      await run.lines.until((line) => line === 'wishem: the scripts are loaded again (version 1)')
      expect(host.pid).not.toBe(old)
      expect(restartLines(run.lines.items)).toEqual([`${RESTARTED}${String(host.pid)} to load png.`])
      expect(run.restarts()).toBe(1)
      expect(run.reloads()).toEqual([1])
      expect(await run.rename()).toBe(20)
    },
    TEST_MS,
  )

  it(
    'starts a new process for a changed version when the process reads each package of the store',
    async () => {
      const text = pngCode('bonus()')
      const run = await open(text, [PNG], { readPathsLimit: 1 })
      const { host } = run
      expect(await run.rename()).toBe(7)
      const old = host.pid
      await rm(join(run.root, 'workbench', 'node_modules', 'png'))
      await addPackage(run.root, { ...PNG, version: '2.0.0', code: 'export const bonus = () => 20\n' })
      await run.write(text)

      await run.lines.until((line) => line === 'wishem: the scripts are loaded again (version 1)')
      expect(host.pid).not.toBe(old)
      expect(restartLines(run.lines.items)).toEqual([`${RESTARTED}${String(host.pid)} to load png.`])
      expect(run.restarts()).toBe(1)
      expect(await run.rename()).toBe(20)
    },
    TEST_MS,
  )

  it(
    'keeps the process and reports the load for a version that an install returns to that of the process',
    async () => {
      const text = pngCode('bonus()')
      const run = await open(text, [PNG])
      const { host } = run
      const old = host.pid
      const link = join(run.root, 'workbench', 'node_modules', 'png')
      await rm(link)
      await addPackage(run.root, { ...PNG, version: '2.0.0', code: 'export const bonus = () => 20\n' })
      await rm(link)
      await addPackage(run.root, PNG)
      const count = run.scans.items.length
      await run.write(text)

      await run.scanAfter(count, unchangedScan)
      expect(host.pid).toBe(old)
      expect(restartLines(run.lines.items)).toEqual([])
      expect(run.restarts()).toBe(0)
      expect(run.loads()).toBe(1)
    },
    TEST_MS,
  )

  it(
    'reports no load while a task runs, and reports the first load after the task',
    async () => {
      const run = await open(code('1'))
      await run.task.start()
      const during = run.scans.items.length
      await run.write(code('2'))

      await run.scanAfter(during, (scan) => scan.version === 2)
      expect(run.loads()).toBe(0)

      await run.task.release()
      const after = run.scans.items.length
      await run.write(code('3'))
      await run.scanAfter(after, (scan) => scan.version === 3)
      expect(run.loads()).toBe(1)
    },
    TEST_MS,
  )

  it(
    'keeps the process, submits nothing, and writes no line for a save with the same text',
    async () => {
      const run = await open(code('1'), [PNG])
      const { host } = run
      const old = host.pid
      const seq = run.hub.seq
      const printed = run.lines.items.length
      const count = run.scans.items.length
      await run.write(code('1'))

      await run.scanAfter(count, unchangedScan)
      expect(host.pid).toBe(old)
      expect(run.hub.seq).toBe(seq)
      expect(run.lines.items).toHaveLength(printed)
      expect(run.restarts()).toBe(0)
      // The old process still watches.
      await run.load(code('2'), 2)
    },
    TEST_MS,
  )

  it(
    'keeps the process while a task runs, and starts a new one at the first load after the task',
    async () => {
      const run = await open(code('1'))
      const { host } = run
      const old = host.pid
      await run.task.start()
      await addPackage(run.root, PNG)
      const count = run.scans.items.length
      await run.write(pngCode())

      await run.scanAfter(count, failedScan)
      expect(host.pid).toBe(old)
      expect(run.part().reloadError?.message).toBe(
        'AppBar.ts: the code file cannot be loaded: The package png was installed after the start of the workbench scripts. Restart the workbench to load png.',
      )
      expect(run.restarts()).toBe(0)

      await run.task.release()
      await run.write(pngCode())
      await run.lines.until((line) => line === 'wishem: the scripts are loaded again (version 2): AppBar')
      expect(host.pid).not.toBe(old)
      expect(run.restarts()).toBe(1)
      expect(run.part()).toMatchObject({ version: 2, reloadError: null })
      expect(await run.rename()).toBe(11)
    },
    TEST_MS,
  )

  it(
    'keeps the process while the part update holds a fault',
    async () => {
      const run = await open(code('1'))
      const { host } = run
      const old = host.pid
      await run.client.submit({ type: 'update/send', payload: { component: C1, name: 'boom' } })
      expect(run.part().fault).not.toBeNull()
      await addPackage(run.root, PNG)
      const count = run.scans.items.length
      await run.write(pngCode())

      await run.scanAfter(count, failedScan)
      expect(host.pid).toBe(old)
      expect(run.part().reloadError?.message).toContain('The package png was installed after the start')
      expect(restartLines(run.lines.items)).toEqual([])
      // No restart is tried.
      expect(run.lines.items.filter((line) => line.startsWith(FAILED))).toEqual([])
      expect(run.restarts()).toBe(0)
      expect(run.loads()).toBe(0)
    },
    TEST_MS,
  )

  it(
    'keeps the old process, prints the line, and submits the failed load when the new process does not start',
    async () => {
      const run = await open(code('1'))
      const { host } = run
      const old = host.pid
      await addPackage(run.root, PNG)
      const count = run.scans.items.length
      await run.write('export default {\n')

      await run.scanAfter(count, failedScan)
      const failure = await run.lines.until((line) => line.startsWith(FAILED))
      expect(failure).toContain('AppBar.ts: the code file cannot be loaded')
      expect(failure).toMatch(/[^.]\. The earlier process runs\.$/)
      expect(host.pid).toBe(old)
      expect(run.part().reloadError?.message).toContain('AppBar.ts: the code file cannot be loaded')
      expect(restartLines(run.lines.items)).toEqual([])
      expect(run.restarts()).toBe(0)
      expect(await run.rename()).toBe(1)
    },
    TEST_MS,
  )

  it(
    'rewinds across the restart, and refuses an input before the reload of the set of the new process',
    async () => {
      const run = await open(code('1'), [], { code: true })
      await run.edit(code('2'), 2)
      await run.edit(code('1', '// third'), 3)
      expect(await run.rename()).toBe(1)
      const position = run.hub.seq
      await addPackage(run.root, PNG)
      await run.edit(pngCode(), 4)
      expect(await run.rename()).toBe(11)
      expect(run.renames()).toBe(12)

      const release = run.holdWrites()
      const versions: number[] = []
      run.client.subscribe(() => {
        versions.push(run.part().version)
      })
      let early: Promise<SubmitResult> | undefined
      const titles: unknown[] = []
      // The mirror gets the rewind before the workbench, so this input comes before the reload.
      run.onRewind(() => {
        titles.push(fieldOf(run.client, TITLE), run.renames())
        early = run.client.submit(storeInputs().setField({ component: C1, field: TITLE, value: 'early' }))
      })
      const rewound = await run.client.submit(hubInputs.rewind(position))
      expect(rewound).toMatchObject({ ok: true })
      expect(titles).toEqual(['title 1', 1])
      expect(await early).toMatchObject({
        ok: false,
        reason: 'invalid',
        problems: [{ message: 'The version 3 of the scripts is not loaded in this process.' }],
      })
      await untilApplied(
        run.hub,
        (input) => input.type === 'update/reload' && input.seq > (rewound.ok ? rewound.seq : 0),
        WAIT_MS,
      )
      expect(run.part()).toMatchObject({ version: 4, reloadError: null })
      expect([...new Set(versions)]).toEqual([3, 4])
      expect(run.renames()).toBe(1)
      expect(fieldOf(run.client, TITLE)).toBe('title 1')
      expect(await run.rename()).toBe(11)

      release()
      await run.lines.until((line) => line === 'wishem: the scripts are loaded again (version 5): AppBar')
      expect(run.written.at(-1)).toBe(code('1', '// third'))
      expect(run.part().version).toBe(5)
      expect(await run.rename()).toBe(1)
      expect(run.restarts()).toBe(1)
    },
    TEST_MS,
  )

  it(
    'reloads the set of the new process after a rewind to a position with the code of the disk',
    async () => {
      const run = await open(code('1'), [], { code: true })
      await run.edit(code('2'), 2)
      await run.edit(code('1', '// third'), 3)
      expect(await run.rename()).toBe(1)
      await run.task.start()
      await addPackage(run.root, PNG)
      const count = run.scans.items.length
      await run.client.submit(codeInputs('code').setFiles({ 'scripts/AppBar.ts': pngCode() }))
      await run.scanAfter(count, failedScan)
      expect(run.part()).toMatchObject({ version: 3 })
      expect(run.part().reloadError).not.toBeNull()
      await run.task.release()
      const position = run.hub.seq

      await run.write(pngCode())
      await run.lines.until((line) => line === 'wishem: the scripts are loaded again (version 4): AppBar')
      expect(await run.rename()).toBe(11)
      expect(run.renames()).toBe(12)

      const writes = run.written.length
      const rewound = await run.client.submit(hubInputs.rewind(position))
      expect(rewound).toMatchObject({ ok: true })
      const reload = await untilApplied(
        run.hub,
        (input) => input.type === 'update/reload' && input.seq > (rewound.ok ? rewound.seq : 0),
        WAIT_MS,
      )
      expect(reload.payload).toMatchObject({ version: 4 })
      expect(run.part()).toMatchObject({ version: 4, reloadError: null })
      expect(run.renames()).toBe(1)
      expect(await run.rename()).toBe(11)
      expect(run.written).toHaveLength(writes)
    },
    TEST_MS,
  )
})

describe('a restart whose reload is refused (fake host)', () => {
  it('prints the line and submits the scan of the earlier process', async () => {
    const library = createScriptLibrary({ scripts: [], digests: {}, digest: 'one' })
    const hub = createHub({ subsystems: [createTime(), ...createUpdate({ store: createStore(), library })] })
    const client = hub.attach({ id: 'client', kind: 'input' })
    hub.start()
    let scan: (message: HostScanMessage) => void = () => undefined
    const scanned = vi.fn()
    const commit = vi.fn()
    const onRestart = vi.fn()
    const lines: string[] = []
    const noop = () => () => undefined
    const host = {
      state: 'running',
      pid: 1,
      tasks: { running: 0, execute: () => Promise.resolve({ result: undefined }) },
      missingPackages: () => ['png'],
      restart: () => Promise.resolve({ version: 9, digest: 'nine', changed: [], commit, abort: vi.fn() }),
      reloadFromDigests: () => undefined,
      isCurrentScan: () => true,
      onScan: (listener: (message: HostScanMessage) => void) => {
        scan = listener
        return () => undefined
      },
      onWatchLine: noop,
      onDown: noop,
      onRefused: noop,
      scanned,
    } as unknown as ScriptHost
    const attached = await attachScriptHost(hub, host, { onLine: (line) => lines.push(line), onRestart })
    try {
      scan({ scan: 1, changed: [], error: 'the load failed' })
      await vi.waitFor(
        () => {
          expect(scanned).toHaveBeenCalledOnce()
        },
        { timeout: WAIT_MS },
      )
      expect(commit).toHaveBeenCalledOnce()
      expect(onRestart).not.toHaveBeenCalled()
      expect(lines).toHaveLength(1)
      expect(lines[0]).toMatch(
        /^wishem: the workbench scripts did not start again: .*9.*\. The earlier process runs\.$/,
      )
      expect((client.read().update as UpdatePart).reloadError?.message).toBe('the load failed')
    } finally {
      attached.close()
    }
  })
})

describe('a scan during a restart (fake host)', () => {
  /**
   * Sends the scan 1, which starts a restart, and the scan 2 during it. Then calls `end`.
   */
  const open = async () => {
    const set = (digest: string) => ({ scripts: [], digests: {}, digest })
    const library = createVersionLibrary(
      new Map([
        [1, set('one')],
        [9, set('nine')],
      ]),
    )
    const hub = createHub({ subsystems: [createTime(), ...createUpdate({ store: createStore(), library })] })
    const client = hub.attach({ id: 'client', kind: 'input' })
    hub.start()
    let scan: (message: HostScanMessage) => void = () => undefined
    let resolve: () => void = () => undefined
    let reject: (error: Error) => void = () => undefined
    let switched = false
    const restarted = new Promise<void>((done, fail) => {
      resolve = done
      reject = fail
    })
    const restart = vi.fn(async () => {
      await restarted
      return { version: 9, digest: 'nine', changed: [], commit: vi.fn(), abort: vi.fn() }
    })
    const scanned = vi.fn()
    const lines: string[] = []
    const noop = () => () => undefined
    const host = {
      state: 'running',
      get pid() {
        return switched ? 2 : 1
      },
      tasks: { running: 0, execute: () => Promise.resolve({ result: undefined }) },
      missingPackages: () => (switched ? [] : ['png']),
      restart,
      reloadFromDigests: () => undefined,
      isCurrentScan: (n: number) => n > (switched ? 2 : 0),
      onScan: (listener: (message: HostScanMessage) => void) => {
        scan = listener
        return () => undefined
      },
      onWatchLine: noop,
      onDown: noop,
      onRefused: noop,
      scanned,
    } as unknown as ScriptHost
    const attached = await attachScriptHost(hub, host, { onLine: (line) => lines.push(line) })
    scan({ scan: 1, changed: [], error: 'first' })
    await vi.waitFor(
      () => {
        expect(restart).toHaveBeenCalled()
      },
      { timeout: WAIT_MS },
    )
    scan({ scan: 2, changed: [], error: 'second (old process)' })
    const end = async (error?: Error): Promise<void> => {
      if (error === undefined) {
        switched = true
        resolve()
      } else {
        reject(error)
      }
      await vi.waitFor(
        () => {
          expect(scanned).toHaveBeenCalledTimes(2)
        },
        { timeout: WAIT_MS },
      )
    }
    const part = () => client.read().update as UpdatePart
    return { hub, attached, lines, part, end }
  }

  it('submits nothing for the scan of the process that the restart retired', async () => {
    const run = await open()
    try {
      await run.end()
      expect(run.part()).toMatchObject({ version: 9, reloadError: null })
      const types = run.hub.record().map((input) => input.type)
      expect(types).toContain('update/reload')
      expect(types).not.toContain('update/reload-failed')
      expect(run.lines).toEqual([
        'wishem: the workbench scripts started again in the process 2 to load png.',
        'wishem: the scripts are loaded again (version 9)',
      ])
    } finally {
      run.attached.close()
    }
  })

  it('submits the scan after a restart that fails', async () => {
    const run = await open()
    try {
      await run.end(new Error('no start'))
      expect(run.part().reloadError?.message).toBe('second (old process)')
    } finally {
      run.attached.close()
    }
  })
})
