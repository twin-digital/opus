import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createStore } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import type { Hub, HubRecord, Input, Port, SubmitResult } from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import {
  AGENT_ID,
  AGENT_RUNNER_ID,
  agentInputs,
  createWishList,
  isWishId,
  type AgentPart,
  type WishReport,
  type WishStatus,
} from './index.js'

const id = (n: number): string => `wish-3b9f1d2e-6a4c-4e7b-8d05-${n.toString(16).padStart(12, '0')}`
const WISH = 'wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'
const BUSY = 'A wish runs. Stop it or wait for its reply.'
const ANSWER = {
  text: 'The color fill flickers.',
  changes: [{ target: 'product', text: 'The script Color picks a warm color.' }],
  assumptions: ['Two times a second.'],
} as const
const BAD_ID = 'The wish ID is not correct. A wish ID has the form wish-<UUID in lowercase>.'

interface Setup {
  hub: Hub
  page: Port
  runner: Port
  part: () => AgentPart
}

const setup = (record?: HubRecord): Setup => {
  const hub = createHub({ subsystems: [createStore(), createWishList()], ...(record ? { record } : {}) })
  const page = hub.attach({ id: 'page', kind: 'input' })
  const runner = hub.attach({ id: AGENT_RUNNER_ID, kind: 'input' })
  hub.start()
  return { hub, page, runner, part: () => hub.read()[AGENT_ID] as AgentPart }
}

const report = (wish: string, status: WishStatus, extra: Partial<WishReport> = {}): Input =>
  agentInputs.report({ kind: 'wish', wish, status, tools: [], changes: 0, ...extra })

const rejected = (result: SubmitResult) => {
  if (result.ok) {
    throw new Error('The input was accepted.')
  }
  return result
}

/** Adds a wish and reports its end with `changes`. */
const finished = async (s: Setup, n: number, changes: number, status: WishStatus = 'done') => {
  await s.page.submit(agentInputs.wish({ wish: id(n), text: `wish ${n}` }))
  await s.runner.submit(report(id(n), status, { changes, reply: `reply ${n}` }))
}

describe('the ids', () => {
  it('names the part and the source of the reports', () => {
    expect(AGENT_ID).toBe('agent')
    expect(AGENT_RUNNER_ID).toBe('agent-runner')
  })

  it('checks a wish ID', () => {
    expect(isWishId(WISH)).toBe(true)
    expect(isWishId('wish-1')).toBe(false)
    expect(isWishId(WISH.toUpperCase())).toBe(false)
  })
})

describe('the first part', () => {
  it('has no wish and no used ID', () => {
    expect(setup().part()).toEqual({ wishes: [], used: [] })
  })
})

