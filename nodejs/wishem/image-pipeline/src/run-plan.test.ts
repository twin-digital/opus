import { describe, expect, it } from 'vitest'
import { runPlan, type InputOutcome, type PipelineHost, type Plan } from './index.js'

const plan: Plan = {
  ok: true,
  copy: ['h1', 'h2'],
  inputs: [{ type: 'a/one' }, { type: 'a/two' }, { type: 'a/three' }],
  made: {},
}

/**
 * A host that records each call. `refuseAt` is the type of the input that it refuses, `failCopy` the hash that it
 * cannot copy.
 */
const hostOf = ({ refuseAt, failCopy }: { refuseAt?: string; failCopy?: string } = {}) => {
  const calls: string[] = []
  let seq = 0
  const host: PipelineHost = {
    copyBytes: (hash) => {
      calls.push(`copy ${hash}`)
      return hash === failCopy ? Promise.reject(new Error('No bytes.')) : Promise.resolve()
    },
    submit: ({ type }): Promise<InputOutcome> => {
      calls.push(type)
      seq += 1
      return Promise.resolve(
        type === refuseAt ?
          { ok: false, reason: 'invalid', problems: [{ message: 'Not this.' }] }
        : { ok: true, seq: seq + 10 },
      )
    },
  }
  return { host, calls }
}

describe('runPlan', () => {
  it('copies the bytes, then sends the inputs in order, and gives the last seq', async () => {
    const { host, calls } = hostOf()

    await expect(runPlan(plan, host)).resolves.toEqual({ ok: true, seq: 13 })
    expect(calls).toEqual(['copy h1', 'copy h2', 'a/one', 'a/two', 'a/three'])
  })

  it('stops at the first input that the hub refuses', async () => {
    const { host, calls } = hostOf({ refuseAt: 'a/two' })

    await expect(runPlan(plan, host)).resolves.toEqual({
      ok: false,
      problem: 'Not this. The number of applied inputs: 1.',
    })
    expect(calls).toEqual(['copy h1', 'copy h2', 'a/one', 'a/two'])
  })

  it('gives the problem alone when no input was applied', async () => {
    const { host } = hostOf({ refuseAt: 'a/one' })

    await expect(runPlan(plan, host)).resolves.toEqual({ ok: false, problem: 'Not this.' })
  })

  it('gives the reason of a refusal with no problem', async () => {
    const host: PipelineHost = {
      copyBytes: () => Promise.resolve(),
      submit: () => Promise.resolve({ ok: false, reason: 'not-running', problems: [] }),
    }

    await expect(runPlan(plan, host)).resolves.toEqual({
      ok: false,
      problem: 'The workbench refused the change: not-running.',
    })
  })

  it('sends no input when a copy fails', async () => {
    const { host, calls } = hostOf({ failCopy: 'h2' })

    await expect(runPlan(plan, host)).resolves.toEqual({ ok: false, problem: 'No bytes.' })
    expect(calls).toEqual(['copy h1', 'copy h2'])
  })

  it('sends nothing for a plan that is a problem', async () => {
    const { host, calls } = hostOf()

    await expect(runPlan({ ok: false, problem: 'No.' }, host)).resolves.toEqual({ ok: false, problem: 'No.' })
    expect(calls).toEqual([])
  })

  it('gives the seq 0 for a plan with no input', async () => {
    const { host } = hostOf()

    await expect(runPlan({ ok: true, copy: [], inputs: [], made: {} }, host)).resolves.toEqual({ ok: true, seq: 0 })
  })
})
