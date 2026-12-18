import type { RecordedInput } from '@thrashplay/wishem-hub'
import { REWIND_INPUT_TYPE } from '@thrashplay/wishem-hub'
import { liveInputs } from '../runner/undo.js'
import { stepClass } from './classes.js'

/**
 * The inputs that end the redo walk although they are quiet.
 */
const ENDING_TYPES = ['constructs/stop', 'constructs/rewind']

interface Mark {
  step?: unknown
  redo?: unknown
}

/**
 * The redo walk. It goes back over the live inputs, skips each input that changes nothing, and gives the first
 * undo rewind: `seq` is the rewind, and `target` is the position before the undo. Each other input gives none.
 * `startSeq` is the `seq` of the start of the record.
 */
export const nextStep = (
  record: readonly RecordedInput[],
  startSeq: number,
): { seq: number; target: number } | undefined => {
  const live = liveInputs(record)
  for (let index = live.length - 1; index >= 0; index -= 1) {
    const input = live[index]
    if (input.type === REWIND_INPUT_TYPE) {
      const mark = (input.payload ?? {}) as Mark
      if (mark.step === 'redo') {
        continue
      }
      if (mark.step === 'undo' && typeof mark.redo === 'number') {
        return mark.redo >= startSeq ? { seq: input.seq, target: mark.redo } : undefined
      }
      return undefined
    }
    const kind = stepClass(input)?.kind
    if (kind === undefined || kind === 'group') {
      continue
    }
    if (kind === 'quiet' && !ENDING_TYPES.includes(input.type)) {
      continue
    }
    if (kind === 'agent' && input.type !== 'agent/wish') {
      continue
    }
    return undefined
  }
  return undefined
}
