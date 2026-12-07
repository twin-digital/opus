import { describe, expect, it } from 'vitest'
import { startCheck } from './check-program.js'
import type { CodeCheck } from './problems.js'

const TIMEOUT = 30_000

/** APIs that Node.js 24 does not have. */
const MISSING = [
  'Temporal',
  'Date.prototype.toTemporalInstant',
  'Uint8Array.fromBase64',
  'Uint8Array.fromHex',
  'Uint8Array.prototype.toBase64',
  'Uint8Array.prototype.toHex',
  'Map.prototype.getOrInsert',
  'WeakMap.prototype.getOrInsertComputed',
  'Symbol.metadata',
]

/** APIs that Node.js 24 and 26 have. */
const PRESENT = [
  'Array.fromAsync',
  'Atomics.pause',
  'DisposableStack',
  'Error.isError',
  'Float16Array',
  'Intl.DurationFormat',
  'Promise.try',
  'RegExp.escape',
  'Set.prototype.union',
  'SuppressedError',
  'Symbol.asyncDispose',
]

const check = (names: readonly string[]): CodeCheck => {
  const code = `${names.map((name, index) => `export const v${index} = ${name}`).join('\n')}\nexport default {}\n`
  const running = startCheck({
    kind: 'script',
    name: 'A',
    code,
    sidecar: JSON.stringify({ componentType: 'ct_a', props: {} }),
    definitions: [{ id: 'ct_a', label: 'A', fields: [] }],
    folder: '/virtual/project/scripts',
    root: '/virtual/project/scripts',
    others: [],
  })
  return running.run()
}

describe('the APIs of a script', () => {
  it(
    'gives a problem for each API that Node.js 24 does not have',
    () => {
      const lines = check(MISSING).problems.map((problem) => problem.line)
      expect(MISSING.filter((_, index) => !lines.includes(index + 1))).toEqual([])
    },
    TIMEOUT,
  )

  it(
    'passes each newer API that Node.js 24 has',
    () => {
      expect(check(PRESENT).problems).toEqual([])
    },
    TIMEOUT,
  )

  it('passes only APIs that this Node.js has', () => {
    const valueOf = (name: string): unknown =>
      name.split('.').reduce<unknown>((owner, key) => (owner as Record<string, unknown>)[key], globalThis)
    expect(PRESENT.filter((name) => valueOf(name) === undefined)).toEqual([])
  })
})
