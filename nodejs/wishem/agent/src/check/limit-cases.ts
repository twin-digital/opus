const DIGITS = '0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9'

/**
 * Types that do not end: the check needs far more time than 10 seconds.
 */
export const UNION = [
  `type D = ${DIGITS}`,
  'type T = { [K in `${D}${D}${D}${D}`]: { k: K } }',
  ...Array.from({ length: 60 }, (_, index) => {
    const number = String(index)
    return [
      `type M${number} = { [K in keyof T as \`x${number}\${K & string}\`]: T[K & keyof T] }`,
      `export declare const m${number}: M${number}`,
      `export const z${number}: string = m${number}`,
    ].join('\n')
  }),
  '',
].join('\n')

/**
 * Types that need more memory than a heap of 128 MB.
 */
export const TIME2 = [
  "type U = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h' | 'i' | 'j'",
  'type P<T extends string, S extends string = T> =',
  '  S extends S ?',
  '    `${S}${Exclude<T, S> extends infer R extends string ?',
  '      [R] extends [never] ?',
  "        ''",
  '      : P<R>',
  "    : ''}`",
  '  : never',
  "export const a: P<U> = 'abc'",
  '',
].join('\n')

/**
 * A fault of TypeScript: a stack overflow.
 */
export const NESTED = `export const a = ${'['.repeat(20000)}${']'.repeat(20000)}\n`

/**
 * Code that passes the check of the script `A`.
 */
export const GOOD = `import type { Handlers } from './A.script.gen.ts'
export default { 'time/advance': () => ({ color: '#fff' }) } satisfies Handlers
`

export const CASES: Readonly<Record<string, string>> = { union: UNION, time2: TIME2, nested: NESTED, good: GOOD }
