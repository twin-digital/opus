import { request } from 'node:http'
import type { CallResult, Command, SessionFile } from './index.js'

/**
 * Milliseconds that a `close` call can take.
 */
export const CLOSE_LIMIT_MS = 30_000

/**
 * Milliseconds that a call can take, except `close` and `wait-reply`.
 */
export const CALL_LIMIT_MS = 120_000

const WAIT_MARGIN_MS = 30_000
const DEFAULT_WAIT_S = 900

export interface CallOptions {
  limitMs?: number
}

/**
 * The limit of one call: `wait-reply` has its own wait limit plus a margin, `close` and the others a fixed one.
 */
export const limitOf = (command: Command, body: object): number => {
  if (command === 'close') {
    return CLOSE_LIMIT_MS
  }
  if (command === 'wait-reply') {
    const seconds = (body as { timeout?: unknown }).timeout
    return (typeof seconds === 'number' ? seconds : DEFAULT_WAIT_S) * 1000 + WAIT_MARGIN_MS
  }
  return CALL_LIMIT_MS
}

const isCallResult = (value: unknown): value is CallResult =>
  typeof value === 'object' && value !== null && 'exitCode' in value && 'out' in value

/**
 * Sends one call to the control endpoint of a session and returns its result.
 * Waits for the limit of the command (see `limitOf`). Rejects when the endpoint cannot be reached or does not answer in time.
 */
export const callSession = (
  session: SessionFile,
  command: Command,
  body: object,
  { limitMs = limitOf(command, body) }: CallOptions = {},
): Promise<CallResult> =>
  new Promise((resolve, reject) => {
    if (session.endpoint === undefined) {
      reject(new Error('cannot reach the session: it has no endpoint'))
      return
    }
    const req = request(
      `${session.endpoint}/${command}`,
      {
        method: 'POST',
        headers: { authorization: `Bearer ${session.token}`, 'content-type': 'application/json' },
        timeout: limitMs,
      },
      (res) => {
        const chunks: Buffer[] = []
        res.on('data', (chunk: Buffer) => chunks.push(chunk))
        res.on('error', reject)
        res.on('end', () => {
          if (res.statusCode === 403) {
            resolve({ exitCode: 1, out: '', err: `${command}: the session refused the call (status 403)` })
            return
          }
          try {
            const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'))
            if (isCallResult(parsed)) {
              resolve(parsed)
              return
            }
          } catch {
            // Falls through to the error below.
          }
          resolve({
            exitCode: 1,
            out: '',
            err: `${command}: the session answered with status ${String(res.statusCode)}`,
          })
        })
      },
    )
    req.on('timeout', () => {
      req.destroy(new Error(`the session did not answer in the limit of ${String(limitMs / 1000)} s`))
    })
    req.on('error', (error) => {
      reject(error.message.includes('limit of') ? error : new Error(`cannot reach the session: ${error.message}`))
    })
    req.end(JSON.stringify(body))
  })
