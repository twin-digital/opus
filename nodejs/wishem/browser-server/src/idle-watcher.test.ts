import { spawn } from 'node:child_process'
import { createServer, connect, type AddressInfo } from 'node:net'
import { describe, expect, it } from 'vitest'
import { idleWatcher } from './idle-watcher.js'

describe('idleWatcher', () => {
  const run = (script: string, limitMs: number) =>
    new Promise<{ elapsedMs: number; timedOut: boolean }>((resolve) => {
      const started = Date.now()
      const child = spawn('sh', ['-c', script], { stdio: 'ignore', detached: true })
      const timer = setTimeout(() => {
        try {
          process.kill(-(child.pid ?? 0), 'SIGKILL')
        } catch {
          // The group has ended.
        }
        resolve({ elapsedMs: Date.now() - started, timedOut: true })
      }, limitMs)
      child.on('exit', () => {
        clearTimeout(timer)
        resolve({ elapsedMs: Date.now() - started, timedOut: false })
      })
    })

  it('stops the command when no client holds a connection for the limit', async () => {
    const result = await run(idleWatcher('sleep 60', 59_999, 2, 1), 20_000)
    expect(result.timedOut).toBe(false)
    expect(result.elapsedMs).toBeGreaterThanOrEqual(2000)
  }, 30_000)

  it('keeps the command while a client holds a connection', async () => {
    const server = createServer()
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address() as AddressInfo
    const client = connect(port, '127.0.0.1')
    await new Promise((resolve) => client.once('connect', resolve))
    try {
      const result = await run(idleWatcher('sleep 60', port, 2, 1), 8000)
      expect(result.timedOut).toBe(true)
    } finally {
      client.destroy()
      server.close()
    }
  }, 30_000)

  it('names the port in hexadecimal', () => {
    expect(idleWatcher('x', 3300, 600)).toContain(':0CE4$/')
  })
})
