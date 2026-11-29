import { afterEach, describe, expect, it } from 'vitest'
import { ECHO, children, startFixtureBridge, untilNoChildren, waitFor } from './test-support.js'

describe('the probe of the synchronous call', () => {
  const closers: (() => Promise<void>)[] = []

  afterEach(async () => {
    for (const close of closers.splice(0)) {
      await close()
    }
    await untilNoChildren(5000)
    expect(children()).toEqual([])
  })

  const start = async () => {
    const started = startFixtureBridge()
    closers.push(() => started.bridge.close())
    await waitFor(started.bridge, 'ready')
    return started
  }

  it('answers 200 calls in order, under the permission model', async () => {
    const { bridge, execArgv } = await start()
    expect(execArgv[0]).toBe('--permission')
    const times: number[] = []
    const begin = performance.now()
    for (let index = 0; index < 200; index += 1) {
      const from = performance.now()
      const result = bridge.callSync({ id: index + 1, op: 'double', value: index }, 3000)
      times.push(performance.now() - from)
      expect(result).toEqual({ kind: 'reply', reply: { id: index + 1, value: index * 2 } })
    }
    const total = performance.now() - begin
    const sorted = times.sort((a, b) => a - b)
    const median = sorted[100] ?? 0
    console.log(
      `PROBE total=${total.toFixed(1)}ms median=${median.toFixed(3)}ms max=${(sorted[199] ?? 0).toFixed(1)}ms`,
    )
    expect(median).toBeLessThan(50)
  }, 30_000)

  it('runs the child with the permission model and the read paths of scriptProcessOptions', async () => {
    const { bridge } = await start()
    expect(bridge.callSync({ id: 1, op: 'read', path: '/etc/hostname' }, 3000)).toEqual({
      kind: 'reply',
      reply: { id: 1, code: 'ERR_ACCESS_DENIED' },
    })
    expect(bridge.callSync({ id: 2, op: 'read', path: ECHO }, 3000)).toEqual({
      kind: 'reply',
      reply: { id: 2, code: 'READ' },
    })
    expect(bridge.callSync({ id: 3, op: 'permission' }, 3000)).toEqual({
      kind: 'reply',
      reply: { id: 3, value: true },
    })
  }, 30_000)

  it('gives timed-out after the limit when the child does not answer', async () => {
    const { bridge } = await start()
    const from = performance.now()
    const result = bridge.callSync({ id: 1, op: 'silent' }, 1000)
    const elapsed = performance.now() - from
    expect(result).toEqual({ kind: 'timed-out' })
    expect(elapsed).toBeGreaterThanOrEqual(900)
    expect(elapsed).toBeLessThan(3000)
  }, 9000)

  it('leaves no child after close', async () => {
    const { bridge } = await start()
    expect(children().length).toBeGreaterThan(0)
    await bridge.close()
    await untilNoChildren(5000)
    expect(children()).toEqual([])
  }, 30_000)
})
