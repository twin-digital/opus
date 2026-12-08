// @vitest-environment node
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createServer } from 'node:net'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * The start of the server takes about 0.7 seconds locally. Each limit is at least 18 times the local
 * time of its wait. The test has 3 waits (START_MS, ANSWER_MS, and EXIT_MS, 270 seconds), so its limit is 300 seconds.
 */
const START_MS = 120_000
const ANSWER_MS = 30_000
const EXIT_MS = 120_000
const TEST_MS = 300_000

const root = resolve(import.meta.dirname, '..')

const freePort = () =>
  new Promise<number>((resolvePort, reject) => {
    const server = createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as { port: number }
      server.close(() => {
        resolvePort(port)
      })
    })
  })

const within = <T>(name: string, promise: Promise<T>, ms: number): Promise<T> =>
  new Promise<T>((resolveValue, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timeout of ${String(ms)} ms while waiting for: ${name}`))
    }, ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolveValue(value)
      },
      (error: unknown) => {
        clearTimeout(timer)
        reject(error instanceof Error ? error : new Error(String(error)))
      },
    )
  })

interface Answer {
  folders: Record<'model' | 'product' | 'scripts' | 'views', string>
  requests: unknown[]
}

describe('e2e-server --wish-box as a process', () => {
  // eslint-disable-next-line wishem/limits-fit-timeout -- the two ANSWER_MS limits are on one fetch, at the same time
  it(
    'answers /__wish-requests, makes its folders, and removes them when it stops',
    async () => {
      const port = await freePort()
      const child = spawn(process.execPath, ['scripts/e2e-server.ts', '--wish-box', '--port', String(port)], {
        cwd: root,
        detached: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      })
      let output = ''
      const started = new Promise<void>((resolveStart, reject) => {
        child.stdout.on('data', (chunk: Buffer) => {
          output += chunk.toString()
          if (output.includes('wishem: workbench at ')) {
            resolveStart()
          }
        })
        child.stderr.on('data', (chunk: Buffer) => {
          output += chunk.toString()
        })
        child.once('exit', () => {
          reject(new Error(`The server ended before it started:\n${output}`))
        })
      })
      const exited = new Promise<number | null>((resolveExit) => {
        child.once('exit', (code) => {
          resolveExit(code)
        })
      })
      exited.catch(() => undefined)
      try {
        await within('the start line of the server', started, START_MS)
        const response = await within(
          'the answer of /__wish-requests',
          fetch(`http://127.0.0.1:${String(port)}/__wish-requests`, { signal: AbortSignal.timeout(ANSWER_MS) }),
          ANSWER_MS,
        )
        const answer = (await response.json()) as Answer
        expect(answer.requests).toEqual([])
        const folders = Object.values(answer.folders)
        expect(folders).toHaveLength(4)
        for (const folder of folders) {
          expect(existsSync(folder)).toBe(true)
        }
        child.kill('SIGTERM')
        expect(await within('the exit of the server', exited, EXIT_MS)).toBe(0)
        for (const folder of folders) {
          expect(existsSync(folder)).toBe(false)
        }
      } finally {
        try {
          process.kill(-(child.pid ?? 0), 'SIGKILL')
        } catch {
          // The process group is gone.
        }
      }
    },
    TEST_MS,
  )
})
