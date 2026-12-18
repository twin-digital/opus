import type { RecordedInput } from '@thrashplay/wishem-hub'
import { RECONCILER_SOURCE } from '@thrashplay/wishem-image-pipeline'
import { describe, expect, it } from 'vitest'
import { nextStep } from './next-step.js'

const PAGE = 'page-0123456789abcdef-input'
const WISH = 'wish-01234567-89ab-cdef-0123-456789abcdef'

const record: RecordedInput[] = []
const add = (source: string, type: string, payload: unknown = null): number => {
  const entry = { seq: record.length + 1, source, type, payload }
  record.push(entry)
  return entry.seq
}
const reset = (): void => {
  record.length = 0
  add('files', 'bytes/add')
}
const undo = (target: number): number => {
  const asked = add(PAGE, 'changes/undo', { seq: 0 })
  const rewind = add('change-runner', 'hub/rewind', { seq: target, step: 'undo', redo: asked - 1 })
  add('change-runner', 'changes/report')
  return rewind
}
const redo = (target: number): number => {
  add(PAGE, 'changes/redo', { seq: 0 })
  const rewind = add('change-runner', 'hub/rewind', { seq: target, step: 'redo' })
  add('change-runner', 'changes/report')
  return rewind
}

describe('nextStep', () => {
  it('gives the undo rewind and its redo target', () => {
    reset()
    add(PAGE, 'store/set-field') // 2
    undo(1) // changes/undo 3, rewind 4, report 5
    expect(nextStep(record, 0)).toEqual({ seq: 4, target: 2 })
  })

  it('gives the earlier undo after a redo rewind over an undo rewind', () => {
    reset()
    add(PAGE, 'store/set-field') // 2
    add(PAGE, 'store/set-field') // 3
    undo(2) // 4, rewind 5, report 6
    undo(1) // 7, rewind 8, report 9
    expect(nextStep(record, 0)).toEqual({ seq: 8, target: 6 })
    redo(6) // 10, rewind 11, report 12
    expect(nextStep(record, 0)).toEqual({ seq: 5, target: 3 })
  })

  it('gives each next in order after three undos and three redos, then none', () => {
    reset()
    add(PAGE, 'store/set-field') // 2
    add(PAGE, 'store/set-field') // 3
    add(PAGE, 'store/set-field') // 4
    undo(3) // 5, rewind 6, report 7
    undo(2) // 8, rewind 9, report 10
    undo(1) // 11, rewind 12, report 13
    expect(nextStep(record, 0)).toEqual({ seq: 12, target: 10 })
    redo(10)
    expect(nextStep(record, 0)).toEqual({ seq: 9, target: 7 })
    redo(7)
    expect(nextStep(record, 0)).toEqual({ seq: 6, target: 4 })
    redo(4)
    expect(nextStep(record, 0)).toBeUndefined()
  })

  it('skips a report, a group mark, a send, and a write of the reconciler after the undo', () => {
    reset()
    add(PAGE, 'store/set-field')
    undo(1) // rewind 4
    add('agent', 'agent/report')
    add(PAGE, 'changes/group', { open: true })
    add(PAGE, 'constructs/send')
    add(RECONCILER_SOURCE, 'store/write-fields')
    add('files', 'bytes/add')
    expect(nextStep(record, 0)).toEqual({ seq: 4, target: 2 })
  })

  it.each([
    ['a change input', 'files', 'store/set-field'],
    ['agent/wish', 'agent', 'agent/wish'],
    ['constructs/stop', 'runner', 'constructs/stop'],
    ['constructs/rewind', 'runner', 'constructs/rewind'],
    ['a stop input', 'runner', 'constructs/start'],
  ])('gives none after %s after the undo', (_name, source, type) => {
    reset()
    add(PAGE, 'store/set-field')
    undo(1)
    add(source, type)
    expect(nextStep(record, 0)).toBeUndefined()
  })

  it('gives none after an unmarked rewind that keeps the undo rewind', () => {
    reset()
    add(PAGE, 'store/set-field')
    const rewind = undo(1)
    add('runner', 'hub/rewind', { seq: rewind })
    expect(nextStep(record, 0)).toBeUndefined()
  })

  it('gives none when the redo target is before the record start', () => {
    reset()
    add(PAGE, 'store/set-field')
    undo(1)
    expect(nextStep(record, 3)).toBeUndefined()
    expect(nextStep(record, 2)).toEqual({ seq: 4, target: 2 })
  })

  it('gives none for a record with no undo', () => {
    reset()
    add(PAGE, 'store/set-field')
    expect(nextStep(record, 0)).toBeUndefined()
  })

  it('gives the rewind of a wish undo', () => {
    reset()
    add(WISH, 'agent/wish') // 2
    add(WISH, 'code/set-files') // 3
    add('agent', 'agent/undo') // 4
    const rewind = add('agent', 'hub/rewind', { seq: 1, step: 'undo', redo: 3 })
    add('agent', 'agent/report')
    expect(nextStep(record, 0)).toEqual({ seq: rewind, target: 3 })
  })
})
