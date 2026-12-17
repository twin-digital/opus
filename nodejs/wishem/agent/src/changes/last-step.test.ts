import type { RecordedInput } from '@thrashplay/wishem-hub'
import { RECONCILER_SOURCE } from '@thrashplay/wishem-image-pipeline'
import { describe, expect, it } from 'vitest'
import { liveInputs } from '../runner/undo.js'
import { CHANGES_ID, CHANGE_RUNNER_ID, isPageSource } from './ids.js'
import { lastStep } from './last-step.js'

const PAGE = 'page-0123456789abcdef-input'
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

describe('lastStep', () => {
  it('holds the three inputs of a hand edit of an asset file', () => {
    const live = build(
      at('files', 'bytes/add'),
      at('files', 'product/set-field', { a: 1 }),
      at('change-runner', 'changes/report'),
      at('files', 'product/set-field', { a: 2 }),
    )
    expect(lastStep(live, 0)).toEqual({
      seq: 4,
      first: 1,
      source: 'files',
      items: ['the asset bytes', 'the model of the product'],
    })
  })

  it('gives the step of the person when the reconciler wrote after it', () => {
    const report = at(CHANGE_RUNNER_ID, 'changes/report')
    const live = build(
      report,
      report,
      report,
      report,
      report,
      at(PAGE, 'store/set-field'),
      at(RECONCILER_SOURCE, 'update/send'),
      at('runner', 'test/result'),
      at(RECONCILER_SOURCE, 'store/write-fields'),
    )
    expect(lastStep(live, 0)).toEqual({ seq: 6, first: 6, source: PAGE, items: ['the model of the workbench'] })
  })

  it('holds both inputs of files across a write of the reconciler', () => {
    const live = build(
      at('files', 'product/set-field'),
      at(RECONCILER_SOURCE, 'store/write-fields'),
      at('files', 'product/set-field'),
    )
    expect(lastStep(live, 0)).toEqual({ seq: 3, first: 1, source: 'files', items: ['the model of the product'] })
  })

  it('gives no step when the reconciler wrote after a wish', () => {
    const live = build(at(WISH, 'agent/wish'), at(WISH, 'store/set-field'), at(RECONCILER_SOURCE, 'store/write-fields'))
    expect(lastStep(live, 0)).toBeUndefined()
  })

  it('gives no step when a wish made the last change', () => {
    const live = build(at('files', 'product/set-field'), at(WISH, 'code/set-files', { files: { 'Count.ts': 'x' } }))
    expect(lastStep(live, 0)).toBeUndefined()
  })

  it('gives no step when a start follows the hand edit', () => {
    const live = build(at(PAGE, 'product/set-field'), at('runner', 'constructs/start'))
    expect(lastStep(live, 0)).toBeUndefined()
  })

  it('gives the first hand change after an undo', () => {
    const live = build(at(PAGE, 'store/set'), at(PAGE, 'product/set-field'), at('x', 'hub/rewind', { seq: 1 }))
    expect(lastStep(liveInputs(live), 0)).toEqual({
      seq: 1,
      first: 1,
      source: PAGE,
      items: ['the model of the workbench'],
    })
  })

  it('follows a live rewind', () => {
    const live = build(
      at('files', 'store/set'),
      at(PAGE, 'product/set-field'),
      at('x', 'hub/rewind', { seq: 1 }),
      at('files', 'store/set'),
    )
    expect(liveInputs(live).map((entry) => entry.seq)).toEqual([1, 3, 4])
    expect(lastStep(liveInputs(live), 0)).toMatchObject({ seq: 4, first: 1, source: 'files' })
  })

  it('holds only the last input of a page', () => {
    const live = build(at(PAGE, 'product/set-field'), at(PAGE, 'product/set-field'))
    expect(lastStep(live, 0)).toMatchObject({ seq: 2, first: 2 })
  })

  it('does not treat page-controls as a page source', () => {
    const live = build(at('page-controls', 'product/set-field'), at('page-controls', 'product/set-field'))
    expect(lastStep(live, 0)).toMatchObject({ seq: 2, first: 1 })
  })

  it('holds both inputs of files across a report', () => {
    const live = build(
      at('files', 'product/set-field'),
      at(CHANGE_RUNNER_ID, 'changes/report'),
      at('files', 'product/set-field'),
    )
    expect(lastStep(live, 0)).toMatchObject({ seq: 3, first: 1 })
  })

  it('stops at a page input between two inputs of files', () => {
    const live = build(
      at('files', 'product/set-field'),
      at(PAGE, 'product/set-field'),
      at('files', 'product/set-field'),
    )
    expect(lastStep(live, 0)).toMatchObject({ seq: 3, first: 3 })
  })

  it('names the items of a step one time each, and each path', () => {
    const live = build(
      at('files', 'bytes/add'),
      at('files', 'product/set-field'),
      at('files', 'product/set-field'),
      at('files', 'code/set-files', { files: { 'a.ts': '', 'b.ts': '' } }),
    )
    expect(lastStep(live, 0)?.items).toEqual([
      'the asset bytes',
      'the model of the product',
      'workbench: a.ts',
      'workbench: b.ts',
    ])
  })

  it('gives no step when the record lacks the state before the step', () => {
    const live = build(at('files', 'product/set-field'), at('files', 'product/set-field'))
    expect(lastStep(live, 1)).toBeUndefined()
    expect(lastStep(live, 0)).toMatchObject({ first: 1 })
  })

  it('starts a step at startSeq + 1', () => {
    const live = build(at('a', 'store/set'), at('files', 'store/set'))
    expect(lastStep(live, 1)).toMatchObject({ seq: 2, first: 2 })
    expect(lastStep(live, 2)).toBeUndefined()
  })

  it('gives no step after a blocking input of another source in the walk', () => {
    const live = build(
      at('files', 'store/set'),
      at('other', 'packages/add', { side: 'product' }),
      at('files', 'store/set'),
    )
    expect(lastStep(live, 0)).toMatchObject({ seq: 3, first: 3 })
  })

  it.each(['agent/wish', 'agent/report', 'agent/ask', 'agent/undo'])(
    'gives no step with a live %s after the step',
    (type) => {
      const live = build(at('files', 'store/set'), at('agent', type))
      expect(lastStep(live, 0)).toBeUndefined()
    },
  )

  it('gives a step of one input for each of two inputs of code-new in a row', () => {
    const live = build(
      at('code-new', 'product-code/set-files', { files: { 'scripts/A.ts': 'a', 'scripts/A.script.json': '{}' } }),
      at('code-new', 'product-code/set-files', { files: { 'views/B.tsx': 'b', 'views/B.view.json': '{}' } }),
    )
    expect(lastStep(live, 0)).toMatchObject({ seq: 2, first: 2, source: 'code-new' })
    expect(lastStep(live.slice(0, 1), 0)).toMatchObject({ seq: 1, first: 1, source: 'code-new' })
  })

  it('still joins two inputs of code-editor in a row', () => {
    const live = build(
      at('code-editor', 'product-code/set-files', { files: { 'scripts/A.ts': 'a' } }),
      at('code-editor', 'product-code/set-files', { files: { 'scripts/B.ts': 'b' } }),
    )
    expect(lastStep(live, 0)).toMatchObject({ seq: 2, first: 1, source: 'code-editor' })
  })

  it('keeps a step when the agent input is before the step', () => {
    const live = build(at('agent', 'agent/wish'), at('files', 'store/set'))
    expect(lastStep(live, 0)).toMatchObject({ seq: 2, first: 2 })
  })
})
