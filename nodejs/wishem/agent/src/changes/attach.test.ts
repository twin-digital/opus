import { createHub } from '@thrashplay/wishem-hub'
import type { Hub, HubOptions, Input, ModelSubsystem, Port } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it } from 'vitest'
import { createScriptedAdapter } from '../adapters/scripted.js'
import { addTryType, startAgentFixture, waitFor, wishemPath, within } from '../test-support.js'
import type { AgentFixture } from '../test-support.js'
import { agentInputs, createWishList } from '../wishes/wish-list.js'
import type { AgentPart } from '../wishes/wish-list.js'
import { readFile } from 'node:fs/promises'
import { CHANGE_RUNNER_ID, CHANGES_ID } from './ids.js'
import { attachChangeUndo } from './attach.js'
import { changesInputs, createChangeList } from './change-list.js'
import type { ChangeAction, ChangesPart } from './change-list.js'

const PAGE = 'page-0123456789abcdef-input'
const WISH = 'wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'
const LIMIT = 3000
const TEST_TIMEOUT = 30_000

type Fields = Record<string, unknown>

const model = (id: string): ModelSubsystem<Fields> => ({
  id,
  inputs: [`${id}/set-field`],
  initial: { x: 0 },
  apply: (part, input) => {
    const { key, value } = input.payload as { key: string; value: unknown }
    return { ...part, [key]: value }
  },
})

const bytes: ModelSubsystem<{ hashes: string[] }> = {
  id: 'bytes',
  inputs: ['bytes/add'],
  initial: { hashes: [] },
  apply: (part, input) => ({ hashes: [...part.hashes, (input.payload as { hash: string }).hash] }),
}

const constructs: ModelSubsystem<Fields> = {
  id: 'constructs',
  inputs: ['constructs/start'],
  initial: {},
  apply: (part) => part,
}

const setField = (key: string, value: unknown, part = 'product'): Input => ({
  type: `${part}/set-field`,
  payload: { key, value },
})

interface Setup {
  hub: Hub
  page: Port
  files: Port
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
    subsystems: [model('product'), model('store'), bytes, constructs, createWishList(), createChangeList()],
    ...options,
  })
  const page = hub.attach({ id: PAGE, kind: 'input' })
  const files = hub.attach({ id: 'files', kind: 'input' })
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

const until = <T>(s: { page: Port }, check: () => T | undefined): Promise<T> =>
  within(waitFor(s.page, check, LIMIT), LIMIT)

const lastSeq = (s: Setup, seq: number): Promise<ChangesPart> =>
  until(s, () => (s.part().last?.seq === seq ? s.part() : undefined))

const actionOf = (s: Setup, seq: number): Promise<ChangeAction> =>
  until(s, () => {
    const { action } = s.part()
    return action?.seq === seq && action.status !== 'pending' ? action : undefined
  })

/**
 * Sends the undo of `last` and waits for the end of the action and for the report of the state after it.
 */
const undo = async (s: Setup): Promise<ChangeAction> => {
  const seq = await accepted(s.page.submit(changesInputs.undo(s.part().last?.seq as number)))
  const action = await actionOf(s, seq)
  await until(s, () => (s.part().next?.seq === action.rewind ? true : undefined))
  return action
}

/**
 * Sends the redo of `next` and waits for the end of the action.
 */
const redo = async (s: Setup): Promise<ChangeAction> => {
  const seq = await accepted(s.page.submit(changesInputs.redo(s.part().next?.seq as number)))
  return actionOf(s, seq)
}

const rewinds = (s: Setup) => s.hub.record().filter((input) => input.type === 'hub/rewind')

