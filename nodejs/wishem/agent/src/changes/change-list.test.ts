import { createHub } from '@thrashplay/wishem-hub'
import type { Hub, Port, SubmitResult } from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import { CHANGE_RUNNER_ID, CHANGES_ID } from './ids.js'
import { changesInputs, createChangeList } from './change-list.js'
import type { ChangeStep, ChangesPart, RedoStep } from './change-list.js'

const STEP: ChangeStep = { kind: 'change', seq: 7, first: 5, source: 'files', label: 'set x' }
const WISH_STEP: ChangeStep = {
  kind: 'wish',
  seq: 9,
  first: 8,
  source: 'wish-1',
  label: 'wish "Make it"',
  wish: 'wish-1',
}
const NEXT: RedoStep = { seq: 11, target: 10, label: 'set x' }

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

const state = (s: Setup, report: Parameters<typeof changesInputs.report>[0] = { kind: 'state', last: STEP }) =>
  s.runner.submit(changesInputs.report(report))

const SEQ_PATH = ['payload', 'seq']

describe('the part changes', () => {
  it('starts empty', () => {
    expect(setup().part()).toEqual({})
  })

  describe('the report state', () => {
    it('sets last, limit, and next, and drops each key that the report lacks', async () => {
      const s = setup()
      expect((await state(s, { kind: 'state', last: STEP, limit: 'wish', next: NEXT })).ok).toBe(true)
      expect(s.part()).toEqual({ last: STEP, limit: 'wish', next: NEXT })
      await state(s, { kind: 'state', limit: 'start' })
      expect(s.part()).toEqual({ limit: 'start' })
      await state(s, { kind: 'state', last: WISH_STEP })
      expect(s.part()).toEqual({ last: WISH_STEP })
      await state(s, { kind: 'state' })
      expect(s.part()).toEqual({})
    })

    it('keeps action', async () => {
      const s = setup()
      await state(s)
      const sent = await s.page.submit(changesInputs.undo(7))
      await state(s, { kind: 'state', limit: 'group' })
      expect(s.part()).toEqual({
        limit: 'group',
        action: { kind: 'undo', seq: sent.ok ? sent.seq : -1, step: 7, status: 'pending' },
      })
    })

    it('refuses a report from another source', async () => {
      const s = setup()
      const result = rejected(await s.page.submit(changesInputs.report({ kind: 'state', last: STEP })))
      expect(result.problems).toEqual([{ message: 'Only the change subsystem can report a change.' }])
      expect(s.part()).toEqual({})
    })

    it('refuses a report that is not correct', async () => {
      const s = setup()
      const bad = [
        null,
        'x',
        { kind: 'other' },
        { kind: 'last', last: STEP },
        { kind: 'state', last: { seq: 1 } },
        { kind: 'state', last: { ...STEP, kind: 'other' } },
        { kind: 'state', last: { ...STEP, label: 3 } },
        { kind: 'state', last: { ...STEP, kind: 'wish' } },
        { kind: 'state', limit: 'other' },
        { kind: 'state', next: { seq: 1, target: 0 } },
        { kind: 'state', next: { seq: 1.5, target: 0, label: 'a' } },
        { kind: 'undo', seq: 1, step: 2, status: 'pending' },
        { kind: 'undo', seq: 1, step: 2, status: 'done', rewind: 'x' },
        { kind: 'redo', seq: 1, step: 2, status: 'done', problem: 4 },
        { kind: 'redo', seq: 1.5, step: 2, status: 'done' },
      ]
      for (const payload of bad) {
        const result = rejected(await s.runner.submit({ type: 'changes/report', payload }))
        expect(result.problems).toEqual([{ message: 'The report is not correct.', path: ['payload'] }])
      }
      expect(s.part()).toEqual({})
    })
  })

  describe('the report undo and redo', () => {
    it('sets action with no check, also with no pending action', async () => {
      const s = setup()
      await s.runner.submit(changesInputs.report({ kind: 'undo', seq: 4, step: 3, status: 'done', rewind: 9 }))
      expect(s.part()).toEqual({ action: { kind: 'undo', seq: 4, step: 3, status: 'done', rewind: 9 } })
      await s.runner.submit(
        changesInputs.report({ kind: 'redo', seq: 11, step: 10, status: 'refused', problem: 'No.' }),
      )
      expect(s.part().action).toEqual({ kind: 'redo', seq: 11, step: 10, status: 'refused', problem: 'No.' })
    })

    it('sets action from the report of a pending undo and keeps last', async () => {
      const s = setup()
      await state(s)
      const first = await s.page.submit(changesInputs.undo(7))
      const seq = first.ok ? first.seq : -1
      await s.runner.submit(changesInputs.report({ kind: 'undo', seq, step: 7, status: 'refused', problem: 'No.' }))
      expect(s.part()).toEqual({
        last: STEP,
        action: { kind: 'undo', seq, step: 7, status: 'refused', problem: 'No.' },
      })
      expect((await s.page.submit(changesInputs.undo(7))).ok).toBe(true)
    })
  })

  describe('changes/undo', () => {
    it('refuses a seq that is not an integer', async () => {
      const s = setup()
      await state(s)
      for (const seq of [1.5, '7', null, undefined]) {
        const result = rejected(await s.page.submit({ type: 'changes/undo', payload: { seq } }))
        expect(result.problems).toEqual([{ message: 'The seq of the change is not correct.', path: SEQ_PATH }])
      }
      const none = rejected(await s.page.submit({ type: 'changes/undo', payload: null }))
      expect(none.problems).toEqual([{ message: 'The seq of the change is not correct.', path: SEQ_PATH }])
    })

    it('refuses an undo when the part has no last', async () => {
      const s = setup()
      const result = rejected(await s.page.submit(changesInputs.undo(7)))
      expect(result.problems).toEqual([{ message: 'There is no change to undo.', path: SEQ_PATH }])
    })

    it('refuses an undo of a wish step', async () => {
      const s = setup()
      await state(s, { kind: 'state', last: WISH_STEP })
      const result = rejected(await s.page.submit(changesInputs.undo(9)))
      expect(result.problems).toEqual([
        { message: 'The last step is a wish. Undo it with agent/undo.', path: SEQ_PATH },
      ])
    })

    it('refuses a seq that is not the seq of last', async () => {
      const s = setup()
      await state(s)
      const result = rejected(await s.page.submit(changesInputs.undo(6)))
      expect(result.problems).toEqual([{ message: 'The last change is not the same now.', path: SEQ_PATH }])
    })

    it('holds a pending action and refuses each undo and redo after it', async () => {
      const s = setup()
      await state(s, { kind: 'state', last: STEP, next: NEXT })
      const first = await s.page.submit(changesInputs.undo(7))
      expect(first.ok).toBe(true)
      expect(s.part().action).toEqual({ kind: 'undo', seq: first.ok ? first.seq : -1, step: 7, status: 'pending' })
      for (const input of [changesInputs.undo(7), changesInputs.redo(11)]) {
        const result = rejected(await s.page.submit(input))
        expect(result.problems).toEqual([{ message: 'An action is pending.', path: SEQ_PATH }])
      }
    })

    it('accepts an undo after a done action', async () => {
      const s = setup()
      await state(s)
      const first = await s.page.submit(changesInputs.undo(7))
      await s.runner.submit(
        changesInputs.report({ kind: 'undo', seq: first.ok ? first.seq : -1, step: 7, status: 'done', rewind: 12 }),
      )
      expect((await s.page.submit(changesInputs.undo(7))).ok).toBe(true)
    })
  })

  describe('changes/redo', () => {
    it('refuses a seq that is not an integer', async () => {
      const s = setup()
      await state(s, { kind: 'state', next: NEXT })
      for (const seq of [1.5, '11', null, undefined]) {
        const result = rejected(await s.page.submit({ type: 'changes/redo', payload: { seq } }))
        expect(result.problems).toEqual([{ message: 'The seq of the change is not correct.', path: SEQ_PATH }])
      }
    })

    it('refuses a redo when the part has no next', async () => {
      const s = setup()
      await state(s)
      const result = rejected(await s.page.submit(changesInputs.redo(11)))
      expect(result.problems).toEqual([{ message: 'There is no change to redo.', path: SEQ_PATH }])
    })

    it('refuses a seq that is not the seq of next', async () => {
      const s = setup()
      await state(s, { kind: 'state', next: NEXT })
      const result = rejected(await s.page.submit(changesInputs.redo(10)))
      expect(result.problems).toEqual([{ message: 'The next change is not the same now.', path: SEQ_PATH }])
    })

    it('holds a pending redo and refuses a second input', async () => {
      const s = setup()
      await state(s, { kind: 'state', last: STEP, next: NEXT })
      const first = await s.page.submit(changesInputs.redo(11))
      expect(first.ok).toBe(true)
      expect(s.part().action).toEqual({ kind: 'redo', seq: first.ok ? first.seq : -1, step: 11, status: 'pending' })
      const result = rejected(await s.page.submit(changesInputs.redo(11)))
      expect(result.problems).toEqual([{ message: 'An action is pending.', path: SEQ_PATH }])
    })
  })

  describe('changes/group', () => {
    it('accepts each correct form from each source and keeps the part', async () => {
      const s = setup()
      await state(s)
      const before = s.part()
      const forms = [{ open: true }, { open: true, label: 'x' }, { open: true, label: 'a'.repeat(60) }, { open: false }]
      for (const form of forms) {
        for (const port of [s.page, s.runner]) {
          expect((await port.submit({ type: 'changes/group', payload: form })).ok).toBe(true)
        }
      }
      expect(s.part()).toEqual(before)
    })

    it('refuses each form that is not correct', async () => {
      const s = setup()
      const bad: [unknown, string[]][] = [
        [null, ['payload']],
        ['open', ['payload']],
        [{}, ['payload', 'open']],
        [{ open: 'yes' }, ['payload', 'open']],
        [{ open: true, label: '' }, ['payload', 'label']],
        [{ open: true, label: 'a'.repeat(61) }, ['payload', 'label']],
        [{ open: true, label: 4 }, ['payload', 'label']],
        [{ open: false, label: 'x' }, ['payload', 'label']],
      ]
      for (const [payload, path] of bad) {
        const result = rejected(await s.page.submit({ type: 'changes/group', payload }))
        expect(result.problems).toEqual([{ message: 'The group mark is not correct.', path }])
      }
      expect(s.part()).toEqual({})
    })

    it('makes the input with changesInputs.group', () => {
      expect(changesInputs.group({ open: true, label: 'x' })).toEqual({
        type: 'changes/group',
        payload: { open: true, label: 'x' },
      })
      expect(changesInputs.group({ open: false })).toEqual({ type: 'changes/group', payload: { open: false } })
    })
  })
})