describe('agent/wish', () => {
  it('accepts a new wish', async () => {
    const s = setup()
    const result = await s.page.submit(agentInputs.wish({ wish: WISH, text: 'make the color fill flicker' }))
    expect(result).toMatchObject({ ok: true })
    expect(s.part().wishes).toEqual([
      {
        wish: WISH,
        text: 'make the color fill flicker',
        place: { kind: 'wish-box' },
        seq: (result as { seq: number }).seq,
        status: 'running',
        tools: [],
        changes: 0,
      },
    ])
    expect(s.part().used).toEqual([WISH])
  })

  it('keeps a place of a component type', async () => {
    const s = setup()
    const place = { kind: 'component-type', target: 'product', componentType: 'ct_1' } as const
    await s.page.submit(agentInputs.wish({ wish: WISH, text: 'x', place }))
    expect(s.part().wishes[0]?.place).toEqual(place)
  })

  it('refuses a second wish while one runs, and changes nothing', async () => {
    const s = setup()
    await s.page.submit(agentInputs.wish({ wish: id(1), text: 'a' }))
    const before = s.part()
    const result = rejected(await s.page.submit(agentInputs.wish({ wish: id(2), text: 'b' })))
    expect(result.reason).toBe('invalid')
    expect(result.problems).toEqual([{ message: BUSY }])
    expect(s.part()).toBe(before)
  })

  it('refuses a wish while a wish stops', async () => {
    const s = setup()
    await s.page.submit(agentInputs.wish({ wish: id(1), text: 'a' }))
    await s.page.submit(agentInputs.stop(id(1)))
    expect(rejected(await s.page.submit(agentInputs.wish({ wish: id(2), text: 'b' }))).problems).toEqual([
      { message: BUSY },
    ])
  })

  it('refuses a wish while an undo is pending', async () => {
    const s = setup()
    await finished(s, 1, 2)
    await s.page.submit(agentInputs.undo())
    const before = s.part()
    expect(rejected(await s.page.submit(agentInputs.wish({ wish: id(2), text: 'b' }))).problems).toEqual([
      { message: 'An undo runs. Wait for its result.' },
    ])
    expect(s.part()).toBe(before)
  })

  it('accepts a wish after the end of the last wish', async () => {
    const s = setup()
    await finished(s, 1, 0)
    expect(await s.page.submit(agentInputs.wish({ wish: id(2), text: 'b' }))).toMatchObject({ ok: true })
    expect(s.part().wishes.map((entry) => entry.wish)).toEqual([id(1), id(2)])
  })

  it('refuses a text that is empty', async () => {
    const s = setup()
    const result = rejected(await s.page.submit(agentInputs.wish({ wish: WISH, text: '   ' })))
    expect(result.reason).toBe('invalid')
    expect(result.problems).toEqual([{ message: 'The text of a wish is empty.', path: ['payload', 'text'] }])
    expect(s.part()).toEqual({ wishes: [], used: [] })
  })

  it('refuses a text that is not a string', async () => {
    const s = setup()
    const input = { type: 'agent/wish', payload: { wish: WISH, text: 5 } }
    expect(rejected(await s.page.submit(input)).problems).toEqual([
      { message: 'The text of a wish is empty.', path: ['payload', 'text'] },
    ])
  })

  it('accepts a text of 20000 characters and refuses 20001', async () => {
    const s = setup()
    expect(await s.page.submit(agentInputs.wish({ wish: id(1), text: 'x'.repeat(20000) }))).toMatchObject({ ok: true })
    await s.runner.submit(report(id(1), 'done'))
    const result = rejected(await s.page.submit(agentInputs.wish({ wish: id(2), text: 'x'.repeat(20001) })))
    expect(result.problems).toEqual([
      { message: 'The text of a wish has more than 20000 characters.', path: ['payload', 'text'] },
    ])
  })

  it('refuses a wish ID that is not correct', async () => {
    const s = setup()
    const result = rejected(await s.page.submit(agentInputs.wish({ wish: 'wish-1', text: 'a' })))
    expect(result.problems).toEqual([
      {
        message: 'The wish ID "wish-1" is not correct. A wish ID has the form wish-<UUID in lowercase>.',
        path: ['payload', 'wish'],
      },
    ])
    const other = rejected(await s.page.submit({ type: 'agent/wish', payload: { wish: 7, text: 'a' } }))
    expect(other.problems).toEqual([{ message: BAD_ID, path: ['payload', 'wish'] }])
  })

  it('refuses a wish ID that the part applied before', async () => {
    const s = setup()
    await finished(s, 1, 0)
    const result = rejected(await s.page.submit(agentInputs.wish({ wish: id(1), text: 'a' })))
    expect(result.problems).toEqual([{ message: `The wish ID "${id(1)}" is in use.`, path: ['payload', 'wish'] }])
  })

  it('gives each problem of a payload that is empty', async () => {
    const s = setup()
    const result = rejected(await s.page.submit({ type: 'agent/wish', payload: null }))
    expect(result.problems.map((problem) => problem.path)).toEqual([
      ['payload', 'wish'],
      ['payload', 'text'],
    ])
  })

  it('refuses a place that is not correct', async () => {
    const s = setup()
    const places: unknown[] = [
      null,
      'wish-box',
      {},
      { kind: 'other' },
      { kind: 'component-type', target: 'workbench' },
      { kind: 'component-type', target: 'other', componentType: 'ct' },
      { kind: 'component-type', target: 'product', componentType: '' },
      { kind: 'component-type', target: 'product', componentType: 4 },
    ]
    for (const place of places) {
      const result = rejected(await s.page.submit({ type: 'agent/wish', payload: { wish: WISH, text: 'a', place } }))
      expect(result.problems).toEqual([{ message: 'The place is not correct.', path: ['payload', 'place'] }])
    }
    expect(s.part()).toEqual({ wishes: [], used: [] })
  })

  it('accepts 100 selected IDs and refuses 101', async () => {
    const s = setup()
    const ids = (n: number) => Array.from({ length: n }, (_, i) => `ent_${i}`)
    expect(await s.page.submit(agentInputs.wish({ wish: id(1), text: 'a', selection: ids(100) }))).toMatchObject({
      ok: true,
    })
    await s.runner.submit(report(id(1), 'done'))
    const result = rejected(await s.page.submit(agentInputs.wish({ wish: id(2), text: 'a', selection: ids(101) })))
    expect(result.problems).toEqual([{ message: 'More than 100 IDs are selected.', path: ['payload', 'selection'] }])
  })

  it('refuses a selection that is not a list of strings', async () => {
    const s = setup()
    for (const selection of ['a', [1], { length: 0 }]) {
      const result = rejected(
        await s.page.submit({ type: 'agent/wish', payload: { wish: WISH, text: 'a', selection } }),
      )
      expect(result.problems).toEqual([{ message: 'The selection is not correct.', path: ['payload', 'selection'] }])
    }
  })

  it('accepts 6 turns and refuses 7', async () => {
    const s = setup()
    const turns = (n: number) => Array.from({ length: n }, (_, i) => ({ wish: id(100 + i), reply: 'r' }))
    expect(await s.page.submit(agentInputs.wish({ wish: id(1), text: 'a', turns: turns(6) }))).toMatchObject({
      ok: true,
    })
    await s.runner.submit(report(id(1), 'done'))
    const result = rejected(await s.page.submit(agentInputs.wish({ wish: id(2), text: 'a', turns: turns(7) })))
    expect(result.problems).toEqual([{ message: 'More than 6 turns are given.', path: ['payload', 'turns'] }])
  })

  it('accepts a turn text of 2000 characters and refuses 2001, in the wish and in the reply', async () => {
    const s = setup()
    const long = 'a'.repeat(2001)
    const limit = 'a'.repeat(2000)
    for (const turn of [
      { wish: long, reply: 'r' },
      { wish: 'w', reply: long },
    ]) {
      const result = rejected(await s.page.submit(agentInputs.wish({ wish: id(1), text: 'a', turns: [turn] })))
      expect(result.problems).toEqual([
        { message: 'A turn has a text of more than 2000 characters.', path: ['payload', 'turns'] },
      ])
    }
    expect(s.part()).toEqual({ wishes: [], used: [] })
    expect(
      await s.page.submit(agentInputs.wish({ wish: id(1), text: 'a', turns: [{ wish: limit, reply: limit }] })),
    ).toMatchObject({ ok: true })
  })

  it('accepts a selected ID of 200 characters and refuses 201', async () => {
    const s = setup()
    const result = rejected(
      await s.page.submit(agentInputs.wish({ wish: id(1), text: 'a', selection: ['a'.repeat(201)] })),
    )
    expect(result.problems).toEqual([
      { message: 'A selected ID has more than 200 characters.', path: ['payload', 'selection'] },
    ])
    expect(s.part()).toEqual({ wishes: [], used: [] })
    expect(
      await s.page.submit(agentInputs.wish({ wish: id(1), text: 'a', selection: ['a'.repeat(200)] })),
    ).toMatchObject({ ok: true })
  })

  it('accepts a componentType of 200 characters and refuses 201', async () => {
    const s = setup()
    const place = (n: number) => ({ kind: 'component-type', target: 'product', componentType: 'c'.repeat(n) }) as const
    const result = rejected(await s.page.submit(agentInputs.wish({ wish: id(1), text: 'a', place: place(201) })))
    expect(result.problems).toEqual([{ message: 'The place is not correct.', path: ['payload', 'place'] }])
    expect(s.part()).toEqual({ wishes: [], used: [] })
    expect(await s.page.submit(agentInputs.wish({ wish: id(1), text: 'a', place: place(200) }))).toMatchObject({
      ok: true,
    })
  })

  it('refuses turns that are not correct', async () => {
    const s = setup()
    for (const turns of ['a', [1], [{ wish: id(1) }], [{ wish: 1, reply: 'r' }]]) {
      const result = rejected(await s.page.submit({ type: 'agent/wish', payload: { wish: WISH, text: 'a', turns } }))
      expect(result.problems).toEqual([{ message: 'The turns are not correct.', path: ['payload', 'turns'] }])
    }
  })

  it('keeps the selection and the turns out of the entry', async () => {
    const s = setup()
    await s.page.submit(
      agentInputs.wish({ wish: WISH, text: 'a', selection: ['x'], turns: [{ wish: id(1), reply: 'r' }] }),
    )
    expect(Object.keys(s.part().wishes[0] ?? {}).sort()).toEqual(
      ['changes', 'place', 'seq', 'status', 'text', 'tools', 'wish'].sort(),
    )
  })

  it('keeps 100 wishes and the used IDs of the wishes that left', async () => {
    const s = setup()
    for (let n = 1; n <= 101; n += 1) {
      expect(await s.page.submit(agentInputs.wish({ wish: id(n), text: `w${n}` }))).toMatchObject({ ok: true })
      await s.runner.submit(report(id(n), 'done'))
    }
    const part = s.part()
    expect(part.wishes).toHaveLength(100)
    expect(part.wishes[0]?.wish).toBe(id(2))
    expect(part.wishes[99]?.wish).toBe(id(101))
    expect(part.used).toHaveLength(101)
    const result = rejected(await s.page.submit(agentInputs.wish({ wish: id(1), text: 'again' })))
    expect(result.problems).toEqual([{ message: `The wish ID "${id(1)}" is in use.`, path: ['payload', 'wish'] }])
    expect(s.part()).toBe(part)
  })
})