describe('attachChangeUndo', () => {
  it('reports last, limit, and next after the attach and after each change', async () => {
    const s = setup({}, false)
    const first = await accepted(s.files.submit(setField('x', 1)))
    const runner = attachChangeUndo({ hub: s.hub, log: () => undefined })
    closers.push(runner.close)
    expect((await lastSeq(s, first)).last).toEqual({
      kind: 'change',
      seq: first,
      first,
      source: 'files',
      label: 'set a field',
    })
    const second = await accepted(s.page.submit(setField('x', 2)))
    expect((await lastSeq(s, second)).last).toMatchObject({ kind: 'change', seq: second, first: second, source: PAGE })
    expect(s.part().next).toBeUndefined()
    expect(s.part().limit).toBeUndefined()
  })

  it('reports the limit of a stop input', async () => {
    const s = setup()
    const change = await accepted(s.files.submit(setField('x', 1)))
    await lastSeq(s, change)
    await accepted(s.files.submit({ type: 'constructs/start', payload: {} }))
    await until(s, () => (s.part().limit === 'start' ? true : undefined))
    expect(s.part().last).toBeUndefined()
  })

  it('sends nothing for an input that does not change the state of the part', async () => {
    const s = setup()
    const seq = await accepted(s.files.submit(setField('x', 1)))
    await lastSeq(s, seq)
    const before = s.hub.seq
    await accepted(s.files.submit({ type: 'bytes/add', payload: { hash: 'h' } }))
    await new Promise((resolve) => setImmediate(resolve))
    expect(s.hub.seq).toBe(before + 1)
  })

  it('rewinds to the input before the step with the mark, and reports done and next', async () => {
    const s = setup()
    await accepted(s.page.submit(setField('x', 1)))
    const change = await accepted(s.files.submit(setField('x', 2, 'store')))
    await lastSeq(s, change)
    const undoSeq = await accepted(s.page.submit(changesInputs.undo(change)))
    const result = await actionOf(s, undoSeq)
    expect(result).toEqual({
      kind: 'undo',
      seq: undoSeq,
      step: change,
      status: 'done',
      rewind: expect.any(Number) as number,
    })
    expect(rewinds(s).at(-1)).toMatchObject({
      seq: result.rewind,
      payload: { seq: change - 1, step: 'undo', redo: undoSeq - 1 },
    })
    expect(s.hub.read().store).toEqual({ x: 0 })
    await until(s, () => (s.part().next ? s.part() : undefined))
    expect(s.part().next).toEqual({ seq: result.rewind, target: undoSeq - 1, label: 'set a field' })
  })

  it('rewinds a redo to the target of next with the mark', async () => {
    const s = setup()
    const change = await accepted(s.files.submit(setField('x', 2)))
    await lastSeq(s, change)
    await undo(s)
    const { seq: nextSeq, target } = s.part().next as { seq: number; target: number }
    const redoSeq = await accepted(s.page.submit(changesInputs.redo(nextSeq)))
    const result = await actionOf(s, redoSeq)
    expect(result).toEqual({
      kind: 'redo',
      seq: redoSeq,
      step: nextSeq,
      status: 'done',
      rewind: expect.any(Number) as number,
    })
    expect(rewinds(s).at(-1)).toMatchObject({ seq: result.rewind, payload: { seq: target, step: 'redo' } })
    expect(s.values().x).toBe(2)
    await lastSeq(s, change)
    expect(s.part().next).toBeUndefined()
  })

  it('goes down three changes of the page with three undos and up with three redos', async () => {
    const s = setup()
    expect(s.values().x).toBe(0)
    for (const value of [10, 20, 30]) {
      await lastSeq(s, await accepted(s.page.submit(setField('x', value))))
      expect(s.values().x).toBe(value)
    }
    for (const expected of [20, 10, 0]) {
      expect((await undo(s)).status).toBe('done')
      expect(s.values().x).toBe(expected)
    }
    expect(s.part().last).toBeUndefined()
    for (const expected of [10, 20, 30]) {
      expect((await redo(s)).status).toBe('done')
      expect(s.values().x).toBe(expected)
      await until(s, () => (s.part().last?.seq !== undefined && s.part().last?.kind === 'change' ? true : undefined))
    }
    await until(s, () => (s.part().next === undefined && s.part().last !== undefined ? true : undefined))
    expect(s.values().x).toBe(30)
  })

  it('drops next after a new change', async () => {
    const s = setup()
    await lastSeq(s, await accepted(s.page.submit(setField('x', 10))))
    await lastSeq(s, await accepted(s.page.submit(setField('x', 20))))
    await undo(s)
    expect(s.part().next).toBeDefined()
    const change = await accepted(s.page.submit(setField('y', 5)))
    await lastSeq(s, change)
    await until(s, () => (s.part().next === undefined ? true : undefined))
    expect(s.values()).toEqual({ x: 10, y: 5 })
  })

  it('treats a group of the page as one step', async () => {
    const s = setup()
    await lastSeq(s, await accepted(s.page.submit(setField('x', 10))))
    await accepted(s.page.submit(changesInputs.group({ open: true, label: 'two fields' })))
    const first = await accepted(s.page.submit(setField('a', 1)))
    const last = await accepted(s.page.submit(setField('b', 2)))
    await until(s, () => (s.part().limit === 'group' ? true : undefined))
    expect(s.part().last).toBeUndefined()
    await accepted(s.page.submit(changesInputs.group({ open: false })))
    const part = await lastSeq(s, last)
    expect(part.last).toEqual({ kind: 'change', seq: last, first, source: PAGE, label: 'two fields' })
    expect((await undo(s)).status).toBe('done')
    expect(s.values()).toEqual({ x: 10 })
    expect((await redo(s)).status).toBe('done')
    expect(s.values()).toEqual({ x: 10, a: 1, b: 2 })
  })

  it('undoes an asset save with two holders of the hash', async () => {
    const s = setup()
    await accepted(s.page.submit(setField('a', 'red')))
    await accepted(s.page.submit(setField('b', 'red')))
    const add = await accepted(s.files.submit({ type: 'bytes/add', payload: { hash: 'green' } }))
    await accepted(s.files.submit(setField('a', 'green')))
    const last = await accepted(s.files.submit(setField('b', 'green')))
    const part = await lastSeq(s, last)
    expect(part.last).toMatchObject({ seq: last, first: last, source: 'files' })
    expect(part.last?.first).toBeGreaterThan(add)
    expect((await undo(s)).status).toBe('done')
    expect(s.values()).toMatchObject({ a: 'green', b: 'red' })
  })

  describe('the refusals', () => {
    it('refuses an undo when a wish runs', async () => {
      const s = setup()
      await accepted(s.page.submit(agentInputs.wish({ wish: WISH, text: 'Make it blue.' })))
      const change = await accepted(s.files.submit(setField('x', 1)))
      await lastSeq(s, change)
      const undoSeq = await accepted(s.page.submit(changesInputs.undo(change)))
      expect(await actionOf(s, undoSeq)).toEqual({
        kind: 'undo',
        seq: undoSeq,
        step: change,
        status: 'refused',
        problem: 'Stop the wish before you undo a change.',
      })
      expect(s.values()).toEqual({ x: 1 })
      expect(rewinds(s)).toEqual([])
    })

    it('refuses a redo when a wish starts before the runner reads', async () => {
      const s = setup()
      await lastSeq(s, await accepted(s.files.submit(setField('x', 1))))
      await undo(s)
      const redoSeq = s.part().next?.seq as number
      const sent = await Promise.all([
        s.page.submit(changesInputs.redo(redoSeq)),
        s.page.submit(agentInputs.wish({ wish: WISH, text: 'Make it blue.' })),
      ])
      const result = await actionOf(s, await accepted(Promise.resolve(sent[0])))
      expect(result).toMatchObject({
        kind: 'redo',
        status: 'refused',
        problem: 'Stop the wish before you redo a change.',
      })
      expect(rewinds(s)).toHaveLength(1)
    })

    it('refuses an undo when the step changed before the runner reads', async () => {
      const s = setup()
      const change = await accepted(s.files.submit(setField('x', 1)))
      await lastSeq(s, change)
      const sent = await Promise.all([s.page.submit(changesInputs.undo(change)), s.page.submit(setField('x', 2))])
      const result = await actionOf(s, await accepted(Promise.resolve(sent[0])))
      expect(result).toMatchObject({ status: 'refused', problem: 'The last change is not the same now.' })
      expect(s.values()).toEqual({ x: 2 })
      expect(rewinds(s)).toEqual([])
    })

    it('refuses a redo when the step changed before the runner reads', async () => {
      const s = setup()
      await lastSeq(s, await accepted(s.files.submit(setField('x', 1))))
      await undo(s)
      const before = rewinds(s).length
      const sent = await Promise.all([
        s.page.submit(changesInputs.redo(s.part().next?.seq as number)),
        s.page.submit(setField('x', 5)),
      ])
      const result = await actionOf(s, await accepted(Promise.resolve(sent[0])))
      expect(result).toMatchObject({
        kind: 'redo',
        status: 'refused',
        problem: 'The next change is not the same now.',
      })
      expect(rewinds(s)).toHaveLength(before)
      expect(s.values()).toEqual({ x: 5 })
    })

    it('reports the problem of a rewind that the hub refuses', async () => {
      const s = setup({ rewindSources: [PAGE] })
      const change = await accepted(s.files.submit(setField('x', 1)))
      await lastSeq(s, change)
      const undoSeq = await accepted(s.page.submit(changesInputs.undo(change)))
      const result = await actionOf(s, undoSeq)
      expect(result.status).toBe('refused')
      expect(result.problem).toEqual(expect.any(String))
      expect(result.rewind).toBeUndefined()
      expect(s.values()).toEqual({ x: 1 })
    })

    it.each(['undo', 'redo'] as const)('refuses a pending %s at the attach', async (kind) => {
      const s = setup({}, false)
      const change = await accepted(s.files.submit(setField('x', 1)))
      const manual = s.hub.attach({ id: CHANGE_RUNNER_ID, kind: 'input' })
      const step = { kind: 'change', seq: change, first: change, source: 'files', label: 'set a field' } as const
      const next = { seq: change, target: change, label: 'set a field' }
      await accepted(manual.submit(changesInputs.report({ kind: 'state', last: step, next })))
      const seq = await accepted(
        s.page.submit(kind === 'undo' ? changesInputs.undo(change) : changesInputs.redo(change)),
      )
      manual.close()
      expect(s.part().action).toEqual({ kind, seq, step: change, status: 'pending' })
      const runner = attachChangeUndo({ hub: s.hub, log: () => undefined })
      closers.push(runner.close)
      expect(await actionOf(s, seq)).toEqual({
        kind,
        seq,
        step: change,
        status: 'refused',
        problem: 'The workbench restarted.',
      })
      expect(s.values()).toEqual({ x: 1 })
      expect(rewinds(s)).toEqual([])
    })
  })

  it('has no last after a wish report that follows the step', async () => {
    const s = setup()
    const change = await accepted(s.files.submit(setField('x', 1)))
    await lastSeq(s, change)
    await accepted(s.page.submit(agentInputs.wish({ wish: WISH, text: 'Make it blue.' })))
    await until(s, () => (s.part().last === undefined && s.part().limit === 'wish' ? true : undefined))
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

describe('the redo of a wish undo', () => {
  let fixture: AgentFixture | undefined

  afterEach(async () => {
    await fixture?.stop()
    fixture = undefined
  })

  it(
    'gives the wish back with changes/redo after agent/undo',
    async () => {
      const code = await readFile(wishemPath('sample-product/scripts/Color.ts'), 'utf8')
      const adapter = createScriptedAdapter({
        calls: [{ tool: 'writeScript', arguments: { target: 'product', name: 'Color', code: `${code}// warm\n` } }],
        reply: 'ok',
      })
      fixture = await startAgentFixture({ adapter, subsystems: [createChangeList()] })
      const f = fixture
      const runner = attachChangeUndo({ hub: f.hub, log: () => undefined })
      closers.push(runner.close)
      const text = (): string | undefined =>
        (f.hub.read()['product-code'] as Record<string, string>)['scripts/Color.ts']
      const part = () => f.hub.read()[CHANGES_ID] as ChangesPart
      await addTryType(f.page)
      const before = text()
      const wish = await f.wish('Flicker between cold colors.')
      await f.ended(wish)
      const written = text()
      expect(written).not.toBe(before)
      expect((await f.page.submit(agentInputs.undo({ wish }))).ok).toBe(true)
      await within(
        waitFor(f.page, () => (f.part().undo?.status === 'done' && part().next ? true : undefined), LIMIT),
        LIMIT,
      )
      expect(text()).toBe(before)
      expect(f.entry(wish)?.undone).toBeDefined()
      expect(part().last).toBeUndefined()
      expect(part().limit).toBe('wish')

      const seq = (await f.page.submit(changesInputs.redo(part().next?.seq as number))) as { ok: true; seq: number }
      await within(
        waitFor(
          f.page,
          () => (part().action?.seq === seq.seq && part().action?.status === 'done' ? true : undefined),
          LIMIT,
        ),
        LIMIT,
      )
      expect(text()).toBe(written)
      expect(f.entry(wish)?.undone).toBeUndefined()
    },
    TEST_TIMEOUT,
  )

  it(
    'names the wish in next.label after a wish undo that follows a hand edit',
    async () => {
      const code = await readFile(wishemPath('sample-product/scripts/Color.ts'), 'utf8')
      const adapter = createScriptedAdapter({
        calls: [{ tool: 'writeScript', arguments: { target: 'product', name: 'Color', code: `${code}// warm\n` } }],
        reply: 'ok',
      })
      fixture = await startAgentFixture({ adapter, subsystems: [createChangeList()] })
      const f = fixture
      const runner = attachChangeUndo({ hub: f.hub, log: () => undefined })
      closers.push(runner.close)
      const part = () => f.hub.read()[CHANGES_ID] as ChangesPart
      await addTryType(f.page)
      const text = 'Make it warm.'
      const wish = await f.wish(text)
      await f.ended(wish)
      expect((await f.page.submit(agentInputs.undo({ wish }))).ok).toBe(true)
      await within(
        waitFor(f.page, () => (f.part().undo?.status === 'done' && part().next ? true : undefined), LIMIT),
        LIMIT,
      )
      expect(part().next?.label).toBe(`wish "${text}"`)
    },
    TEST_TIMEOUT,
  )
})
