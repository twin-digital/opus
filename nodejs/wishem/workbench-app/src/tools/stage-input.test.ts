import type { ConstructList } from '@thrashplay/wishem-construct-manager'
import type { Input, SubmitResult } from '@thrashplay/wishem-hub'
import type { InputPort } from '@thrashplay/wishem-renderer-react'
import { describe, expect, it, vi } from 'vitest'
import { fakeStagePort } from '../test/stage.js'
import { createStageInput, lastSendOf, reasonOf, waitForSend } from './stage-input.js'

const listWith = (lastSend?: { seq: number; result: unknown }): Record<string, unknown> => ({
  constructs: {
    constructs: { play: { want: 'running', status: 'running', ...(lastSend ? { lastSend } : {}) } },
  } satisfies { constructs: Record<string, unknown> },
})

const SEND: Input = { type: 'update/send', payload: { component: 'c_1', name: 'reset' } }

describe('lastSendOf and reasonOf', () => {
  it('reads the last send of play', () => {
    const result = { ok: true, seq: 4 }
    expect(lastSendOf(fakeStagePort(listWith({ seq: 4, result })))).toEqual({ seq: 4, result })
    expect(lastSendOf(fakeStagePort({}))).toBeUndefined()
  })

  it('gives the first problem, the message of an error, or the reason', () => {
    expect(reasonOf({ ok: true, seq: 1 })).toBe('')
    expect(reasonOf({ ok: false, reason: 'error', message: 'It broke.' })).toBe('It broke.')
    expect(reasonOf({ ok: false, reason: 'invalid', problems: [{ message: 'No.' }] })).toBe('No.')
    expect(reasonOf({ ok: false, reason: 'invalid', problems: [] })).toBe('invalid')
  })
})

describe('waitForSend', () => {
  it('gives the last send when its seq is reached after a change', async () => {
    const port = fakeStagePort(listWith())
    const waiting = waitForSend(port, 5)
    port.set(listWith({ seq: 5, result: { ok: true, seq: 5 } }))
    await expect(waiting).resolves.toMatchObject({ seq: 5 })
  })
})

