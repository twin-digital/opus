import { vi } from 'vitest'
import { fileURLToPath } from 'node:url'
import { scriptProcessOptions } from '../script-process.js'
import { startBridge } from './call-sync.js'
import type { Bridge } from './call-sync.js'

export const FIXTURES = fileURLToPath(new URL('./fixtures/', import.meta.url))
export const ECHO = `${FIXTURES}echo-child.mjs`

export interface Call {
  id?: number
  op?: string
  type?: string
  value?: unknown
  path?: string
  code?: number
  /**
   * For the op `print-line`: the lines to print and to send.
   */
  text?: string
}

export interface Answer {
  id?: number
  value?: unknown
  code?: string
  type?: string
  text?: string
  pid?: number
}

/**
 * True when the process `pid` exists.
 */
export const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/**
 * Waits at most `limitMs` until none of the processes `pids` is alive.
 */
export const untilDead = async (pids: readonly number[], limitMs: number): Promise<void> => {
  // The assertion of the result reports a passed time limit.
  await vi
    .waitFor(
      () => {
        if (pids.some(alive)) {
          throw new Error('not yet')
        }
      },
      { timeout: limitMs, interval: 100 },
    )
    .catch(() => undefined)
}

/**
 * Starts a bridge to a fixture child under the permission model.
 */
export const startFixtureBridge = (
  modulePath = ECHO,
  killAfterMs?: number,
): { bridge: Bridge<Call, Answer>; execArgv: string[] } => {
  const { execArgv, env } = scriptProcessOptions(FIXTURES, { link: false })
  return {
    bridge: startBridge<Call, Answer>({
      modulePath,
      execArgv,
      env,
      ...(killAfterMs === undefined ? {} : { killAfterMs }),
    }),
    execArgv,
  }
}

/**
 * Resolves with the first message of the child with the `type`, rejects after `limitMs`.
 */
export const waitFor = (bridge: Bridge<Call, Answer>, type: string, limitMs = 9000): Promise<Answer> =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      off()
      reject(new Error(`The child sent no ${type} message in ${limitMs} ms.`))
    }, limitMs)
    const off = bridge.onMessage((message) => {
      if (message.type === type) {
        clearTimeout(timer)
        off()
        resolve(message)
      }
    })
  })

/**
 * The bridges and the child process IDs of one test.
 */
export const createSession = () => {
  const pids: number[] = []
  const closers: (() => Promise<void>)[] = []
  return {
    /**
     * Starts a bridge to a fixture child, waits for its `ready` message, and tracks the child PID.
     */
    start: async (modulePath = ECHO, killAfterMs?: number) => {
      const { bridge, execArgv } = startFixtureBridge(modulePath, killAfterMs)
      closers.push(() => bridge.close())
      const ready = await waitFor(bridge, 'ready')
      const pid = ready.pid ?? 0
      pids.push(pid)
      return { bridge, execArgv, pid }
    },
    /**
     * Tracks a process ID that the test did not start through `start`.
     */
    track: (pid: number): void => {
      pids.push(pid)
    },
    /**
     * The tracked processes that are alive.
     */
    alive: (): number[] => pids.filter(alive),
    /**
     * Closes each bridge, then waits until each tracked process is dead.
     */
    cleanup: async (): Promise<number[]> => {
      for (const close of closers.splice(0)) {
        await close()
      }
      await untilDead(pids, 5000)
      return pids.splice(0).filter(alive)
    },
  }
}
