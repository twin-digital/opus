// @vitest-environment node
import { createServer } from 'node:net'
import { describe, expect, it } from 'vitest'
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
