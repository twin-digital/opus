import { describe, expect, it, vi } from 'vitest'
import { createViewFailures, type ViewFailure } from './view-failures.js'

const failure = (message: string, file = 'Count.tsx'): ViewFailure => ({
  file,
  componentType: 'ct_counter',
  message,
})

const flush = () => Promise.resolve()

describe('createViewFailures', () => {
  it('starts empty', () => {
    expect(createViewFailures().current()).toEqual([])
  })

  it('adds a failure and removes it by owner', () => {
    const failures = createViewFailures()
    const a = {}
    failures.add(a, failure('boom'))
    expect(failures.current()).toEqual([failure('boom')])
    failures.remove(a)
    expect(failures.current()).toEqual([])
  })

  it('replaces the failure of an owner that adds again', () => {
    const failures = createViewFailures()
    const a = {}
    failures.add(a, failure('first'))
    failures.add(a, failure('second'))
    expect(failures.current()).toEqual([failure('second')])
  })

  it('gives one failure for two owners with the same triple, until both leave', () => {
    const failures = createViewFailures()
    const a = {}
    const b = {}
    failures.add(a, failure('boom'))
    failures.add(b, failure('boom'))
    expect(failures.current()).toHaveLength(1)
    failures.remove(a)
    expect(failures.current()).toHaveLength(1)
    failures.remove(b)
    expect(failures.current()).toEqual([])
  })

  it('keeps distinct triples apart', () => {
    const failures = createViewFailures()
    failures.add({}, failure('one'))
    failures.add({}, failure('two'))
    failures.add({}, failure('one', 'Other.tsx'))
    expect(failures.current().map((item) => `${item.file}:${item.message}`)).toEqual([
      'Count.tsx:one',
      'Count.tsx:two',
      'Other.tsx:one',
    ])
  })

  it('gives the same array until a change', () => {
    const failures = createViewFailures()
    const a = {}
    failures.add(a, failure('boom'))
    const first = failures.current()
    expect(failures.current()).toBe(first)
    failures.add(a, failure('boom'))
    failures.remove({})
    expect(failures.current()).toBe(first)
    failures.remove(a)
    expect(failures.current()).not.toBe(first)
  })

  it('calls a listener once for many changes in one microtask', async () => {
    const failures = createViewFailures()
    const listener = vi.fn()
    failures.subscribe(listener)
    const a = {}
    failures.add(a, failure('one'))
    failures.add({}, failure('two'))
    failures.remove(a)
    expect(listener).not.toHaveBeenCalled()
    await flush()
    expect(listener).toHaveBeenCalledOnce()
    failures.add({}, failure('three'))
    await flush()
    expect(listener).toHaveBeenCalledTimes(2)
  })

  it('calls no listener after it unsubscribes', async () => {
    const failures = createViewFailures()
    const listener = vi.fn()
    const unsubscribe = failures.subscribe(listener)
    unsubscribe()
    failures.add({}, failure('one'))
    await flush()
    expect(listener).not.toHaveBeenCalled()
  })

  it('holds at most 100 failures', () => {
    const failures = createViewFailures()
    for (let index = 0; index < 150; index += 1) {
      failures.add({}, failure(`message ${String(index)}`))
    }
    const current = failures.current()
    expect(current).toHaveLength(100)
    expect(current[0]?.message).toBe('message 0')
  })
})
