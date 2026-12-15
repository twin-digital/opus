import { describe, expect, it } from 'vitest'
import { PIPELINE_FIELDS } from './ids.js'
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

const holdInput = (value: boolean) => ({
  type: 'store/set-field',
  payload: { component: 'c1', field: PIPELINE_FIELDS.hold, value },
})

describe('runPlan with ensure, copyToProduct, and a hold', () => {
  const withHold: Plan = {
    ok: true,
    copy: [],
    inputs: [holdInput(true), { type: 'a/two' }, { type: 'a/three' }],
    made: {},
  }

  it('calls ensure, then copy, then copyToProduct, then the inputs', async () => {
    const calls: string[] = []
    const host: PipelineHost = {
      ensure: (hash) => Promise.resolve(void calls.push(`ensure ${hash}`)),
      copyBytes: (hash) => Promise.resolve(void calls.push(`copy ${hash}`)),
      copyToProduct: (hash) => Promise.resolve(void calls.push(`product ${hash}`)),
      submit: ({ type }) => {
        calls.push(type)
        return Promise.resolve({ ok: true as const, seq: 1 })
      },
    }

    await runPlan(
      { ok: true, ensure: ['e1'], copy: ['c1'], copyToProduct: ['p1'], inputs: [{ type: 'a/one' }], made: {} },
      host,
    )

    expect(calls).toEqual(['ensure e1', 'copy c1', 'product p1', 'a/one'])
  })

  it('gives a problem for a host with no ensure, and sends no input', async () => {
    const { host, calls } = hostOf()

    await expect(runPlan({ ...plan, ensure: ['e1'] }, host)).resolves.toEqual({
      ok: false,
      problem: 'The host has no ensure.',
    })
    expect(calls).toEqual([])
  })

  it('sends one input that clears the hold after a refused input, and gives the problem', async () => {
    const { host, calls } = hostOf({ refuseAt: 'a/two' })
    const sent: unknown[] = []
    const submit = host.submit.bind(host)
    host.submit = (input) => {
      sent.push(input)
      return submit(input)
    }

    await expect(runPlan(withHold, host)).resolves.toEqual({
      ok: false,
      problem: 'Not this. The number of applied inputs: 1.',
    })
    expect(sent).toEqual([holdInput(true), { type: 'a/two' }, holdInput(false)])
    expect(calls).not.toContain('a/three')
  })

  it('clears no hold when the refused input is the hold itself', async () => {
    const { host, calls } = hostOf({ refuseAt: 'store/set-field' })

    await runPlan(withHold, host)

    expect(calls).toEqual(['store/set-field'])
  })

  it('clears no hold for a plan that sets none', async () => {
    const { host, calls } = hostOf({ refuseAt: 'a/two' })

    await runPlan(plan, host)

    expect(calls).toEqual(['copy h1', 'copy h2', 'a/one', 'a/two'])
  })
})
