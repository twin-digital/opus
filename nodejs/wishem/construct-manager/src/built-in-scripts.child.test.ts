import { cpSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { TaskBytes } from '@thrashplay/wishem-scripts'
import { readScriptDigests } from '@thrashplay/wishem-scripts/node'
import type { TaskOutcome, TaskRequest } from '@thrashplay/wishem-update'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startScriptHost } from './script-host/host.js'
import type { HostScanMessage, ScriptHost, ScriptHostOptions } from './script-host/host.js'
import { HANDLERS, context, input, makeScripts, untilNone } from './script-host/host-test-support.js'
import { copyTaskScripts, requestOf, within } from './task-process-support.js'
import { startTaskProcess } from './task-process.js'
import type { TaskProcess } from './task-process.js'

const STAGES = realpathSync(fileURLToPath(new URL('../../image-pipeline/stages', import.meta.url)))
const WISHEM = fileURLToPath(new URL('../..', import.meta.url))
const HASH = 'sha256-picture-of-the-file'
const SECRET = 'secret-of-the-built-in-test-77d2'
const FILE_PROBLEM = 'File: the name is the name of a script that comes with Wishem'
const PIPELINE_PROBLEM = 'Pipeline: the name is the name of a script that comes with Wishem'

/**
 * Bytes in memory: each put gets the hash of its place in the list.
 */
const memoryBytes = () => {
  const held = new Map<string, Uint8Array>([[HASH, new Uint8Array([1, 2, 3])]])
  const bytes: TaskBytes = {
    put: (data) => {
      const same = [...held].find(([, value]) => Buffer.from(value).equals(data))
      const hash = same?.[0] ?? `sha256-${String(held.size)}`
      held.set(hash, data)
      return Promise.resolve(hash)
    },
    get: (hash) => Promise.resolve(held.get(hash)),
  }
  return () => Promise.resolve(bytes)
}

const execute = async (tasks: TaskProcess, request: TaskRequest): Promise<TaskOutcome> =>
  within(
    tasks.execute(request, new AbortController().signal, () => undefined),
    15_000,
  )

const fileResult = {
  result: expect.objectContaining({ output: [{ image: HASH, notes: { run: 1, number: 1 } }] }) as object,
}

/**
 * Copies the package of the stage types to `node_modules` of `root`, with links to its dependencies.
 */
const installStages = (root: string): string => {
  const scope = join(root, 'node_modules', '@thrashplay')
  const installed = join(scope, 'wishem-image-pipeline')
  mkdirSync(installed, { recursive: true })
  cpSync(join(WISHEM, 'image-pipeline', 'package.json'), join(installed, 'package.json'))
  cpSync(STAGES, join(installed, 'stages'), { recursive: true })
  for (const name of ['core', 'hub', 'scripts']) {
    symlinkSync(join(WISHEM, name), join(scope, `wishem-${name}`), 'junction')
  }
  return join(installed, 'stages')
}

describe.each([
  ['in the checkout', () => STAGES],
  ['in a node_modules folder', installStages],
])('a task of a built-in script under the permission model, with the stages %s', (_place, stagesIn) => {
  let folder = ''
  let outside = ''
  let install = ''
  let stages = ''
  let tasks: TaskProcess

  beforeEach(() => {
    folder = copyTaskScripts()
    outside = realpathSync(mkdtempSync(join(tmpdir(), 'wishem-built-in-outside-')))
    writeFileSync(join(outside, 'secret.txt'), SECRET)
    install = realpathSync(mkdtempSync(join(tmpdir(), 'wishem-scripts-load-')))
    stages = stagesIn(install)
    tasks = startTaskProcess({ folder, builtInScripts: stages, bytes: memoryBytes(), onLine: () => undefined })
  })

  afterEach(async () => {
    await within(tasks.close(), 10_000)
    expect(await untilNone(folder, 9000)).toEqual([])
    rmSync(folder, { recursive: true, force: true })
    rmSync(outside, { recursive: true, force: true })
    rmSync(install, { recursive: true, force: true })
  }, 30_000)

  it('loads the stage File and ends with a result', async () => {
    expect(await execute(tasks, await requestOf(folder, 'run', { file: HASH }, 1, 'File'))).toEqual(fileResult)
  }, 60_000)

  it('loads the helper of the script Pipeline and the packages that it needs', async () => {
    const outcome = await execute(tasks, await requestOf(folder, 'run', {}, 1, 'Pipeline'))
    expect(outcome).toEqual({ result: expect.objectContaining({ pushed: expect.any(String) as string }) as object })
  }, 60_000)

  it('reads the package folder of the built-in folder, and no file outside', async () => {
    const read = async (path: string) => execute(tasks, await requestOf(folder, 'read', { path }))
    expect(await read(join(stages, '..', 'package.json'))).toEqual({
      result: { text: expect.stringContaining('wishem-image-pipeline') as string },
    })
    const refused = await read(join(outside, 'secret.txt'))
    expect(refused).toEqual({ error: expect.stringContaining('ERR_ACCESS_DENIED') as string })
    expect(JSON.stringify(refused)).not.toContain(SECRET)
  }, 60_000)

  it('writes no file into the built-in folder', async () => {
    const path = join(stages, 'written.txt')
    try {
      const outcome = await execute(tasks, await requestOf(folder, 'write', { path }))
      expect(outcome).toEqual({ error: expect.stringContaining('ERR_ACCESS_DENIED') as string })
      expect(existsSync(path)).toBe(false)
    } finally {
      rmSync(path, { force: true })
    }
  }, 60_000)
})