describe('createStageInput', () => {
  const setup = (reply: SubmitResult) => {
    const submit = vi.fn<InputPort['submit']>(() => Promise.resolve(reply))
    const port = fakeStagePort(listWith())
    return { submit, port, stage: createStageInput({ input: { submit }, port }) }
  }

  it('sends update/send to play as constructs/send, and gives the accepted result of the construct', async () => {
    const { submit, port, stage } = setup({ ok: true, seq: 7 })
    const outcome = stage.submit(SEND)
    await Promise.resolve()
    port.set(listWith({ seq: 7, result: { ok: true, seq: 3 } }))
    await expect(outcome).resolves.toEqual({ ok: true, seq: 3 })
    expect(submit).toHaveBeenCalledExactlyOnceWith({
      type: 'constructs/send',
      payload: { construct: 'play', input: SEND },
    })
  })

  it('sends tasks/stop to play as constructs/send, and gives the result of the construct', async () => {
    const onRefused = vi.fn()
    const submit = vi.fn<InputPort['submit']>(() => Promise.resolve({ ok: true, seq: 7 }))
    const port = fakeStagePort(listWith())
    const stop: Input = { type: 'tasks/stop', payload: { component: 'c_1' } }
    const outcome = createStageInput({ input: { submit }, port, onRefused }).submit(stop)
    await Promise.resolve()
    port.set(listWith({ seq: 7, result: { ok: true, seq: 3 } }))
    await expect(outcome).resolves.toEqual({ ok: true, seq: 3 })
    expect(submit).toHaveBeenCalledExactlyOnceWith({
      type: 'constructs/send',
      payload: { construct: 'play', input: stop },
    })
    expect(onRefused).not.toHaveBeenCalled()
  })

  it('gives the rejection of the construct with its problems', async () => {
    const { port, stage } = setup({ ok: true, seq: 7 })
    const outcome = stage.submit(SEND)
    await Promise.resolve()
    const problems = [{ message: 'A fault of the script Count holds the construct.' }]
    port.set(listWith({ seq: 7, result: { ok: false, reason: 'invalid', problems } }))
    await expect(outcome).resolves.toEqual({ ok: false, reason: 'invalid', problems })
  })

  it('sends the values of a custom event to play as they are', async () => {
    const { submit, port, stage } = setup({ ok: true, seq: 7 })
    const add: Input = { type: 'update/send', payload: { component: 'c_1', name: 'add', values: { by: 5 } } }
    const outcome = stage.submit(add)
    await Promise.resolve()
    port.set(listWith({ seq: 7, result: { ok: true, seq: 3 } }))
    await expect(outcome).resolves.toEqual({ ok: true, seq: 3 })
    expect(submit).toHaveBeenCalledExactlyOnceWith({
      type: 'constructs/send',
      payload: {
        construct: 'play',
        input: { type: 'update/send', payload: { component: 'c_1', name: 'add', values: { by: 5 } } },
      },
    })
  })

  it('gives invalid with the problem of the product construct for values that are not correct', async () => {
    const { submit, port, stage } = setup({ ok: true, seq: 7 })
    const wrong: Input = { type: 'update/send', payload: { component: 'c_1', name: 'add', values: { by: [5] } } }
    const outcome = stage.submit(wrong)
    await Promise.resolve()
    const problems = [{ message: 'The value "by" of the event is not a number, a text, or a boolean.' }]
    port.set(listWith({ seq: 7, result: { ok: false, reason: 'invalid', problems } }))
    await expect(outcome).resolves.toEqual({ ok: false, reason: 'invalid', problems })
    expect(submit).toHaveBeenCalledExactlyOnceWith({
      type: 'constructs/send',
      payload: { construct: 'play', input: wrong },
    })
  })

  it('gives "The product gave no answer." at the limit of 5 seconds and not before', async () => {
    vi.useFakeTimers()
    try {
      const { stage } = setup({ ok: true, seq: 7 })
      let settled: SubmitResult | undefined
      void stage.submit(SEND).then((result) => {
        settled = result
      })
      await vi.advanceTimersByTimeAsync(4999)
      expect(settled).toBeUndefined()
      await vi.advanceTimersByTimeAsync(1)
      expect(settled).toEqual({ ok: false, reason: 'invalid', problems: [{ message: 'The product gave no answer.' }] })
    } finally {
      vi.useRealTimers()
    }
  })

  it('gives the rejection of the workbench when the manager refuses the input', async () => {
    const rejection: SubmitResult = { ok: false, reason: 'invalid', problems: [{ message: 'play does not run.' }] }
    const { stage } = setup(rejection)
    await expect(stage.submit(SEND)).resolves.toEqual(rejection)
  })

  it.each(['store/set-field', 'time/advance', 'update/resume', 'constructs/start', 'tasks/restore', 'tasks/result'])(
    'rejects %s with not-permitted and sends nothing',
    async (type) => {
      const { submit, stage } = setup({ ok: true, seq: 1 })
      await expect(stage.submit({ type })).resolves.toEqual({ ok: false, reason: 'not-permitted', problems: [] })
      expect(submit).not.toHaveBeenCalled()
    },
  )

  it('calls onRefused once for each refused input, and for no accepted input', async () => {
    const onRefused = vi.fn()
    const submit = vi.fn<InputPort['submit']>(() => Promise.resolve({ ok: true, seq: 7 }))
    const port = fakeStagePort(listWith())
    const stage = createStageInput({ input: { submit }, port, onRefused })
    await stage.submit({ type: 'store/set-field' })
    await stage.submit({ type: 'time/advance' })
    expect(onRefused).toHaveBeenCalledTimes(2)
    const sending = stage.submit(SEND)
    await Promise.resolve()
    port.set(listWith({ seq: 7, result: { ok: true, seq: 3 } }))
    await sending
    expect(onRefused).toHaveBeenCalledTimes(2)
  })

  it('calls onRefused when there is no page input port', async () => {
    const onRefused = vi.fn()
    const stage = createStageInput({ input: undefined, port: fakeStagePort(listWith()), onRefused })
    await stage.submit({ type: 'store/set-field' })
    expect(onRefused).toHaveBeenCalledOnce()
  })

  it('rejects with not-permitted when there is no page input port', async () => {
    const stage = createStageInput({ input: undefined, port: fakeStagePort(listWith()) })
    await expect(stage.submit(SEND)).resolves.toMatchObject({ ok: false, reason: 'not-permitted' })
  })

  it('has no input subsystem: the port has only submit', () => {
    expect(Object.keys(setup({ ok: true, seq: 1 }).stage)).toEqual(['submit'])
  })
})
