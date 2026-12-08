// @vitest-environment node
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const server = vi.hoisted(() => ({ runBrowserServer: vi.fn() }))

vi.mock('@thrashplay/wishem-browser-server/browser-server', () => server)

describe('the browser-server script', () => {
  beforeEach(() => {
    vi.resetModules()
    server.runBrowserServer.mockReset()
  })

  it('runs the browser server once, with the folder of the package', async () => {
    server.runBrowserServer.mockResolvedValue(undefined)

    await import('../scripts/browser-server.js')

    expect(server.runBrowserServer).toHaveBeenCalledTimes(1)
    expect(server.runBrowserServer).toHaveBeenCalledWith({ packageDir: join(import.meta.dirname, '..') })
  })

  it('ends only after the browser server ends', async () => {
    let ended = false
    server.runBrowserServer.mockImplementation(async () => {
      // eslint-disable-next-line wishem/no-fixed-wait -- a slow fake: the test needs a result that settles late
      await new Promise((resolve) => setTimeout(resolve, 30))
      ended = true
    })

    await import('../scripts/browser-server.js')

    expect(ended).toBe(true)
  })
})
