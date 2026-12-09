import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { checkProductScripts, childProcessLauncher } from './launchers.js'

class FakeChild extends EventEmitter {
  pid = 4242
  stdout = null
  stderr = null
  send = vi.fn()
  kill = vi.fn(() => {
    queueMicrotask(() => this.emit('close', null, 'SIGKILL'))
    return true
  })
}

const hoisted = vi.hoisted(() => ({
  fork: vi.fn(),
  options: vi.fn(() => ({ execArgv: [], env: {} })),
}))

vi.mock('node:child_process', () => ({
  fork: hoisted.fork,
  spawn: () => ({ on: () => undefined, unref: () => undefined }),
}))

vi.mock('./script-process.js', () => ({ scriptProcessOptions: hoisted.options }))

describe('checkProductScripts with a fake child process', () => {
  let child = new FakeChild()

  beforeEach(() => {
    child = new FakeChild()
    hoisted.fork.mockReset()
    hoisted.fork.mockReturnValue(child)
    hoisted.options.mockClear()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('makes the options of a process with no link, for the folder', async () => {
    const result = checkProductScripts('/scripts')
    child.emit('message', { t: 'checked', count: 2 })
    expect(await result).toEqual({ ok: true, count: 2 })
    expect(hoisted.options).toHaveBeenCalledWith('/scripts', { link: false, slots: true })
  })

  it('gives the reason load with the text of an error of the child process', async () => {
    const result = checkProductScripts('/scripts')
    child.emit('error', new Error('spawn failed'))
    expect(await result).toEqual({ ok: false, reason: 'load', message: expect.stringContaining('spawn failed') })
  })

  it('gives the reason load with the exit code of a child that ends before it answers', async () => {
    const result = checkProductScripts('/scripts')
    child.emit('close', 3, null)
    expect(await result).toEqual({
      ok: false,
      reason: 'load',
      message: 'The process of the construct ended with the exit code 3.',
    })
  })

  it('gives the reason scripts with the message of a refused check', async () => {
    const result = checkProductScripts('/scripts')
    child.emit('message', { t: 'refused', message: 'bad sidecar' })
    expect(await result).toEqual({ ok: false, reason: 'scripts', message: 'bad sidecar' })
  })

  it('clears the timer of the answer limit and kills the child when the check ends', async () => {
    vi.useFakeTimers()
    const result = checkProductScripts('/scripts')
    expect(vi.getTimerCount()).toBe(1)
    child.emit('message', { t: 'checked', count: 1 })
    await result
    expect(vi.getTimerCount()).toBe(0)
    expect(child.kill).toHaveBeenCalledWith('SIGKILL')
  })

  it('gives the reason load when the check does not end in the answer limit', async () => {
    vi.useFakeTimers()
    const result = checkProductScripts('/scripts', { answerMs: 2000 })
    child.emit('message', { t: 'checking' })
    await vi.advanceTimersByTimeAsync(2000)
    expect(await result).toEqual({ ok: false, reason: 'load', message: 'The check did not end in 2 seconds.' })
  })

  it('does not count the start of the child process in the answer limit', async () => {
    vi.useFakeTimers()
    const result = checkProductScripts('/scripts')
    await vi.advanceTimersByTimeAsync(19_999)
    child.emit('message', { t: 'checking' })
    await vi.advanceTimersByTimeAsync(4999)
    child.emit('message', { t: 'checked', count: 1 })
    expect(await result).toEqual({ ok: true, count: 1 })
  })

  it('gives the reason load when the child does not start the check in 20 seconds', async () => {
    vi.useFakeTimers()
    const result = checkProductScripts('/scripts')
    await vi.advanceTimersByTimeAsync(20_000)
    expect(await result).toEqual({ ok: false, reason: 'load', message: 'The check did not start in 20 seconds.' })
    expect(child.kill).toHaveBeenCalledWith('SIGKILL')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('starts the answer limit only one time', async () => {
    vi.useFakeTimers()
    const result = checkProductScripts('/scripts', { answerMs: 2000 })
    child.emit('message', { t: 'checking' })
    await vi.advanceTimersByTimeAsync(1999)
    child.emit('message', { t: 'checking' })
    await vi.advanceTimersByTimeAsync(1)
    expect(await result).toEqual({ ok: false, reason: 'load', message: 'The check did not end in 2 seconds.' })
  })
})

describe('childProcessLauncher with a fake child process', () => {
  it('makes the options of a process with a link, for the folder of the product scripts', async () => {
    const child = new FakeChild()
    hoisted.fork.mockReset()
    hoisted.fork.mockReturnValue(child)
    hoisted.options.mockClear()
    const launched = childProcessLauncher({ productScripts: '/product' })({
      id: 'play',
      model: { assets: [], definitions: [], entities: [] },
      running: true,
    })
    expect(hoisted.options).toHaveBeenCalledWith('/product', { link: true, slots: true })
    child.emit('close', 1, null)
    await expect(launched).rejects.toThrow('exit code 1')
  })
})
