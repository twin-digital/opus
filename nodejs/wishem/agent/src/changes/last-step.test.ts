import type { RecordedInput } from '@thrashplay/wishem-hub'
import { RECONCILER_SOURCE } from '@thrashplay/wishem-image-pipeline'
import { describe, expect, it } from 'vitest'
import { liveInputs } from '../runner/undo.js'
import { CHANGE_RUNNER_ID, CHANGES_ID, isPageSource } from './ids.js'
import { lastStep } from './last-step.js'

const PAGE = 'page-0123456789abcdef-input'
const OTHER = 'page-fedcba9876543210-input'
const WISH = 'wish-01234567-89ab-cdef-0123-456789abcdef'

let seq = 0
const input = (source: string, type: string, payload: unknown = null): RecordedInput => {
  seq += 1
  return { seq, source, type, payload }
}
const build = (...makers: (() => RecordedInput)[]): RecordedInput[] => {
  seq = 0
  return makers.map((make) => make())
}
const at =
  (source: string, type: string, payload: unknown = null) =>
  () =>
    input(source, type, payload)
const open = (source: string, label?: string) => at(source, 'changes/group', { open: true, label })
const close = (source: string) => at(source, 'changes/group', { open: false })
const seqs = (inputs: readonly RecordedInput[] | undefined): number[] | undefined => inputs?.map((entry) => entry.seq)

describe('ids', () => {
  it('names the subsystems', () => {
    expect(CHANGES_ID).toBe('changes')
    expect(CHANGE_RUNNER_ID).toBe('change-runner')
  })

  it('knows a page source', () => {
    expect(isPageSource(PAGE)).toBe(true)
    expect(isPageSource('page-controls')).toBe(false)
    expect(isPageSource('page-0123456789abcdef-input-x')).toBe(false)
  })
})

