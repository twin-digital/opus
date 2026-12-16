import { createHub } from '@thrashplay/wishem-hub'
import type { Hub, HubOptions, Input, ModelSubsystem, Port } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it } from 'vitest'
import { waitFor, within } from '../test-support.js'
import { agentInputs, createWishList } from '../wishes/wish-list.js'
import type { AgentPart } from '../wishes/wish-list.js'
import { CHANGE_RUNNER_ID, CHANGES_ID } from './ids.js'
import { attachChangeUndo } from './attach.js'
import { changesInputs, createChangeList } from './change-list.js'
import type { ChangesPart } from './change-list.js'

const PAGE = 'page-0123456789abcdef-input'
const WISH = 'wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'
const LIMIT = 3000

type Fields = Record<string, unknown>

const product: ModelSubsystem<Fields> = {
  id: 'product',
  inputs: ['product/set-field'],
  initial: {},
  apply: (part, input) => {
    const { key, value } = input.payload as { key: string; value: unknown }
    return { ...part, [key]: value }
  },
}

const bytes: ModelSubsystem<{ hashes: string[] }> = {
  id: 'bytes',
  inputs: ['bytes/add'],
  initial: { hashes: [] },
  apply: (part, input) => ({ hashes: [...part.hashes, (input.payload as { hash: string }).hash] }),
}

const setField = (key: string, value: unknown): Input => ({ type: 'product/set-field', payload: { key, value } })

interface Setup {
  hub: Hub
  page: Port
  files: Port
  agent: Port
  lines: string[]
  part: () => ChangesPart
  values: () => Fields
  agentPart: () => AgentPart
  record: () => string[]
}

let closers: (() => Promise<void>)[] = []

afterEach(async () => {
  for (const close of closers) {
    await close()
  }
  closers = []
})

const setup = (options: Partial<HubOptions> = {}, attach = true): Setup => {
  const hub = createHub({
    subsystems: [product, bytes, createWishList(), createChangeList()],
    ...options,
  })
  const page = hub.attach({ id: PAGE, kind: 'input' })
  const files = hub.attach({ id: 'files', kind: 'input' })
  const agent = hub.attach({ id: 'agent-runner', kind: 'input' })
  hub.start()
  const lines: string[] = []
  if (attach) {
    const runner = attachChangeUndo({ hub, log: (line) => lines.push(line) })
    closers.push(runner.close)
  }
  return {
    hub,
    page,
    files,
    agent,
    lines,
    part: () => hub.read()[CHANGES_ID] as ChangesPart,
    values: () => hub.read().product as Fields,
    agentPart: () => hub.read().agent as AgentPart,
    record: () => hub.record().map((input) => `${input.source}:${input.type}`),
  }
}

const accepted = async (promise: Promise<{ ok: boolean; seq?: number }>): Promise<number> => {
  const result = await promise
  if (!result.ok || result.seq === undefined) {
    throw new Error(`The input was refused: ${JSON.stringify(result)}`)
  }
  return result.seq
}

const lastSeq = (s: Setup, seq: number): Promise<ChangesPart> =>
  within(
    waitFor(s.page, () => (s.part().last?.seq === seq ? s.part() : undefined), LIMIT),
    LIMIT,
  )

const undone = (s: Setup, seq: number): Promise<NonNullable<ChangesPart['undo']>> =>
  within(
    waitFor(
      s.page,
      () => {
        const { undo } = s.part()
        return undo?.seq === seq && undo.status !== 'pending' ? undo : undefined
      },
      LIMIT,
    ),
    LIMIT,
  )

