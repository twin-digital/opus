import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { afterEach, describe, expect, it } from 'vitest'
import type { Answer } from './test-support.js'
import { FIXTURES, alive, createSession, untilDead, waitFor } from './test-support.js'

describe('the synchronous call', () => {
  const session = createSession()
  const hosts: ChildProcess[] = []

  afterEach(async () => {
    for (const host of hosts.splice(0)) {
      host.kill('SIGKILL')
    }
    expect(await session.cleanup()).toEqual([])
  }, 20_000)

  const start = session.start

  it('gives ended with the exit code when the child ends', async () => {
    const { bridge } = await start()
    expect(bridge.callSync({ id: 1, op: 'exit', code: 3 }, 6000)).toEqual({ kind: 'ended', code: 3, signal: null })
    expect(bridge.callSync({ id: 2, op: 'double', value: 1 }, 6000)).toEqual({ kind: 'ended', code: 3, signal: null })
  }, 20_000)

  it('drops a second answer of a call and an answer with an unknown id', async () => {
    const { bridge } = await start()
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
    // The stray answers arrive while this call waits.
    expect(bridge.callSync({ id: 3, op: 'delayed' }, 6000)).toEqual({
      kind: 'reply',
      reply: { id: 3, value: 'delayed' },
    })
    const pong = waitFor(bridge, 'pong')
    bridge.post({ type: 'ping', value: 1 })
    await pong
    expect(received).toEqual([{ type: 'pong', value: 1 }])
  }, 20_000)

  it('never takes an answer that comes after its call timed out as the answer of the next call', async () => {
    const { bridge } = await start()
    const received: Answer[] = []
    bridge.onMessage((message) => received.push(message))
    expect(bridge.callSync({ id: 1, op: 'late' }, 200)).toEqual({ kind: 'timed-out' })
    // The late answer of call 1 arrives while call 2 waits.
    expect(bridge.callSync({ id: 2, op: 'delayed' }, 6000)).toEqual({
      kind: 'reply',
      reply: { id: 2, value: 'delayed' },
    })
    expect(bridge.callSync({ id: 3, op: 'double', value: 4 }, 3000)).toEqual({
      kind: 'reply',
      reply: { id: 3, value: 8 },
    })
    const pong = waitFor(bridge, 'pong')
    bridge.post({ type: 'ping', value: 2 })
    await pong
    expect(received).toEqual([{ type: 'pong', value: 2 }])
  }, 20_000)

  it('gives a line message to the listener and does not answer a call with it', async () => {
    const { bridge } = await start()
    const lines = waitFor(bridge, 'line')
    expect(bridge.callSync({ id: 1, op: 'line' }, 3000)).toEqual({
      kind: 'reply',
      reply: { id: 1, value: 'after-line' },
    })
    expect(await lines).toEqual({ type: 'line', text: 'a line' })
  }, 20_000)

  it('gives a line that the child sends exactly once, and no message for the console output of the child', async () => {
    const { bridge } = await start()
    const received: Answer[] = []
    bridge.onMessage((message) => received.push(message))
    const done = waitFor(bridge, 'done')
    bridge.post({ op: 'print-line' })
    await done
    expect(received.filter((message) => message.type === 'line')).toEqual([{ type: 'line', text: 'sent' }])
  }, 20_000)

  it('sends a message that is not a call with post', async () => {
    const { bridge } = await start()
    const pong = waitFor(bridge, 'pong')
    bridge.post({ type: 'ping', value: 7 })
    expect(await pong).toEqual({ type: 'pong', value: 7 })
  }, 20_000)

  it('ends the child with a close message, and gives the same promise on each call', async () => {
    const { bridge } = await start()
    expect(session.alive().length).toBe(1)
    const closing = waitFor(bridge, 'closing', 9000)
    const first = bridge.close()
    expect(bridge.close()).toBe(first)
    await closing
    const from = Date.now()
    await first
    expect(Date.now() - from).toBeLessThan(4500)
    expect(await session.cleanup()).toEqual([])
    await bridge.close()
  }, 20_000)

  it('ends a child that ignores the close message with SIGKILL after 5 seconds', async () => {
    const { bridge, pid } = await start()
    bridge.post({ op: 'ignore-close' })
    expect(bridge.callSync({ id: 1, op: 'double', value: 1 }, 3000)).toEqual({
      kind: 'reply',
      reply: { id: 1, value: 2 },
    })
    const from = Date.now()
    await bridge.close()
    const elapsed = Date.now() - from
    expect(elapsed).toBeGreaterThanOrEqual(4500)
    expect(elapsed).toBeLessThan(15_000)
    await untilDead([pid], 3000)
    expect(alive(pid)).toBe(false)
  }, 30_000)

  it('ends a child that ignores the close message after killAfterMs', async () => {
    const { bridge, pid } = await start(undefined, 500)
    bridge.post({ op: 'ignore-close' })
    expect(bridge.callSync({ id: 1, op: 'double', value: 1 }, 3000)).toMatchObject({ kind: 'reply' })
    const from = Date.now()
    await bridge.close()
    const elapsed = Date.now() - from
    expect(elapsed).toBeGreaterThanOrEqual(450)
    // The default is 5 s.
    expect(elapsed).toBeLessThan(4000)
    await untilDead([pid], 3000)
  }, 30_000)

  it('gives closed at once for a call after close', async () => {
    const { bridge } = await start()
    const closing = bridge.close()
    const from = performance.now()
    expect(bridge.callSync({ id: 1, op: 'double', value: 1 }, 6000)).toEqual({ kind: 'closed' })
    expect(performance.now() - from).toBeLessThan(3000)
    await closing
    expect(bridge.callSync({ id: 2, op: 'double', value: 1 }, 6000)).toEqual({ kind: 'closed' })
  }, 20_000)

  it('ends the child when the parent ends with SIGKILL, also when the child blocks', async () => {
    const host = spawn(process.execPath, [`${FIXTURES}bridge-host.mjs`], { stdio: ['ignore', 'pipe', 'inherit'] })
    hosts.push(host)
    // The host prints the line only after a call to the blocked child timed out.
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
    session.track(pid)
    expect(alive(pid)).toBe(true)
    host.kill('SIGKILL')
    const start = Date.now()
    await untilDead([pid], 15_000)
    expect(alive(pid)).toBe(false)
    expect(Date.now() - start).toBeLessThan(10_000)
  }, 40_000)
})