describe('lastStep: the last input', () => {
  it('gives nothing for a record with no change input or stop input', () => {
    const live = build(at('files', 'bytes/add'), at(CHANGE_RUNNER_ID, 'changes/report'), open(PAGE), close(PAGE))
    expect(lastStep(live, 0)).toEqual({})
  })

  it('gives one change input of a page', () => {
    const live = build(at(PAGE, 'store/set-field'))
    expect(lastStep(live, 0)).toEqual({
      step: { kind: 'change', seq: 1, first: 1, source: PAGE, inputs: [live[0]] },
    })
  })

  it('gives only the second of two inputs of a page', () => {
    const live = build(at(PAGE, 'product/set-field'), at(PAGE, 'product/set-field'))
    expect(lastStep(live, 0).step).toMatchObject({ seq: 2, first: 2 })
  })

  it.each(['store/set-field', 'product/set-field', 'code/set-files', 'product-code/set-files'])(
    'treats %s as a change input',
    (type) => {
      expect(lastStep(build(at('files', type)), 0).step).toMatchObject({ kind: 'change', seq: 1 })
    },
  )

  it('gives only the second of two saves of files (FR-M2)', () => {
    const live = build(at('files', 'product/set-field'), at('files', 'product/set-field'))
    expect(lastStep(live, 0).step).toMatchObject({ seq: 2, first: 2, source: 'files' })
  })

  it('gives only the second of two inputs of files with a report between', () => {
    const live = build(
      at('files', 'product/set-field'),
      at(CHANGE_RUNNER_ID, 'changes/report'),
      at('files', 'product/set-field'),
    )
    expect(lastStep(live, 0).step).toMatchObject({ seq: 3, first: 3 })
  })

  it('gives only the second of two inputs of files with a page input between', () => {
    const live = build(
      at('files', 'product/set-field'),
      at(PAGE, 'product/set-field'),
      at('files', 'product/set-field'),
    )
    expect(lastStep(live, 0).step).toMatchObject({ seq: 3, first: 3 })
  })

  it('gives the change input of a save of an asset file, not the bytes', () => {
    const live = build(at('files', 'bytes/add'), at('files', 'product/set-field'))
    const { step } = lastStep(live, 0)
    expect(step).toMatchObject({ seq: 2, first: 2 })
    expect(seqs(step?.kind === 'change' ? step.inputs : undefined)).toEqual([2])
  })

  it('gives the input of the person when the reconciler wrote after it', () => {
    const live = build(
      at(PAGE, 'store/set-field'),
      at(RECONCILER_SOURCE, 'update/send'),
      at('runner', 'test/result'),
      at(RECONCILER_SOURCE, 'store/write-fields'),
    )
    expect(lastStep(live, 0).step).toMatchObject({ seq: 1, first: 1, source: PAGE })
  })

  it('gives only the second input of files across a write of the reconciler', () => {
    const live = build(
      at('files', 'product/set-field'),
      at(RECONCILER_SOURCE, 'store/write-fields'),
      at('files', 'product/set-field'),
    )
    expect(lastStep(live, 0).step).toMatchObject({ seq: 3, first: 3 })
  })

  it('gives only the last of two inputs of code-new', () => {
    const live = build(
      at('code-new', 'product-code/set-files', { files: { 'scripts/A.ts': 'a' } }),
      at('code-new', 'product-code/set-files', { files: { 'views/B.tsx': 'b' } }),
    )
    expect(lastStep(live, 0).step).toMatchObject({ seq: 2, first: 2, source: 'code-new' })
  })

  it('gives the first of two saves after an undo, then the value before it', () => {
    // The files save x=1 (1), a page change (2), its undo (3), the files save x=5 (4).
    const record = build(
      at('files', 'product/set-field', { x: 1 }),
      at(PAGE, 'store/set-field'),
      at('undo', 'hub/rewind', { seq: 1, step: 'undo', redo: 2 }),
      at('files', 'product/set-field', { x: 5 }),
    )
    expect(lastStep(liveInputs(record), 0).step).toMatchObject({ seq: 4, first: 4 })
    const second = [
      ...record,
      { seq: 5, source: 'undo', type: 'hub/rewind', payload: { seq: 3, step: 'undo', redo: 4 } },
    ]
    expect(lastStep(liveInputs(second), 0).step).toMatchObject({ seq: 1, first: 1, source: 'files' })
  })

  it('gives the first hand change after an undo', () => {
    const record = build(at(PAGE, 'store/set'), at(PAGE, 'product/set-field'), at('x', 'hub/rewind', { seq: 1 }))
    expect(lastStep(liveInputs(record), 0).step).toMatchObject({ seq: 1, first: 1, source: PAGE })
  })
})

describe('lastStep: a stop', () => {
  it.each([
    ['constructs/start', 'start'],
    ['packages/add', 'packages'],
    ['packages/remove', 'packages'],
    ['packages/set-files', 'packages'],
    ['packages/install', 'packages'],
    ['update/send', 'result'],
    ['tasks/progress', 'result'],
  ])('gives the limit of %s after a change', (type, limit) => {
    const live = build(at(PAGE, 'product/set-field'), at('runner', type))
    expect(lastStep(live, 0)).toEqual({ limit })
  })

  it('does not stop at packages/lock or packages/report', () => {
    const live = build(at(PAGE, 'code/set-files'), at('packages', 'packages/lock'), at('packages', 'packages/report'))
    expect(lastStep(live, 0).step).toMatchObject({ seq: 1 })
  })

  it('does not stop at an input of the reconciler', () => {
    const live = build(at(PAGE, 'store/set-field'), at(RECONCILER_SOURCE, 'update/send'))
    expect(lastStep(live, 0).step).toMatchObject({ seq: 1 })
  })

  it('gives the limit of a stop that is the only input', () => {
    expect(lastStep(build(at('runner', 'constructs/start')), 0)).toEqual({ limit: 'start' })
  })

  it('keeps a stop inside a closed group of its source as part of the step', () => {
    const live = build(open(PAGE), at(PAGE, 'store/set-field'), at(PAGE, 'packages/install'), close(PAGE))
    const { step, limit } = lastStep(live, 0)
    expect(limit).toBeUndefined()
    expect(step).toMatchObject({ kind: 'change', seq: 3, first: 2, source: PAGE })
    expect(seqs(step?.kind === 'change' ? step.inputs : undefined)).toEqual([2, 3])
  })

  it('stops at a stop of another source inside the group', () => {
    const live = build(
      open(PAGE),
      at(PAGE, 'store/set-field'),
      at(OTHER, 'constructs/start'),
      at(PAGE, 'store/set-field'),
      close(PAGE),
    )
    expect(lastStep(live, 0)).toEqual({ limit: 'start' })
  })

  it('gives the limit of a stop after a closed group', () => {
    const live = build(open(PAGE), at(PAGE, 'store/set-field'), close(PAGE), at(PAGE, 'constructs/start'))
    expect(lastStep(live, 0)).toEqual({ limit: 'start' })
  })

  it('gives the limit of a stop in a group that a rewind ended', () => {
    const live = build(open(PAGE), at('x', 'hub/rewind', { seq: 0 }), at(PAGE, 'constructs/start'), close(PAGE))
    expect(lastStep(live, 0)).toEqual({ limit: 'start' })
  })
})

