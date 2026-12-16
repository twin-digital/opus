import type { IncomingMessage, ServerResponse } from 'node:http'
import { readdirSync, realpathSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { stripVTControlCharacters } from 'node:util'
import { isCodeFileName } from '@thrashplay/wishem-core'
import type { ProductProblem } from '@thrashplay/wishem-core'
import { viewFileProblem } from './view-files.ts'

const FS_PREFIX = '/@fs'
const FAILED_TEXT = 'The file has an error. See the problems panel.'
const NOT_TRANSFORMED = 'The file cannot be transformed.'
const POSITION = / at line (\d+) column (\d+)$/u
const CODE_PREFIX = /^\[[A-Z0-9_]+\] /u
const PASSED_ON = new Set(['ERR_DENIED_ID', 'ERR_CLOSED_SERVER', 'ERR_OUTDATED_OPTIMIZED_DEP'])

export interface ViewProblems {
  /**
   * Scans now, and after each change of the folder that `watch` gives.
   */
  start(): Promise<void>
  /**
   * Asks for one scan. Resolves after the scan that covers the request.
   */
  scan(): Promise<void>
  close(): void
}

export interface ViewProblemsOptions {
  folder: string
  set: (rows: readonly ProductProblem[]) => Promise<void> | void
  /**
   * Calls `invalidateFolder(server, folders)`; each scan calls it before its transforms.
   */
  invalidate: () => void
  /**
   * Rejects with the error of the page server.
   */
  transform: (url: string) => Promise<unknown>
  watch: (listener: (file: string) => void) => () => void
  log: (line: string) => void
}

const realOf = (path: string) => {
  try {
    return realpathSync(path)
  } catch {
    return path
  }
}

const foldersOf = (folder: string): string[] => {
  const absolute = resolve(folder)
  return [...new Set([absolute, realOf(absolute)])]
}

const withoutPaths = (folders: readonly string[], text: string) =>
  [...folders]
    .sort((left, right) => right.length - left.length)
    .reduce((result, folder) => result.replaceAll(`${folder}/`, ''), text)

const firstLine = (text: string) => stripVTControlCharacters(text).split(/\r?\n/u)[0] ?? ''

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

/**
 * The row of a file that the page server cannot transform. No text of the row holds a path of `folders`.
 */
export const transformErrorRow = (folders: readonly string[], name: string, error: unknown): ProductProblem => {
  const first: unknown = isRecord(error) && Array.isArray(error.errors) ? (error.errors as unknown[])[0] : undefined
  let message: string
  let line: number | undefined
  let column: number | undefined
  if (isRecord(first) && typeof first.message === 'string') {
    message = firstLine(first.message).replace(CODE_PREFIX, '')
    const loc = first.loc
    if (isRecord(loc) && typeof loc.line === 'number' && Number.isInteger(loc.line) && loc.line >= 1) {
      line = loc.line
      if (typeof loc.column === 'number' && Number.isInteger(loc.column) && loc.column >= 0) {
        column = loc.column + 1
      }
    }
  } else {
    message = firstLine(error instanceof Error ? error.message : String(error))
    const found = POSITION.exec(message)
    if (found !== null) {
      message = message.slice(0, found.index)
      line = Number(found[1])
      column = Number(found[2])
    }
  }
  message = withoutPaths(folders, message)
  return {
    severity: 'error',
    message: message === '' ? NOT_TRANSFORMED : message,
    source: 'view',
    file: name,
    ...(line === undefined ? {} : { line }),
    ...(line === undefined || column === undefined ? {} : { column }),
  }
}

/**
 * The row of a file that the code part does not hold as state.
 */
export const refusedRow = (folders: readonly string[], name: string, reason: string): ProductProblem => ({
  severity: 'warning',
  message: withoutPaths(folders, reason),
  source: 'view',
  file: name,
})

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error))

/**
 * Scans the product views folder for refused files and for files that the page server cannot transform, and gives the
 * rows to `set`.
 */
export const createViewProblems = (options: ViewProblemsOptions): ViewProblems => {
  const folder = resolve(options.folder)
  const folders = foldersOf(folder)
  let closed = false
  let running: Promise<void> | undefined
  const pending = { again: false, wanted: () => pending.again }
  let unwatch: (() => void) | undefined

  const rows = async (): Promise<ProductProblem[]> => {
    const result: ProductProblem[] = []
    for (const name of readdirSync(folder).sort()) {
      const reason = await viewFileProblem(folder, name)
      if (reason !== undefined) {
        result.push(refusedRow(folders, name, reason))
      } else if (isCodeFileName('views', name)) {
        try {
          await options.transform(`${FS_PREFIX}${resolve(folder, name)}`)
        } catch (error) {
          result.push(transformErrorRow(folders, name, error))
        }
      }
    }
    return result
  }

  const once = async () => {
    try {
      options.invalidate()
      const found = await rows()
      if (!closed) {
        await options.set(found)
      }
    } catch (error) {
      options.log(`wishem: the problems of the product views cannot be read: ${errorText(error)}`)
    }
  }

  const loop = async () => {
    do {
      pending.again = false
      await once()
    } while (pending.wanted() && !closed)
    running = undefined
  }

  const scan = () => {
    if (closed) {
      return Promise.resolve()
    }
    if (running !== undefined) {
      pending.again = true
      return running
    }
    running = loop()
    return running
  }

  return {
    start: () => {
      if (!closed && unwatch === undefined) {
        unwatch = options.watch((file) => {
          if (folders.includes(dirname(file))) {
            void scan()
          }
        })
      }
      return scan()
    },
    scan,
    close: () => {
      closed = true
      unwatch?.()
      unwatch = undefined
    },
  }
}

/**
 * Answers a request of a file of the product views folder that the page server cannot transform with `500`, so Vite
 * sends no error payload for it. Each other request goes on.
 */
export const productViewsMiddleware =
  (folders: readonly string[], transform: (url: string) => Promise<unknown>) =>
  (request: IncomingMessage, response: ServerResponse, next: (error?: unknown) => void): void => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      next()
      return
    }
    let path: string
    try {
      path = decodeURI((request.url ?? '').split('?')[0] ?? '')
    } catch {
      next()
      return
    }
    const inFolder = folders.some((folder) => {
      const prefix = `${FS_PREFIX}${folder}/`
      return path.startsWith(prefix) && path.length > prefix.length && !path.slice(prefix.length).includes('/')
    })
    if (!inFolder) {
      next()
      return
    }
    transform(path).then(
      () => {
        next()
      },
      (error: unknown) => {
        const code = isRecord(error) ? error.code : undefined
        if (code === 'ERR_LOAD_URL') {
          next()
        } else if (typeof code === 'string' && PASSED_ON.has(code)) {
          next(error)
        } else {
          response.statusCode = 500
          response.setHeader('Content-Type', 'text/plain; charset=utf-8')
          response.end(FAILED_TEXT)
        }
      },
    )
  }
