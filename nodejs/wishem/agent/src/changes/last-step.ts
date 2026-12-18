import type { RecordedInput } from '@thrashplay/wishem-hub'
import { REWIND_INPUT_TYPE } from '@thrashplay/wishem-hub'
import { laterChanges } from '../runner/undo.js'
import { isWishId } from '../wishes/ids.js'
import type { StepLimit } from './classes.js'
import { stepClass } from './classes.js'

/**
 * The last step that one rewind removes: the inputs of one change, of one closed group, or of one wish.
 */
export type FoundStep =
  | { kind: 'change'; seq: number; first: number; source: string; inputs: readonly RecordedInput[]; group?: string }
  | { kind: 'wish'; seq: number; first: number; source: string; wish: string }

const GROUP_TYPE = 'changes/group'

const isOpenMark = (input: RecordedInput): boolean => (input.payload as { open?: unknown } | null)?.open === true

const limitOf = (input: RecordedInput): StepLimit | undefined => {
  const kind = stepClass(input)
  if (kind?.kind === 'stop') {
    return kind.limit
  }
  if (kind?.kind === 'agent') {
    return 'wish'
  }
  return kind?.kind === 'change' ? 'group' : undefined
}

interface Group {
  open: RecordedInput
  close: RecordedInput
}

/**
 * The closed group of `source` around `end`. A live rewind between the open mark and `end` ends the group.
 */
const groupAround = (live: readonly RecordedInput[], source: string, end: RecordedInput): Group | undefined => {
  const marks = live.filter((input) => input.source === source && input.type === GROUP_TYPE)
  const open = marks.filter((input) => input.seq < end.seq).at(-1)
  const close = marks.find((input) => input.seq > end.seq)
  if (open === undefined || close === undefined || !isOpenMark(open) || isOpenMark(close)) {
    return undefined
  }
  const rewound = live.some((input) => input.type === REWIND_INPUT_TYPE && input.seq > open.seq && input.seq < end.seq)
  return rewound ? undefined : { open, close }
}

/**
 * The step walk of the live inputs. `startSeq` is the `seq` of the start of the record. It gives the last step, or
 * the limit that stops the undo, or nothing when no input changes anything.
 */
export const lastStep = (live: readonly RecordedInput[], startSeq: number): { step?: FoundStep; limit?: StepLimit } => {
  const end = live.findLast((input) => {
    const kind = stepClass(input)?.kind
    return kind === 'change' || kind === 'stop'
  })
  if (end === undefined) {
    return {}
  }
  const { source } = end
  const group = groupAround(live, source, end)
  const endClass = stepClass(end)
  if (endClass?.kind === 'stop' && group === undefined) {
    return { limit: endClass.limit }
  }
  if (isWishId(source)) {
    const first = live.find((input) => input.source === source)
    if (first === undefined) {
      return { limit: 'record' }
    }
    if (laterChanges(live, source, first.seq).seqs.length > 0) {
      return { limit: 'wish' }
    }
    if (first.seq - 1 < startSeq) {
      return { limit: 'record' }
    }
    return { step: { kind: 'wish', seq: end.seq, first: first.seq, source, wish: source } }
  }
  const lastMark = live.findLast((input) => input.source === source && input.type === GROUP_TYPE)
  if (lastMark !== undefined && isOpenMark(lastMark)) {
    return { limit: 'group' }
  }
  const inputs =
    group === undefined ?
      [end]
    : live.filter((input) => {
        const kind = stepClass(input)?.kind
        return (
          input.source === source &&
          input.seq > group.open.seq &&
          input.seq < group.close.seq &&
          (kind === 'change' || kind === 'stop')
        )
      })
  const first = inputs[0]
  const blocker = live.find(
    (input) => input.seq > first.seq && input.seq < end.seq && input.source !== source && limitOf(input),
  )
  if (blocker !== undefined) {
    return { limit: limitOf(blocker) }
  }
  if (live.some((input) => stepClass(input)?.kind === 'agent' && input.seq > first.seq - 1)) {
    return { limit: 'wish' }
  }
  if (first.seq - 1 < startSeq) {
    return { limit: 'record' }
  }
  const label = (group?.open.payload as { label?: unknown } | null)?.label
  return {
    step: {
      kind: 'change',
      seq: end.seq,
      first: first.seq,
      source,
      inputs,
      ...(typeof label === 'string' ? { group: label } : {}),
    },
  }
}
