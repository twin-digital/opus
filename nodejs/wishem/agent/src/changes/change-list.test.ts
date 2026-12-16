import { createHub } from '@thrashplay/wishem-hub'
import type { Hub, Port, SubmitResult } from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import { CHANGE_RUNNER_ID, CHANGES_ID } from './ids.js'
import { changesInputs, createChangeList } from './change-list.js'
import type { ChangeStep, ChangesPart } from './change-list.js'

const STEP: ChangeStep = { seq: 7, first: 5, source: 'files', items: ['the model of the product'] }

interface Setup {
  hub: Hub
  page: Port
  runner: Port
  part: () => ChangesPart
}

const setup = (): Setup => {
  const hub = createHub({ subsystems: [createChangeList()] })
  const page = hub.attach({ id: 'page', kind: 'input' })
  const runner = hub.attach({ id: CHANGE_RUNNER_ID, kind: 'input' })
  hub.start()
  return { hub, page, runner, part: () => hub.read()[CHANGES_ID] as ChangesPart }
}

const rejected = (result: SubmitResult) => {
  if (result.ok) {
    throw new Error('The input was accepted.')
  }
  return result
}

describe('the part changes', () => {
  it('starts empty', () => {
    expect(setup().part()).toEqual({})
  })

  it('takes the last step from the runner', async () => {
    const s = setup()
    expect((await s.runner.submit(changesInputs.report({ kind: 'last', last: STEP }))).ok).toBe(true)
    expect(s.part()).toEqual({ last: STEP })
    await s.runner.submit(changesInputs.report({ kind: 'last' }))
    expect(s.part()).toEqual({})
  })

  it('refuses a report from another source', async () => {
    const s = setup()
    const result = rejected(await s.page.submit(changesInputs.report({ kind: 'last', last: STEP })))
    expect(result.problems).toEqual([{ message: 'Only the change subsystem can report a change.' }])
    expect(s.part()).toEqual({})
  })

  it('refuses a report that is not correct', async () => {
    const s = setup()
    for (const payload of [
      null,
      { kind: 'other' },
      { kind: 'last', last: { seq: 1 } },
      { kind: 'undo', seq: 1, step: 2, status: 'pending' },
      { kind: 'undo', seq: 1, step: 2, status: 'done', rewind: 'x' },
    ]) {
      const result = rejected(await s.runner.submit({ type: 'changes/report', payload }))
      expect(result.problems).toEqual([{ message: 'The report is not correct.', path: ['payload'] }])
    }
  })

  it('refuses an undo with a seq that is not an integer', async () => {
    const s = setup()
    await s.runner.submit(changesInputs.report({ kind: 'last', last: STEP }))
    for (const seq of [1.5, '7', null, undefined]) {
      const result = rejected(await s.page.submit({ type: 'changes/undo', payload: { seq } }))
      expect(result.problems).toEqual([{ message: 'The seq of the change is not correct.', path: ['payload', 'seq'] }])
    }
  })

  it('refuses an undo when the part has no step', async () => {
    const s = setup()
    const result = rejected(await s.page.submit(changesInputs.undo(7)))
    expect(result.problems).toEqual([{ message: 'There is no change to undo.', path: ['payload', 'seq'] }])
  })

  it('refuses an undo with a seq that is not the step', async () => {
    const s = setup()
    await s.runner.submit(changesInputs.report({ kind: 'last', last: STEP }))
    const result = rejected(await s.page.submit(changesInputs.undo(6)))
    expect(result.problems).toEqual([{ message: 'The last change is not the same now.', path: ['payload', 'seq'] }])
  })

  it('holds a pending undo and refuses a second undo', async () => {
    const s = setup()
    await s.runner.submit(changesInputs.report({ kind: 'last', last: STEP }))
    const first = await s.page.submit(changesInputs.undo(7))
    expect(first.ok).toBe(true)
    expect(s.part().undo).toEqual({ seq: first.ok ? first.seq : -1, step: 7, status: 'pending' })
    const result = rejected(await s.page.submit(changesInputs.undo(7)))
    expect(result.problems).toEqual([{ message: 'An undo is pending.', path: ['payload', 'seq'] }])
  })

  it('sets undo from a report, also with no pending undo', async () => {
    const s = setup()
    await s.runner.submit(changesInputs.report({ kind: 'undo', seq: 4, step: 3, status: 'done', rewind: 9 }))
    expect(s.part()).toEqual({ undo: { seq: 4, step: 3, status: 'done', rewind: 9 } })
    await s.runner.submit(changesInputs.report({ kind: 'undo', seq: 11, step: 10, status: 'refused', problem: 'No.' }))
    expect(s.part().undo).toEqual({ seq: 11, step: 10, status: 'refused', problem: 'No.' })
  })

  it('sets undo from a report of a pending undo and keeps last', async () => {
    const s = setup()
    await s.runner.submit(changesInputs.report({ kind: 'last', last: STEP }))
    const first = await s.page.submit(changesInputs.undo(7))
    const seq = first.ok ? first.seq : -1
    await s.runner.submit(changesInputs.report({ kind: 'undo', seq, step: 7, status: 'refused', problem: 'No.' }))
    expect(s.part()).toEqual({ last: STEP, undo: { seq, step: 7, status: 'refused', problem: 'No.' } })
    expect((await s.page.submit(changesInputs.undo(7))).ok).toBe(true)
  })
})
