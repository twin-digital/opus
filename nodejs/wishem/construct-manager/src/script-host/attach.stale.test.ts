import { createPackages, createStore, PACKAGES_FILES_ID, packagesInputs } from '@thrashplay/wishem-core'
import type { PackageRef } from '@thrashplay/wishem-core'
import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createHub, hubInputs } from '@thrashplay/wishem-hub'
import { createUpdate, createVersionLibrary } from '@thrashplay/wishem-update'
import type { ScriptLibrary, UpdatePart } from '@thrashplay/wishem-update'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { attachScriptHost } from './attach.js'
import type { AttachedScriptHost } from './attach.js'
import type { HostScanMessage, ScriptHost } from './host.js'

const PNG_REF: PackageRef = { side: 'workbench', name: 'png' }
const NO_FILES = { 'workbench/package.json': null, 'product/package.json': null, 'pnpm-lock.yaml': null }
const NO_VERSIONS = { workbench: {}, product: {} }
const DIGESTS: [number, string][] = [
  [1, 'one'],
  [2, 'two'],
  [3, 'nine'],
  [9, 'nine'],
]
const WAIT_MS = 3000

const open: AttachedScriptHost[] = []

afterEach(() => {
  for (const attached of open.splice(0)) {
    attached.close()
  }
})

/**
 * A real hub with the versions 1, 2, 3, and 9, and a fake host. `world.missing` and `world.switches` set the host,
 * `world.refused` holds the versions that the hub refuses, and `world.digest` is the digest of the code of the state.
 */
const build = async () => {
  const world = { missing: [] as string[], switches: true, refused: new Set<number>(), digest: 'one', pid: 1 }
  const sets = createVersionLibrary(
    new Map(DIGESTS.map(([version, digest]) => [version, { scripts: [], digests: {}, digest }])),
  )
  const library: ScriptLibrary = {
    get latest() {
      return sets.latest
    },
    get: (version) => (world.refused.has(version) ? undefined : sets.get(version)),
    add: (set) => sets.add(set),
  }
  const hub = createHub({
    subsystems: [
      createTime(),
      createPackages({ files: NO_FILES, installed: NO_VERSIONS }),
      ...createUpdate({ store: createStore(), library }),
    ],
  })
  const client = hub.attach({ id: 'client', kind: 'input' })
  hub.start()
  // The switch of the process is in the apply of its reload.
  const observer = hub.attach({ id: 'switch', kind: 'output' })
  observer.subscribe((event) => {
    if (event.type !== 'applied' || event.input.type !== 'update/reload' || !world.switches) {
      return
    }
    if ((event.input.payload as { version: number }).version === 9) {
      world.pid = 2
      world.missing = []
    }
  })
  let listener: (message: HostScanMessage) => void = () => undefined
  const scanned = vi.fn()
  const onLoaded = vi.fn()
  const noop = () => () => undefined
  const host = {
    state: 'running',
    get pid() {
      return world.pid
    },
    tasks: { running: 0, execute: () => Promise.resolve({ result: undefined }) },
    missingPackages: () => world.missing,
    restart: () =>
      Promise.resolve({ version: 9, digest: 'nine', changed: [], commit: () => undefined, abort: () => undefined }),
    reloadFromDigests: () => undefined,
    isCurrentScan: () => true,
    onScan: (next: (message: HostScanMessage) => void) => {
      listener = next
      return () => undefined
    },
    onWatchLine: noop,
    onDown: noop,
    onRefused: noop,
    scanned,
  } as unknown as ScriptHost
  const lines: string[] = []
  open.push(
    await attachScriptHost(hub, host, {
      onLine: (line) => lines.push(line),
      onLoaded,
      codeDigest: () => world.digest,
    }),
  )
  let scans = 0
  const scan = async (message: Omit<HostScanMessage, 'scan'>) => {
    scans += 1
    listener({ ...message, scan: scans })
    await vi.waitFor(
      () => {
        expect(scanned).toHaveBeenCalledTimes(scans)
      },
      { timeout: WAIT_MS },
    )
    return scanned.mock.calls.at(-1)?.[1] as unknown
  }
  /**
   * Applies an input with no effect on the code, so that the port reads the digest.
   */
  const apply = () => client.submit(timeInputs.setRunning(false))
  const storage = hub.attach({ id: PACKAGES_FILES_ID, kind: 'input' })
  const report = async (status: 'running' | 'installed', restart?: PackageRef[]) => {
    const install = status === 'running' ? { status } : { status, ...(restart === undefined ? {} : { restart }) }
    const result = await storage.submit(packagesInputs.report({ install, installed: NO_VERSIONS }))
    expect(result).toMatchObject({ ok: true })
  }
  const version = () => (client.read().update as UpdatePart).version
  return { world, hub, client, lines, onLoaded, scan, apply, report, version }
}

