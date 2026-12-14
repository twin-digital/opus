import { storeInputs } from '@thrashplay/wishem-core'
import { runPlan, type Input, type Plan } from '@thrashplay/wishem-image-pipeline'
import type { InputPort } from '@thrashplay/wishem-renderer-react'
import { describe, expect, it } from 'vitest'
import { pagePipelineHost } from './pipeline-host.js'

const first = storeInputs('product').removeEntity('e_1')
const second = storeInputs('product').removeEntity('e_2')
const third = storeInputs('product').removeEntity('e_3')

const planOf = (inputs: readonly Input[], copy: readonly string[] = []): Plan => ({
  ok: true,
  copy,
  inputs,
  made: {},
})

/**
 * A port that records each input. It refuses the input with the number `refuse`.
 */
const fakePort = (refuse?: number) => {
  const sent: unknown[] = []
  const input: InputPort = {
    submit: (message) => {
      sent.push(message)
      return Promise.resolve(
        sent.length === refuse ?
          { ok: false, reason: 'invalid', problems: [{ message: 'The stage is gone.' }] }
        : { ok: true, seq: sent.length + 10 },
      )
    },
  }
  return { input, sent }
}

describe('pagePipelineHost', () => {
  it('sends the inputs of a plan to the input port in order', async () => {
    const { input, sent } = fakePort()
    expect(await runPlan(planOf([first, second, third]), pagePipelineHost(input))).toEqual({ ok: true, seq: 13 })
    expect(sent).toEqual([first, second, third])
  })

  it('stops at a refused input and gives its problem', async () => {
    const { input, sent } = fakePort(2)
    expect(await runPlan(planOf([first, second, third]), pagePipelineHost(input))).toEqual({
      ok: false,
      problem: 'The stage is gone. The number of applied inputs: 1.',
    })
    expect(sent).toEqual([first, second])
  })

  it('refuses each input with no input port', async () => {
    expect(await pagePipelineHost(undefined).submit(first)).toEqual({
      ok: false,
      reason: 'not-permitted',
      problems: [],
    })
  })

  it('copies no bytes, so a plan with a copy sends no input', async () => {
    const { input, sent } = fakePort()
    const hash = `sha256-${'a'.repeat(64)}`
    expect(await runPlan(planOf([first], [hash]), pagePipelineHost(input))).toEqual({
      ok: false,
      problem: 'The page cannot copy bytes.',
    })
    expect(sent).toEqual([])
  })
})
