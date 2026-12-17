import { randomUUID } from 'node:crypto'
import { USAGE } from './usage.js'

const PREFIXES = {
  entity: 'e',
  component: 'c',
  'component-type': 'ct',
  field: 'fld',
  asset: 'a',
} as const

export type IdKind = keyof typeof PREFIXES

export const ID_KINDS = Object.keys(PREFIXES) as readonly IdKind[]

export const isIdKind = (value: string): value is IdKind => Object.hasOwn(PREFIXES, value)

export const newId = (kind: IdKind): string => `${PREFIXES[kind]}_${randomUUID()}`

/**
 * Runs `wishem id`. Returns the exit code. Prints the ID, or the error and the usage.
 */
export const runId = (args: readonly string[]): number => {
  const kind = args[0] ?? ''
  if (args.length !== 1 || !isIdKind(kind)) {
    console.error(`wishem: the kind of an ID is one of ${ID_KINDS.join(', ')}`)
    console.error(USAGE)
    return 2
  }
  console.log(newId(kind))
  return 0
}
