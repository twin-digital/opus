import * as fs from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { ScriptSet } from '@thrashplay/wishem-scripts'
import { loadScriptSet } from '@thrashplay/wishem-scripts/node'
import type { ReloadResult, ScriptsPort } from '@thrashplay/wishem-update'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { watchProductScripts } from './watch-product-scripts.js'
import type { ScriptsScan } from './watch-product-scripts.js'

interface FakeWatch {
  options: { quietMs?: number; onChange: (files: readonly string[]) => void; onError: (error: unknown) => void }
  close: ReturnType<typeof vi.fn>
}

const hoisted = vi.hoisted(() => ({
  watches: [] as FakeWatch[],
  digestCalls: { count: 0 },
}))

vi.mock('@thrashplay/wishem-scripts/node', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@thrashplay/wishem-scripts/node')>()
  return {
    ...actual,
    readScriptDigests: (...args: Parameters<typeof actual.readScriptDigests>) => {
      hoisted.digestCalls.count += 1
      return actual.readScriptDigests(...args)
    },
    watchScripts: (_folder: string, options: FakeWatch['options']) => {
      const close = vi.fn()
      hoisted.watches.push({ options, close })
      return { close }
    },
  }
})

const LIMIT = 5000
const TEST_TIMEOUT = 20000

const code = (step: number) =>
  `export default { 'time/advance': ({ count }) => (typeof count === 'number' ? { count: count + ${String(step)} } : undefined) }\n`

const SIDECAR = fs.readFileSync(
  fileURLToPath(new URL('../../sample-product/scripts/Count.script.json', import.meta.url)),
  'utf8',
)
const REFUSED: ReloadResult = { ok: false, reason: 'invalid', problems: [] }

/**
 * Waits until `check` is true. The limit is `LIMIT`.
 */
const eventually = async (check: () => boolean, what: string) => {
  await vi.waitFor(
    () => {
      if (!check()) {
        throw new Error(`timeout: ${what}`)
      }
    },
    { timeout: LIMIT, interval: 2 },
  )
}

