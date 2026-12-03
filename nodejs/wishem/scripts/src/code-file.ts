/// <reference types="node" />
import { lstat, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { CODE_LIMITS } from '@thrashplay/wishem-core'
import { errorText } from './error-text.js'
import { ScriptError } from './types.js'

const notState = (file: string, reason: string): ScriptError =>
  new ScriptError(`${file}: the file is not state: ${reason}`)

const TOO_LARGE = `it has more than ${String(CODE_LIMITS.fileBytes)} bytes`

/**
 * Reads a file of a folder of scripts by the rule of the code part: a regular file, at most `CODE_LIMITS.fileBytes`
 * bytes, and UTF-8 text with no U+0000. Gives `undefined` when the file does not exist.
 * Throws a `ScriptError` that names the file when the file is not state.
 */
export const readCodeFile = async (folder: string, file: string): Promise<string | undefined> => {
  const path = join(folder, file)
  let bytes: Buffer
  try {
    const info = await lstat(path)
    if (!info.isFile()) {
      throw notState(file, 'it is not a regular file')
    }
    if (info.size > CODE_LIMITS.fileBytes) {
      throw notState(file, TOO_LARGE)
    }
    bytes = await readFile(path)
  } catch (error) {
    if (error instanceof ScriptError) {
      throw error
    }
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return undefined
    }
    throw new ScriptError(`${file}: the file cannot be read: ${errorText(error)}`)
  }
  if (bytes.length > CODE_LIMITS.fileBytes) {
    throw notState(file, TOO_LARGE)
  }
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
  } catch {
    throw notState(file, 'it is not UTF-8 text')
  }
  if (text.includes('\u0000')) {
    throw notState(file, 'it is not UTF-8 text')
  }
  return text
}