describe('agent/stop', () => {
  it('marks the running wish as stopping', async () => {
    const s = setup()
    await s.page.submit(agentInputs.wish({ wish: WISH, text: 'a' }))
    expect(await s.page.submit(agentInputs.stop(WISH))).toMatchObject({ ok: true })
    expect(s.part().wishes[0]?.status).toBe('stopping')
  })

  it('accepts a second stop of a wish that stops', async () => {
    const s = setup()
    await s.page.submit(agentInputs.wish({ wish: WISH, text: 'a' }))
    await s.page.submit(agentInputs.stop(WISH))
    expect(await s.page.submit(agentInputs.stop(WISH))).toMatchObject({ ok: true })
    expect(s.part().wishes[0]?.status).toBe('stopping')
  })

  it('refuses a stop with no wish, and changes nothing', async () => {
    const s = setup()
    await finished(s, 1, 0)
    const before = s.part()
    const result = rejected(await s.page.submit(agentInputs.stop(id(1))))
    expect(result.reason).toBe('invalid')
    expect(result.problems).toEqual([{ message: 'No wish runs.' }])
    expect(s.part()).toBe(before)
  })

  it('refuses a stop of a different wish', async () => {
    const s = setup()
    await s.page.submit(agentInputs.wish({ wish: id(1), text: 'a' }))
    const before = s.part()
    const result = rejected(await s.page.submit(agentInputs.stop(id(2))))
    expect(result.problems).toEqual([{ message: `The wish ${id(2)} does not run.`, path: ['payload', 'wish'] }])
    expect(s.part()).toBe(before)
  })

  it('refuses a stop with a wish ID that is not a string', async () => {
    const s = setup()
    await s.page.submit(agentInputs.wish({ wish: id(1), text: 'a' }))
    const result = rejected(await s.page.submit({ type: 'agent/stop', payload: {} }))
    expect(result.problems).toEqual([{ message: BAD_ID, path: ['payload', 'wish'] }])
  })
})

