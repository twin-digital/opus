import { execFileSync } from 'node:child_process'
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
}

export interface Answer {
  id?: number
  value?: unknown
  code?: string
  type?: string
  text?: string
}

/** The process IDs of the fixture children that are alive. */
export const children = (): number[] => {
  try {
    return execFileSync('pgrep', ['-f', FIXTURES], { encoding: 'utf8' })
      .split('\n')
      .filter((line) => line !== '')
      .map(Number)
      .filter((pid) => pid !== process.pid)
  } catch {
    return []
  }
}

/** Waits at most `limitMs` until no fixture child is alive. */
export const untilNoChildren = async (limitMs: number): Promise<void> => {
  const end = Date.now() + limitMs
  while (children().length > 0 && Date.now() < end) {
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
}

/** Starts a bridge to a fixture child under the permission model. */
export const startFixtureBridge = (modulePath = ECHO): { bridge: Bridge<Call, Answer>; execArgv: string[] } => {
  const { execArgv, env } = scriptProcessOptions(FIXTURES, { link: false })
  return { bridge: startBridge<Call, Answer>({ modulePath, execArgv, env }), execArgv }
}

/** Resolves with the first message of the child with the `type`, rejects after `limitMs`. */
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