describe('a restart during an install', () => {
  it('reports a load after the report of the install, for a process that has the installed versions', async () => {
    const run = await build()
    await run.report('running')
    run.world.missing = ['png']
    await run.scan({ version: 2, digest: 'two', changed: [] })
    expect(run.onLoaded).not.toHaveBeenCalled()

    await run.report('installed', [PNG_REF])
    expect(run.onLoaded).toHaveBeenCalledOnce()

    await run.report('installed', [PNG_REF])
    expect(run.onLoaded).toHaveBeenCalledOnce()
  })

  it('reports no load for a process that started before the new version', async () => {
    const run = await build()
    await run.report('running')
    run.world.missing = ['png']
    await run.scan({ version: 2, digest: 'two', changed: [] })
    run.world.missing = ['png']

    await run.report('installed', [PNG_REF])
    expect(run.onLoaded).not.toHaveBeenCalled()
  })

  it('reports the load at the report of the install, after a rewind during the install', async () => {
    const run = await build()
    await run.report('installed')
    const position = run.hub.seq
    await run.report('running')
    run.world.missing = ['png']
    await run.scan({ version: 2, digest: 'two', changed: [] })

    await run.client.submit(hubInputs.rewind(position))
    await run.apply()
    expect(run.onLoaded).not.toHaveBeenCalled()

    await run.report('installed', [PNG_REF])
    expect(run.onLoaded).toHaveBeenCalledOnce()
  })

  it('reports no load for an install with no restart', async () => {
    const run = await build()
    await run.report('running')
    await run.report('installed', [PNG_REF])
    expect(run.onLoaded).not.toHaveBeenCalled()
  })
})

describe('a restart with no switch', () => {
  it('keeps the last load of the earlier process after a refused reload', async () => {
    const run = await build()
    await run.scan({ version: 2, digest: 'two', changed: [] })
    const position = run.hub.seq
    run.world.missing = ['png']
    run.world.switches = false
    run.world.refused.add(9)
    await run.scan({ changed: [], error: 'the load failed' })
    run.world.refused.delete(9)

    await run.client.submit(hubInputs.rewind(position))
    await run.apply()
    expect(run.version()).toBe(2)
  })

  it('answers the scan with the version of the earlier process, and keeps it, for undone code', async () => {
    const run = await build()
    await run.scan({ version: 2, digest: 'two', changed: [] })
    run.world.digest = 'two'
    await run.apply()
    const position = run.hub.seq
    run.world.digest = 'nine'
    await run.apply()
    run.world.digest = 'two'
    await run.client.submit(hubInputs.rewind(position))
    run.world.missing = ['png']
    run.world.switches = false

    const result = await run.scan({ version: 3, digest: 'nine', changed: [] })
    expect(result).toEqual({ ok: true, version: 3, changed: [] })
    expect(run.lines).toEqual([])

    run.world.digest = 'nine'
    await run.apply()
    expect(run.version()).toBe(3)
  })
})