describe('lastStep: a wish', () => {
  it('gives a wish step with the first input of the wish', () => {
    const live = build(at(PAGE, 'store/set-field'), at(WISH, 'agent/wish'), at(WISH, 'code/set-files'))
    expect(lastStep(live, 0)).toEqual({
      step: { kind: 'wish', seq: 3, first: 2, source: WISH, wish: WISH },
    })
  })

  it('gives limit wish when a later change of a different source is live', () => {
    const live = build(
      at(WISH, 'agent/wish'),
      at(WISH, 'code/set-files'),
      at('files', 'product/set-field'),
      at(WISH, 'code/set-files'),
    )
    expect(lastStep(live, 0)).toEqual({ limit: 'wish' })
  })

  it('gives limit record when the record lacks the input before the wish', () => {
    const live = build(at(WISH, 'agent/wish'), at(WISH, 'code/set-files'))
    expect(lastStep(live, 1)).toEqual({ limit: 'record' })
    expect(lastStep(live, 0).step).toMatchObject({ kind: 'wish', first: 1 })
  })

  it('gives limit wish after an undone wish that follows a hand change', () => {
    const record = build(
      at(PAGE, 'store/set-field'),
      at(WISH, 'agent/wish'),
      at(WISH, 'code/set-files'),
      at('agent', 'agent/undo'),
      at('agent', 'hub/rewind', { seq: 1, step: 'undo', redo: 4 }),
      at('agent', 'agent/report'),
    )
    expect(lastStep(liveInputs(record), 0)).toEqual({ limit: 'wish' })
  })
})

