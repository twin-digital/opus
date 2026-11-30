import { rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Model } from '@thrashplay/wishem-core'
import { afterEach, describe, expect, it } from 'vitest'
import { startScriptHost } from './host.js'
import type { ScriptHost } from './host.js'
import { C1, E1, MODEL, input, makeScripts, send, untilNone } from './host-test-support.js'
import { context } from './host-test-support.js'
import { alive } from './test-support.js'

const CODE = `
export default {
  'async-boom': async () => {
    throw new Error('async boom')
  },
  'async-ok': async () => ({ title: 'async' }),
  reset: () => ({ title: 'reset' }),
}
`

const GADGET = 'ct_22222222-2222-4222-8222-222222222222'
const LABEL = 'fld_33333333-3333-4333-8333-333333333333'
const C2 = 'c_22222222-2222-4222-8222-222222222222'

/**
 * The script `Gadget` is a second script, with handlers that never return a promise.
 */
const GADGET_CODE = `
export default {
  ping: () => ({ label: 'pong' }),
}
`

const TWO: Model = {
  ...MODEL,
  definitions: [
    ...MODEL.definitions,
    { id: GADGET, label: 'Gadget', fields: [{ id: LABEL, label: 'label', type: 'string' }] },
  ],
  entities: [
    {
      id: E1,
      enabled: true,
      components: [
        ...(MODEL.entities[0]?.components ?? []),
        { id: C2, type: GADGET, enabled: true, fields: { [LABEL]: 'ping' } },
      ],
    },
  ],
}

/**
 * The limit of the start of the script process: at least 3 times the expected time of less than 3 seconds.
 */
const START_MS = 9000

describe('an async handler in the workbench script process', () => {
  const hosts: ScriptHost[] = []
  const folders: string[] = []

  afterEach(async () => {
    try {
      while (hosts.length > 0) {
        await hosts[0]?.close()
        hosts.shift()
      }
      for (const folder of folders) {
        expect(await untilNone(folder, 9000)).toEqual([])
      }
    } finally {
      for (const host of hosts.splice(0)) {
        try {
          process.kill(host.pid, 'SIGKILL')
        } catch {
          // The process is gone.
        }
      }
      for (const folder of folders.splice(0)) {
        await rm(folder, { recursive: true, force: true })
      }
    }
  }, 30_000)

  const open = async () => {
    const folder = await makeScripts(CODE)
    folders.push(folder)
    await writeFile(
      join(folder, 'Gadget.script.json'),
      JSON.stringify({ componentType: GADGET, props: { label: LABEL } }),
    )
    await writeFile(join(folder, 'Gadget.ts'), GADGET_CODE)
    const downs: string[] = []
    const host = await startScriptHost({ folder, onLine: () => undefined, startTimeoutMs: START_MS })
    hosts.push(host)
    host.onDown((message) => downs.push(message))
    const started = host.update.apply(host.update.initial, input('update/start'), context(TWO))
    return { host, downs, started }
  }

  it.each(['async-boom', 'async-ok'])(
    'is a fault of the script for %s, and the other handlers keep working',
    async (name) => {
      const { host, downs, started } = await open()
      const faulted = host.update.apply(started, send(name), context(TWO))
      expect(faulted.fault).toMatchObject({ script: 'Widget', event: name, message: 'The handler gives a promise.' })
      // The next call ends after the turn in which a rejection would end the process.
      const resumed = host.update.apply(faulted, input('update/resume'), context(TWO))
      expect(resumed.fault).toBeNull()
      const reset = host.update.apply(resumed, send('reset'), context(TWO))
      expect(reset.fault).toBeNull()
      expect(reset.writes).toMatchObject([{ type: 'set-field', payload: { component: C1, value: 'reset' } }])
      const pinged = host.update.apply(reset, input('update/send', { component: C2, name: 'ping' }), context(TWO))
      expect(pinged.fault).toBeNull()
      expect(pinged.writes).toMatchObject([
        { type: 'set-field', payload: { component: C2, field: LABEL, value: 'pong' } },
      ])
      expect(host.state).toBe('running')
      expect(alive(host.pid)).toBe(true)
      expect(downs).toEqual([])
    },
    60_000,
  )
})
