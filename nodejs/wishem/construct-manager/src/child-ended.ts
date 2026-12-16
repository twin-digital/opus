import type { ChildProcess } from 'node:child_process'
import type { Readable } from 'node:stream'

export interface ChildEnd {
  readonly code: number | null
  readonly signal: NodeJS.Signals | null
}

const streamClosed = (stream: Readable | null): Promise<void> =>
  new Promise((resolve) => {
    if (stream === null || stream.closed) {
      resolve()
      return
    }
    stream.once('close', () => {
      resolve()
    })
  })

/**
 * Resolves when the child process ended and its stdout and stderr closed, or at its `close` event.
 */
export const childEnded = (child: ChildProcess): Promise<ChildEnd> =>
  new Promise((resolve) => {
    child.once('close', (code: number | null, signal: NodeJS.Signals | null) => {
      resolve({ code, signal })
    })
    const exited = new Promise<ChildEnd>((resolveExit) => {
      child.once('exit', (code: number | null, signal: NodeJS.Signals | null) => {
        resolveExit({ code, signal })
      })
    })
    void Promise.all([exited, streamClosed(child.stdout), streamClosed(child.stderr)]).then(([end]) => {
      resolve(end)
    })
  })
