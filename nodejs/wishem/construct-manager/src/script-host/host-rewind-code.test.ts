import { createHash } from 'node:crypto'
import { watch } from 'node:fs'
import type { FSWatcher } from 'node:fs'
import { readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { codeInputs, createCode, createStore, storeInputs } from '@thrashplay/wishem-core'
import type { CodePart, Model } from '@thrashplay/wishem-core'
import { createTime } from '@thrashplay/wishem-clock'
import { createHub, hubInputs } from '@thrashplay/wishem-hub'
import type { Hub, Port, RecordedInput } from '@thrashplay/wishem-hub'
import type { LoadedScript, ScriptSet } from '@thrashplay/wishem-scripts'
import { codeDigests } from '@thrashplay/wishem-scripts/node'
import { createScriptLibrary, createUpdate } from '@thrashplay/wishem-update'
import type { UpdatePart } from '@thrashplay/wishem-update'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { attachScriptHost } from './attach.js'
import {
  BAR,
  C1,
  E1,
  RENAMES,
  SIDECAR,
  TITLE,
  collector,
  makeModel,
  makeScripts,
  startWorkbench,
  writeWhole,
} from './attach-test-support.js'
import type { Workbench, WorkbenchOptions } from './attach-test-support.js'
import type { HostScanMessage, ScriptHost, HostScan } from './host.js'
import { untilNone } from './host-test-support.js'

const STAGES = fileURLToPath(new URL('../../../image-pipeline/stages', import.meta.url))
const WAIT_LIMIT_MS = 10_000
const TEST_LIMIT_MS = 40_000
const HOOK_LIMIT_MS = 15_000

type Scan = HostScan & { submitted?: Promise<unknown> }

/**
 * A script with a handler of `changed` that adds `add`, and a handler of `reload` that sets a title of its own.
 */
const code = (add: number, title: string): string => `export default {
  changed: (props) => ({ renames: (props.renames ?? 0) + ${String(add)} }),
  reload: () => ({ title: '${title}' }),
}
`

const filesOf = (text: string): CodePart => ({ 'scripts/AppBar.script.json': SIDECAR, 'scripts/AppBar.ts': text })

describe('a rewind with the part code and a script process', () => {
  let bench: Workbench | undefined
  let scripts = ''
  const folders: string[] = []
  const scans = collector<Scan>(WAIT_LIMIT_MS)
  /**
   * The events that the file system gives for the scripts folder, as a test-side record for a failed wait.
   */
  const events: string[] = []
  let spy: FSWatcher | undefined

  afterEach(async () => {
    spy?.close()
    spy = undefined
    events.splice(0)
    if (bench !== undefined) {
      await bench.construct.close()
      await bench.host.close()
      bench = undefined
    }
    expect(await untilNone(scripts, 5000)).toEqual([])
    for (const folder of folders.splice(0)) {
      await rm(folder, { recursive: true, force: true })
    }
    scans.items.splice(0)
  }, HOOK_LIMIT_MS)

  /**
   * Starts the workbench with the code `first`. The test writes the files of the part at each `applied` event of the code or of a rewind.
   */
  const open = async (first: string, options: Partial<WorkbenchOptions> = {}) => {
    scripts = await makeScripts(first)
    const model = await makeModel()
    folders.push(scripts, model)
    const opened = Date.now()
    spy = watch(scripts, (type, name) => {
      events.push(`+${String(Date.now() - opened)}ms ${type} ${name ?? ''}`)
    })
    let writing: Promise<void> = Promise.resolve()
    const written = new Map(Object.entries(filesOf(first)))
    const states = new Map<number, UpdatePart>()
    const started = await startWorkbench({
      scripts,
      model,
      code: filesOf(first),
      attach: { onScan: scans.push },
      ...options,
      onHub: (hub) => {
        const watcher = hub.attach({ id: 'mirror', kind: 'output' })
        watcher.subscribe((event) => {
          if (event.type !== 'applied') {
            return
          }
          states.set(event.input.seq, watcher.read().update as UpdatePart)
          if (event.input.type !== 'code/set-files' && event.input.type !== 'hub/rewind') {
            return
          }
          const part = watcher.read().code as CodePart
          for (const [path, text] of Object.entries(part)) {
            if (written.get(path) !== text) {
              written.set(path, text)
              writing = writing.then(() => writeWhole(join(scripts, path.slice('scripts/'.length)), text))
            }
          }
        })
      },
    })
    bench = started
    const { hub } = started.construct
    const client = hub.attach({ id: 'client', kind: 'input' })
    /**
     * A hand edit of the file: the state does not have it.
     */
    const handEdit = (text: string) => {
      written.set('scripts/AppBar.ts', text)
      writing = writing.then(() => writeWhole(join(scripts, 'AppBar.ts'), text))
      return writing
    }
    return { hub, client, states, written: () => writing, handEdit }
  }

  const part = (client: Port) => client.read().update as UpdatePart
  const field = (client: Port, id: string) =>
    (client.read().store as { entities: { components: { fields: Record<string, unknown> }[] }[] }).entities[0]
      ?.components[0]?.fields[id]
  const edit = (client: Port, text: string) => client.submit(codeInputs('code').setFiles({ 'scripts/AppBar.ts': text }))

  /**
   * Waits for the scan that comes after the `index` scans before it, and for its submit.
   */
  const nextScan = async (index: number, predicate: (scan: Scan) => boolean = () => true) => {
    const scan = await scans
      .until((candidate) => scans.items.indexOf(candidate) >= index && predicate(candidate))
      .catch(async (error: unknown) => {
        throw new Error(await describeWait(error), { cause: error })
      })
    await scan.submitted
    return scan
  }

  /**
   * The message of a failed wait, with the state of the script process, the lines of the workbench, and the file.
   */
  const describeWait = async (error: unknown): Promise<string> => {
    const text = await readFile(join(scripts, 'AppBar.ts'), 'utf8').catch(() => '')
    const hash = createHash('sha256').update(text).digest('hex').slice(0, 12)
    const host = bench?.host
    return [
      error instanceof Error ? error.message : String(error),
      `The script process: ${host?.state ?? 'none'}${host?.failure === undefined ? '' : ` (${host.failure})`}.`,
      `The file AppBar.ts: ${String(text.length)} characters, sha256 ${hash}.`,
      `The events of the scripts folder: ${JSON.stringify(events)}`,
      `The lines of the workbench: ${JSON.stringify(bench?.lines ?? [])}`,
    ].join('\n')
  }

  it(
    'runs no handler of a reload for code that a rewind removes',
    async () => {
      const { hub, client, written } = await open(code(1, 'r1'))
      const before = hub.seq
      await edit(client, code(1, 'from-reload'))
      await nextScan(0, (scan) => scan.version === 2)
      expect(field(client, TITLE)).toBe('from-reload')
      expect((await client.submit(hubInputs.rewind(before))).ok).toBe(true)
      await written()
      await nextScan(1)
      expect(field(client, TITLE)).toBe('T1')
      expect(await readFile(join(scripts, 'AppBar.ts'), 'utf8')).toBe(code(1, 'r1'))
      const reloads = hub.record().filter((input: RecordedInput) => input.type === 'update/reload')
      expect(reloads.map((input) => (input.payload as { version: number }).version)).toEqual([2, 3])
      expect(part(client).version).toBe(3)
    },
    TEST_LIMIT_MS,
  )

  it(
    'sends no reload of undone code when its scan comes after the rewind, with a built-in scripts folder',
    async () => {
      let rewind: () => Promise<unknown> = () => Promise.resolve()
      let rewound: Promise<unknown> | undefined
      const { hub, client, written } = await open(code(1, 'r1'), {
        host: { builtInScripts: STAGES },
        attach: {
          // The rewind applies before the port submits the reload of this scan.
          onScan: (scan) => {
            if (scan.version === 2) {
              rewound ??= rewind()
            }
            scans.push(scan)
          },
        },
      })
      const before = hub.seq
      rewind = () => client.submit(hubInputs.rewind(before))
      await edit(client, code(1, 'from-reload'))
      await nextScan(0, (scan) => scan.version === 2)
      await rewound
      await written()
      await nextScan(1)
      const reloads = hub.record().filter((input: RecordedInput) => input.type === 'update/reload')
      expect(reloads.map((input) => (input.payload as { version: number }).version)).toEqual([3])
      expect(field(client, TITLE)).toBe('T1')
      expect(part(client).digest).toBe(codeDigests(filesOf(code(1, 'r1'))).digest)
    },
    TEST_LIMIT_MS,
  )

  it(
    'runs the restored code after a rewind across a reload, with no handler of reload',
    async () => {
      const plain = (add: number) => `export default {
  changed: (props) => ({ renames: (props.renames ?? 0) + ${String(add)} }),
}
`
      const { hub, client, written } = await open(plain(1))
      const rename = (value: string) => client.submit(storeInputs().setField({ component: C1, field: TITLE, value }))
      await rename('T2')
      expect(field(client, RENAMES)).toBe(1)
      const first = hub.seq
      await edit(client, plain(10))
      await nextScan(0, (scan) => scan.version === 2)
      await rename('T3')
      expect(field(client, RENAMES)).toBe(11)
      expect((await client.submit(hubInputs.rewind(first))).ok).toBe(true)
      await written()
      await nextScan(1)
      expect(field(client, RENAMES)).toBe(1)
      expect(await readFile(join(scripts, 'AppBar.ts'), 'utf8')).toBe(plain(1))
      await vi.waitFor(
        () => {
          expect((bench as Workbench).lines).toContain('wishem: the scripts are loaded again (version 3): AppBar')
        },
        { timeout: WAIT_LIMIT_MS },
      )
      await rename('T4')
      expect(field(client, RENAMES)).toBe(2)
    },
    TEST_LIMIT_MS,
  )

  it(
    'runs no handler of a load of a hand edit that the state did not have, after a rewind',
    async () => {
      const { hub, client, written, handEdit } = await open(code(1, 'r1'))
      const before = hub.seq
      await handEdit(code(5, 'r-hand'))
      await nextScan(0, (scan) => scan.version === 2)
      expect(field(client, TITLE)).toBe('r-hand')
      expect((await client.submit(hubInputs.rewind(before))).ok).toBe(true)
      await written()
      await nextScan(1)
      expect(field(client, TITLE)).toBe('T1')
      expect(await readFile(join(scripts, 'AppBar.ts'), 'utf8')).toBe(code(1, 'r1'))
      expect(part(client).digest).toBe(codeDigests(filesOf(code(1, 'r1'))).digest)
    },
    TEST_LIMIT_MS,
  )

  it(
    'follows a position with a script that has an error, and runs no handler of a reload after the rewinds',
    async () => {
      const { hub, client, written } = await open(code(1, 'r1'))
      const start = hub.seq
      await edit(client, code(30, 'r30'))
      await nextScan(0, (scan) => scan.version === 2)
      expect(field(client, TITLE)).toBe('r30')
      await client.submit(storeInputs().setField({ component: C1, field: TITLE, value: 'T7' }))
      const bad = `${code(30, 'r-bad')}}\n`
      await edit(client, bad)
      const failed = await nextScan(1, (scan) => scan.error !== undefined)
      const atBad = hub.seq
      expect(failed.error).toBeDefined()

      await client.submit(hubInputs.rewind(start))
      await written()
      await nextScan(2, (scan) => scan.error === undefined)
      expect(field(client, TITLE)).toBe('T1')

      const second = await client.submit(hubInputs.rewind(atBad))
      await written()
      await nextScan(3, (scan) => scan.error !== undefined)
      expect(second.ok).toBe(true)
      const afterSecond = hub.record().filter((input) => second.ok && input.seq > second.seq)
      // The reload of the version 2 clears the error of the position, and has the digest of the part: no handler runs.
      const reloads = afterSecond.filter((input) => input.type === 'update/reload')
      expect(reloads.map((input) => input.payload)).toEqual([{ version: 2, digest: part(client).digest }])
      expect(await readFile(join(scripts, 'AppBar.ts'), 'utf8')).toBe(bad)
      expect(part(client).reloadError).not.toBeNull()
      expect(part(client).version).toBe(2)
      expect(field(client, TITLE)).toBe('T7')

      const renames = (field(client, RENAMES) as number | undefined) ?? 0
      await client.submit(storeInputs().setField({ component: C1, field: TITLE, value: 'T9' }))
      expect(field(client, RENAMES)).toBe(renames + 30)
    },
    TEST_LIMIT_MS,
  )

  it(
    'sends no update/reload and keeps the answers for a rewind after the script process is killed',
    async () => {
      const { hub, client, states, written } = await open(code(1, 'r1'))
      const before = hub.seq
      await edit(client, code(1, 'from-reload'))
      await nextScan(0, (scan) => scan.version === 2)
      const down = new Promise<string>((resolve) => bench?.host.onDown(resolve))
      process.kill((bench as Workbench).host.pid, 'SIGKILL')
      await down
      const rewound = await client.submit(hubInputs.rewind(before))
      expect(rewound.ok).toBe(true)
      await written()
      const after = hub.record().filter((input) => input.seq > (rewound.ok ? rewound.seq - 1 : 0))
      expect(after.map((input) => input.type)).toEqual(['hub/rewind'])
      expect(part(client)).toEqual(states.get(before))
      expect(await readFile(join(scripts, 'AppBar.ts'), 'utf8')).toBe(code(1, 'r1'))
    },
    TEST_LIMIT_MS,
  )
})

describe('a rewind during the load of the undone code (fake host)', () => {
  const model: Model = {
    assets: [],
    definitions: [
      {
        id: BAR,
        label: 'AppBar',
        fields: [
          { id: TITLE, label: 'title', type: 'string' },
          { id: RENAMES, label: 'renames', type: 'number' },
        ],
      },
    ],
    entities: [
      { id: E1, enabled: true, components: [{ id: C1, type: BAR, enabled: true, fields: { [TITLE]: 'T1' } }] },
    ],
  }

  const setOf = (title: string, text: string): ScriptSet => {
    const script: LoadedScript = {
      name: 'AppBar',
      code: '',
      componentType: BAR,
      props: { title: TITLE },
      handlers: { reload: () => ({ title }) },
    }
    const digest = codeDigests(filesOf(text)).digest
    return { scripts: [script], digests: { AppBar: digest }, digest }
  }

  /**
   * Starts a hub with the library of `sets` (the first set is the version 1) and the fake host.
   */
  const start = async (sets: readonly ScriptSet[]) => {
    const library = createScriptLibrary(sets[0])
    sets.slice(1).forEach((set) => library.add(set))
    const hub: Hub = createHub({
      subsystems: [
        createTime(),
        ...createUpdate({ store: createStore({ model }), library }),
        createCode({ id: 'code', files: filesOf('a') }),
      ],
      checkpointInterval: 1000,
    })
    const client = hub.attach({ id: 'client', kind: 'input' })
    hub.start()
    const scanListeners = new Set<(scan: HostScanMessage) => void>()
    const scanned = vi.fn()
    const noop = () => () => undefined
    const host = {
      onScan: (listener: (scan: HostScanMessage) => void) => {
        scanListeners.add(listener)
        return () => scanListeners.delete(listener)
      },
      onWatchLine: noop,
      onDown: noop,
      onRefused: noop,
      scanned,
      isCurrentScan: () => true,
      tasks: { execute: () => Promise.resolve({ result: undefined }) },
    } as unknown as ScriptHost
    const attached = await attachScriptHost(hub, host, {
      onLine: () => undefined,
      codeDigest: () => codeDigests(hub.read().code as CodePart).digest,
    })
    /**
     * The scan that the script process gives, and the wait for its answer.
     */
    const scan = async (message: HostScanMessage) => {
      const answers = scanned.mock.calls.length
      for (const listener of scanListeners) {
        listener(message)
      }
      await vi.waitFor(
        () => {
          expect(scanned.mock.calls.length).toBe(answers + 1)
        },
        { timeout: WAIT_LIMIT_MS },
      )
    }
    const title = () =>
      ((hub.read().store as Model).entities[0]?.components[0]?.fields as Record<string, unknown>)[TITLE]
    const reloadVersions = () =>
      hub
        .record()
        .filter((input) => input.type === 'update/reload')
        .map((input) => (input.payload as { version: number }).version)
    return {
      hub,
      client,
      scan,
      scanned,
      title,
      reloadVersions,
      close: () => {
        attached.close()
      },
    }
  }

  it('sends no update/reload and answers the scan with success', async () => {
    const first = setOf('r1', 'a')
    const second = setOf('from-reload', 'b')
    const world = await start([first, second])
    try {
      const before = world.hub.seq
      await world.client.submit(codeInputs('code').setFiles({ 'scripts/AppBar.ts': 'b' }))
      expect((await world.client.submit(hubInputs.rewind(before))).ok).toBe(true)
      // The hold point: the scan of the undone code comes after the applied rewind.
      await world.scan({ scan: 7, version: 2, digest: second.digest, changed: ['AppBar'] })
      expect(world.scanned).toHaveBeenCalledWith(7, { ok: true, version: 2, changed: ['AppBar'] })
      expect(world.reloadVersions()).toEqual([])
      expect((world.hub.read().update as UpdatePart).version).toBe(1)
      expect(world.title()).toBe('T1')
    } finally {
      world.close()
    }
  })

  it('runs the handler of a load of a mix one time, and then loads the restored code', async () => {
    const first = setOf('r1', 'a')
    // The folder holds the undone code and a hand edit of a script that the state does not have.
    const mix = setOf('from-mix', 'b+hand')
    const restored = setOf('from-restored', 'a+hand')
    const world = await start([first, mix, restored])
    try {
      const before = world.hub.seq
      await world.client.submit(codeInputs('code').setFiles({ 'scripts/AppBar.ts': 'b' }))
      expect((await world.client.submit(hubInputs.rewind(before))).ok).toBe(true)
      await world.scan({ scan: 1, version: 2, digest: mix.digest, changed: ['AppBar', 'Hand'] })
      expect(world.scanned).toHaveBeenLastCalledWith(1, { ok: true, version: 2, changed: ['AppBar', 'Hand'] })
      expect(world.reloadVersions()).toEqual([2])
      expect(world.title()).toBe('from-mix')
      await world.scan({ scan: 2, version: 3, digest: restored.digest, changed: ['AppBar'] })
      expect(world.scanned).toHaveBeenLastCalledWith(2, { ok: true, version: 3, changed: ['AppBar'] })
      expect(world.reloadVersions()).toEqual([2, 3])
      expect(world.title()).toBe('from-restored')
    } finally {
      world.close()
    }
  })
})
