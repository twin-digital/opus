import { IDLE_TASK } from '@thrashplay/wishem-core'
import { stubViewTools } from '@thrashplay/wishem-renderer-react'
import { describe, expect, it } from 'vitest'
import { paidSend } from './paid-send.js'

const PAID = 'c_paid'
const FREE = 'c_free'
const REFUSAL = 'A run that costs money starts only from a click.'

const run = (component: string) => ({ type: 'update/send', payload: { component, name: 'run' } })

/**
 * The tools of the view of `component`. Only `c_paid` has a script with a secret.
 */
const wrap = (component: string, active: boolean) => {
  const stub = stubViewTools()
  const tools = paidSend(
    stub.tools,
    component,
    (other) => other === PAID,
    () => active,
  )
  return { tools, calls: stub.calls }
}

describe('paidSend', () => {
  it('sends nothing for a send with no click and throws', () => {
    const { tools, calls } = wrap(PAID, false)
    expect(() => tools.send('run')).toThrow(REFUSAL)
    expect(calls).toEqual([])
  })

  it('sends nothing for a submit of update/send with no click and throws', () => {
    // The payload names the component, so the component of the view does not count.
    const { tools, calls } = wrap(FREE, false)
    expect(() => tools.submit(run(PAID))).toThrow(REFUSAL)
    expect(calls).toEqual([])
  })

  it('sends a send and a submit from a click', async () => {
    const { tools, calls } = wrap(PAID, true)
    await expect(tools.send('run', { count: 2 })).resolves.toEqual({ ok: true, seq: 1 })
    await expect(tools.submit(run(PAID))).resolves.toEqual({ ok: true, seq: 2 })
    expect(calls).toEqual([
      { kind: 'send', name: 'run', values: { count: 2 } },
      { kind: 'submit', input: run(PAID) },
    ])
  })

  it('reads the user activation at the time of each send', async () => {
    const stub = stubViewTools()
    let active = false
    const tools = paidSend(
      stub.tools,
      PAID,
      () => true,
      () => active,
    )
    expect(() => tools.send('run')).toThrow(REFUSAL)
    active = true
    await tools.send('run')
    expect(stub.calls).toEqual([{ kind: 'send', name: 'run' }])
  })

  it('sends with no click for a component with no secret', async () => {
    const { tools, calls } = wrap(FREE, false)
    await tools.send('run')
    // The component of the view does not count for a submit.
    await wrap(PAID, false).tools.submit(run(FREE))
    await tools.submit(run(FREE))
    expect(calls).toEqual([
      { kind: 'send', name: 'run' },
      { kind: 'submit', input: run(FREE) },
    ])
  })

  it('checks no other input of submit', async () => {
    const { tools, calls } = wrap(PAID, false)
    const inputs = [
      { type: 'tasks/stop', payload: { component: PAID } },
      { type: 'store/set-field', payload: { component: PAID, field: 'fld_1', value: 1 } },
      { type: 'update/resume' },
      // The payload names no component, so the hub refuses it.
      { type: 'update/send' },
    ]
    for (const input of inputs) {
      await tools.submit(input)
    }
    expect(calls).toEqual(inputs.map((input) => ({ kind: 'submit', input })))
  })

  it('keeps each other tool', () => {
    const stub = stubViewTools()
    const tools = paidSend(
      stub.tools,
      PAID,
      () => true,
      () => false,
    )
    expect(tools.setField).toBe(stub.tools.setField)
    expect(tools.stopTask).toBe(stub.tools.stopTask)
    expect(tools.task).toBe(IDLE_TASK)
  })
})