describe('attachChangeUndo', () => {
  it('reports last after the attach and after each change', async () => {
    const s = setup({}, false)
    const first = await accepted(s.files.submit(setField('x', 1)))
    const runner = attachChangeUndo({ hub: s.hub, log: () => undefined })
    closers.push(runner.close)
    expect((await lastSeq(s, first)).last).toEqual({
      seq: first,
      first,
      source: 'files',
      items: ['the model of the product'],
    })
    const second = await accepted(s.page.submit(setField('x', 2)))
    expect((await lastSeq(s, second)).last).toEqual({
      seq: second,
      first: second,
      source: PAGE,
      items: ['the model of the product'],
    })
  })

  it('sends nothing for an input that does not change the step', async () => {
    const s = setup()
    const seq = await accepted(s.files.submit(setField('x', 1)))
    await lastSeq(s, seq)
    const before = s.hub.seq
    await accepted(s.files.submit({ type: 'bytes/add', payload: { hash: 'h' } }))
    await new Promise((resolve) => setImmediate(resolve))
    expect(s.hub.seq).toBe(before + 1)
  })

  it('rewinds to the input before the step and reports done', async () => {
    const s = setup()
    await accepted(s.page.submit(setField('x', 1)))
    const change = await accepted(s.files.submit(setField('x', 2)))
    await lastSeq(s, change)
    const undo = await accepted(s.page.submit(changesInputs.undo(change)))
    const result = await undone(s, undo)
    expect(result).toEqual({ seq: undo, step: change, status: 'done', rewind: expect.any(Number) as number })
    expect(s.values()).toEqual({ x: 1 })
    const rewound = s.hub.record().find((input) => input.seq === result.rewind)
    expect(rewound).toMatchObject({ type: 'hub/rewind', payload: { seq: change - 1 } })
  })

  it('undoes one step after the other', async () => {
    const s = setup()
    const one = await accepted(s.files.submit(setField('x', 1)))
    await lastSeq(s, one)
    const two = await accepted(s.page.submit(setField('x', 2)))
    await lastSeq(s, two)
    const three = await accepted(s.files.submit(setField('x', 3)))
    await lastSeq(s, three)
    const firstUndo = await accepted(s.page.submit(changesInputs.undo(three)))
    expect((await undone(s, firstUndo)).status).toBe('done')
    expect(s.values()).toEqual({ x: 2 })
    expect(s.part().last?.seq).toBe(two)
    const secondUndo = await accepted(s.page.submit(changesInputs.undo(two)))
    expect((await undone(s, secondUndo)).status).toBe('done')
    expect(s.values()).toEqual({ x: 1 })
    expect(s.part().last?.seq).toBe(one)
  })

  it('accepts a rewind target that follows a live rewind', async () => {
    const s = setup()
    const one = await accepted(s.files.submit(setField('x', 1)))
    await lastSeq(s, one)
    const two = await accepted(s.page.submit(setField('x', 2)))
    await lastSeq(s, two)
    const firstUndo = await accepted(s.page.submit(changesInputs.undo(two)))
    const first = await undone(s, firstUndo)
    expect(first.status).toBe('done')
    const three = await accepted(s.page.submit(setField('x', 3)))
    await lastSeq(s, three)
    const secondUndo = await accepted(s.page.submit(changesInputs.undo(three)))
    const second = await undone(s, secondUndo)
    expect(second.status).toBe('done')
    const target = s.hub.record().find((input) => input.seq === second.rewind)
    expect(target).toMatchObject({ type: 'hub/rewind', payload: { seq: three - 1 } })
    expect(s.values()).toEqual({ x: 1 })
  })

  it('undoes an asset save with two holders of the hash', async () => {
    const s = setup()
    await accepted(s.page.submit(setField('a', 'red')))
    await accepted(s.page.submit(setField('b', 'red')))
    const add = await accepted(s.files.submit({ type: 'bytes/add', payload: { hash: 'green' } }))
    await accepted(s.files.submit(setField('a', 'green')))
    const last = await accepted(s.files.submit(setField('b', 'green')))
    const part = await lastSeq(s, last)
    expect(part.last).toEqual({
      seq: last,
      first: add,
      source: 'files',
      items: ['the asset bytes', 'the model of the product'],
    })
    const undo = await accepted(s.page.submit(changesInputs.undo(last)))
    expect((await undone(s, undo)).status).toBe('done')
    expect(s.values()).toEqual({ a: 'red', b: 'red' })
    expect(s.hub.read().bytes).toEqual({ hashes: [] })
  })

  it('refuses when a wish runs', async () => {
    const s = setup()
    await accepted(s.page.submit(agentInputs.wish({ wish: WISH, text: 'Make it blue.' })))
    const change = await accepted(s.files.submit(setField('x', 1)))
    await lastSeq(s, change)
    const undo = await accepted(s.page.submit(changesInputs.undo(change)))
    const result = await undone(s, undo)
    expect(result).toEqual({
      seq: undo,
      step: change,
      status: 'refused',
      problem: 'Stop the wish before you undo a change.',
    })
    expect(s.values()).toEqual({ x: 1 })
  })

  it('refuses when the step changed', async () => {
    const s = setup()
    const change = await accepted(s.files.submit(setField('x', 1)))
    await lastSeq(s, change)
    const undo = s.page.submit(changesInputs.undo(change))
    const next = s.page.submit(setField('x', 2))
    const undoSeq = await accepted(undo)
    await accepted(next)
    const result = await undone(s, undoSeq)
    expect(result).toMatchObject({ status: 'refused', problem: 'The last change is not the same now.' })
    expect(s.values()).toEqual({ x: 2 })
  })

  it('reports the problem of a rewind that the hub refuses', async () => {
    const s = setup({ rewindSources: [PAGE] })
    const change = await accepted(s.files.submit(setField('x', 1)))
    await lastSeq(s, change)
    const undo = await accepted(s.page.submit(changesInputs.undo(change)))
    const result = await undone(s, undo)
    expect(result.status).toBe('refused')
    expect(result.problem).toEqual(expect.any(String))
    expect(result.rewind).toBeUndefined()
    expect(s.values()).toEqual({ x: 1 })
  })

  it('refuses a pending undo at the attach', async () => {
    const s = setup({}, false)
    const change = await accepted(s.files.submit(setField('x', 1)))
    const manual = s.hub.attach({ id: CHANGE_RUNNER_ID, kind: 'input' })
    const step = { seq: change, first: change, source: 'files', items: ['the model of the product'] }
    await accepted(manual.submit(changesInputs.report({ kind: 'last', last: step })))
    const undo = await accepted(s.page.submit(changesInputs.undo(change)))
    manual.close()
    expect(s.part().undo).toEqual({ seq: undo, step: change, status: 'pending' })
    const runner = attachChangeUndo({ hub: s.hub, log: () => undefined })
    closers.push(runner.close)
    expect(await undone(s, undo)).toEqual({
      seq: undo,
      step: change,
      status: 'refused',
      problem: 'The workbench restarted.',
    })
    expect(s.values()).toEqual({ x: 1 })
  })

  it('has no last after a wish report that follows the step', async () => {
    const s = setup()
    const change = await accepted(s.files.submit(setField('x', 1)))
    await lastSeq(s, change)
    await accepted(s.page.submit(agentInputs.wish({ wish: WISH, text: 'Make it blue.' })))
    await accepted(
      s.agent.submit(
        agentInputs.report({ kind: 'wish', wish: WISH, status: 'done', tools: [], changes: 0, reply: 'Done.' }),
      ),
    )
    await within(
      waitFor(s.page, () => (s.part().last === undefined ? true : undefined), LIMIT),
      LIMIT,
    )
    expect(s.agentPart().wishes.map((entry) => entry.status)).toEqual(['done'])
  })

  it('sends nothing after close', async () => {
    const s = setup({}, false)
    const runner = attachChangeUndo({ hub: s.hub, log: () => undefined })
    const change = await accepted(s.files.submit(setField('x', 1)))
    await lastSeq(s, change)
    await runner.close()
    const before = s.record().length
    await accepted(s.files.submit(setField('x', 2)))
    await new Promise((resolve) => setImmediate(resolve))
    expect(s.record().length).toBe(before + 1)
    expect(s.part().last?.seq).toBe(change)
  })

  it('sends no report for a change that it handles after close', async () => {
    const s = setup({}, false)
    const runner = attachChangeUndo({ hub: s.hub, log: () => undefined })
    await runner.close()
    const second = attachChangeUndo({ hub: s.hub, log: () => undefined })
    closers.push(second.close)
    const submitted = s.files.submit(setField('x', 1))
    const closing = second.close()
    await Promise.all([submitted, closing])
    expect(s.record()).toEqual(['files:product/set-field'])
  })
})
