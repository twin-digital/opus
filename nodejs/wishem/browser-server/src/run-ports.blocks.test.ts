import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { runPorts } from './run-ports.js'

const net = vi.hoisted(() => ({ busy: new Set<number>() }))

// A fake network: a port is in use when `net.busy` has it.
vi.mock('node:net', () => ({
  createServer: () => {
    let port = 0
    let fail: (error: Error) => void = () => undefined
    const server = {
      once: (_event: string, listener: (error: Error) => void) => {
        fail = listener
      },
      listen: (wanted: number, _host: string, done: () => void) => {
        if (net.busy.has(wanted)) {
          fail(Object.assign(new Error('in use'), { code: 'EADDRINUSE' }))
          return
        }
        port = wanted
        net.busy.add(port)
        done()
      },
      close: (done: () => void) => {
        net.busy.delete(port)
        done()
      },
      unref: () => server,
    }
    return server
  },
}))

describe('the blocks of runPorts', () => {
  beforeEach(() => {
    net.busy.clear()
    vi.stubEnv('WISHEM_E2E_PORTS', undefined)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('skips a block with a port in use, and releases that block', async () => {
    net.busy.add(20_002)

    expect(await runPorts(['page', 'hub'])).toEqual({ page: 20_101, hub: 20_102 })
    expect([...net.busy]).toEqual([20_002, 20_100])
  })

  it('fails when no block is free', async () => {
    for (let block = 0; block < 100; block++) {
      net.busy.add(20_000 + block * 100)
    }

    await expect(runPorts(['page'])).rejects.toThrow('no block of ports is free')
  })
})
