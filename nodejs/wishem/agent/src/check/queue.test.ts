import { describe, expect, it } from 'vitest'
import { QueueError, createQueue } from './queue.js'

interface Deferred {
  readonly promise: Promise<string>
  resolve(value: string): void
  reject(error: Error): void
}

const deferred = (): Deferred => {
  let resolve!: (value: string) => void
  let reject!: (error: Error) => void
  const promise = new Promise<string>((done, fail) => {
    resolve = done
    reject = fail
  })
  return { promise, resolve, reject }
}

const reasonOf = (promise: Promise<unknown>): Promise<unknown> =>
  promise.then(
    () => 'resolved',
    (error: unknown) => (error instanceof QueueError ? error.reason : error),
  )

describe('createQueue', () => {
  it('starts the first task at once and the others in their order', async () => {
    const queue = createQueue()
    const order: string[] = []
    const gates = [deferred(), deferred(), deferred()]
    const results = gates.map((gate, index) =>
      queue.enqueue(() => {
        order.push(`start ${String(index)}`)
        return gate.promise
      }),
    )
    expect(order).toEqual(['start 0'])
    gates[0]?.resolve('a')
    expect(await results[0]).toBe('a')
    await Promise.resolve()
    expect(order).toEqual(['start 0', 'start 1'])
    gates[1]?.resolve('b')
    expect(await results[1]).toBe('b')
    gates[2]?.resolve('c')
    expect(await results[2]).toBe('c')
    expect(order).toEqual(['start 0', 'start 1', 'start 2'])
  })

  it('runs one task and keeps 4 waiting, and refuses the sixth with busy', async () => {
    const queue = createQueue()
    const gates = Array.from({ length: 5 }, deferred)
    const started: number[] = []
    const results = gates.map((gate, index) =>
      queue.enqueue(() => {
        started.push(index)
        return gate.promise
      }),
    )
    const sixth = queue.enqueue(() => {
      started.push(5)
      return Promise.resolve('six')
    })
    expect(await reasonOf(sixth)).toBe('busy')
    expect(started).toEqual([0])
    for (const [index, gate] of gates.entries()) {
      gate.resolve(`r${String(index)}`)
      expect(await results[index]).toBe(`r${String(index)}`)
    }
    expect(started).toEqual([0, 1, 2, 3, 4])
  })

  it('accepts a new task when a task has ended', async () => {
    const queue = createQueue()
    const gate = deferred()
    const first = queue.enqueue(() => gate.promise)
    gate.resolve('a')
    await first
    expect(await queue.enqueue(() => Promise.resolve('b'))).toBe('b')
  })

  it('starts the next task when a task rejects', async () => {
    const queue = createQueue()
    const gate = deferred()
    const first = queue.enqueue(() => gate.promise)
    const second = queue.enqueue(() => Promise.resolve('b'))
    gate.reject(new Error('x'))
    await expect(first).rejects.toThrow('x')
    expect(await second).toBe('b')
  })

  it('removes a waiting task that is not wanted when its turn comes', async () => {
    const queue = createQueue()
    const gate = deferred()
    let wanted = true
    let ran = false
    const first = queue.enqueue(() => gate.promise)
    const second = queue.enqueue(
      () => {
        ran = true
        return Promise.resolve('b')
      },
      () => wanted,
    )
    const third = queue.enqueue(() => Promise.resolve('c'))
    wanted = false
    gate.resolve('a')
    await first
    expect(await reasonOf(second)).toBe('unwanted')
    expect(await third).toBe('c')
    expect(ran).toBe(false)
  })

  it('rejects each waiting task with closed at close, and lets the running task end', async () => {
    const queue = createQueue()
    const gate = deferred()
    const first = queue.enqueue(() => gate.promise)
    const second = queue.enqueue(() => Promise.resolve('b'))
    queue.close()
    expect(await reasonOf(second)).toBe('closed')
    gate.resolve('a')
    expect(await first).toBe('a')
  })

  it('rejects a task after close with closed', async () => {
    const queue = createQueue()
    queue.close()
    expect(await reasonOf(queue.enqueue(() => Promise.resolve('a')))).toBe('closed')
  })
})