describe('lastStep: a group', () => {
  it('joins the change inputs of a closed group, with its label', () => {
    const live = build(
      open(PAGE, 'remove the picture'),
      at(PAGE, 'store/write-fields'),
      at(PAGE, 'store/write-fields'),
      close(PAGE),
    )
    const { step } = lastStep(live, 0)
    expect(step).toMatchObject({ kind: 'change', seq: 3, first: 2, source: PAGE, group: 'remove the picture' })
    expect(seqs(step?.kind === 'change' ? step.inputs : undefined)).toEqual([2, 3])
  })

  it('gives no label when the open mark has none', () => {
    const live = build(open(PAGE), at(PAGE, 'store/write-fields'), close(PAGE))
    expect(lastStep(live, 0).step?.kind === 'change' && lastStep(live, 0).step).toMatchObject({ first: 2 })
    expect(lastStep(live, 0).step).not.toHaveProperty('group', expect.anything())
  })

  it('gives limit group while the last mark is open', () => {
    const live = build(open(PAGE), at(PAGE, 'store/write-fields'))
    expect(lastStep(live, 0)).toEqual({ limit: 'group' })
  })

  it('gives limit group for an open group after an older closed group', () => {
    const live = build(
      open(PAGE),
      at(PAGE, 'store/write-fields'),
      close(PAGE),
      open(PAGE),
      at(PAGE, 'store/write-fields'),
    )
    expect(lastStep(live, 0)).toEqual({ limit: 'group' })
  })

  it('gives only the last group of two groups of one source', () => {
    const live = build(
      open(PAGE, 'one'),
      at(PAGE, 'store/write-fields'),
      at(PAGE, 'store/write-fields'),
      close(PAGE),
      open(PAGE, 'two'),
      at(PAGE, 'store/write-fields'),
      close(PAGE),
    )
    const { step } = lastStep(live, 0)
    expect(step).toMatchObject({ seq: 6, first: 6, group: 'two' })
    expect(seqs(step?.kind === 'change' ? step.inputs : undefined)).toEqual([6])
  })

  it('gives only the last input after a live rewind between the marks', () => {
    const live = build(
      open(PAGE, 'plan'),
      at(PAGE, 'store/write-fields'),
      at('x', 'hub/rewind', { seq: 0 }),
      at(PAGE, 'store/write-fields'),
      close(PAGE),
    )
    const { step } = lastStep(live, 0)
    expect(step).toMatchObject({ seq: 4, first: 4 })
    expect(step).not.toHaveProperty('group', 'plan')
  })

  it('ignores a group of another source around the step', () => {
    const live = build(open(OTHER, 'wide'), at(PAGE, 'store/set-field'), close(OTHER))
    expect(lastStep(live, 0).step).toMatchObject({ seq: 2, first: 2, source: PAGE })
  })

  it('ignores an open group of another source', () => {
    const live = build(open(OTHER), at(PAGE, 'store/set-field'))
    expect(lastStep(live, 0).step).toMatchObject({ seq: 2, first: 2, source: PAGE })
  })

  it('gives limit group for a change input of another source inside the group', () => {
    const live = build(
      open(PAGE),
      at(PAGE, 'store/write-fields'),
      at(OTHER, 'store/set-field'),
      at(PAGE, 'store/write-fields'),
      close(PAGE),
    )
    expect(lastStep(live, 0)).toEqual({ limit: 'group' })
  })

  it('gives limit wish for an agent input of another source inside the group', () => {
    const live = build(
      open(PAGE),
      at(PAGE, 'store/write-fields'),
      at('agent', 'agent/report'),
      at(PAGE, 'store/write-fields'),
      close(PAGE),
    )
    expect(lastStep(live, 0)).toEqual({ limit: 'wish' })
  })

  it('skips the reconciler inside the group', () => {
    const live = build(
      open(PAGE),
      at(PAGE, 'store/write-fields'),
      at(RECONCILER_SOURCE, 'store/write-fields'),
      at(PAGE, 'store/write-fields'),
      close(PAGE),
    )
    expect(lastStep(live, 0).step).toMatchObject({ first: 2, seq: 4 })
  })
})

describe('lastStep: the limits of the record and of the wish', () => {
  it.each(['agent/wish', 'agent/report', 'agent/ask', 'agent/undo'])(
    'gives limit wish with a live %s after the step',
    (type) => {
      const live = build(at('files', 'store/set'), at('agent', type))
      expect(lastStep(live, 0)).toEqual({ limit: 'wish' })
    },
  )

  it('keeps a step when the agent input is before the step', () => {
    const live = build(at('agent', 'agent/wish'), at('files', 'store/set'))
    expect(lastStep(live, 0).step).toMatchObject({ seq: 2, first: 2 })
  })

  it('gives limit record when the record lacks the input before the step', () => {
    const live = build(at('files', 'product/set-field'), at('files', 'product/set-field'))
    expect(lastStep(live, 2)).toEqual({ limit: 'record' })
    expect(lastStep(live, 1).step).toMatchObject({ first: 2 })
  })

  it('starts a step at startSeq + 1', () => {
    const live = build(at('a', 'store/set'), at('files', 'store/set'))
    expect(lastStep(live, 1).step).toMatchObject({ seq: 2, first: 2 })
    expect(lastStep(live, 2)).toEqual({ limit: 'record' })
  })
})
