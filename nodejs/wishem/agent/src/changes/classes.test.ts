import type { RecordedInput } from '@thrashplay/wishem-hub'
import { RECONCILER_SOURCE } from '@thrashplay/wishem-image-pipeline'
import { describe, expect, it } from 'vitest'
import { stepClass } from './classes.js'

const at = (type: string, source = 'files'): RecordedInput => ({ seq: 1, source, type, payload: null })

describe('stepClass', () => {
  it.each(['store/set-field', 'product/set-field', 'code/set-files', 'product-code/set-files'])(
    'gives change for %s',
    (type) => {
      expect(stepClass(at(type))).toEqual({ kind: 'change' })
    },
  )

  it.each([
    ['constructs/start', 'start'],
    ['packages/add', 'packages'],
    ['packages/remove', 'packages'],
    ['packages/set-files', 'packages'],
    ['packages/install', 'packages'],
    ['update/send', 'result'],
    ['tasks/progress', 'result'],
    ['tasks/done', 'result'],
  ])('gives stop for %s with the limit %s', (type, limit) => {
    expect(stepClass(at(type))).toEqual({ kind: 'stop', limit })
  })

  it('gives group for changes/group', () => {
    expect(stepClass(at('changes/group'))).toEqual({ kind: 'group' })
  })

  it.each(['agent/wish', 'agent/report', 'agent/undo'])('gives agent for %s', (type) => {
    expect(stepClass(at(type))).toEqual({ kind: 'agent' })
  })

  it.each([
    'bytes/add',
    'hub/rewind',
    'changes/undo',
    'changes/redo',
    'changes/report',
    'constructs/send',
    'packages/lock',
    'packages/report',
    'update/reload',
    'other/thing',
  ])('gives quiet for %s', (type) => {
    expect(stepClass(at(type))).toEqual({ kind: 'quiet' })
  })

  it('gives undefined for an input of the reconciler, whatever the type', () => {
    expect(stepClass(at('store/write-fields', RECONCILER_SOURCE))).toBeUndefined()
    expect(stepClass(at('update/send', RECONCILER_SOURCE))).toBeUndefined()
  })
})