const deferred = <T>() => {
  let resolve: (value: T) => void = () => undefined
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

describe('watchProductScripts', () => {
  let folder = ''
  let current: ScriptSet
  let scans: ScriptsScan[] = []
  let lines: string[] = []
  let reloads: ScriptSet[] = []
  let failures: string[] = []
  let version = 1
  let reload: (set: ScriptSet) => Promise<ReloadResult> = () => Promise.resolve({ ok: true, version, changed: [] })
  let reloadFailed: (message: string) => Promise<{ ok: true; seq: number }> = () =>
    Promise.resolve({ ok: true, seq: 1 })
  const closers: (() => void)[] = []

  const port: ScriptsPort = {
    onFault: () => () => undefined,
    onWait: () => () => undefined,
    reload: (set) => {
      reloads.push(set)
      return reload(set)
    },
    reloadFailed: (message) => {
      failures.push(message)
      return reloadFailed(message)
    },
    reloaded: () => Promise.resolve({ ok: true, version, changed: [] }),
    close: () => undefined,
  }

  beforeEach(async () => {
    hoisted.watches.length = 0
    hoisted.digestCalls.count = 0
    scans = []
    lines = []
    reloads = []
    failures = []
    version = 1
    reload = () => {
      version += 1
      return Promise.resolve({ ok: true, version, changed: [] })
    }
    reloadFailed = () => Promise.resolve({ ok: true, seq: 1 })
    folder = await mkdtemp(join(tmpdir(), 'wishem-watch-scripts-'))
    await writeFile(join(folder, 'Count.ts'), code(1))
    await writeFile(join(folder, 'Count.script.json'), SIDECAR)
    current = await loadScriptSet(folder)
  })

  afterEach(async () => {
    for (const close of closers.splice(0)) {
      close()
    }
    vi.restoreAllMocks()
    await rm(folder, { recursive: true, force: true })
  })

  const start = async (options: { quietMs?: number; warnEvery?: number; lines?: boolean } = {}) => {
    const watch = await watchProductScripts(folder, port, current, {
      ...(options.lines === false ? {} : { onLine: (line: string) => lines.push(line) }),
      onScan: (scan) => scans.push(scan),
      ...(options.quietMs === undefined ? {} : { quietMs: options.quietMs }),
      ...(options.warnEvery === undefined ? {} : { warnEvery: options.warnEvery }),
    })
    closers.push(() => {
      watch.close()
    })
    await eventually(() => scans.length >= 1, 'first scan')
    return watch
  }

  /**
   * Writes the script, reports one burst, and gives the next scan.
   */
  const change = async (step: number): Promise<ScriptsScan> => {
    await writeFile(join(folder, 'Count.ts'), code(step))
    return burst()
  }

  const burst = async (): Promise<ScriptsScan> => {
    const before = scans.length
    hoisted.watches[0]?.options.onChange([])
    await eventually(() => scans.length > before, 'scan')
    return scans[before]
  }

  const lineCount = () => lines.length

  it(
    'starts the watch with the quiet time of the option, and 50 ms by default',
    { timeout: TEST_TIMEOUT },
    async () => {
      await start({ quietMs: 120 })
      expect(hoisted.watches[0]?.options.quietMs).toBe(120)
      await start()
      expect(hoisted.watches[1]?.options.quietMs).toBe(50)
    },
  )

  it('prints no memory line before 500 imports by default', { timeout: TEST_TIMEOUT }, async () => {
    await start()
    for (const step of [2, 3, 4, 5]) {
      const before = lineCount()
      const scan = await change(step)
      await scan.submitted
      await eventually(() => lineCount() > before, 'line')
    }
    expect(lines.filter((line) => line.includes('in memory'))).toEqual([])
  })

  it('prints the number of imports in each memory line', { timeout: TEST_TIMEOUT }, async () => {
    await start({ warnEvery: 2 })
    for (const step of [2, 3, 4]) {
      const before = lineCount()
      const scan = await change(step)
      await scan.submitted
      await eventually(
        () => lineCount() >= before + 1 && lines.at(-1)?.startsWith('the scripts are loaded again') === true,
        'line',
      )
    }
    expect(lines.filter((line) => line.includes('in memory'))).toEqual([
      'the scripts are loaded 2 times; each load stays in memory; press Stop and Run to free it',
      'the scripts are loaded 4 times; each load stays in memory; press Stop and Run to free it',
    ])
  })

  it(
    'writes the lines to console.log and the faults to console.error when onLine is not set',
    { timeout: TEST_TIMEOUT },
    async () => {
      const log = vi.spyOn(console, 'log').mockImplementation(() => undefined)
      const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      await start({ lines: false })
      const scan = await change(2)
      await scan.submitted
      await eventually(() => log.mock.calls.length > 0, 'log line')
      expect(log).toHaveBeenCalledWith(expect.stringContaining('the scripts are loaded again (version 2)'))
      expect(error).not.toHaveBeenCalled()
      await writeFile(join(folder, 'Count.ts'), 'throw new Error("bad")\nexport default {}\n')
      await burst()
      await eventually(() => error.mock.calls.length > 0, 'error line')
      expect(error).toHaveBeenCalledWith(expect.stringContaining('the scripts cannot be loaded again'))
      expect(log).toHaveBeenCalledTimes(1)
      hoisted.watches[0]?.options.onError(new Error('gone'))
      expect(error).toHaveBeenLastCalledWith(expect.stringContaining('the scripts cannot be watched'))
      expect(log).toHaveBeenCalledTimes(1)
    },
  )

  it('gives the version after firstVersion to the first new version', { timeout: TEST_TIMEOUT }, async () => {
    const watch = await watchProductScripts(folder, port, current, {
      firstVersion: 4,
      onLine: (line: string) => lines.push(line),
      onScan: (scan) => scans.push(scan),
    })
    closers.push(() => {
      watch.close()
    })
    await eventually(() => scans.length >= 1, 'first scan')
    const scan = await change(2)
    expect(scan.version).toBe(5)
  })

  it(
    'sends one scan for a save with the same text only with reportUnchanged, and none at the start',
    { timeout: TEST_TIMEOUT },
    async () => {
      for (const reportUnchanged of [false, true]) {
        const sent = { count: 0 }
        const watching = {
          ...port,
          unchanged: () => {
            sent.count += 1
            return Promise.resolve()
          },
        }
        hoisted.watches.length = 0
        scans = []
        const watch = await watchProductScripts(folder, watching, current, {
          onLine: (line: string) => lines.push(line),
          onScan: (scan) => scans.push(scan),
          ...(reportUnchanged ? { reportUnchanged } : {}),
        })
        closers.push(() => {
          watch.close()
        })
        await eventually(() => scans.length >= 1, 'first scan')
        expect(sent.count).toBe(0)
        expect(await burst()).toEqual({ changed: [], digest: expect.any(String) as string })
        expect(sent.count).toBe(reportUnchanged ? 1 : 0)
        expect(reloads).toEqual([])
        expect(lines).toEqual([])
      }
    },
  )

  it('logs the reason of a refused reload and loads the loaded content again', { timeout: TEST_TIMEOUT }, async () => {
    reload = () => Promise.resolve(REFUSED)
    await start()
    const refused = await change(2)
    await refused.submitted
    await eventually(() => lineCount() >= 1, 'refusal line')
    expect(lines).toEqual(['the scripts cannot be loaded again: invalid'])
    reload = () => Promise.resolve({ ok: true, version: 1, changed: [] })
    const again = await change(1)
    expect(again.submitted).toBeDefined()
    await eventually(() => lineCount() >= 2, 'line')
    expect(reloads).toHaveLength(2)
    expect(lines[1]).toBe('the scripts are loaded again (version 1)')
    expect(again.changed).toEqual([])
    expect(again.version).toBe(1)
  })

  it('logs the text of the error when the reload rejects', { timeout: TEST_TIMEOUT }, async () => {
    reload = () => Promise.reject(new Error('boom'))
    await start()
    const scan = await change(2)
    await scan.submitted?.catch(() => undefined)
    await eventually(() => lineCount() >= 1, 'line')
    expect(lines).toEqual(['the scripts cannot be loaded again: boom'])
  })

  it('does not load the same content again after a good reload', { timeout: TEST_TIMEOUT }, async () => {
    await start()
    const first = await change(2)
    await first.submitted
    await eventually(() => lineCount() >= 1, 'line')
    const same = await change(2)
    expect(same).toEqual({ changed: [], digest: expect.any(String) as string })
    expect(reloads).toHaveLength(1)
  })

  it(
    'does not load the same content again after a refused reload and a good reload',
    { timeout: TEST_TIMEOUT },
    async () => {
      reload = () => Promise.resolve(REFUSED)
      await start()
      await (
        await change(2)
      ).submitted
      reload = () => Promise.resolve({ ok: true, version: 1, changed: [] })
      await (
        await change(1)
      ).submitted
      await eventually(() => lineCount() >= 2, 'line')
      const same = await change(1)
      expect(same).toEqual({ changed: [], digest: expect.any(String) as string })
      expect(reloads).toHaveLength(2)
    },
  )

  it('compares with the last version that changed, after a refused reload', { timeout: TEST_TIMEOUT }, async () => {
    reload = () => Promise.resolve({ ok: true, version: 2, changed: ['Count'] })
    await start()
    await (
      await change(2)
    ).submitted
    await eventually(() => lineCount() >= 1, 'line')
    reload = () => Promise.resolve(REFUSED)
    await (
      await change(3)
    ).submitted
    reload = () => Promise.resolve({ ok: true, version: 2, changed: [] })
    const back = await change(2)
    await back.submitted
    expect(back.changed).toEqual([])
    expect(back.version).toBe(2)
  })

  it('takes the version of the result, and counts the next version from it', { timeout: TEST_TIMEOUT }, async () => {
    reload = () => Promise.resolve({ ok: true, version: 5, changed: ['Count'] })
    await start()
    const first = await change(2)
    await first.submitted
    await eventually(() => lineCount() >= 1, 'line')
    expect(lines[0]).toBe('the scripts are loaded again (version 5): Count')
    const second = await change(3)
    expect(second.version).toBe(6)
  })

  it('ends the watch and ignores a burst and an error after close()', { timeout: TEST_TIMEOUT }, async () => {
    const watch = await start()
    watch.close()
    expect(hoisted.watches[0]?.close).toHaveBeenCalledTimes(1)
    const calls = hoisted.digestCalls.count
    hoisted.watches[0]?.options.onChange([])
    expect(hoisted.digestCalls.count).toBe(calls)
    hoisted.watches[0]?.options.onError(new Error('late'))
    expect(failures).toEqual([])
    expect(scans).toHaveLength(1)
  })

  it('makes no more scan after close() when a burst comes during a scan', { timeout: TEST_TIMEOUT }, async () => {
    const held = deferred<ReloadResult>()
    reload = () => held.promise
    const watch = await start()
    await change(2)
    await writeFile(join(folder, 'Count.ts'), code(3))
    hoisted.watches[0]?.options.onChange([])
    watch.close()
    const calls = hoisted.digestCalls.count
    held.resolve({ ok: true, version: 2, changed: ['Count'] })
    await eventually(() => lineCount() >= 1, 'line')
    expect(hoisted.digestCalls.count).toBe(calls)
    expect(reloads).toHaveLength(1)
  })

  it('reports a failed watch with the message, and logs it', { timeout: TEST_TIMEOUT }, async () => {
    await start()
    hoisted.watches[0]?.options.onError(new Error('gone'))
    const message = `The watch of the folder ${folder} failed: gone`
    expect(failures).toEqual([message])
    expect(scans.at(-1)?.error).toBe(message)
    expect(lines).toEqual([`the scripts cannot be watched: ${message}`])
  })

  it('loads a text again that was saved, replaced during its load, and saved back', async () => {
    await rm(folder, { recursive: true, force: true })
    // This prefix makes Node.js load the folder, not Vite.
    folder = await mkdtemp(join(tmpdir(), 'wishem-scripts-load-watch-'))
    const count = join(folder, 'Count.ts')
    const flag = join(folder, 'save.flag')
    // `Aaa.ts` runs before the import of `Count.ts`. With the flag, it saves `Count.ts` one time.
    await writeFile(
      join(folder, 'Aaa.ts'),
      `import { existsSync, rmSync, writeFileSync } from 'node:fs'
if (existsSync(${JSON.stringify(flag)})) {
  rmSync(${JSON.stringify(flag)})
  writeFileSync(${JSON.stringify(count)}, ${JSON.stringify(code(3))})
}
export default {}
`,
    )
    await writeFile(
      join(folder, 'Aaa.script.json'),
      JSON.stringify({ componentType: 'ct_11111111-1111-4111-8111-111111111111', props: {} }),
    )
    await writeFile(count, code(1))
    await writeFile(join(folder, 'Count.script.json'), SIDECAR)
    current = await loadScriptSet(folder)
    await start()

    await writeFile(flag, '')
    await (
      await change(2)
    ).submitted
    await eventually(() => lines.length === 1, 'first reload')
    const scan = await change(2)

    expect(scan.changed).toContain('Count')
    expect(reloads).toHaveLength(2)
  })

  it('waits for the failure message before the next scan starts', { timeout: TEST_TIMEOUT }, async () => {
    const held = deferred<{ ok: true; seq: number }>()
    reloadFailed = () => held.promise
    await start()
    await writeFile(join(folder, 'Count.ts'), 'throw new Error("bad")\nexport default {}\n')
    const scan = await burst()
    expect(scan.error).toContain('bad')
    expect(lines.at(-1)).toContain('the scripts cannot be loaded again')
    await writeFile(join(folder, 'Count.ts'), code(2))
    const calls = hoisted.digestCalls.count
    hoisted.watches[0]?.options.onChange([])
    expect(hoisted.digestCalls.count).toBe(calls)
    held.resolve({ ok: true, seq: 1 })
    await eventually(() => reloads.length === 1, 'reload after the failure')
  })

  it(
    'gives a new version when only a script that a built-in script keeps out changes',
    { timeout: TEST_TIMEOUT },
    async () => {
      const builtInScripts = await mkdtemp(join(tmpdir(), 'wishem-watch-built-in-'))
      const stage = async (into: string) => {
        await writeFile(join(into, 'Stage.ts'), 'export default {}\n')
        await writeFile(
          join(into, 'Stage.script.json'),
          JSON.stringify({ componentType: 'ct_99999999-9999-4999-8999-999999999999', props: {} }),
        )
      }
      try {
        await stage(builtInScripts)
        current = await loadScriptSet(folder, { builtInScripts })
        const watch = await watchProductScripts(folder, port, current, {
          builtInScripts,
          onLine: (line) => lines.push(line),
          onScan: (scan) => scans.push(scan),
        })
        closers.push(() => {
          watch.close()
        })
        await eventually(() => scans.length >= 1, 'first scan')

        await stage(folder)
        const added = await burst()
        await added.submitted
        expect(added).toMatchObject({ version: 2, changed: [] })

        await rm(join(folder, 'Stage.ts'))
        await rm(join(folder, 'Stage.script.json'))
        const removed = await burst()
        await removed.submitted
        expect(removed).toMatchObject({ version: 3, changed: [] })
      } finally {
        await rm(builtInScripts, { recursive: true, force: true })
      }
    },
  )
})
