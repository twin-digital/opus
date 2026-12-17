import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { validateModel } from '@thrashplay/wishem-core'
import type { Model, Problem } from '@thrashplay/wishem-core'
import { createByteStore } from './byte-store.js'
import { contentHash } from './content-hash.js'
import { readModelBytes } from './model-bytes.js'
import type { ModelBytes } from './model-bytes.js'
import { locateProblems, readModelFolder, withSource } from './read-model-folder.js'

export interface ModelState {
  model?: Model
  bytes?: ModelBytes
  /**
   * Relative to the folder, with the line and the column when the file gives them.
   */
  problems: Problem[]
  warnings: Problem[]
  /**
   * The raw data of the read. Absent when a file cannot be read or parsed.
   */
  data: unknown
}

/**
 * Reads, validates, and reads the bytes of a model folder. Writes no file.
 */
export const readModelState = async (
  folder: string,
  options: { targets?: readonly Model[] } = {},
): Promise<ModelState> => {
  const read = await readModelFolder(folder)
  const checked = read.data === undefined ? undefined : validateModel(read.data, { targets: options.targets })
  if (checked?.ok !== true) {
    return {
      problems: checked === undefined ? read.problems : locateProblems(withSource(checked.problems, read), read),
      warnings: [],
      data: read.data,
    }
  }
  const bytes = await readModelBytes(folder, checked.model)
  return {
    model: checked.model,
    bytes,
    problems: bytes.problems,
    warnings: [...locateProblems(withSource(checked.warnings, read), read), ...bytes.warnings],
    data: read.data,
  }
}

/**
 * Writes to the hidden store the bytes of each asset file and of each byte file that it does not have.
 */
export const keepFiles = async (folder: string, bytes: ModelBytes): Promise<void> => {
  const hidden = createByteStore({ folder })
  for (const [file, hash] of bytes.files) {
    if (bytes.edits.some((edit) => edit.path === file)) {
      continue
    }
    const data = new Uint8Array(await readFile(path.join(folder, file)))
    if (contentHash(data) === hash) {
      await hidden.write(data)
    }
  }
  for (const [file, hash] of bytes.byteFiles) {
    const data = new Uint8Array(await readFile(path.join(folder, file)))
    if (contentHash(data) === hash) {
      await hidden.write(data)
    }
  }
}
