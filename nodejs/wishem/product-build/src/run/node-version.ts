/**
 * Gives the message for a Node.js version that is too old, or undefined when the version is supported.
 */
export const nodeVersionProblem = (version: string): string | undefined =>
  Number(version.split('.')[0]) < 24 ? 'wishem: this product needs Node.js 24 or later' : undefined
