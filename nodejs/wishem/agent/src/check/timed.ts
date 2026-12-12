import type { CodeChecker } from './checker.js'

/**
 * A checker that gives each `checkCode` time to `add`: from the call to the result or the error, with the queue wait.
 * `resolvePackage` and `close` pass through.
 */
export const timedChecker = (checker: CodeChecker, add: (ms: number) => void): CodeChecker => ({
  checkCode: async (...args) => {
    const start = performance.now()
    try {
      return await checker.checkCode(...args)
    } finally {
      add(performance.now() - start)
    }
  },
  resolvePackage: (files, specifiers) => checker.resolvePackage(files, specifiers),
  close: () => checker.close(),
})
