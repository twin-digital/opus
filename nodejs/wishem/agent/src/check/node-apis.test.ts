import { rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import ts from 'typescript'
import { afterEach, describe, expect, it } from 'vitest'
import { startCheck } from './check-program.js'
import { installPackage, makeProject } from './packages-test-support.js'
import type { CodeCheck } from './problems.js'

const TIMEOUT = 30_000

/**
 * APIs that Node.js 24 does not have.
 */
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

/**
 * APIs that Node.js 24 and 26 have.
 */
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

/**
 * The methods of `Intl.Locale` that Node.js 24 and 26 have.
 */
const LOCALE_METHODS = [
  'getCalendars',
  'getCollations',
  'getHourCycles',
  'getNumberingSystems',
  'getTextInfo',
  'getTimeZones',
  'getWeekInfo',
]

const LIB_FOLDER = dirname(ts.getDefaultLibFilePath({}))

const check = (names: readonly string[], folder = '/virtual/project/scripts', header = ''): CodeCheck => {
  const lines = names.map((name, index) => `export const v${index} = ${name}`).join('\n')
  const code = `${header}${lines}\nexport default {}\n`
  const running = startCheck({
    kind: 'script',
    name: 'A',
    code,
    sidecar: JSON.stringify({ componentType: 'ct_a', props: {} }),
    definitions: [{ id: 'ct_a', label: 'A', fields: [] }],
    folder,
    root: folder,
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

  it(
    'passes each Intl.Locale method that Node.js 24 has',
    () => {
      const calls = LOCALE_METHODS.map((method) => `new Intl.Locale('en').${method}()`)
      const fields = ["new Intl.Locale('en').getWeekInfo().firstDay", "new Intl.Locale('en').getTextInfo().direction"]
      expect(check([...calls, ...fields]).problems).toEqual([])
    },
    TIMEOUT,
  )

  it('passes only APIs that this Node.js has', () => {
    const valueOf = (name: string): unknown =>
      name.split('.').reduce<unknown>((owner, key) => (owner as Record<string, unknown>)[key], globalThis)
    expect(PRESENT.filter((name) => valueOf(name) === undefined)).toEqual([])
    const locale = new Intl.Locale('en') as unknown as Record<string, unknown>
    expect(LOCALE_METHODS.filter((method) => typeof locale[method] !== 'function')).toEqual([])
  })
})

describe('the APIs of a script with a package', () => {
  const roots: string[] = []
  afterEach(() => {
    for (const root of roots.splice(0)) {
      rmSync(root, { recursive: true, force: true })
    }
  })

  /**
   * Checks a script that imports a package whose types start with `directives`.
   */
  const checkWithPackage = (directives: string, names: readonly string[]): CodeCheck => {
    const root = makeProject({ product: { dependencies: ['noise'] } })
    roots.push(root)
    installPackage(root, 'product', 'noise', 'typed', `${directives}\nexport declare const n: number\n`)
    const header = "import type { n } from 'noise'\nexport type N = typeof n\n"
    return check(names, join(root, 'product', 'scripts'), header)
  }

  it.each([
    ['a lib reference to esnext', '/// <reference lib="esnext" />'],
    [
      'a lib reference to each part of esnext',
      ['temporal', 'typedarrays', 'collection', 'date', 'decorators']
        .map((name) => `/// <reference lib="esnext.${name}" />`)
        .join('\n'),
    ],
    ['a path reference to a lib file', `/// <reference path="${join(LIB_FOLDER, 'lib.esnext.d.ts')}" />`],
  ])(
    'gives each problem when the types of a package have %s',
    (_, directives) => {
      const { problems } = checkWithPackage(directives, MISSING)
      const lines = problems.map((problem) => problem.line)
      expect(MISSING.filter((_, index) => !lines.includes(index + 3))).toEqual([])
      expect(problems).toHaveLength(MISSING.length)
    },
    TIMEOUT,
  )

  it(
    'gives a problem for a browser API when the types of a package ask for the DOM lib',
    () => {
      const { problems } = checkWithPackage('/// <reference lib="dom" />', ['document'])
      expect(problems.map((problem) => problem.line)).toEqual([3])
    },
    TIMEOUT,
  )
})
