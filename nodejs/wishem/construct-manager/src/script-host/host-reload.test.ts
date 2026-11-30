import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { storeInputs } from '@thrashplay/wishem-core'
import { hubInputs } from '@thrashplay/wishem-hub'
import type { Hub, Port } from '@thrashplay/wishem-hub'
import type { UpdatePart } from '@thrashplay/wishem-update'
import { afterEach, describe, expect, it } from 'vitest'
import {
  C1,
  RENAMES,
  TITLE,
  collector,
  handlers,
  makeModel,
  makeScripts,
  startWorkbench,
  untilApplied,
  writeWhole,
} from './attach-test-support.js'
import type { Workbench, WorkbenchOptions } from './attach-test-support.js'
import type { HostScan } from './host.js'
import { untilNone } from './host-test-support.js'

const WAIT_LIMIT_MS = 10_000
const TEST_LIMIT_MS = 35_000
const HOOK_LIMIT_MS = 7000

type Scan = HostScan & { submitted?: Promise<unknown> }

describe('a script that changes while the workbench runs', () => {
  let bench: Workbench | undefined
  let scripts = ''
  const folders: string[] = []
  const scans = collector<Scan>()
  const lines = collector<string>()

  afterEach(async () => {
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
    lines.items.splice(0)
  }, HOOK_LIMIT_MS)

  const open = async (options: Partial<WorkbenchOptions> = {}) => {
    scripts = await makeScripts()
    const model = await makeModel()
    folders.push(scripts, model)
    const started = await startWorkbench({
      scripts,
      model,
      ...options,
      attach: { onScan: scans.push, ...options.attach },
      onLine: lines.push,
    })
    bench = started
    const client = started.construct.hub.attach({ id: 'client', kind: 'input' })
    return { hub: started.construct.hub, client }
  }

  const part = (client: Port) => client.read().update as UpdatePart
  const renames = (client: Port) =>
    (client.read().store as { entities: { components: { fields: Record<string, unknown> }[] }[] }).entities[0]
      ?.components[0]?.fields[RENAMES]
  const rename = (client: Port, value: string) =>
    client.submit(storeInputs().setField({ component: C1, field: TITLE, value }))
  /** Resolves when `renames` has `value`. Rejects with the last value after `WAIT_LIMIT_MS`. */
  const untilRenames = (client: Port, value: number) =>
    new Promise<void>((resolve, reject) => {
      const check = () => {
        if (renames(client) === value) {
          clearTimeout(timer)
          unsubscribe()
          resolve()
        }
      }
      const timer = setTimeout(() => {
        unsubscribe()
        reject(new Error(`renames did not reach ${String(value)}. It is ${String(renames(client))}.`))
      }, WAIT_LIMIT_MS)
      const unsubscribe = client.subscribe(check)
      check()
    })
  const reloads = (hub: Hub) => hub.record().filter((input) => input.type === 'update/reload')

  /** Writes the script and waits for its scan and for the submit of the scan. */
  const change = async (text: string, predicate: (scan: Scan) => boolean = () => true) => {
    const before = scans.items.length
    await writeWhole(join(scripts, 'AppBar.ts'), text)
    const scan = await scans.until((candidate) => scans.items.indexOf(candidate) >= before && predicate(candidate))
    await scan.submitted
    return scan
  }

  it(
    'runs the new handler, and prints the line of the reload one time',
    async () => {
      const { hub, client } = await open()
      await rename(client, 'T2')
      expect(renames(client)).toBe(1)
      const scan = await change(handlers(10))
      expect(scan).toMatchObject({ version: 2, changed: ['AppBar'] })
      expect(await scan.submitted).toEqual({ ok: true, version: 2, changed: ['AppBar'] })
      expect(reloads(hub).map((input) => input.payload)).toMatchObject([{ version: 2 }])
      await lines.until((line) => line === 'wishem: the scripts are loaded again (version 2): AppBar')
      await rename(client, 'T3')
      await untilRenames(client, 11)
      expect(part(client).version).toBe(2)
      expect(lines.items.filter((line) => line.includes('loaded again'))).toHaveLength(1)
    },
    TEST_LIMIT_MS,
  )

  it(
    'keeps the earlier code after a script with an error',
    async () => {
      const { client } = await open()
      const scan = await change('export default {')
      expect(scan.error).toBeDefined()
      await lines.until((line) => line.startsWith('wishem: the scripts cannot be loaded again'))
      expect(part(client).reloadError?.message).toBe(scan.error)
      await rename(client, 'T2')
      expect(renames(client)).toBe(1)
      expect(part(client).version).toBe(1)
    },
    TEST_LIMIT_MS,
  )

  it(
    'sends the same version for a corrected file, with no new version',
    async () => {
      const { hub, client } = await open()
      await change(handlers(10))
      await change('export default {')
      expect(part(client).reloadError).not.toBeNull()
      const scan = await change(handlers(10))
      expect(scan).toMatchObject({ version: 2, changed: [] })
      expect(reloads(hub).map((input) => (input.payload as { version: number }).version)).toEqual([2, 2])
      expect(part(client)).toMatchObject({ version: 2, reloadError: null })
      await rename(client, 'T2')
      expect(renames(client)).toBe(10)
    },
    TEST_LIMIT_MS,
  )

  it(
    'sends update/reload after update/start when the file changes during the held start',
    async () => {
      let release: () => void = () => undefined
      const hold = new Promise<void>((resolve) => {
        release = resolve
      })
      let atHold: () => void = () => undefined
      const reached = new Promise<void>((resolve) => {
        atHold = resolve
      })
      scripts = await makeScripts()
      const model = await makeModel()
      folders.push(scripts, model)
      const starting = startWorkbench({
        scripts,
        model,
        attach: { holdScriptsStart: hold, onScan: scans.push },
        onLine: lines.push,
        onHub: () => {
          atHold()
        },
      })
      let scan: Scan
      try {
        await reached
        await writeWhole(join(scripts, 'AppBar.ts'), handlers(10))
        scan = await scans.until(() => true)
        expect(scan).toMatchObject({ version: 2 })
      } finally {
        release()
        bench = await starting
      }
      await scan.submitted
      const types = bench.construct.hub.record().map((input) => input.type)
      expect(types.slice(0, 2)).toEqual(['update/start', 'update/reload'])
    },
    TEST_LIMIT_MS,
  )

  it(
    'runs the version of the last load after a rewind across a reload',
    async () => {
      const { hub, client } = await open()
      await rename(client, 'T2')
      const first = hub.seq
      expect(renames(client)).toBe(1)
      await change(handlers(10))
      await rename(client, 'T3')
      expect(renames(client)).toBe(11)
      const observer = hub.attach({ id: 'observer', kind: 'output' })
      const atRewind: number[] = []
      observer.subscribe((event) => {
        if (event.type === 'applied' && event.input.type === 'hub/rewind') {
          atRewind.push((observer.read().update as UpdatePart).version)
        }
      })
      const result = await client.submit(hubInputs.rewind(first))
      expect(result.ok).toBe(true)
      const rewound = result.ok ? result.seq : 0
      expect(renames(client)).toBe(1)
      expect(atRewind).toEqual([1])
      await untilApplied(hub, (input) => input.type === 'update/reload' && input.seq > rewound)
      expect(part(client).version).toBe(2)
      await rename(client, 'T4')
      expect(renames(client)).toBe(11)
    },
    TEST_LIMIT_MS,
  )

  it(
    'stops the events of a script that is removed',
    async () => {
      const { client } = await open()
      await rename(client, 'T2')
      expect(renames(client)).toBe(1)
      await rm(join(scripts, 'AppBar.ts'))
      await rm(join(scripts, 'AppBar.script.json'))
      const scan = await scans.until((candidate) => candidate.version === 2)
      await scan.submitted
      expect(scan.changed).toEqual(['AppBar'])
      await rename(client, 'T3')
      expect(renames(client)).toBe(1)
    },
    TEST_LIMIT_MS,
  )
})
