import { REWIND_INPUT_TYPE } from '@thrashplay/wishem-hub'
import type { RecordedInput } from '@thrashplay/wishem-hub'
import { RECONCILER_SOURCE } from '@thrashplay/wishem-image-pipeline'
import { copyNotes, isPathItem } from '../wishes/undo-notes.js'

/**
 * The live inputs of a record, in the order of the record. A live input is an input that the current position holds.
 * The walk starts at the end and follows each accepted rewind to its target. A rewind is live when the position
 * holds it.
 */
export const liveInputs = (record: readonly RecordedInput[]): RecordedInput[] => {
  const live: RecordedInput[] = []
  let index = record.length - 1
  while (index >= 0) {
    const input = record[index]
    live.push(input)
    if (input.type === REWIND_INPUT_TYPE) {
      const target = (input.payload as { seq?: unknown } | null)?.seq
      index = record.findIndex((entry) => entry.seq === target)
    } else {
      index -= 1
    }
  }
  return live.reverse()
}

const PREFIXES = ['store/', 'product/', 'code/', 'product-code/', 'bytes/'] as const

const PACKAGE_LATER_TYPES = ['packages/add', 'packages/remove', 'packages/set-files']

export const isLaterType = (type: string): boolean =>
  type === 'constructs/start' ||
  (type.startsWith('packages/') ?
    PACKAGE_LATER_TYPES.includes(type)
  : PREFIXES.some((prefix) => type.startsWith(prefix)))

const pathsOf = (input: RecordedInput): string[] => {
  const files = (input.payload as { files?: unknown } | null)?.files
  return typeof files === 'object' && files !== null ? Object.keys(files) : []
}

/**
 * The items of a later change. A change of code gives one item for each path. Other changes give one item.
 */
export const itemsOf = (input: RecordedInput): string[] => {
  const { type } = input
  if (type.startsWith('code/')) {
    const paths = pathsOf(input)
    return paths.length > 0 ? paths.map((path) => `workbench: ${path}`) : ['the code of the workbench']
  }
  if (type.startsWith('product-code/')) {
    const paths = pathsOf(input)
    return paths.length > 0 ? paths.map((path) => `product: ${path}`) : ['the code of the product']
  }
  if (type.startsWith('store/')) {
    return ['the model of the workbench']
  }
  if (type.startsWith('product/')) {
    return ['the model of the product']
  }
  if (type === 'packages/set-files') {
    return pathsOf(input)
  }
  if (type === 'packages/add' || type === 'packages/remove') {
    const side = (input.payload as { side?: unknown } | null)?.side
    return [`the packages of the ${side === 'workbench' ? 'workbench' : 'product'}`]
  }
  if (type.startsWith('bytes/')) {
    return ['the asset bytes']
  }
  return ['the product constructs']
}

export interface LaterChanges {
  /**
   * The items, in the order of the record. An item that is not a path shows once.
   */
  items: string[]
  /**
   * The `seq` of each later change.
   */
  seqs: number[]
}

/**
 * The later changes: the live inputs after `first` with another source than `wish` and than `RECONCILER_SOURCE` that
 * change the model, the code, the package files, or the product constructs. An input `bytes/...` is not a later change.
 * The inputs `packages/lock`, `packages/report`, and `packages/install` are not later changes.
 */
export const laterChanges = (live: readonly RecordedInput[], wish: string, first: number): LaterChanges => {
  const items: string[] = []
  const seqs: number[] = []
  for (const input of live) {
    if (
      input.seq <= first ||
      input.source === wish ||
      input.source === RECONCILER_SOURCE ||
      input.type.startsWith('bytes/') ||
      !isLaterType(input.type)
    ) {
      continue
    }
    seqs.push(input.seq)
    for (const item of itemsOf(input)) {
      if (isPathItem(item) || !items.includes(item)) {
        items.push(item)
      }
    }
  }
  return { items, seqs }
}

/**
 * The text of the refusal for later changes that the list `includeLater` does not name. `count` is the number of
 * later changes (inputs), and `items` are the names of what they change.
 */
export const refusalText = (count: number, items: readonly string[]): string => {
  const one = count === 1
  const copies = copyNotes(items)
    .map((note) => ` ${note}`)
    .join('')
  return `The undo also removes ${String(count)} later ${one ? 'change' : 'changes'} that the wish did not make: ${items.join(', ')}. Send the undo with includeLater to remove ${one ? 'it' : 'them'}.${copies}`
}

/**
 * The text of the refusal for a list that differs from the later changes.
 */
export const mismatchText = (items: readonly string[]): string =>
  `The later changes are not the changes of your list: ${items.join(', ')}. Send the undo again with includeLater of the new list.`

export const LOST_START = 'The record no longer holds the start of the wish, so the wish cannot be undone.'

export interface UndoRequest {
  inputs: readonly RecordedInput[]
  /**
   * The `seq` of the start of the record.
   */
  startSeq: number
  /**
   * The `seq` of the input `agent/wish`.
   */
  wishSeq: number
  wish: string
  includeLater: readonly number[]
}

export type UndoPlan =
  { ok: true; rewind: number; later?: LaterChanges } | { ok: false; problem: string; later?: LaterChanges }

const sameSeqs = (a: readonly number[], b: readonly number[]): boolean => {
  const sorted = [...b].sort((x, y) => x - y)
  return a.length === b.length && [...a].sort((x, y) => x - y).every((seq, index) => seq === sorted[index])
}

/**
 * Decides the undo of a wish from the record. It gives the target of the rewind, or the text of the refusal.
 */
export const planUndo = (request: UndoRequest): UndoPlan => {
  const { wish, includeLater } = request
  if (request.wishSeq <= request.startSeq) {
    return { ok: false, problem: LOST_START }
  }
  const live = liveInputs(request.inputs)
  const first = live.find((input) => input.source === wish)
  if (first === undefined) {
    return { ok: false, problem: LOST_START }
  }
  const later = laterChanges(live, wish, first.seq)
  if (later.seqs.length === 0) {
    return { ok: true, rewind: first.seq - 1 }
  }
  if (includeLater.length === 0) {
    return { ok: false, problem: refusalText(later.seqs.length, later.items), later }
  }
  if (!sameSeqs(includeLater, later.seqs)) {
    return { ok: false, problem: mismatchText(later.items), later }
  }
  return { ok: true, rewind: first.seq - 1, later }
}
