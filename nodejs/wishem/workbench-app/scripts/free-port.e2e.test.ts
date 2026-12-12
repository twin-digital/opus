// @vitest-environment node
import { createServer, Server } from 'node:net'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { freePorts } from '../tests/free-port.ts'

const canListen = (port: number) =>
  new Promise<boolean>((resolve) => {
    const server = createServer()
    server.once('error', () => {
      resolve(false)
    })
    server.listen(port, '127.0.0.1', () => {
      server.close(() => {
        resolve(true)
      })
    })
  })

describe('freePorts', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('holds all ports open at the same time until the first close', async () => {
    const servers: Server[] = []
    let openAtFirstClose: number | undefined
    const listen = Server.prototype.listen
    const close = Server.prototype.close
    vi.spyOn(Server.prototype, 'listen').mockImplementation(function (this: Server, ...args: unknown[]) {
      servers.push(this)
      const result: Server = Reflect.apply(listen, this, args)
      return result
    } as Server['listen'])
    vi.spyOn(Server.prototype, 'close').mockImplementation(function (this: Server, ...args: unknown[]) {
      openAtFirstClose ??= servers.filter((server) => server.listening).length
      const result: Server = Reflect.apply(close, this, args)
      return result
    })
    await freePorts(5)
    expect(openAtFirstClose).toBe(5)
  })

  it('gives different ports at the same time, and each port is free', async () => {
    const ports = await freePorts(20)
    expect(new Set(ports).size).toBe(20)
    expect(await Promise.all(ports.map(canListen))).toEqual(ports.map(() => true))
  })

  it('gives different ports to two calls at the same time', async () => {
    const [first, second] = await Promise.all([freePorts(10), freePorts(10)])
    expect(new Set([...first, ...second]).size).toBe(20)
  })
})