describe('agent/undo', () => {
  it('selects the last wish that has changes', async () => {
    const s = setup()
    await finished(s, 1, 3)
    await finished(s, 2, 0)
    const result = await s.page.submit(agentInputs.undo())
    expect(result).toMatchObject({ ok: true })
    expect(s.part().undo).toEqual({
      seq: (result as { seq: number }).seq,
      wish: id(1),
      includeLater: [],
      status: 'pending',
    })
  })

  it('accepts an undo that names the last wish', async () => {
    const s = setup()
    await finished(s, 1, 1)
    await finished(s, 2, 1)
    const result = await s.page.submit(agentInputs.undo({ wish: id(2) }))
    expect(result).toMatchObject({ ok: true })
    expect(s.part().undo).toMatchObject({ wish: id(2), status: 'pending' })
  })

  it('refuses an undo that names an earlier wish, and changes nothing', async () => {
    const s = setup()
    await finished(s, 1, 1)
    await finished(s, 2, 1)
    const before = s.part()
    const result = rejected(await s.page.submit(agentInputs.undo({ wish: id(1) })))
    expect(result.problems).toEqual([
      { message: `The wish ${id(1)} is not the last wish that has changes.`, path: ['payload', 'wish'] },
    ])
    expect(s.part()).toBe(before)
  })

  it('refuses an undo that names a wish that is not in the part', async () => {
    const s = setup()
    await finished(s, 1, 1)
    const result = rejected(await s.page.submit(agentInputs.undo({ wish: id(9) })))
    expect(result.problems).toEqual([
      { message: `The wish ${id(9)} is not the last wish that has changes.`, path: ['payload', 'wish'] },
    ])
  })

  it('refuses an undo with a wish that is not a string', async () => {
    const s = setup()
    await finished(s, 1, 1)
    const result = rejected(await s.page.submit({ type: 'agent/undo', payload: { wish: 4, includeLater: [] } }))
    expect(result.problems).toEqual([{ message: BAD_ID, path: ['payload', 'wish'] }])
  })

  it('skips a wish that is undone', async () => {
    const s = setup()
    await finished(s, 1, 1)
    await finished(s, 2, 2)
    await s.runner.submit(report(id(2), 'done', { changes: 2, undone: 99 }))
    await s.page.submit(agentInputs.undo())
    expect(s.part().undo?.wish).toBe(id(1))
  })

  it('takes a list of seq numbers', async () => {
    const s = setup()
    await finished(s, 1, 1)
    await s.page.submit(agentInputs.undo({ includeLater: [5, 7] }))
    expect(s.part().undo?.includeLater).toEqual([5, 7])
  })

  it('refuses an includeLater that is not a list of integers, and changes nothing', async () => {
    const s = setup()
    await finished(s, 1, 1)
    const before = s.part()
    const values: unknown[] = [
      true,
      'a',
      5,
      null,
      {},
      [1.5],
      ['1'],
      [Number.NaN],
      Array.from({ length: 101 }, (_, i) => i),
    ]
    for (const includeLater of values) {
      const result = rejected(await s.page.submit({ type: 'agent/undo', payload: { includeLater } }))
      expect(result.reason).toBe('invalid')
      expect(result.problems).toEqual([
        { message: 'The includeLater list is not correct.', path: ['payload', 'includeLater'] },
      ])
    }
    expect(s.part()).toBe(before)
  })

  it('accepts 100 seq numbers and a payload with no includeLater', async () => {
    const s = setup()
    await finished(s, 1, 1)
    expect(
      await s.page.submit({ type: 'agent/undo', payload: { includeLater: Array.from({ length: 100 }, (_, i) => i) } }),
    ).toMatchObject({ ok: true })
    const t = setup()
    await finished(t, 1, 1)
    expect(await t.page.submit({ type: 'agent/undo' })).toMatchObject({ ok: true })
    expect(t.part().undo?.includeLater).toEqual([])
  })

  it('refuses an undo while a wish runs', async () => {
    const s = setup()
    await finished(s, 1, 1)
    await s.page.submit(agentInputs.wish({ wish: id(2), text: 'b' }))
    const before = s.part()
    expect(rejected(await s.page.submit(agentInputs.undo())).problems).toEqual([
      { message: 'Stop the wish before you undo it.' },
    ])
    await s.page.submit(agentInputs.stop(id(2)))
    expect(rejected(await s.page.submit(agentInputs.undo())).problems).toEqual([
      { message: 'Stop the wish before you undo it.' },
    ])
    expect(s.part().undo).toBe(before.undo)
  })

  it('refuses an undo while an undo is pending', async () => {
    const s = setup()
    await finished(s, 1, 1)
    await s.page.submit(agentInputs.undo())
    const before = s.part()
    expect(rejected(await s.page.submit(agentInputs.undo())).problems).toEqual([
      { message: 'An undo runs. Wait for its result.' },
    ])
    expect(s.part()).toBe(before)
  })

  it('refuses an undo when no wish has a change', async () => {
    const s = setup()
    expect(rejected(await s.page.submit(agentInputs.undo())).problems).toEqual([
      { message: 'No wish of this run has a change to undo.' },
    ])
    await finished(s, 1, 0)
    const before = s.part()
    expect(rejected(await s.page.submit(agentInputs.undo())).problems).toEqual([
      { message: 'No wish of this run has a change to undo.' },
    ])
    expect(s.part()).toBe(before)
  })
})

