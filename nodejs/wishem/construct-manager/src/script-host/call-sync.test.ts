import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { afterEach, describe, expect, it } from 'vitest'
import type { Answer } from './test-support.js'
import { FIXTURES, children, startFixtureBridge, untilNoChildren, waitFor } from './test-support.js'

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

describe('the synchronous call', () => {
  const closers: (() => Promise<void>)[] = []
  const hosts: ChildProcess[] = []

  afterEach(async () => {
    for (const host of hosts.splice(0)) {
      host.kill('SIGKILL')
    }
    for (const close of closers.splice(0)) {
      await close()
    }
    await untilNoChildren(5000)
    expect(children()).toEqual([])
  })

  const start = async () => {
    const { bridge } = startFixtureBridge()
    closers.push(() => bridge.close())
    await waitFor(bridge, 'ready')
    return bridge
  }

  it('gives ended with the exit code when the child ends', async () => {
    const bridge = await start()
    expect(bridge.callSync({ id: 1, op: 'exit', code: 3 }, 6000)).toEqual({ kind: 'ended', code: 3, signal: null })
    expect(bridge.callSync({ id: 2, op: 'double', value: 1 }, 6000)).toEqual({ kind: 'ended', code: 3, signal: null })
  }, 20_000)

  it('drops a second answer of a call and an answer with an unknown id', async () => {
    const bridge = await start()
    const received: Answer[] = []
    bridge.onMessage((message) => received.push(message))
    expect(bridge.callSync({ id: 1, op: 'twice' }, 3000)).toEqual({
      kind: 'reply',
      reply: { id: 1, value: 'first' },
    })
    expect(bridge.callSync({ id: 2, op: 'unknown' }, 3000)).toEqual({
      kind: 'reply',
      reply: { id: 2, value: 'known' },
    })
    expect(bridge.callSync({ id: 3, op: 'double', value: 5 }, 3000)).toEqual({
      kind: 'reply',
      reply: { id: 3, value: 10 },
    })
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(received).toEqual([])
  }, 20_000)

  it('gives a line message to the listener and does not answer a call with it', async () => {
    const bridge = await start()
    const lines = waitFor(bridge, 'line')
    expect(bridge.callSync({ id: 1, op: 'line' }, 3000)).toEqual({
      kind: 'reply',
      reply: { id: 1, value: 'after-line' },
    })
    expect(await lines).toEqual({ type: 'line', text: 'a line' })
  }, 20_000)

  it('sends a message that is not a call with post', async () => {
    const bridge = await start()
    const pong = waitFor(bridge, 'pong')
    bridge.post({ type: 'ping', value: 7 })
    expect(await pong).toEqual({ type: 'pong', value: 7 })
  }, 20_000)

  it('ends the child with close, and gives the same promise on each call', async () => {
    const bridge = await start()
    expect(children().length).toBeGreaterThan(0)
    const first = bridge.close()
    expect(bridge.close()).toBe(first)
    await first
    await untilNoChildren(5000)
    expect(children()).toEqual([])
    await bridge.close()
  }, 20_000)

  it('ends the child when the parent ends with SIGKILL, also when the child blocks', async () => {
    const host = spawn(process.execPath, [`${FIXTURES}bridge-host.mjs`], { stdio: ['ignore', 'pipe', 'inherit'] })
    hosts.push(host)
    const pid = await new Promise<number>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error('The host printed no child PID in 9 seconds.'))
      }, 9000)
      let text = ''
      host.stdout.on('data', (chunk: Buffer) => {
        text += chunk.toString()
        const found = /^CHILD (\d+)$/m.exec(text)
        if (found?.[1] !== undefined) {
          clearTimeout(timer)
          resolve(Number(found[1]))
        }
      })
    })
    expect(alive(pid)).toBe(true)
    // The child gets the block message after the line is printed.
    await new Promise((resolve) => setTimeout(resolve, 300))
    host.kill('SIGKILL')
    const end = Date.now() + 15_000
    const start = Date.now()
    while (alive(pid) && Date.now() < end) {
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    expect(alive(pid)).toBe(false)
    expect(Date.now() - start).toBeLessThan(5000)
  }, 40_000)
})
