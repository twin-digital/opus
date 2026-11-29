import { watch, statSync, type FSWatcher } from 'node:fs'
import { basename } from 'node:path'
import { stat } from 'node:fs/promises'
import { GENERATED_SUFFIX, TEST_SUFFIX } from './suffixes.js'

export interface WatchScriptsOptions {
  /** The names of the files of one burst. */
  onChange: (files: readonly string[]) => void
  onError: (error: unknown) => void
  /** The quiet time that ends a burst, in milliseconds. Default: 50. */
  quietMs?: number
}

export interface ScriptsWatch {
  close(): void
}

const isIgnored = (file: string): boolean => file.endsWith(GENERATED_SUFFIX) || file.endsWith(TEST_SUFFIX)

/**
 * Watches one folder (not its sub-folders) with `fs.watch`. Calls `onChange` once for each burst of
 * events, after `quietMs` with no event, with the names of the files of the burst. A generated file
 * and a test file are ignored. Calls `onError` one time when the watch fails or the folder is removed.
 */
export const watchScripts = (folder: string, options: WatchScriptsOptions): ScriptsWatch => {
  const { onChange, onError, quietMs = 50 } = options
  let closed = false
  let timer: NodeJS.Timeout | undefined
  let pending = new Set<string>()
  let watcher: FSWatcher | undefined
  const folderName = basename(folder)
  let identity = ''
  try {
    const first = statSync(folder)
    identity = `${String(first.dev)}:${String(first.ino)}`
  } catch {
    // The watch call below reports the error.
  }

  const close = (): void => {
    closed = true
    clearTimeout(timer)
    watcher?.close()
  }

  const fail = (error: unknown): void => {
    if (closed) {
      return
    }
    close()
    onError(error)
  }

  const flush = (): void => {
    timer = undefined
    if (closed || pending.size === 0) {
      return
    }
    const files = [...pending]
    pending = new Set()
    onChange(files)
  }

  const checkFolder = (): void => {
    stat(folder).then(
      (info) => {
        if (!info.isDirectory()) {
          fail(new Error(`The scripts folder is not a folder: ${folder}`))
        } else if (`${String(info.dev)}:${String(info.ino)}` !== identity) {
          fail(new Error(`The scripts folder was replaced: ${folder}`))
        }
      },
      (cause: unknown) => {
        fail(new Error(`The scripts folder cannot be watched: ${folder}`, { cause }))
      },
    )
  }

  try {
    watcher = watch(folder, (event, file) => {
      if (closed) {
        return
      }
      // A removed or replaced folder reports a rename: check that the same folder exists.
      const name = file ?? ''
      if (event === 'rename') {
        if (name === folderName) {
          // The report of the folder itself: it is removed or replaced.
          fail(new Error(`The scripts folder was removed or replaced: ${folder}`))
          return
        }
        checkFolder()
      }
      if (name !== '' && !isIgnored(name)) {
        pending.add(name)
        clearTimeout(timer)
        timer = setTimeout(flush, quietMs)
      }
    })
    watcher.on('error', (cause) => {
      fail(new Error(`The scripts folder cannot be watched: ${folder}`, { cause }))
    })
  } catch (cause) {
    queueMicrotask(() => {
      fail(new Error(`The scripts folder cannot be watched: ${folder}`, { cause }))
    })
  }

  return { close }
}
