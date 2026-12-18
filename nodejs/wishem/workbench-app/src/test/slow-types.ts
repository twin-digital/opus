const DIGITS = '0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9'

/**
 * Types that do not end: the check needs far more time than 10 seconds. The same text as `UNION` of
 * `check/limit-cases.ts` of `agent`.
 */
export const SLOW_TYPES = [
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
