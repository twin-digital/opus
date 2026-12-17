import type { RecordedInput } from '@thrashplay/wishem-hub'
import { RECONCILER_SOURCE } from '@thrashplay/wishem-image-pipeline'
import { isWishId } from '../wishes/ids.js'
import { isLaterType, itemsOf } from '../runner/undo.js'
import { CODE_NEW_SOURCE } from '../tools/new-code.js'
import { isPageSource } from './ids.js'

/**
 * The last change step: the inputs of one source that a rewind removes together. A page source and the source
 * `code-new` have one input in a step.
 */
export interface ChangeStep {
  /**
   * The seq of the last change input of the step.
   */
  seq: number
  /**
   * The seq of the first input of the step.
   */
  first: number
  source: string
  items: readonly string[]
}

const CHANGE_PREFIXES = ['store/', 'product/', 'code/', 'product-code/']

const isChangeInput = (input: RecordedInput): boolean =>
  input.source !== RECONCILER_SOURCE && CHANGE_PREFIXES.some((prefix) => input.type.startsWith(prefix))

const isBlockingInput = (input: RecordedInput): boolean =>
  input.source !== RECONCILER_SOURCE &&
  !isChangeInput(input) &&
  !input.type.startsWith('bytes/') &&
  isLaterType(input.type)

/**
 * The last change step of the live inputs, or `undefined` when a rewind cannot remove it alone. `startSeq` is the
 * `seq` of the start of the record. An input of the source `reconciler` is not part of a step, and the walk skips it.
 */
export const lastStep = (live: readonly RecordedInput[], startSeq: number): ChangeStep | undefined => {
  let end = live.length - 1
  while (end >= 0 && !isChangeInput(live[end]) && !isBlockingInput(live[end])) {
    end -= 1
  }
  if (end < 0) {
    return undefined
  }
  const last = live[end]
  if (isBlockingInput(last) || isWishId(last.source)) {
    return undefined
  }
  const { source } = last
  let begin = end
  if (!isPageSource(source) && source !== CODE_NEW_SOURCE) {
    for (let index = end - 1; index >= 0; index -= 1) {
      const input = live[index]
      if (input.source === source) {
        begin = index
      } else if (isChangeInput(input) || isBlockingInput(input)) {
        break
      }
    }
  }
  const first = live[begin]
  if (first.seq - 1 < startSeq) {
    return undefined
  }
  if (live.some((input) => input.type.startsWith('agent/') && input.seq > first.seq - 1)) {
    return undefined
  }
  const items: string[] = []
  for (const input of live.slice(begin, end + 1)) {
    if (input.source !== source || !isLaterType(input.type)) {
      continue
    }
    for (const item of itemsOf(input)) {
      if (!items.includes(item)) {
        items.push(item)
      }
    }
  }
  return { seq: last.seq, first: first.seq, source, items }
}
