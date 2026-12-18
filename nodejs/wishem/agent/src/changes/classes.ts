import type { RecordedInput } from '@thrashplay/wishem-hub'
import { RECONCILER_SOURCE } from '@thrashplay/wishem-image-pipeline'

/**
 * The reason that a step walk stops.
 */
export type StepLimit = 'start' | 'packages' | 'result' | 'wish' | 'record' | 'group'

/**
 * The class of an input for the step walks.
 */
export type StepClass =
  | { kind: 'change' }
  | { kind: 'stop'; limit: 'start' | 'packages' | 'result' }
  | { kind: 'group' }
  | { kind: 'agent' }
  | { kind: 'quiet' }

const CHANGE_PREFIXES = ['store/', 'product/', 'code/', 'product-code/']

const PACKAGE_STOPS = ['packages/add', 'packages/remove', 'packages/set-files', 'packages/install']

/**
 * The class of an input, or `undefined` for an input of the source `reconciler`.
 */
export const stepClass = (input: RecordedInput): StepClass | undefined => {
  const { type } = input
  if (input.source === RECONCILER_SOURCE) {
    return undefined
  }
  if (CHANGE_PREFIXES.some((prefix) => type.startsWith(prefix))) {
    return { kind: 'change' }
  }
  if (type === 'constructs/start') {
    return { kind: 'stop', limit: 'start' }
  }
  if (PACKAGE_STOPS.includes(type)) {
    return { kind: 'stop', limit: 'packages' }
  }
  if (type === 'update/send' || type.startsWith('tasks/')) {
    return { kind: 'stop', limit: 'result' }
  }
  if (type === 'changes/group') {
    return { kind: 'group' }
  }
  if (type.startsWith('agent/')) {
    return { kind: 'agent' }
  }
  return { kind: 'quiet' }
}
