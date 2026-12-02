import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'

const stubs = vi.hoisted(() => ({
  attach: vi.fn(),
  close: vi.fn(),
  started: vi.fn(),
}))

vi.mock('./product-construct.js', () => ({
  startProductConstruct: (options: unknown) => {
    stubs.started(options)
    return Promise.resolve({
      id: 'play',
      linkUrl: 'ws://127.0.0.1:1/link',
      hub: { attach: stubs.attach },
      close: stubs.close,
    })
  },
}))

const { inProcessLauncher } = await import('./launchers.js')

const start = { id: 'play', model: { entities: [] } as never, running: true }

const makePort = () => ({ close: vi.fn() })

const SCRIPTS = fileURLToPath(new URL('../../sample-product/scripts', import.meta.url))

describe('inProcessLauncher', () => {
  it('gives the ID of this process to onProcess and to pid', async () => {
    stubs.attach.mockReset()
    stubs.close.mockReset().mockResolvedValue(undefined)
    stubs.attach.mockImplementation(() => makePort())
    const pids: number[] = []
    const launched = await inProcessLauncher()(start, { onProcess: (pid) => pids.push(pid) })
    expect(pids).toEqual([process.pid])
    expect(launched.pid).toBe(process.pid)
  })

  it('closes the construct and rejects when a port cannot attach', async () => {
    stubs.attach.mockReset()
    stubs.close.mockReset().mockResolvedValue(undefined)
    stubs.attach.mockImplementation(() => {
      throw new Error('The ID is in use.')
    })
    await expect(inProcessLauncher()(start)).rejects.toThrow('The ID is in use.')
    expect(stubs.close).toHaveBeenCalledTimes(1)
  })

  it('closes both ports and the construct one time, and gives the same promise', async () => {
    stubs.attach.mockReset()
    stubs.close.mockReset().mockResolvedValue(undefined)
    const ports = [makePort(), makePort()]
    stubs.attach.mockImplementationOnce(() => ports[0]).mockImplementationOnce(() => ports[1])
    const launched = await inProcessLauncher()(start)
    const first = launched.close()
    expect(launched.close()).toBe(first)
    await first
    expect(ports[0].close).toHaveBeenCalledTimes(1)
    expect(ports[1].close).toHaveBeenCalledTimes(1)
    expect(stubs.close).toHaveBeenCalledTimes(1)
  })

  it('loads the script set of the folder for the library and the watch', async () => {
    stubs.started.mockReset()
    stubs.attach.mockReset().mockImplementation(() => makePort())
    stubs.close.mockReset().mockResolvedValue(undefined)
    await inProcessLauncher({ productScripts: SCRIPTS })(start)
    expect(stubs.started).toHaveBeenCalledWith(
      expect.objectContaining({ library: expect.anything() as unknown, startWatch: expect.any(Function) as unknown }),
    )
  })

  it('gives readBytes to the construct, and none when the option is absent', async () => {
    stubs.started.mockReset()
    stubs.attach.mockReset().mockImplementation(() => makePort())
    stubs.close.mockReset().mockResolvedValue(undefined)
    const readBytes = vi.fn(() => Promise.resolve(undefined))
    await inProcessLauncher({ readBytes })(start)
    await inProcessLauncher()(start)
    const [withBytes, withoutBytes] = stubs.started.mock.calls.map(([options]) => options as Record<string, unknown>)
    expect(withBytes?.readBytes).toBe(readBytes)
    expect(withoutBytes).not.toHaveProperty('readBytes')
  })
})
