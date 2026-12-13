import type { Stats } from 'node:fs'
import { readFile, readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { resolveProjectPath } from './project-paths.js'
import type { ListProjectFilesArgs, ReadProjectFileArgs } from './schemas.js'
import type { ProjectFolder, Tool, ToolResult } from './types.js'

export const PROJECT_FILE_LIMIT = 262144
export const PROJECT_LIST_LIMIT = 1000

const NO_PROJECT = 'The workbench has no project folder.'

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error))

const code = (error: unknown): string | undefined => (error as NodeJS.ErrnoException).code

const failure = (text: string): ToolResult => ({ ok: false, text })

interface Entry {
  readonly path: string
  readonly bytes?: number
}

interface Walk {
  readonly project: ProjectFolder
  readonly entries: Entry[]
  truncated: boolean
}

/**
 * Lists the folder `relative` ('' is the root) and each folder below it, in the order of the paths.
 */
const walk = async (state: Walk, relative: string): Promise<void> => {
  const names = await readdir(join(state.project.root, relative), { withFileTypes: true })
  const items = names
    .map((dirent) => ({ dirent, directory: dirent.isDirectory() }))
    .sort((a, b) => {
      const left = a.dirent.name + (a.directory ? '/' : '')
      const right = b.dirent.name + (b.directory ? '/' : '')
      return (
        left < right ? -1
        : left > right ? 1
        : 0
      )
    })
  for (const { dirent, directory } of items) {
    const path = relative === '' ? dirent.name : `${relative}/${dirent.name}`
    const link = dirent.isSymbolicLink()
    if (!directory && !link && !dirent.isFile()) {
      continue
    }
    const resolved = await resolveProjectPath(state.project, path)
    if (!resolved.ok) {
      continue
    }
    const info = await stat(resolved.real).catch(() => undefined)
    if (info === undefined || (link && info.isDirectory())) {
      continue
    }
    if (!directory && !info.isFile()) {
      continue
    }
    if (state.entries.length >= PROJECT_LIST_LIMIT) {
      state.truncated = true
      return
    }
    if (directory) {
      state.entries.push({ path: `${path}/` })
      await walk(state, path)
      if (state.truncated) {
        return
      }
    } else {
      state.entries.push({ path, bytes: info.size })
    }
  }
}

export const listProjectFiles: Tool<ListProjectFilesArgs> = async (context, { folder }) => {
  const project = context.project
  if (project === undefined) {
    return failure(NO_PROJECT)
  }
  let relative = ''
  if (folder !== undefined && folder !== '') {
    const resolved = await resolveProjectPath(project, folder)
    if (!resolved.ok) {
      return failure(resolved.text)
    }
    let info: Stats
    try {
      info = await stat(resolved.real)
    } catch (error) {
      return failure(`The file ${resolved.relative} cannot be read: ${message(error)}`)
    }
    if (!info.isDirectory()) {
      return failure(`The path ${resolved.relative} is not a folder.`)
    }
    relative = resolved.relative
  }
  const state: Walk = { project, entries: [], truncated: false }
  try {
    await walk(state, relative)
  } catch (error) {
    const shown = relative === '' ? 'the project folder' : relative
    return failure(
      code(error) === 'ENOENT' ?
        `The file ${shown} does not exist.`
      : `The file ${shown} cannot be read: ${message(error)}`,
    )
  }
  return { ok: true, value: { folder: relative, entries: state.entries, truncated: state.truncated } }
}

export const readProjectFile: Tool<ReadProjectFileArgs> = async (context, { path }) => {
  const project = context.project
  if (project === undefined) {
    return failure(NO_PROJECT)
  }
  const resolved = await resolveProjectPath(project, path)
  if (!resolved.ok) {
    return failure(resolved.text)
  }
  const shown = resolved.relative
  try {
    const info = await stat(resolved.real)
    if (!info.isFile()) {
      return failure(`The file ${shown} is not a regular file.`)
    }
    if (info.size > PROJECT_FILE_LIMIT) {
      return failure(`The file ${shown} has more than ${PROJECT_FILE_LIMIT} bytes.`)
    }
    const data = await readFile(resolved.real)
    if (data.length > PROJECT_FILE_LIMIT) {
      return failure(`The file ${shown} has more than ${PROJECT_FILE_LIMIT} bytes.`)
    }
    let text: string
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(data)
    } catch {
      return failure(`The file ${shown} is not a text file.`)
    }
    if (text.includes('\0')) {
      return failure(`The file ${shown} is not a text file.`)
    }
    return { ok: true, value: { path: shown, text, bytes: data.length } }
  } catch (error) {
    return failure(
      code(error) === 'ENOENT' ?
        `The file ${shown} does not exist.`
      : `The file ${shown} cannot be read: ${message(error)}`,
    )
  }
}