describe('agent/report', () => {
  it('refuses a report from a page, and changes nothing', async () => {
    const s = setup()
    await s.page.submit(agentInputs.wish({ wish: WISH, text: 'a' }))
    const before = s.part()
    const result = rejected(await s.page.submit(report(WISH, 'done', { changes: 4 })))
    expect(result.reason).toBe('invalid')
    expect(result.problems).toEqual([{ message: 'Only the agent subsystem can report a wish.' }])
    expect(s.part()).toBe(before)
  })

  it('refuses a report for a wish that the part lacks', async () => {
    const s = setup()
    await s.page.submit(agentInputs.wish({ wish: id(1), text: 'a' }))
    const before = s.part()
    const result = rejected(await s.runner.submit(report(id(2), 'done')))
    expect(result.problems).toEqual([{ message: `The wish ${id(2)} is not in the part.` }])
    expect(s.part()).toBe(before)
  })

  it('refuses a report that is not correct', async () => {
    const s = setup()
    await s.page.submit(agentInputs.wish({ wish: id(1), text: 'a' }))
    const before = s.part()
    const payloads: unknown[] = [
      null,
      {},
      { kind: 'other' },
      { kind: 'wish', wish: id(1), status: 'bad', tools: [], changes: 0 },
      { kind: 'wish', wish: id(1), status: 'done', tools: [1], changes: 0 },
      { kind: 'wish', wish: id(1), status: 'done', tools: [], changes: -1 },
      { kind: 'undo', seq: 1, wish: id(1), includeLater: [], status: 'pending' },
    ]
    for (const payload of payloads) {
      const result = rejected(await s.runner.submit({ type: 'agent/report', payload }))
      expect(result.problems).toEqual([{ message: 'The report is not correct.', path: ['payload'] }])
    }
    expect(s.part()).toBe(before)
  })

  it('sets the full state of the entry', async () => {
    const s = setup()
    await s.page.submit(agentInputs.wish({ wish: WISH, text: 'a' }))
    await s.runner.submit(report(WISH, 'running', { tools: ['writeScript'], changes: 1 }))
    await s.runner.submit(report(WISH, 'running', { tools: ['writeScript', 'checkScript', 'writeScript'], changes: 2 }))
    const entry = s.part().wishes[0]
    expect(entry.tools).toEqual(['writeScript', 'checkScript', 'writeScript'])
    expect(entry.changes).toBe(2)
    expect(entry.status).toBe('running')
    await s.runner.submit(report(WISH, 'failed', { problem: { code: 'time', message: 'Too long.' } }))
    expect(s.part().wishes[0]).toMatchObject({
      status: 'failed',
      tools: [],
      changes: 0,
      problem: { code: 'time', message: 'Too long.' },
    })
    await s.runner.submit(report(WISH, 'done', { reply: 'Ready.', changes: 3, undone: 12 }))
    const last = s.part().wishes[0]
    expect(last).toMatchObject({ status: 'done', reply: 'Ready.', changes: 3, undone: 12 })
    expect(last).not.toHaveProperty('problem')
    expect(last).toMatchObject({ wish: WISH, text: 'a', place: { kind: 'wish-box' } })
  })

  it('sets the answer of the entry, and removes it with a later report that has none', async () => {
    const s = setup()
    await s.page.submit(agentInputs.wish({ wish: WISH, text: 'a' }))
    await s.runner.submit(report(WISH, 'done', { reply: 'Done.', answer: ANSWER }))
    expect(s.part().wishes[0]?.answer).toEqual(ANSWER)
    await s.runner.submit(report(WISH, 'done', { reply: 'Done.' }))
    expect(s.part().wishes[0]).not.toHaveProperty('answer')
  })

  it('refuses a report with an answer that is not correct, and changes nothing', async () => {
    const s = setup()
    await s.page.submit(agentInputs.wish({ wish: WISH, text: 'a' }))
    const before = s.part()
    const bad: unknown[] = [
      { ...ANSWER, changes: [{ target: 'game', text: 'x' }] },
      { ...ANSWER, text: '' },
      { ...ANSWER, text: 'a'.repeat(4001) },
      { ...ANSWER, changes: Array.from({ length: 51 }, () => ({ target: 'product', text: 'x' })) },
      { ...ANSWER, changes: [{ target: 'product', text: 'a'.repeat(501) }] },
      { ...ANSWER, assumptions: Array.from({ length: 21 }, () => 'x') },
      { ...ANSWER, assumptions: ['a'.repeat(501)] },
      { ...ANSWER, assumptions: [4] },
      'text',
    ]
    for (const answer of bad) {
      const result = rejected(
        await s.runner.submit({
          type: 'agent/report',
          payload: { kind: 'wish', wish: WISH, status: 'done', tools: [], changes: 0, answer },
        }),
      )
      expect(result.problems).toEqual([{ message: 'The report is not correct.', path: ['payload'] }])
      expect(s.part()).toBe(before)
    }
  })

  it('accepts an answer at each limit', async () => {
    const s = setup()
    await s.page.submit(agentInputs.wish({ wish: WISH, text: 'a' }))
    const answer = {
      text: 'a'.repeat(4000),
      changes: Array.from({ length: 50 }, () => ({ target: 'workbench' as const, text: 'c'.repeat(500) })),
      assumptions: Array.from({ length: 20 }, () => 'b'.repeat(500)),
    }
    await s.runner.submit(report(WISH, 'done', { answer }))
    expect(s.part().wishes[0]?.answer).toEqual(answer)
  })

  it('sets done after a stop that came too late', async () => {
    const s = setup()
    await s.page.submit(agentInputs.wish({ wish: WISH, text: 'a' }))
    await s.page.submit(agentInputs.stop(WISH))
    await s.runner.submit(report(WISH, 'done', { reply: 'Ready.' }))
    expect(s.part().wishes[0]?.status).toBe('done')
  })

  it('sets stopped after a stop', async () => {
    const s = setup()
    await s.page.submit(agentInputs.wish({ wish: WISH, text: 'a' }))
    await s.page.submit(agentInputs.stop(WISH))
    await s.runner.submit(report(WISH, 'stopped'))
    expect(s.part().wishes[0]?.status).toBe('stopped')
    expect(rejected(await s.page.submit(agentInputs.stop(WISH))).problems).toEqual([{ message: 'No wish runs.' }])
  })

  it('sets the result of an undo that is pending', async () => {
    const s = setup()
    await finished(s, 1, 2)
    await finished(s, 2, 1)
    await s.page.submit(agentInputs.undo({ includeLater: [9] }))
    const undo = s.part().undo
    await s.runner.submit({
      type: 'agent/report',
      payload: {
        kind: 'undo',
        seq: undo?.seq,
        wish: id(2),
        includeLater: [9],
        status: 'done',
        rewind: 4,
        later: [id(3)],
        laterSeqs: [9],
        entry: { kind: 'wish', wish: id(2), status: 'done', tools: [], changes: 1, undone: undo?.seq },
      },
    })
    expect(s.part().undo).toEqual({
      seq: undo?.seq,
      wish: id(2),
      includeLater: [9],
      status: 'done',
      rewind: 4,
      later: [id(3)],
      laterSeqs: [9],
    })
    expect(s.part().wishes[1]?.undone).toBe(undo?.seq)
    expect(await s.page.submit(agentInputs.undo())).toMatchObject({ ok: true })
    expect(s.part().undo?.wish).toBe(id(1))
  })

  it('sets an undo that is refused, with its problem', async () => {
    const s = setup()
    await finished(s, 1, 2)
    await s.page.submit(agentInputs.undo())
    await s.runner.submit({
      type: 'agent/report',
      payload: { kind: 'undo', seq: 50, wish: id(1), includeLater: [], status: 'refused', problem: 'No.' },
    })
    expect(s.part().undo).toEqual({ seq: 50, wish: id(1), includeLater: [], status: 'refused', problem: 'No.' })
    expect(s.part().wishes[0]).not.toHaveProperty('undone')
  })

  it('sets an undo and the entry when no undo is pending', async () => {
    const s = setup()
    await finished(s, 1, 2)
    expect(s.part().undo).toBeUndefined()
    const result = await s.runner.submit({
      type: 'agent/report',
      payload: {
        kind: 'undo',
        seq: 30,
        wish: id(1),
        includeLater: [],
        status: 'done',
        entry: { kind: 'wish', wish: id(1), status: 'done', tools: [], changes: 2, reply: 'reply 1', undone: 30 },
      },
    })
    expect(result).toMatchObject({ ok: true })
    expect(s.part().undo).toEqual({ seq: 30, wish: id(1), includeLater: [], status: 'done' })
    expect(s.part().wishes[0]).toMatchObject({ status: 'done', undone: 30 })
  })

  it('refuses an undo report with an entry for a wish that the part lacks, and changes nothing', async () => {
    const s = setup()
    await finished(s, 1, 2)
    const before = s.part()
    const result = rejected(
      await s.runner.submit({
        type: 'agent/report',
        payload: {
          kind: 'undo',
          seq: 30,
          wish: id(1),
          includeLater: [],
          status: 'done',
          entry: { kind: 'wish', wish: id(9), status: 'done', tools: [], changes: 2 },
        },
      }),
    )
    expect(result.problems).toEqual([{ message: `The wish ${id(9)} is not in the part.` }])
    expect(s.part()).toBe(before)
  })

  it('adds the kept entries after the entries of the part, and their IDs to used', async () => {
    const s = setup()
    await finished(s, 1, 2)
    const kept = {
      wish: id(2),
      text: 'wish 2',
      place: { kind: 'wish-box' },
      seq: 9,
      status: 'done',
      tools: [],
      changes: 0,
      reply: 'reply 2',
    }
    const payload = { kind: 'undo', seq: 30, wish: id(1), includeLater: [], status: 'done', kept: [kept] }
    expect(await s.runner.submit({ type: 'agent/report', payload })).toMatchObject({ ok: true })
    expect(s.part().wishes.map((entry) => entry.wish)).toEqual([id(1), id(2)])
    expect(s.part().wishes[1]).toEqual(kept)
    expect(s.part().used).toEqual([id(1), id(2)])
    expect(s.part().undo).toEqual({ seq: 30, wish: id(1), includeLater: [], status: 'done' })
  })

  it('refuses a kept entry that is not correct, and changes nothing', async () => {
    const s = setup()
    await finished(s, 1, 2)
    const before = s.part()
    const payload = {
      kind: 'undo',
      seq: 30,
      wish: id(1),
      includeLater: [],
      status: 'done',
      kept: [{ wish: id(2), status: 'done', tools: [], changes: 0 }],
    }
    expect(rejected(await s.runner.submit({ type: 'agent/report', payload })).problems).toEqual([
      { message: 'The report is not correct.', path: ['payload'] },
    ])
    expect(s.part()).toBe(before)
  })
})

