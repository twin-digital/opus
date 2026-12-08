import { cp, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { ClockTimer } from '@thrashplay/wishem-clock'
import { createStore } from '@thrashplay/wishem-core'
import type { ByteIndexPart, FieldValue, Model } from '@thrashplay/wishem-core'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { createHub } from '@thrashplay/wishem-hub'
import type { Hub, Input, RecordedInput } from '@thrashplay/wishem-hub'
import { COUNT_FIELD, COUNTER_COMPONENT, COUNTER_TYPE, SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import { loadScriptSet, watchScripts } from '@thrashplay/wishem-scripts/node'
import type { ScriptsWatch } from '@thrashplay/wishem-scripts/node'
import { createScriptLibrary } from '@thrashplay/wishem-update'
import type { UpdatePart } from '@thrashplay/wishem-update'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { attachConstructManager } from './construct-manager.js'
import type { ConstructManager } from './construct-manager.js'
import { constructInputs, createConstructList } from './construct-list.js'
import type { ConstructEntry, ConstructList } from './construct-list.js'
import { inProcessLauncher } from './launchers.js'
import type { InProcessConstruct } from './launchers.js'
import { startProductConstruct } from './product-construct.js'
import type { ProductConstruct } from './product-construct.js'
import { watchProductScripts } from './watch-product-scripts.js'
import type { ScriptsScan } from './watch-product-scripts.js'

const MODEL_FOLDER = fileURLToPath(new URL('../../sample-product/model', import.meta.url))
const SAMPLE_SCRIPTS = fileURLToPath(new URL('../../sample-product/scripts', import.meta.url))

const H1 = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'

const LIMIT = 5000
const TEST_TIMEOUT = 25000

let model: Model

beforeAll(async () => {
  model = (await readModelFolder(MODEL_FOLDER)).data as Model
})

/**
 * A timer that the test calls, and a source of real time that the test sets.
 */
const makeClock = () => {
  let callback: (() => void) | undefined
  let time = 0
  const timer: ClockTimer = {
    start: (next) => {
      callback = next
      return () => undefined
    },
  }
  return {
    timer,
    now: () => time,
    fire: (ms: number) => {
      time += ms
      callback?.()
    },
  }
}

/**
 * Waits for `promise`. The limit is `LIMIT`.
 */
const limited = async (promise: Promise<void>, what: string) => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`timeout: ${what}`))
    }, LIMIT)
  })
  try {
    await Promise.race([promise, limit])
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Waits until `check` is true. The limit is `LIMIT`.
 */
const eventually = async (check: () => boolean, what: string) => {
  const deadline = Date.now() + LIMIT
  while (!check()) {
    if (Date.now() > deadline) {
      throw new Error(`timeout: ${what}`)
    }
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
}

/**
 * The text of `Count.ts` with the step `step`. `extra` is added to the default export.
 */
const countCode = (step: number, extra = '', head = ''): string =>
  `${head}export default { ${extra}'time/advance': ({ count }) => (typeof count === 'number' ? { count: count + ${String(step)} } : undefined) }\n`

const countOf = (hub: Hub): FieldValue | undefined =>
  (hub.read().store as Model).entities
    .find((entity) => entity.id === SAMPLE_ENTITY)
    ?.components.find((component) => component.type === COUNTER_TYPE)?.fields[COUNT_FIELD]

const updateOf = (hub: Hub) => hub.read().update as UpdatePart
const typesOf = (hub: Hub) => hub.record().map((input) => input.type)

const advance: Input = { type: 'time/advance', payload: { ms: 50 } }

describe('a product construct that loads a changed script again', () => {
  const closers: (() => void | Promise<void>)[] = []
  let root = ''
  let scripts = ''
  let scans: ScriptsScan[] = []
  let waiters: (() => boolean)[] = []
  let lines: string[] = []
  let clock = makeClock()

  const onScan = (scan: ScriptsScan) => {
    scans.push(scan)
    waiters = waiters.filter((waiter) => !waiter())
  }

  /**
   * Waits for the scan with the number `count` (1 is the first scan).
   */
  const scanned = (count: number): Promise<ScriptsScan> =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`timeout: scan ${String(count)} (${String(scans.length)} scans)`))
      }, LIMIT)
      const check = () => {
        if (scans.length < count) {
          return false
        }
        clearTimeout(timer)
        resolve(scans[count - 1])
        return true
      }
      if (!check()) {
        waiters.push(check)
      }
    })

  /**
   * Waits for the scan `count`, and for the submit of that scan.
   */
  const applied = async (count: number): Promise<ScriptsScan> => {
    const scan = await scanned(count)
    await scan.submitted
    return scan
  }

  /**
   * Writes a file of the scripts in one step: a temporary file outside the folder, and a rename.
   */
  const write = async (name: string, content: string) => {
    const temporary = join(root, `${name}.tmp`)
    await writeFile(temporary, content)
    await rename(temporary, join(scripts, name))
  }

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'wishem-scripts-load-'))
    scripts = join(root, 'scripts')
    await cp(SAMPLE_SCRIPTS, scripts, { recursive: true })
    scans = []
    waiters = []
    lines = []
    clock = makeClock()
  })

  afterEach(async () => {
    for (const close of closers.splice(0).reverse()) {
      await close()
    }
    delete (globalThis as { __wishemGate?: unknown }).__wishemGate
    await rm(root, { recursive: true, force: true })
  })

  const launch = async (running = true, bytes?: ByteIndexPart): Promise<InProcessConstruct> => {
    const launched = await inProcessLauncher({
      productScripts: scripts,
      timer: clock.timer,
      now: clock.now,
      onScriptsScan: onScan,
    })(
      { id: 'play', model, running, ...(bytes === undefined ? {} : { bytes }) },
      {
        onLine: (line) => {
          lines.push(line)
        },
      },
    )
    closers.push(() => launched.close())
    return launched as InProcessConstruct
  }

  describe('with inProcessLauncher', () => {
    it('keeps the part bytes as the same object after update/reload', { timeout: TEST_TIMEOUT }, async () => {
      const entries: ByteIndexPart = { [H1]: { mediaType: 'image/png', size: 75, width: 2, height: 2 } }
      const { hub } = await launch(true, entries)
      await scanned(1)
      const before = hub.read().bytes
      expect(before).toEqual(entries)
      await write('Count.ts', countCode(10))
      await applied(2)
      expect(updateOf(hub).version).toBe(2)
      expect(typesOf(hub)).toContain('update/reload')
      expect(hub.read().bytes).toBe(before)
    })

    it(
      'records one update/reload from the source scripts after the inputs of the time',
      { timeout: TEST_TIMEOUT },
      async () => {
        const { hub } = await launch()
        expect((await scanned(1)).submitted).toBeUndefined()
        clock.fire(50)
        await eventually(() => countOf(hub) === 1, 'the first tick')
        await write('Count.ts', countCode(10))
        const scan = await applied(2)
        expect(scan).toMatchObject({ version: 2, changed: ['Count'] })
        expect(typesOf(hub)).toEqual(['update/start', 'time/advance', 'update/reload'])
        const reload = hub.record().find((input) => input.type === 'update/reload') as RecordedInput
        expect(reload.source).toBe('scripts')
        expect(reload.payload).toMatchObject({ version: 2 })
        expect(updateOf(hub).version).toBe(2)
      },
    )

    it('keeps the live state and runs the new code at the next step', { timeout: TEST_TIMEOUT }, async () => {
      const { hub, input } = await launch(false)
      await scanned(1)
      await input.submit({
        type: 'store/set-field',
        payload: { component: COUNTER_COMPONENT, field: COUNT_FIELD, value: 7 },
      })
      expect(countOf(hub)).toBe(7)
      await write('Count.ts', countCode(10))
      await applied(2)
      expect(updateOf(hub).version).toBe(2)
      expect(countOf(hub)).toBe(7)
      await input.submit(advance)
      expect(countOf(hub)).toBe(17)
    })

    it(
      'holds reloadError for a file that does not load, and runs the earlier code',
      { timeout: TEST_TIMEOUT },
      async () => {
        const { hub } = await launch()
        await scanned(1)
        await write('Count.ts', 'export default {\n')
        const scan = await applied(2)
        expect(scan.error).toContain('Count.ts')
        expect(scan.version).toBeUndefined()
        expect(updateOf(hub).reloadError?.message).toContain('Count.ts')
        expect(updateOf(hub).version).toBe(1)
        expect(hub.status).toBe('running')
        clock.fire(50)
        await eventually(() => countOf(hub) === 1, 'the tick of the earlier code')
      },
    )

    it('sends no input for the same content', { timeout: TEST_TIMEOUT }, async () => {
      const { hub } = await launch()
      await scanned(1)
      await write('Count.ts', await readFile(join(scripts, 'Count.ts'), 'utf8'))
      const scan = await scanned(2)
      expect(scan.changed).toEqual([])
      expect(scan.submitted).toBeUndefined()
      expect(typesOf(hub)).toEqual(['update/start'])
      expect(lines).toEqual([])
    })

    it(
      'clears reloadError when the earlier content comes back, and runs no handler of reload',
      { timeout: TEST_TIMEOUT },
      async () => {
        const original = countCode(1, 'reload: () => ({ count: 999 }), ')
        await writeFile(join(scripts, 'Count.ts'), original)
        const { hub } = await launch()
        await scanned(1)
        await write('Count.ts', 'export default {\n')
        await applied(2)
        expect(updateOf(hub).reloadError).not.toBeNull()
        await write('Count.ts', original)
        const scan = await applied(3)
        expect(scan).toMatchObject({ version: 1, changed: [] })
        expect(updateOf(hub).reloadError).toBeNull()
        expect(updateOf(hub).version).toBe(1)
        expect(typesOf(hub)).toEqual(['update/start', 'update/reload-failed', 'update/reload'])
        expect(countOf(hub)).toBe(0)
      },
    )

    it('gives the lines of a reload and of a failed reload', { timeout: TEST_TIMEOUT }, async () => {
      await launch()
      await scanned(1)
      await write('Count.ts', countCode(10))
      await applied(2)
      expect(lines).toEqual(['the scripts are loaded again (version 2): Count'])
      await write('Count.ts', 'export default {\n')
      const scan = await applied(3)
      expect(lines).toHaveLength(2)
      expect(lines[1]).toBe(`the scripts cannot be loaded again: ${scan.error}`)
      expect(lines[1]).toContain('Count.ts: the code file cannot be loaded')
    })

    it(
      'imports nothing in the first scan, and the first save runs the new code',
      { timeout: TEST_TIMEOUT },
      async () => {
        const { hub } = await launch()
        const first = await scanned(1)
        expect(first).toMatchObject({ changed: [] })
        expect(first.submitted).toBeUndefined()
        expect(updateOf(hub).version).toBe(1)
        clock.fire(50)
        await eventually(() => countOf(hub) === 1, 'the first tick')
        await write('Count.ts', countCode(10))
        await applied(2)
        clock.fire(50)
        await eventually(() => countOf(hub) === 11, 'the tick of the new code')
      },
    )

    it('records update/reload-failed when the watch of the folder fails', { timeout: TEST_TIMEOUT }, async () => {
      const { hub } = await launch()
      await scanned(1)
      await rm(scripts, { recursive: true, force: true })
      const scan = await applied(2)
      expect(scan.error).toMatch(new RegExp(`^The watch of the folder ${scripts} failed: `))
      expect(updateOf(hub).reloadError?.message).toBe(scan.error)
      expect(typesOf(hub)).toContain('update/reload-failed')
      expect(updateOf(hub).version).toBe(1)
    })

    it('loads a second change that comes while the first load runs', { timeout: TEST_TIMEOUT }, async () => {
      const { hub } = await launch()
      await scanned(1)
      let release: () => void = () => undefined
      ;(globalThis as { __wishemGate?: unknown }).__wishemGate = new Promise<void>((resolve) => {
        release = resolve
      })
      let seen: () => void = () => undefined
      let burst = new Promise<void>((resolve) => {
        seen = resolve
      })
      // The quiet time of this watch is longer than the quiet time of the watch of the construct.
      const probe: ScriptsWatch = watchScripts(scripts, {
        quietMs: 300,
        onChange: () => {
          seen()
        },
        onError: () => undefined,
      })
      closers.push(() => {
        probe.close()
      })
      await write('Count.ts', countCode(10, '', 'await globalThis.__wishemGate\n'))
      await limited(burst, 'the burst of the probe watch')
      burst = new Promise<void>((resolve) => {
        seen = resolve
      })
      await write('Count.ts', countCode(100))
      await limited(burst, 'the second burst of the probe watch')
      expect(updateOf(hub).version).toBe(1)
      release()
      const scan = await applied(3)
      expect(scan).toMatchObject({ version: 3, changed: ['Count'] })
      expect(hub.record().filter((input) => input.type === 'update/reload')).toHaveLength(2)
      expect(updateOf(hub).version).toBe(3)
      clock.fire(50)
      await eventually(() => countOf(hub) === 100, 'the tick of the last content')
    })
  })

  describe('with startProductConstruct', () => {
    const begin = async (options: { hold?: Promise<void>; warnEvery?: number }): Promise<ProductConstruct> => {
      const set = await loadScriptSet(scripts)
      const construct = await startProductConstruct({
        id: 'play',
        model,
        running: true,
        timer: clock.timer,
        now: clock.now,
        library: createScriptLibrary(set),
        ...(options.hold === undefined ? {} : { holdScriptsStart: options.hold }),
        onFaultLine: (line) => {
          lines.push(line)
        },
        startWatch: (port) =>
          watchProductScripts(scripts, port, set, {
            onScan,
            onLine: (line) => {
              lines.push(line)
            },
            ...(options.warnEvery === undefined ? {} : { warnEvery: options.warnEvery }),
          }),
      })
      closers.push(() => construct.close())
      return construct
    }

    it('loads a change that comes while the start is held', { timeout: TEST_TIMEOUT }, async () => {
      let release: () => void = () => undefined
      const hold = new Promise<void>((resolve) => {
        release = resolve
      })
      const { hub } = await begin({ hold })
      await write('Count.ts', countCode(10))
      release()
      const scan = await scanned(1)
      await scan.submitted
      expect(scan).toMatchObject({ version: 2, changed: ['Count'] })
      expect(typesOf(hub)).toEqual(['update/start', 'update/reload'])
      clock.fire(50)
      await eventually(() => countOf(hub) === 10, 'the first tick after the start')
    })

    it('prints one line about the memory after each warnEvery imports', { timeout: TEST_TIMEOUT }, async () => {
      await begin({ warnEvery: 3 })
      await scanned(1)
      await write('Count.ts', countCode(10))
      await applied(2)
      expect(lines).toEqual(['the scripts are loaded again (version 2): Count'])
      await write('Count.ts', countCode(100))
      await applied(3)
      expect(lines).toEqual([
        'the scripts are loaded again (version 2): Count',
        'the scripts are loaded 3 times; each load stays in memory; press Stop and Run to free it',
        'the scripts are loaded again (version 3): Count',
      ])
    })

    it(
      'prints the line about the memory when the import that reaches warnEvery fails',
      { timeout: TEST_TIMEOUT },
      async () => {
        await begin({ warnEvery: 2 })
        await scanned(1)
        await write('Count.ts', 'export default {\n')
        await applied(2)
        expect(lines).toHaveLength(2)
        expect(lines[0]).toBe(
          'the scripts are loaded 2 times; each load stays in memory; press Stop and Run to free it',
        )
        expect(lines[1]).toContain('the scripts cannot be loaded again:')
      },
    )
  })

  describe('with a construct manager', () => {
    let hub: Hub
    let manager: ConstructManager

    afterEach(async () => {
      await manager.close()
      hub.stop()
    })

    it(
      'keeps the current code of the scripts after a step back across a reload',
      { timeout: TEST_TIMEOUT },
      async () => {
        hub = createHub({
          subsystems: [createStore(), createStore({ id: 'product', model }), createConstructList()],
        })
        hub.start()
        const tester = hub.attach({ id: 'tester', kind: 'input' })
        const inner = inProcessLauncher({
          productScripts: scripts,
          timer: clock.timer,
          now: clock.now,
          onScriptsScan: onScan,
        })
        manager = attachConstructManager({ hub, log: () => undefined, launch: inner })
        const entry = (): ConstructEntry | undefined => (hub.read().constructs as ConstructList).constructs.play
        const send = async (input: Input) => {
          const result = await tester.submit(constructInputs.send('play', input))
          expect(result.ok).toBe(true)
          const seq = result.ok ? result.seq : -1
          await eventually(() => entry()?.lastSend?.seq === seq, 'the result of the send')
        }

        await tester.submit(constructInputs.start('play', { running: false }))
        await eventually(() => entry()?.status === 'running', 'the start')
        const play = manager.running.get('play') as InProcessConstruct
        await scanned(1)
        expect(countOf(play.hub)).toBe(0)
        await send(advance)
        expect(countOf(play.hub)).toBe(1)
        await write('Count.ts', countCode(100))
        await applied(2)
        expect(updateOf(play.hub).version).toBe(2)

        const result = await tester.submit(constructInputs.rewind({ construct: 'play', ticks: 1 }))
        expect(result.ok).toBe(true)
        const seq = result.ok ? result.seq : -1
        await eventually(() => entry()?.lastSend?.seq === seq, 'the result of the rewind')
        await eventually(() => updateOf(play.hub).version === 2, 'the reload after the rewind')
        expect(countOf(play.hub)).toBe(0)
        const types = typesOf(play.hub)
        const rest = types.slice(types.indexOf('hub/rewind'))
        expect(rest[0]).toBe('hub/rewind')
        expect(rest).toContain('update/reload')
        expect(rest).not.toContain('time/advance')
        await send(advance)
        expect(countOf(play.hub)).toBe(100)
      },
    )
  })
})
