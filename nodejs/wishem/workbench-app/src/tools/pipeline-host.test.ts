import { storeInputs } from '@thrashplay/wishem-core'
import { runPlan, type Input, type Plan } from '@thrashplay/wishem-image-pipeline'
import type { InputPort } from '@thrashplay/wishem-renderer-react'
import { describe, expect, it } from 'vitest'
import { changesInputs } from '@thrashplay/wishem-agent/changes/change-list'
import { pagePipelineHost, runGroupedPlan } from './pipeline-host.js'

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

  const hash = `sha256-${'a'.repeat(64)}`

  it('copies the bytes of a plan with the route, and then sends the inputs', async () => {
    const { input, sent } = fakePort()
    const requests: unknown[] = []
    const send: typeof fetch = (url, init) => {
      requests.push([url, init?.method, sent.length])
      return Promise.resolve(Response.json({ hash }))
    }

    expect(await runPlan(planOf([first], [hash]), pagePipelineHost(input, send))).toEqual({ ok: true, seq: 11 })
    expect(requests).toEqual([[`/@wishem/pipeline-bytes?hash=${hash}`, 'POST', 0]])
    expect(sent).toEqual([first])
  })

  it.each([
    [
      'a refusal',
      () => Promise.resolve(Response.json({ error: 'No bytes for this hash.' }, { status: 404 })),
      'No bytes for this hash.',
    ],
    ['an answer with no text', () => Promise.resolve(new Response('', { status: 500 })), 'The picture was not copied.'],
    ['a connection that ends', () => Promise.reject(new TypeError('fetch failed')), 'The picture was not copied.'],
  ])('sends no input after %s', async (_, send, problem) => {
    const { input, sent } = fakePort()

    expect(await runPlan(planOf([first], [hash]), pagePipelineHost(input, send))).toEqual({ ok: false, problem })
    expect(sent).toEqual([])
  })

  it('ensures and copies to the product with the queries of the route, before the inputs', async () => {
    const { input, sent } = fakePort()
    const requests: unknown[] = []
    const send: typeof fetch = (url, init) => {
      requests.push([url, init?.method, sent.length])
      return Promise.resolve(Response.json({ hash }))
    }
    const plan = { ...planOf([first]), ensure: [hash], copyToProduct: [hash] } as Plan

    expect(await runPlan(plan, pagePipelineHost(input, send))).toEqual({ ok: true, seq: 11 })
    expect(requests).toEqual([
      [`/@wishem/pipeline-bytes?hash=${hash}&ensure=1`, 'POST', 0],
      [`/@wishem/pipeline-bytes?hash=${hash}&to=product`, 'POST', 0],
    ])
  })

  it.each([
    ['ensure', { ensure: [hash] }],
    ['copyToProduct', { copyToProduct: [hash] }],
  ])('sends no input after a refusal of %s', async (_, extra) => {
    const { input, sent } = fakePort()
    const send: typeof fetch = () =>
      Promise.resolve(Response.json({ error: 'No bytes for this hash.' }, { status: 404 }))

    expect(await runPlan({ ...planOf([first]), ...extra }, pagePipelineHost(input, send))).toEqual({
      ok: false,
      problem: 'No bytes for this hash.',
    })
    expect(sent).toEqual([])
  })
})

describe('runGroupedPlan', () => {
  const open = changesInputs.group({ open: true, label: 'remove the picture' })
  const close = changesInputs.group({ open: false })

  it('sends the open mark, the inputs, and the close mark for a plan of two inputs', async () => {
    const { input, sent } = fakePort()
    expect(await runGroupedPlan(planOf([first, second]), input, 'remove the picture')).toEqual({ ok: true, seq: 13 })
    expect(sent).toEqual([open, first, second, close])
  })

  it('sends the open mark with no label when it has none', async () => {
    const { input, sent } = fakePort()
    await runGroupedPlan(planOf([first, second]), input)
    expect(sent[0]).toEqual(changesInputs.group({ open: true }))
  })

  it('sends no mark for a plan of one input', async () => {
    const { input, sent } = fakePort()
    expect(await runGroupedPlan(planOf([first]), input, 'x')).toEqual({ ok: true, seq: 11 })
    expect(sent).toEqual([first])
  })

  it('sends no mark for a plan that is not ok', async () => {
    const { input, sent } = fakePort()
    expect(await runGroupedPlan({ ok: false, problem: 'No.' }, input, 'x')).toEqual({ ok: false, problem: 'No.' })
    expect(sent).toEqual([])
  })

  it('sends the close mark after a refused input', async () => {
    const { input, sent } = fakePort(3)
    expect(await runGroupedPlan(planOf([first, second, third]), input, 'x')).toMatchObject({
      ok: false,
      problem: 'The stage is gone. The number of applied inputs: 1.',
    })
    expect(sent.at(-1)).toEqual(close)
    expect(sent).toEqual([changesInputs.group({ open: true, label: 'x' }), first, second, close])
  })

  it('does not stop the plan after a refused open mark', async () => {
    const { input, sent } = fakePort(1)
    expect(await runGroupedPlan(planOf([first, second]), input, 'x')).toMatchObject({ ok: true })
    expect(sent.slice(1, 3)).toEqual([first, second])
    expect(sent).toHaveLength(4)
  })

  it('does not change the result after a refused close mark', async () => {
    const { input } = fakePort(4)
    expect(await runGroupedPlan(planOf([first, second]), input, 'x')).toEqual({ ok: true, seq: 13 })
  })
})
