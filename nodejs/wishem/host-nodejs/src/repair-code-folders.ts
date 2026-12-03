import fs from 'node:fs'
import path from 'node:path'

import { isCodeFileName } from '@thrashplay/wishem-core'
import type { CodeRole } from '@thrashplay/wishem-core'

import type { CodeFolders } from './code-folders.js'
import { copyMoved, keepMoved, makeReplacedFolder, putBack } from './replace-file.js'
import type { KeptFile } from './replace-file.js'

const ROLES: readonly CodeRole[] = ['scripts', 'views']
const MOVED = /^\.(.+)\.[0-9a-f]{8}\.wishem-old$/
const TEMPORARY = /^\.(.+)\.[0-9a-f]{8}\.tmp$/

const lookup = (file: string) => fs.lstatSync(file, { bigint: true, throwIfNoEntry: false })

const sameFile = (a: string, b: string): boolean => {
  const first = lookup(a)
  const second = lookup(b)
  return first?.dev === second?.dev && first?.ino === second?.ino && first !== undefined
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error))

interface Moved {
  readonly file: string
  readonly name: string
  readonly ctime: bigint
}

/**
 * Handles the files that a write of the code storage left in a code folder when its process stopped. Each moved file
 * goes back to its path, or to a new replaced folder of the model folder when the path has a different file. A file that
 * is a second name of its path loses that name. A temporary file that is the same file as its path is unlinked. A folder
 * that is only read is not touched. A failure gives one line.
 */
export const repairCodeFolders = (options: {
  folders: CodeFolders
  modelFolder: string
  log: (line: string) => void
}): Promise<void> => {
  const { folders, modelFolder, log } = options

  const keepInReplaced = (moved: string, target: string, role: CodeRole) => {
    const folder = makeReplacedFolder(modelFolder)
    const move = { moved, target, folder, role, modelFolder }
    let kept: KeptFile = keepMoved(move)
    if (kept.crossDevice) {
      kept = copyMoved(move)
    }
    if (kept.place === undefined) {
      removeEmpty(folder, role)
    } else if (kept.place === moved || kept.error !== undefined) {
      removeEmpty(folder, role)
      log(`wishem: cannot put back ${target}: ${kept.error?.message ?? 'the file stays'}. The file is ${kept.place}`)
    } else {
      log(`wishem: ${target} has a newer file, so the file of a write that did not end is in ${kept.place}`)
    }
  }

  const removeEmpty = (folder: string, role: CodeRole) => {
    for (const empty of [path.join(folder, role), folder]) {
      try {
        fs.rmdirSync(empty)
      } catch {
        // the folder has a file, or is gone
      }
    }
  }

  const repairMoved = (moved: Moved, directory: string, role: CodeRole) => {
    const target = path.join(directory, moved.name)
    try {
      if (sameFile(moved.file, target)) {
        fs.unlinkSync(moved.file)
        return
      }
      if (lookup(target) === undefined) {
        const outcome = putBack(moved.file, target, true)
        if (outcome === 'back') {
          log(`wishem: ${target} was put back: a write of it did not end`)
          return
        }
        if (outcome === 'aside') {
          log(`wishem: cannot put back ${target}: no way to put it back worked. The file is ${moved.file}`)
          return
        }
        if (outcome === 'gone') {
          return
        }
      }
      keepInReplaced(moved.file, target, role)
    } catch (error) {
      log(`wishem: cannot put back ${target}: ${message(error)}. The file is ${moved.file}`)
    }
  }

  const repairFolder = (role: CodeRole, directory: string) => {
    let names: string[]
    try {
      names = fs.readdirSync(directory)
    } catch {
      return
    }
    const moved: Moved[] = []
    for (const entry of names) {
      const name = MOVED.exec(entry)?.[1]
      if (name === undefined || !isCodeFileName(role, name)) {
        continue
      }
      const file = path.join(directory, entry)
      try {
        const info = lookup(file)
        if (info !== undefined) {
          moved.push({ file, name, ctime: info.ctimeNs })
        }
      } catch (error) {
        log(`wishem: cannot put back ${path.join(directory, name)}: ${message(error)}. The file is ${file}`)
      }
    }
    moved.sort((a, b) =>
      a.ctime > b.ctime ? -1
      : a.ctime < b.ctime ? 1
      : a.file < b.file ? 1
      : -1,
    )
    for (const entry of moved) {
      repairMoved(entry, directory, role)
    }
    for (const entry of names) {
      const name = TEMPORARY.exec(entry)?.[1]
      if (name === undefined || !isCodeFileName(role, name)) {
        continue
      }
      const file = path.join(directory, entry)
      try {
        if (sameFile(file, path.join(directory, name))) {
          fs.unlinkSync(file)
        }
      } catch (error) {
        log(`wishem: cannot remove ${file}: ${message(error)}`)
      }
    }
  }

  for (const role of ROLES) {
    const directory = folders[role]
    if (directory !== undefined && folders.readOnly?.includes(role) !== true) {
      repairFolder(role, directory)
    }
  }
  return Promise.resolve()
}
