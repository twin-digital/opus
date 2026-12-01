// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { watchScripts, type ScriptsWatch } from './watch.js'

interface FolderInfo {
  dev: number
  ino: number
  isDirectory: () => boolean
}

const fake = vi.hoisted(() => ({
  listener: undefined as ((event: string, file: string | null) => void) | undefined,
  watcher: undefined as (NodeJS.EventEmitter & { close: () => void }) | undefined,
  closes: 0,
  throwOnWatch: undefined as Error | undefined,
  initial: { dev: 1, ino: 10, isDirectory: (): boolean => true } satisfies FolderInfo,
  current: { dev: 1, ino: 10, isDirectory: (): boolean => true } satisfies FolderInfo,
}))

// A watcher that the test drives: no real file system events.
vi.mock('node:fs', async (importOriginal) => {
  const original = await importOriginal<typeof import('node:fs')>()
  const { EventEmitter } = await import('node:events')
  return {
    ...original,
    statSync: () => fake.initial,
    watch: (_folder: string, listener: (event: string, file: string | null) => void) => {
      if (fake.throwOnWatch !== undefined) {
        throw fake.throwOnWatch
      }
      fake.listener = listener
      fake.watcher = Object.assign(new EventEmitter(), {
        close: () => {
          fake.closes += 1
        },
      })
      return fake.watcher
    },
  }
})

vi.mock('node:fs/promises', async (importOriginal) => {
  const original = await importOriginal<typeof import('node:fs/promises')>()
  return { ...original, stat: () => Promise.resolve(fake.current) }
})

describe('watchScripts with events of a fake watcher', () => {
  const FOLDER = '/work/scripts'
  let watch: ScriptsWatch | undefined
  let onChange: ReturnType<typeof vi.fn<(files: readonly string[]) => void>>
  let onError: ReturnType<typeof vi.fn<(error: unknown) => void>>

  const start = (quietMs?: number): void => {
    watch = watchScripts(FOLDER, { onChange, onError, ...(quietMs === undefined ? {} : { quietMs }) })
  }
  const emit = (event: string, file: string | null): void => {
    fake.listener?.(event, file)
  }

  beforeEach(() => {
    vi.useFakeTimers()
    fake.closes = 0
    fake.throwOnWatch = undefined
    fake.initial = { dev: 1, ino: 10, isDirectory: () => true }
    fake.current = { dev: 1, ino: 10, isDirectory: () => true }
    onChange = vi.fn()
    onError = vi.fn()
  })

  afterEach(() => {
    watch?.close()
    watch = undefined
    vi.useRealTimers()
  })

  it('reports a burst after 50 ms with no event when no quiet time is given', () => {
    start()
    emit('change', 'Count.ts')
    vi.advanceTimersByTime(49)
    expect(onChange).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(onChange).toHaveBeenCalledExactlyOnceWith(['Count.ts'])
  })

  it('starts the quiet time again with each event of a burst', () => {
    start(100)
    emit('change', 'A.ts')
    vi.advanceTimersByTime(60)
    emit('change', 'B.ts')
    vi.advanceTimersByTime(60)
    expect(onChange).not.toHaveBeenCalled()
    vi.advanceTimersByTime(40)
    expect(onChange).toHaveBeenCalledExactlyOnceWith(['A.ts', 'B.ts'])
  })

  it('collects no name for an event with no file name', () => {
    start(10)
    emit('change', null)
    vi.advanceTimersByTime(100)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('closes the watcher when it is closed', () => {
    start()
    watch?.close()
    expect(fake.closes).toBe(1)
  })

  it('reports an error with the cause when the watcher fails', () => {
    start()
    const cause = new Error('inotify')
    fake.watcher?.emit('error', cause)
    expect(onError).toHaveBeenCalledOnce()
    const error = onError.mock.calls[0][0] as Error
    expect(error.message).toContain(FOLDER)
    expect(error.cause).toBe(cause)
  })

  it('reports an error with the cause after the call returns when the watch cannot start', async () => {
    const cause = new Error('no watch')
    fake.throwOnWatch = cause
    start()
    expect(onError).not.toHaveBeenCalled()
    await Promise.resolve()
    expect(onError).toHaveBeenCalledOnce()
    const error = onError.mock.calls[0][0] as Error
    expect(error.message).toContain(FOLDER)
    expect(error.cause).toBe(cause)
  })

  describe('a rename event for a file in the folder', () => {
    it('reports an error when the path gives a different folder', async () => {
      start()
      fake.current = { dev: 1, ino: 99, isDirectory: () => true }
      emit('rename', 'Count.ts')
      await vi.waitFor(() => {
        expect(onError).toHaveBeenCalledOnce()
      })
      expect((onError.mock.calls[0][0] as Error).message).toBe(`The scripts folder was replaced: ${FOLDER}`)
    })

    it('reports an error when the path gives no folder', async () => {
      start()
      fake.current = { dev: 1, ino: 10, isDirectory: () => false }
      emit('rename', 'Count.ts')
      await vi.waitFor(() => {
        expect(onError).toHaveBeenCalledOnce()
      })
      expect((onError.mock.calls[0][0] as Error).message).toBe(`The scripts folder is not a folder: ${FOLDER}`)
    })

    it('reports no error when the path gives the same folder', async () => {
      start()
      emit('rename', 'Count.ts')
      await Promise.resolve()
      await Promise.resolve()
      expect(onError).not.toHaveBeenCalled()
    })
  })
})
