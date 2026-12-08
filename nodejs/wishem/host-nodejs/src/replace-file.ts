import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

import { readCodeFileSync } from './code-folders.js'
import { contentHash } from './content-hash.js'

/**
 * `start`: before the first change. `moved`: after the moved file exists. A replace gives it as a second name or a copy
 * of the file at the path, and a removal moves the file. `compared`: after the compare of the moved file, also when it
 * is not `S`. `back-linked`: between the link and the unlink of a put back. `placed`: the new file is at the path.
 * `done`: the temporary file is gone, and the moved file is not yet in the replaced folder.
 *
 * A replace keeps a whole file at the path in each step. A removal has no file at the path from `moved` to `done`.
 */
export type CommitStep = 'start' | 'moved' | 'compared' | 'back-linked' | 'placed' | 'done'

/**
 * For tests: a synchronous call between two steps of a commit or of a put back.
 */
export type OnCommitStep = (step: CommitStep, target: string) => void

/**
 * `moved`: the moved file, for the replaced folder. `aside`: the moved file that could not go back.
 */
export interface CommitResult {
  result: 'done' | 'edit' | 'failed'
  error?: Error
  moved?: string
  aside?: string
}

export interface PreparedChange {
  commit(): CommitResult
  discard(): void
}

const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code
const toError = (error: unknown) => (error instanceof Error ? error : new Error(String(error)))
const lookup = (file: string) => fs.lstatSync(file, { throwIfNoEntry: false })

/**
 * Gives a hex number that no `.tmp` and no `.wishem-old` of the name has.
 */
const freeHex = (folder: string, name: string): string => {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const hex = randomBytes(4).toString('hex')
    if (
      lookup(path.join(folder, `.${name}.${hex}.tmp`)) === undefined &&
      lookup(path.join(folder, `.${name}.${hex}.wishem-old`)) === undefined
    ) {
      return hex
    }
  }
  throw new Error(`no free name for a temporary file of ${name}`)
}

/**
 * Puts back one moved file. `aside`: the path has no file, and each way failed. `later`: the path has a different file.
 * `gone`: the moved file does not exist.
 */
export const putBack = (
  moved: string,
  target: string,
  hardLinks: boolean,
  onStep?: OnCommitStep,
): 'back' | 'later' | 'aside' | 'gone' => {
  const info = lookup(moved)
  if (info === undefined) {
    return 'gone'
  }
  if (hardLinks && info.isFile()) {
    try {
      fs.linkSync(moved, target)
      onStep?.('back-linked', target)
      try {
        fs.unlinkSync(moved)
      } catch {
        // the file is back; the moved name can stay
      }
      return 'back'
    } catch (error) {
      if (codeOf(error) === 'EEXIST') {
        return 'later'
      }
    }
  }
  try {
    if (lookup(target) !== undefined) {
      return 'later'
    }
    fs.renameSync(moved, target)
    return 'back'
  } catch (error) {
    return codeOf(error) === 'ENOENT' && lookup(moved) === undefined ? 'gone' : 'aside'
  }
}

/**
 * Reads the file as the compare sees it: the content hash of a regular file, or `undefined` for another kind of file.
 */
const hashFileSync = (file: string): string | undefined => {
  try {
    if (lookup(file)?.isFile() !== true) {
      return undefined
    }
    return contentHash(fs.readFileSync(file))
  } catch {
    return undefined
  }
}

/**
 * Prepares one write or removal of a file. `text`: `null` removes the file. `expected`: `S`, the text of the last sync.
 * `hashed`: the compare uses the content hash of the bytes, and `expected` is that hash. `commit` is synchronous.
 */