describe('the script host with a built-in scripts folder', () => {
  const hosts: ScriptHost[] = []
  const folders: string[] = []

  afterEach(async () => {
    for (const host of hosts.splice(0)) {
      await within(host.close(), 15_000)
    }
    for (const folder of folders.splice(0)) {
      expect(await untilNone(folder, 9000)).toEqual([])
      rmSync(folder, { recursive: true, force: true })
    }
  }, 40_000)

  const clashingScript = (folder: string, name: string) => {
    writeFileSync(
      join(folder, `${name}.script.json`),
      JSON.stringify({ componentType: 'ct_99999999-9999-4999-8999-999999999999', props: {} }),
    )
    writeFileSync(join(folder, `${name}.ts`), 'export default {}\n')
  }

  const open = async (clash: boolean, options: Partial<ScriptHostOptions> = {}) => {
    const folder = await makeScripts()
    folders.push(folder)
    if (clash) {
      clashingScript(folder, 'File')
    }
    const lines: string[] = []
    const host = await within(
      startScriptHost({
        folder,
        builtInScripts: STAGES,
        taskBytes: memoryBytes(),
        onLine: (line) => lines.push(line),
        ...options,
      }),
      30_000,
    )
    hosts.push(host)
    return { host, folder, lines }
  }

  const waitForLines = (lines: readonly string[], line: string, count: number) =>
    vi.waitFor(
      () => {
        expect(lines.filter((each) => each === line)).toHaveLength(count)
      },
      { timeout: 15_000 },
    )

  it('gives the problem of a script of the folder, and runs the script of Wishem', async () => {
    const { host, folder, lines } = await open(true)
    await waitForLines(lines, FILE_PROBLEM, 1)
    expect(await execute(host.tasks, await requestOf(folder, 'run', { file: HASH }, 1, 'File'))).toEqual(fileResult)
  }, 90_000)

  it('keeps the built-in scripts in a new script process and a new task process', async () => {
    const { host, folder, lines } = await open(true)
    const started = host.update.apply(host.update.initial, input('update/start'), context())
    const restarted = await within(host.restart(1), 30_000)
    const { version, digest, changed } = restarted
    expect(changed).toEqual([])
    // The proxy switches to the new process at the apply of the reload.
    host.update.apply(started, input('update/reload', { version, digest, changed }), context())
    restarted.commit()
    await waitForLines(lines, FILE_PROBLEM, 2)
    expect(await execute(host.tasks, await requestOf(folder, 'run', { file: HASH }, 1, 'File'))).toEqual(fileResult)
  }, 120_000)

  /**
   * Answers each scan of the watch as it comes, so that the watch continues. Gives the scans.
   */
  const answerScans = (host: ScriptHost, apply: (scan: HostScanMessage) => void = () => undefined) => {
    const scans: HostScanMessage[] = []
    host.onScan((scan) => {
      scans.push(scan)
      apply(scan)
      host.scanned(scan.scan, { ok: true, version: scan.version, changed: scan.changed } as never)
    })
    return scans
  }

  it('keeps the built-in scripts in a scan of the watch, and gives a new problem', async () => {
    const { host, folder, lines } = await open(false)
    const scans = answerScans(host)
    writeFileSync(join(folder, 'Widget.ts'), `${HANDLERS}\n// a save\n`)
    await vi.waitFor(
      () => {
        expect(scans).toContainEqual(expect.objectContaining({ version: 2, changed: ['Widget'] }))
      },
      { timeout: 15_000 },
    )
    clashingScript(folder, 'Pipeline')
    await waitForLines(lines, PIPELINE_PROBLEM, 1)
  }, 90_000)

  /**
   * Starts the scripts, does `save`, and applies the reload of each scan until the host holds the digest of the saved
   * folder. A scan can read a save in progress and give an error. Gives the digest.
   */
  const digestAfter = async (host: ScriptHost, folder: string, save: () => void): Promise<string> => {
    let state = host.update.apply(host.update.initial, input('update/start'), context())
    answerScans(host, ({ version, digest, changed }) => {
      if (version !== undefined) {
        state = host.update.apply(state, input('update/reload', { version, digest, changed }), context())
      }
    })
    save()
    const saved = await readScriptDigests(folder, { builtInScripts: STAGES })
    await vi.waitFor(
      () => {
        expect(state.digest).toBe(saved.digest)
      },
      { timeout: 15_000 },
    )
    return state.digest
  }

  const expectBothRun = async (host: ScriptHost, folder: string, digest: string) => {
    const run = async (script: string, type: string, props: Record<string, string>) => {
      const request = await requestOf(folder, type, props, 1, script)
      return execute(host.tasks, { ...request, mark: { ...request.mark, digest } })
    }
    expect(await run('File', 'run', { file: HASH })).toEqual(fileResult)
    expect(await run('Widget', 'reset', {})).toEqual({ result: { title: 'reset' } })
  }

  it('runs each task after a save that adds a clashing script', async () => {
    const { host, folder } = await open(false)
    const digest = await digestAfter(host, folder, () => {
      clashingScript(folder, 'File')
    })
    await expectBothRun(host, folder, digest)
  }, 120_000)

  it('runs each task after a save that removes a clashing script', async () => {
    const { host, folder } = await open(true)
    const digest = await digestAfter(host, folder, () => {
      rmSync(join(folder, 'File.script.json'))
      rmSync(join(folder, 'File.ts'))
    })
    await expectBothRun(host, folder, digest)
  }, 120_000)
})
