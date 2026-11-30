import { rm } from 'node:fs/promises'
import { afterEach, describe, expect, it } from 'vitest'
import { startScriptHost } from './host.js'
import type { ScriptHost } from './host.js'
import { C1, input, makeScripts, send, untilNone } from './host-test-support.js'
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

describe('an async handler in the workbench script process', () => {
  const hosts: ScriptHost[] = []
  const folders: string[] = []

  afterEach(async () => {
    for (const host of hosts.splice(0)) {
      await host.close()
    }
    for (const folder of folders.splice(0)) {
      expect(await untilNone(folder, 9000)).toEqual([])
      await rm(folder, { recursive: true, force: true })
    }
  }, 30_000)

  const open = async () => {
    const folder = await makeScripts(CODE)
    folders.push(folder)
    const downs: string[] = []
    const host = await startScriptHost({ folder, onLine: () => undefined })
    hosts.push(host)
    host.onDown((message) => downs.push(message))
    const started = host.update.apply(host.update.initial, input('update/start'), context())
    return { host, downs, started }
  }

  it.each(['async-boom', 'async-ok'])(
    'is a fault of the script for %s, and the other handlers keep working',
    async (name) => {
      const { host, downs, started } = await open()
      const faulted = host.update.apply(started, send(name), context())
      expect(faulted.fault).toMatchObject({ script: 'Widget', event: name, message: 'The handler gives a promise.' })
      // The next call ends after the turn in which a rejection would end the process.
      const resumed = host.update.apply(faulted, input('update/resume'), context())
      expect(resumed.fault).toBeNull()
      const reset = host.update.apply(resumed, send('reset'), context())
      expect(reset.fault).toBeNull()
      expect(reset.writes).toMatchObject([{ type: 'set-field', payload: { component: C1, value: 'reset' } }])
      expect(host.state).toBe('running')
      expect(alive(host.pid)).toBe(true)
      expect(downs).toEqual([])
    },
    20_000,
  )
})
