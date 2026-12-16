import { createServer } from 'node:net'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { freePort, isForbiddenPort } from './ports.js'

const sequence = (ports: number[]) => {
  const asked: number[] = []
  const listen = () => {
    const port = ports[asked.length]
    asked.push(port)
    return Promise.resolve(port)
  }
  return { listen, asked }
}

describe('isForbiddenPort', () => {
  it.each([4771, 4772, 4773, 20000, 25000, 29999, 4173, 4747, 5173, 5175])('forbids %i', (port) => {
    expect(isForbiddenPort(port)).toBe(true)
  })

  it('allows 4774, 19999, and 30000', () => {
    expect([4774, 19999, 30000].map(isForbiddenPort)).toEqual([false, false, false])
  })

  it('forbids each port of the port table of the flow', () => {
    const table = readFileSync(join(import.meta.dirname, '..', '..', 'docs', 'flow', 'ports.md'), 'utf8')
    const ports = [...table.matchAll(/^\| (\d{4,5}) \|/gm)].map((match) => Number(match[1]))
    expect(ports.length).toBeGreaterThan(5)
    expect(ports.filter((port) => !isForbiddenPort(port))).toEqual([])
  })
})

describe('freePort', () => {
  it('skips forbidden ports and returns the first allowed port', async () => {
    const stub = sequence([4771, 4772, 4773, 5173, 20000, 29999, 41234])
    expect(await freePort({ listen: stub.listen })).toBe(41234)
    expect(stub.asked).toHaveLength(7)
  })

  it('fails after 20 tries', async () => {
    const stub = sequence(Array.from({ length: 30 }, () => 4771))
    await expect(freePort({ listen: stub.listen })).rejects.toThrow(/no free port/)
    expect(stub.asked).toHaveLength(20)
  })

  it('gives a port that a server can use', async () => {
    const port = await freePort()
    expect(isForbiddenPort(port)).toBe(false)
    await new Promise<void>((resolve, reject) => {
      const server = createServer()
      server.once('error', reject)
      server.listen(port, '127.0.0.1', () => {
        server.close(() => {
          resolve()
        })
      })
    })
  })
})