describe('a replay', () => {
  it('gives an equal part with an answer in a second hub', async () => {
    const s = setup()
    await s.page.submit(agentInputs.wish({ wish: id(1), text: 'a' }))
    await s.runner.submit(report(id(1), 'done', { changes: 1, reply: 'Done.', answer: ANSWER }))
    const copy = setup({ start: s.hub.recordStart(), inputs: s.hub.record() })
    expect(copy.part()).toEqual(s.part())
    expect(copy.part().wishes[0]?.answer).toEqual(ANSWER)
  })

  it('gives an equal part in a second hub', async () => {
    const s = setup()
    await finished(s, 1, 2)
    await s.page.submit(agentInputs.undo())
    await s.page.submit(agentInputs.wish({ wish: id(2), text: 'b' }))
    await s.runner.submit({
      type: 'agent/report',
      payload: { kind: 'undo', seq: 4, wish: id(1), includeLater: [], status: 'done' },
    })
    const place = { kind: 'component-type', target: 'workbench', componentType: 'ct_1' } as const
    await s.page.submit(agentInputs.wish({ wish: id(3), text: 'c', place }))
    await s.page.submit(agentInputs.stop(id(3)))
    const copy = setup({ start: s.hub.recordStart(), inputs: s.hub.record() })
    expect(copy.part()).toEqual(s.part())
    expect(copy.part().wishes.map((entry) => entry.wish)).toEqual([id(1), id(3)])
    expect(copy.hub.seq).toBe(s.hub.seq)
  })
})

