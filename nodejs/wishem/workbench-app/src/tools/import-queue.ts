import type { ImportResult } from '../components/ImportControls.js'
import type { ImportType } from './import-type.js'
import { fileProblem } from './upload.js'

/**
 * The most files that wait or run at one time.
 */
export const MAX_QUEUED = 20

export interface ImportState {
  results: readonly ImportResult[]
  /**
   * The number of files that the queue did not read.
   */
  skipped: number
  running: boolean
}

export interface ImportQueueOptions {
  /**
   * A text: the file fails with no upload.
   */
  precheck: () => string | undefined
  /**
   * The media type of the file, or a text: the file fails with no upload.
   */
  classify: (file: File) => Promise<{ ok: true; mediaType: ImportType } | { ok: false; text: string }>
  upload: (
    file: File,
    mediaType: ImportType,
    signal: AbortSignal,
  ) => Promise<{ ok: true; hash: string } | { ok: false; text: string }>
  addAsset: (hash: string, mediaType: ImportType) => Promise<{ ok: true } | { ok: false; text: string }>
  onState: (state: ImportState) => void
}

export interface ImportQueue {
  add(files: readonly File[]): void
  /**
   * Removes the finished results. The files that wait or run stay.
   */
  clear(): void
  /**
   * Aborts the upload and removes the files that wait. The queue sets no state after it.
   */
  close(): void
}

const GENERAL = 'The workbench did not import the file.'

/**
 * Imports files one at a time. At most 20 files wait or run; the queue does not read the other files.
 *
 * It has no React. `onState` gets each new state.
 */
export const createImportQueue = ({
  precheck,
  classify,
  upload,
  addAsset,
  onState,
}: ImportQueueOptions): ImportQueue => {
  const end = new AbortController()
  let closed = false
  let results: ImportResult[] = []
  let waiting: { id: number; file: File }[] = []
  let skipped = 0
  let running = false
  let nextId = 0

  // TypeScript narrows `closed` at an await; the function reads it again.
  const isClosed = () => closed

  const pending = () => results.filter((result) => result.state === 'waiting' || result.state === 'importing').length

  const emit = () => {
    if (!closed) {
      onState({ results: [...results], skipped, running })
    }
  }

  const set = (id: number, change: Partial<ImportResult>) => {
    results = results.map((result) => (result.id === id ? { ...result, ...change } : result))
  }

  const fail = (id: number, text: string) => {
    set(id, { state: 'failed', text })
  }

  const importFile = async (id: number, file: File) => {
    const problem = fileProblem(file) ?? precheck()
    if (problem !== undefined) {
      fail(id, problem)
      return
    }
    try {
      const classified = await classify(file)
      if (closed) {
        return
      }
      if (!classified.ok) {
        fail(id, classified.text)
        return
      }
      const { mediaType } = classified
      const uploaded = await upload(file, mediaType, end.signal)
      if (isClosed()) {
        return
      }
      if (!uploaded.ok) {
        fail(id, uploaded.text)
        return
      }
      const added = await addAsset(uploaded.hash, mediaType)
      if (added.ok) {
        set(id, { state: 'imported' })
      } else {
        fail(id, added.text)
      }
    } catch {
      fail(id, GENERAL)
    }
  }

  const pump = async () => {
    if (running) {
      return
    }
    running = true
    for (let item = waiting.shift(); item && !closed; item = waiting.shift()) {
      set(item.id, { state: 'importing' })
      emit()
      await importFile(item.id, item.file)
      emit()
    }
    running = false
    emit()
  }

  return {
    add: (files) => {
      if (closed || files.length === 0) {
        return
      }
      if (pending() === 0) {
        results = []
        skipped = 0
      }
      const room = Math.max(0, MAX_QUEUED - pending())
      for (const file of files.slice(0, room)) {
        const id = nextId++
        results.push({ id, name: file.name, state: 'waiting' })
        waiting.push({ id, file })
      }
      skipped += Math.max(0, files.length - room)
      emit()
      void pump()
    },
    clear: () => {
      if (closed) {
        return
      }
      results = results.filter((result) => result.state === 'waiting' || result.state === 'importing')
      skipped = 0
      emit()
    },
    close: () => {
      closed = true
      waiting = []
      end.abort()
    },
  }
}