export const prepareChange = async (change: {
  target: string
  text: string | Uint8Array | null
  expected: string | undefined
  hashed?: boolean
  hardLinks: boolean
  onStep?: OnCommitStep
}): Promise<PreparedChange> => {
  const { target, text, expected, hardLinks, onStep, hashed = false } = change
  const fingerprint = (file: string): string | undefined => {
    if (hashed) {
      return hashFileSync(file)
    }
    const read = readCodeFileSync(file)
    return read.kind === 'text' ? read.text : undefined
  }
  const folder = path.dirname(target)
  const name = path.basename(target)
  const hex = freeHex(folder, name)
  const tmp = path.join(folder, `.${name}.${hex}.tmp`)
  const old = path.join(folder, `.${name}.${hex}.wishem-old`)

  if (text !== null) {
    const mode = fs.statSync(target, { throwIfNoEntry: false })?.mode
    const handle = await fs.promises.open(tmp, 'wx', mode === undefined ? 0o666 : mode & 0o7777)
    try {
      await handle.writeFile(text, 'utf8')
      if (mode !== undefined) {
        await handle.chmod(mode & 0o7777)
      }
    } catch (error) {
      await handle.close()
      fs.rmSync(tmp, { force: true })
      throw error
    }
    await handle.close()
  }

  const step = (value: CommitStep) => onStep?.(value, target)

  const remove = (file: string) => {
    try {
      fs.unlinkSync(file)
    } catch {
      // the file is gone, or stays
    }
  }

  const back = (result: 'edit' | 'failed', error?: Error): CommitResult => {
    const base: CommitResult = error === undefined ? { result } : { result, error }
    const outcome = putBack(old, target, hardLinks, onStep)
    if (outcome === 'later') {
      return { ...base, moved: old }
    }
    return outcome === 'aside' ? { ...base, aside: old } : base
  }

  // Places a new file where the path has no file.
  const place = (): CommitResult => {
    try {
      if (hardLinks) {
        fs.linkSync(tmp, target)
      } else {
        if (lookup(target) !== undefined) {
          throw Object.assign(new Error('EEXIST: the path has a file'), { code: 'EEXIST' })
        }
        fs.renameSync(tmp, target)
      }
    } catch (error) {
      return codeOf(error) === 'EEXIST' ? { result: 'edit' } : { result: 'failed', error: toError(error) }
    }
    step('placed')
    remove(tmp)
    step('done')
    return { result: 'done' }
  }

  const identity = (file: string) => fs.lstatSync(file, { bigint: true, throwIfNoEntry: false })

  // Tells whether the path has still the file that the replaced copy has. `text`: the text of that file.
  const unchanged = (first: fs.BigIntStats | undefined, text: string | undefined): boolean => {
    if (hardLinks) {
      const second = identity(target)
      return second !== undefined && first?.dev === second.dev && first.ino === second.ino
    }
    return fingerprint(target) === text
  }

  // Ends with `edit`. The replaced copy is kept when a person changed the path after the link.
  const edit = (first: fs.BigIntStats | undefined, text: string | undefined): CommitResult => {
    if (unchanged(first, text)) {
      remove(old)
      return { result: 'edit' }
    }
    return { result: 'edit', moved: old }
  }

  // Keeps a copy of the old file, and renames the new file over the path. The path always has a whole file.
  const replace = (): CommitResult => {
    if (lookup(target)?.isFile() !== true) {
      return { result: 'edit' }
    }
    try {
      if (hardLinks) {
        fs.linkSync(target, old)
      } else {
        fs.copyFileSync(target, old, fs.constants.COPYFILE_EXCL)
      }
    } catch (error) {
      return codeOf(error) === 'ENOENT' ? { result: 'edit' } : { result: 'failed', error: toError(error) }
    }
    const linked = identity(old)
    step('moved')
    const text = fingerprint(old)
    step('compared')
    if (text !== expected || !unchanged(linked, text)) {
      return edit(linked, text)
    }
    try {
      fs.renameSync(tmp, target)
    } catch (error) {
      if (unchanged(linked, text)) {
        remove(old)
        return { result: 'failed', error: toError(error) }
      }
      return { result: 'failed', error: toError(error), moved: old }
    }
    step('placed')
    step('done')
    return { result: 'done', moved: old }
  }

  const run = (): CommitResult => {
    step('start')
    if (expected === undefined) {
      if (text === null) {
        step('done')
        return { result: 'done' }
      }
      return place()
    }
    if (text !== null) {
      return replace()
    }
    try {
      fs.renameSync(target, old)
    } catch (error) {
      return codeOf(error) === 'ENOENT' ? { result: 'edit' } : { result: 'failed', error: toError(error) }
    }
    step('moved')
    const current = fingerprint(old)
    step('compared')
    if (current === undefined || current !== expected) {
      return back('edit')
    }
    step('placed')
    step('done')
    return { result: 'done', moved: old }
  }

  return {
    commit: () => {
      try {
        return run()
      } finally {
        if (text !== null) {
          remove(tmp)
        }
      }
    },
    discard: () => {
      if (text !== null) {
        remove(tmp)
      }
    },
  }
}

/**
 * Makes `<model folder>/.wishem/replaced/<time>-<4 hex>`, which no other call gives.
 */