describe('the part has no Node.js API', () => {
  const folder = dirname(fileURLToPath(import.meta.url))

  const sourceFiles = (dir: string): string[] =>
    readdirSync(dir)
      .filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts'))
      .map((name) => join(dir, name))

  const imports = (file: string): { relative: string[]; modules: string[] } => {
    const text = readFileSync(file, 'utf8')
    const specifiers = [...text.matchAll(/(?:from|import)\s*\(?\s*'([^']+)'/g)].map((match) => match[1])
    return {
      relative: specifiers.filter((s) => s.startsWith('.')).map((s) => join(dirname(file), s.replace(/\.js$/, '.ts'))),
      modules: specifiers.filter((s) => !s.startsWith('.')),
    }
  }

  it('imports no node: module and no module outside the packages of Wishem', () => {
    const seen = new Set<string>()
    const modules = new Set<string>()
    const queue = sourceFiles(folder)
    expect(queue.length).toBeGreaterThan(2)
    for (let file = queue.pop(); file !== undefined; file = queue.pop()) {
      if (seen.has(file)) {
        continue
      }
      seen.add(file)
      const found = imports(file)
      found.modules.forEach((name) => modules.add(name))
      queue.push(...found.relative)
    }
    expect([...modules].filter((name) => name.startsWith('node:') || !name.startsWith('@thrashplay/wishem-'))).toEqual(
      [],
    )
  })
})
