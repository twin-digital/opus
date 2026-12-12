// The HMR socket harness of the page server tests: the fetch of a page address, the view list, and the HMR socket.
import { writeFileSync } from 'node:fs'
import { expect } from 'vitest'

export const REQUEST_MS = 5_000
export const MESSAGE_MS = 10_000
const SAVE_WAIT_MS = 6_000
const SAVE_ATTEMPTS = 3

export interface ListEntry {
  sidecar: string
  view: string | null
  problem?: string
}

/**
 * A promise that rejects when the wait is longer than `ms`.
 */
export const within = <T>(what: string, promise: Promise<T>, ms: number) =>
  new Promise<T>((resolvePromise, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`no ${what} in ${String(ms)} ms`))
    }, ms)
    promise.then(resolvePromise, reject).finally(() => {
      clearTimeout(timer)
    })
  })

export const reloaded = (messages: string[]) => messages.some((text) => text.includes('full-reload'))

export const updated = (file: string) => (messages: string[]) =>
  messages.some((text) => text.includes('"update"') && text.includes(file))

/**
 * The requests and the HMR sockets of one page server. `pageUrl` is read at each call, so the server can start later.
 */
export const pageClient = (pageUrl: () => string | undefined) => {
  let sockets: WebSocket[] = []

  const get = (path: string) => fetch(new URL(path, pageUrl()), { signal: AbortSignal.timeout(REQUEST_MS) })

  const list = async (path = '/@wishem/workbench-views.json') => {
    const response = await get(path)
    expect(response.status).toBe(200)
    return ((await response.json()) as { views: ListEntry[] }).views
  }

  /**
   * Requests the module of the first listed view, or of the listed view whose address ends with `suffix`, so that the
   * page server holds it as loaded.
   */
  const loadNote = async (path?: string, suffix?: string) => {
    const entry = (await list(path)).find((item) => suffix === undefined || item.view?.endsWith(suffix) === true)
    expect(entry).toBeDefined()
    expect((await get(entry?.view ?? '')).status).toBe(200)
  }

  /**
   * Opens the HMR socket and collects the messages that come after the connected message.
   */
  const openSocket = async () => {
    const socket = new WebSocket((pageUrl() ?? '').replace('http:', 'ws:'), 'vite-hmr')
    sockets.push(socket)
    const messages: string[] = []
    const waiters: (() => void)[] = []
    socket.addEventListener('message', (event) => {
      messages.push(String(event.data))
      for (const waiter of [...waiters]) {
        waiter()
      }
    })
    const waitFor = (what: string, found: (messages: string[]) => boolean, ms = MESSAGE_MS) =>
      within(
        `${what} (messages: ${messages.join(' | ').slice(0, 600)})`,
        new Promise<void>((resolvePromise) => {
          const check = () => {
            if (found(messages)) {
              waiters.splice(waiters.indexOf(check), 1)
              resolvePromise()
            }
          }
          waiters.push(check)
          check()
        }),
        ms,
      )
    /**
     * Saves the file again with new text until the message comes, because the watcher drops a change that follows a change within 50 ms.
     */
    const save = async (what: string, file: string, text: (attempt: number) => string) => {
      for (let attempt = 1; attempt <= SAVE_ATTEMPTS; attempt += 1) {
        writeFileSync(file, text(attempt))
        try {
          await waitFor(what, reloaded, SAVE_WAIT_MS)
          return
        } catch (error) {
          if (attempt === SAVE_ATTEMPTS) {
            throw error
          }
        }
      }
    }
    await waitFor('connected message', (all) => all.some((text) => text.includes('"connected"')))
    messages.length = 0
    return { messages, waitFor, save }
  }

  const closeSockets = () => {
    for (const socket of sockets) {
      socket.close()
    }
    sockets = []
  }

  return { get, list, loadNote, openSocket, closeSockets }
}
