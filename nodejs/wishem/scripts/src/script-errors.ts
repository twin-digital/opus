/// <reference types="node" />
import { AsyncLocalStorage } from 'node:async_hooks'
import { writeSync } from 'node:fs'
import { inspect } from 'node:util'
import { errorText, NO_TEXT } from './error-text.js'
import type { LoadedScript, ScriptScope } from './types.js'

export type { ScriptScope }

/**
 * The most characters of the error text in a line. The `...` after a cut text does not count.
 */
export const TEXT_LIMIT = 500

const scopes = new AsyncLocalStorage<ScriptScope>()

/**
 * Runs script code. Each promise, timer, and socket that the code makes belongs to `scope`.
 */
export const inScript = <T>(scope: ScriptScope, body: () => T): T => scopes.run(scope, body)

/**
 * Runs script code of a loaded script, in the scope of its load.
 */
export const inLoadedScript = <T>(script: LoadedScript, body: () => T): T => scopes.run(script.scope ?? script, body)

/**
 * Runs code of the process that a script can start, for example a log function. Asynchronous work of `body` has no
 * script scope, so an error of this work ends the process.
 */
export const outOfScript = <T>(body: () => T): T => scopes.exit(body)

const ESCAPES: Readonly<Record<string, string>> = { '\n': '\\n', '\r': '\\r', '\t': '\\t' }

/**
 * Replaces each control character and line separator with a visible escape.
 */
const escapeControls = (text: string): string =>
  // eslint-disable-next-line no-control-regex
  text.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, (character) => {
    return ESCAPES[character] ?? `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`
  })

const isHighSurrogate = (unit: string): boolean => unit >= '\ud800' && unit <= '\udbff'

/**
 * The error text after the mask. A mask that throws gives a fixed text.
 */
const maskedText = (error: unknown, mask: (text: string) => string): string => {
  const text = errorText(error)
  try {
    return mask(text)
  } catch {
    return '[the guard failed]'
  }
}

/**
 * The text of the line: one line, well formed, at most `TEXT_LIMIT` characters before `...`. Never throws.
 */
const safeText = (error: unknown, mask: (text: string) => string): string => {
  const text = maskedText(error, mask)
  // An escape never makes the text shorter, so the first `TEXT_LIMIT` characters of the text are enough.
  const escaped = escapeControls(text.length > TEXT_LIMIT ? text.slice(0, TEXT_LIMIT) : text)
  const isCut = text.length > TEXT_LIMIT || escaped.length > TEXT_LIMIT
  let kept = escaped.slice(0, TEXT_LIMIT)
  if (isCut && isHighSurrogate(kept.charAt(kept.length - 1))) {
    kept = kept.slice(0, -1)
  }
  return `${kept.toWellFormed()}${isCut ? '...' : ''}`
}

/**
 * Ends the process with exit code 1 and the text of an error of our own code.
 */
const endWith = (error: unknown): never => {
  try {
    let text = NO_TEXT
    try {
      text = inspect(error)
    } catch {
      // A hostile value keeps the fixed text.
    }
    writeSync(2, `${text}\n`)
  } finally {
    process.exit(1)
  }
}

/**
 * Handles each uncaught error and each unhandled rejection of the process. An error of a scope gives one line to
 * `onLine` for each scope, and the process continues. Each other error ends the process with exit code 1 and its text
 * on the standard error. `onLine` runs outside the scope. An error of `onLine` ends the process like an error of our
 * own code. `mask` changes the raw error text before the escape and the cut. When `mask` throws, the text of the line
 * is `[the guard failed]`.
 */
export const handleScriptErrors = (
  onLine: (line: string) => void,
  mask: (text: string) => string = (text) => text,
): void => {
  const reported = new WeakSet<ScriptScope>()
  const onError = (error: unknown): void => {
    const scope = scopes.getStore()
    if (scope === undefined) {
      return endWith(error)
    }
    if (reported.has(scope)) {
      return
    }
    // The scope is marked before the text is read, so an error that the read starts finds a marked scope.
    reported.add(scope)
    try {
      const line = `the script ${scope.name} has an asynchronous error: ${safeText(error, mask)}`
      scopes.exit(() => {
        onLine(line)
      })
    } catch (failure) {
      endWith(failure)
    }
  }
  process.on('uncaughtException', onError)
  process.on('unhandledRejection', onError)
}
