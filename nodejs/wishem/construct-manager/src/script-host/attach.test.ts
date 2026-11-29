import { rm } from 'node:fs/promises'
import { connect } from 'node:net'
import { storeInputs } from '@thrashplay/wishem-core'
import { hubInputs } from '@thrashplay/wishem-hub'
import type { Port } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it } from 'vitest'
import { C1, TITLE, freePort, makeModel, makeScripts, startWorkbench } from './attach-test-support.js'
import type { Workbench, WorkbenchOptions } from './attach-test-support.js'
import { untilNone } from './host-test-support.js'

const TEST_LIMIT_MS = 12_000
const HOOK_LIMIT_MS = 7000

/** The result of a connect to a port on the local host. */
const tryConnect = (port: number): Promise<string> =>
  new Promise((resolve) => {
    const socket = connect(port, '127.0.0.1')
    socket.once('connect', () => {
      socket.destroy()
      resolve('connected')
    })
    socket.once('error', (error: NodeJS.ErrnoException) => {
      resolve(error.code ?? 'error')
    })
  })

describe('attachScriptHost', () => {
  const benches: Workbench[] = []
  const folders: string[] = []
  const scriptFolders: string[] = []

  const open = async (code?: string, options: Partial<WorkbenchOptions> = {}) => {
    const scripts = await makeScripts(code)
    scriptFolders.push(scripts)
    const model = await makeModel()
    folders.push(scripts, model)
    const bench = await startWorkbench({ scripts, model, ...options })
    benches.push(bench)
    const client = bench.construct.hub.attach({ id: 'client', kind: 'input' })
    return { bench, client }
  }

  const types = (bench: Workbench) => bench.construct.hub.record().map((input) => input.type)
  const titleOf = (client: Port) =>
    (client.read().store as { entities: { components: { fields: Record<string, unknown> }[] }[] }).entities[0]
      ?.components[0]?.fields[TITLE]

  afterEach(async () => {
    for (const bench of benches.splice(0)) {
      await bench.construct.close()
      await bench.host.close()
    }
    for (const folder of scriptFolders.splice(0)) {
      expect(await untilNone(folder, 5000)).toEqual([])
    }
    for (const folder of folders.splice(0)) {
      await rm(folder, { recursive: true, force: true })
    }
  }, HOOK_LIMIT_MS)

  it(
    'starts the scripts before the other inputs, with the first input in the call',
    async () => {
      const { bench } = await open()
      expect(bench.recordAtCall).toEqual(['scripts:update/start'])
      expect(bench.construct.hub.record()[0]).toMatchObject({ source: 'scripts', type: 'update/start' })
    },
    TEST_LIMIT_MS,
  )

  it(
    'keeps the link closed while the start is held, and serves the first input after update/start',
    async () => {
      const port = await freePort()
      let release: () => void = () => undefined
      const hold = new Promise<void>((resolve) => {
        release = resolve
      })
      let reached: () => void = () => undefined
      const atHold = new Promise<void>((resolve) => {
        reached = resolve
      })
      const scripts = await makeScripts()
      const model = await makeModel()
      scriptFolders.push(scripts)
      folders.push(scripts, model)
      const starting = startWorkbench({
        scripts,
        model,
        port,
        attach: { holdScriptsStart: hold },
        onHub: () => {
          reached()
        },
      })
      await atHold
      expect(await tryConnect(port)).toBe('ECONNREFUSED')
      release()
      const bench = await starting
      benches.push(bench)
      expect(await tryConnect(port)).toBe('connected')
      const client = bench.construct.hub.attach({ id: 'client', kind: 'input' })
      await client.submit(storeInputs().setField({ component: C1, field: TITLE, value: 'T2' }))
      expect(types(bench).slice(0, 2)).toEqual(['update/start', 'store/set-field'])
    },
    TEST_LIMIT_MS,
  )

  it(
    'prints one line for a fault, and none for the inputs that the fault holds',
    async () => {
      const { bench, client } = await open()
      await client.submit({ type: 'update/send', payload: { component: C1, name: 'boom' } })
      await client.submit(storeInputs().setField({ component: C1, field: TITLE, value: 'T2' }))
      await client.submit(storeInputs().setField({ component: C1, field: TITLE, value: 'T3' }))
      expect(bench.lines.filter((line) => line.includes('failed at'))).toEqual([
        'wishem: the script AppBar failed at the event boom: boom',
      ])
    },
    TEST_LIMIT_MS,
  )

  it(
    'prints the line of a fault of a handler of start',
    async () => {
      const { bench } = await open(`
export default {
  start: () => {
    throw new Error('nope')
  },
}
`)
      expect(bench.lines).toContain('wishem: the script AppBar failed at the event start: nope')
      expect(bench.construct.hub.record()[0]?.type).toBe('update/start')
    },
    TEST_LIMIT_MS,
  )

  it(
    'prints the lines of the writes of a handler, and none after a rewind',
    async () => {
      const { bench, client } = await open()
      await client.submit({ type: 'update/send', payload: { component: C1, name: 'reset' } })
      const resetSeq = bench.construct.hub.seq
      await client.submit(storeInputs().setField({ component: C1, field: TITLE, value: 'T9' }))
      await client.submit({ type: 'update/send', payload: { component: C1, name: 'clear' } })
      const clearSeq = bench.construct.hub.seq
      const writes = () => bench.lines.filter((line) => /the script AppBar (set|cleared) /.test(line))
      expect(writes()).toEqual([
        `wishem: the script AppBar set title of ${C1} (input ${String(resetSeq)}, update/send)`,
        `wishem: the script AppBar set renames of ${C1} (input ${String(resetSeq + 1)}, store/set-field)`,
        `wishem: the script AppBar cleared title of ${C1} (input ${String(clearSeq)}, update/send)`,
      ])
      const before = bench.lines.length
      await client.submit(hubInputs.rewind(resetSeq))
      expect(titleOf(client)).toBe('reset')
      await client.submit(hubInputs.rewind(clearSeq))
      expect(titleOf(client)).toBeUndefined()
      expect(bench.lines.length).toBe(before)
    },
    TEST_LIMIT_MS,
  )

  it(
    'prints the failure of the script process one time and closes the scripts port',
    async () => {
      const { bench, client } = await open()
      const down = new Promise<string>((resolve) => bench.host.onDown(resolve))
      process.kill(bench.host.pid, 'SIGKILL')
      await down
      const stops = bench.lines.filter((line) => line.includes('the workbench scripts stopped'))
      expect(stops).toEqual([
        'wishem: the workbench scripts stopped: The workbench script process ended with the signal SIGKILL.' +
          ' Restart the workbench to run scripts again.',
      ])
      await client.submit(hubInputs.rewind(0))
      await client.submit(storeInputs().setField({ component: C1, field: TITLE, value: 'T2' }))
      expect(types(bench).filter((type) => type === 'update/start')).toEqual(['update/start'])
      expect(bench.lines.filter((line) => line.includes('failed at'))).toEqual([])
    },
    TEST_LIMIT_MS,
  )
})
