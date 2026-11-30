/// <reference types="node" />
import { AsyncLocalStorage } from 'node:async_hooks'
import { writeSync } from 'node:fs'
import { inspect } from 'node:util'
import { errorText } from './error-text.js'

/** The code that a call runs. Each load of a script has its own object. */
export interface ScriptScope {
  /** The name of the script. */
  readonly name: string
}

/** The most characters of the error text in a line. */
const TEXT_LIMIT = 500

const scopes = new AsyncLocalStorage<ScriptScope>()

/** Runs script code. Each promise, timer, and socket that the code makes belongs to `scope`. */
export const inScript = <T>(scope: ScriptScope, body: () => T): T => scopes.run(scope, body)

/**
 * Runs code of the process that a script can start, for example a log function. Asynchronous work of `body` has no
 * script scope, so an error of this work ends the process.
 */
export const outOfScript = <T>(body: () => T): T => scopes.exit(body)

const safeText = (error: unknown): string => {
  try {
    const text = errorText(error)
    return text.length > TEXT_LIMIT ? `${text.slice(0, TEXT_LIMIT)}...` : text
  } catch {
    return 'The error has no text.'
  }
}

/**
 * Handles each uncaught error and each unhandled rejection of the process. An error of a scope gives one line to
 * `onLine` for each scope, and the process continues. Each other error ends the process with exit code 1 and its text
 * on the standard error. `onLine` runs outside the scope.
 */
export const handleScriptErrors = (onLine: (line: string) => void): void => {
  const reported = new WeakSet<ScriptScope>()
  const onError = (error: unknown): void => {
    const scope = scopes.getStore()
    if (scope === undefined) {
      try {
        writeSync(2, `${inspect(error)}\n`)
      } finally {
        process.exit(1)
      }
    }
    if (!reported.has(scope)) {
      reported.add(scope)
      const line = `the script ${scope.name} has an asynchronous error: ${safeText(error)}`
      scopes.exit(() => {
        onLine(line)
      })
    }
  }
  process.on('uncaughtException', onError)
  process.on('unhandledRejection', onError)
}
