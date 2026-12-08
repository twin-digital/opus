// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { serveHub, type HubServer } from '@thrashplay/wishem-host-nodejs'
import { createHub } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it, vi } from 'vitest'

const tests = resolve(import.meta.dirname, '..', 'tests')

let server: HubServer | undefined

afterEach(async () => {
  vi.unstubAllEnvs()
  await server?.close()
})

describe('the links of the browser tests', () => {
  it('open while the hub holds the IDs of an earlier link', async () => {
    const hub = createHub({ subsystems: [] })
    hub.start()
    server = await serveHub(hub, { port: 0 })
    vi.stubEnv('WISHEM_E2E_PORTS', JSON.stringify({ bytes: Number(new URL(server.url).port) }))
    const { openWorkbench } = await import('../tests/bytes-support.js')

    // The first link stays open: the state of the hub before it sees a close.
    const first = await openWorkbench()
    const second = await openWorkbench()

    expect(second.port.subsystem.id).not.toBe(first.port.subsystem.id)
    first.link.close()
    second.link.close()
  })

  it('all open with openTestLink', () => {
    const direct = readdirSync(tests)
      .filter((name) => name.endsWith('.ts') && name !== 'test-link.ts')
      .filter((name) => /\bopenLink\b/.test(readFileSync(resolve(tests, name), 'utf8')))

    expect(direct).toEqual([])
  })
})