export const makeReplacedFolder = (modelFolder: string): string => {
  const parent = path.join(modelFolder, '.wishem', 'replaced')
  fs.mkdirSync(parent, { recursive: true })
  const time = new Date().toISOString().replace(/[:.]/g, '-')
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const folder = path.join(parent, `${time}-${randomBytes(2).toString('hex')}`)
    try {
      fs.mkdirSync(folder)
      return folder
    } catch (error) {
      if (codeOf(error) !== 'EEXIST') {
        throw error
      }
    }
  }
  throw new Error('no free replaced folder')
}

export interface KeptFile {
  /**
   * The place of the file: in a replaced folder, or the moved name when it stays. Absent: no file is left to keep.
   */
  place?: string
  /**
   * `EXDEV`: the moved file waits for its copy.
   */
  crossDevice: boolean
  error?: Error
}

export interface MoveToKeep {
  moved: string
  target: string
  folder: string
  /**
   * The name of the folder in the replaced folder: a code role, or `model` or `definitions`.
   */
  role: string
  modelFolder: string
}

const keep = (move: MoveToKeep, copy: boolean): KeptFile => {
  const { moved, target, folder, role, modelFolder } = move
  const stay = (error: unknown, crossDevice = false): KeptFile => ({ place: moved, crossDevice, error: toError(error) })
  const info = fs.lstatSync(moved, { bigint: true, throwIfNoEntry: false })
  if (info === undefined) {
    return { crossDevice: false }
  }
  const at = fs.lstatSync(target, { bigint: true, throwIfNoEntry: false })
  if (at?.dev === info.dev && at.ino === info.ino) {
    try {
      fs.unlinkSync(moved)
    } catch (error) {
      return stay(error)
    }
    return { crossDevice: false }
  }
  if (copy && !info.isFile()) {
    return stay(new Error('the moved file is not a regular file'))
  }
  const name = path.basename(target)
  let current = folder
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const roleFolder = path.join(current, role)
    try {
      fs.mkdirSync(roleFolder)
    } catch (error) {
      if (codeOf(error) !== 'EEXIST') {
        return stay(error)
      }
    }
    const place = path.join(roleFolder, name)
    let taken = false
    if (copy) {
      try {
        fs.copyFileSync(moved, place, fs.constants.COPYFILE_EXCL)
      } catch (error) {
        if (codeOf(error) !== 'EEXIST') {
          return stay(error)
        }
        taken = true
      }
    } else if (lookup(place) !== undefined) {
      taken = true
    } else {
      try {
        fs.renameSync(moved, place)
        return { place, crossDevice: false }
      } catch (error) {
        if (codeOf(error) === 'EXDEV' && info.isFile()) {
          return { place: moved, crossDevice: true }
        }
        return stay(error)
      }
    }
    if (!taken) {
      try {
        fs.unlinkSync(moved)
      } catch (error) {
        return { place, crossDevice: false, error: toError(error) }
      }
      return { place, crossDevice: false }
    }
    try {
      current = makeReplacedFolder(modelFolder)
    } catch (error) {
      return stay(error)
    }
  }
  return stay(new Error('no free replaced folder'))
}

/**
 * Moves one moved file to `<folder>/<role>/<name>`, or to a new replaced folder when that name is taken.
 */
export const keepMoved = (move: MoveToKeep): KeptFile => keep(move, false)

/**
 * The copy after `EXDEV`, with the same rules.
 */
export const copyMoved: typeof keepMoved = (move) => keep(move, true)

/**
 * Tells whether the folder gives hard links. It makes an empty file `.wishem.<8 hex>.tmp`, links it, and unlinks both.
 * `undefined`: not known, because the file cannot be made.
 */
export const hasHardLinks = (folder: string): Promise<boolean | undefined> => {
  const first = path.join(folder, `.wishem.${randomBytes(4).toString('hex')}.tmp`)
  const second = path.join(folder, `.wishem.${randomBytes(4).toString('hex')}.tmp`)
  try {
    fs.closeSync(fs.openSync(first, 'wx'))
  } catch {
    return Promise.resolve(undefined)
  }
  try {
    fs.linkSync(first, second)
    return Promise.resolve(true)
  } catch {
    return Promise.resolve(false)
  } finally {
    for (const file of [first, second]) {
      try {
        fs.rmSync(file, { force: true })
      } catch {
        // the result stays
      }
    }
  }
}
