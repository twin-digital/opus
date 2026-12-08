import { createServer } from 'node:net'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { runPorts } from './run-ports.js'

const NAMES = ['page', 'hub'] as const

/**
 * One run: no ports in the environment.
 */
const newRun = () => {
  vi.stubEnv('WISHEM_E2E_PORTS', undefined)
  return runPorts(NAMES)
}

describe('runPorts', () => {
  beforeEach(() => {
    vi.stubEnv('WISHEM_E2E_PORTS', undefined)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('gives different ports to two runs, also before a server uses them', async () => {
    const first = await newRun()
    const second = await newRun()

    expect(new Set([...Object.values(first), ...Object.values(second)]).size).toBe(4)
  })

  it('gives the same ports to each process of one run', async () => {
    const first = await runPorts(NAMES)

    expect(await runPorts(NAMES)).toEqual(first)
    expect(JSON.parse(process.env.WISHEM_E2E_PORTS ?? '')).toEqual(first)
  })

  it('gives ports that a server can use', async () => {
    const { page } = await newRun()
    const server = createServer()

    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(page, '127.0.0.1', resolve)
    })
    await new Promise((resolve) => server.close(resolve))
  })

  it('refuses given ports that do not hold each name', async () => {
    vi.stubEnv('WISHEM_E2E_PORTS', JSON.stringify({ page: 20_001 }))

    await expect(runPorts(NAMES)).rejects.toThrow('WISHEM_E2E_PORTS has no port for: hub')
  })

  it('refuses more names than a block holds', async () => {
    await expect(runPorts(Array.from({ length: 100 }, (_, index) => String(index)))).rejects.toThrow('at most 99')
  })
})
