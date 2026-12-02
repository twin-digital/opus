// Runs under the options of the code check process. It tries to write, link, start a process, connect, and listen, in
// its main thread and in a worker thread with the options of the worker, and sends the results to its parent.
// Arguments: a JSON text with `workerOptions`, `port`, `target` (a folder), and `source` (a file that exists).
import { fork, spawnSync } from 'node:child_process'
import { linkSync, symlinkSync, writeFileSync } from 'node:fs'
import { connect, createServer } from 'node:net'
import { join } from 'node:path'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'

interface Input {
  readonly workerOptions: object
  readonly port: number
  readonly target: string
  readonly source: string
}

interface Attempt {
  readonly name: string
  readonly outcome: 'refused' | 'allowed'
  readonly code?: string
}

const refusal = (name: string, error: unknown): Attempt => ({
  name,
  outcome: 'refused',
  code: (error as { code?: string }).code ?? String(error),
})

const sync = (name: string, action: () => void): Attempt => {
  try {
    action()
    return { name, outcome: 'allowed' }
  } catch (error) {
    return refusal(name, error)
  }
}

const network = (name: string, start: (settle: (attempt: Attempt) => void) => void): Promise<Attempt> =>
  new Promise((resolve) => {
    try {
      start(resolve)
    } catch (error) {
      resolve(refusal(name, error))
    }
  })

const attempts = async (input: Input): Promise<Attempt[]> => {
  const results: Attempt[] = [
    sync('write', () => {
      writeFileSync(join(input.target, 'written.txt'), 'x')
    }),
    sync('hard link', () => {
      linkSync(input.source, join(input.target, 'hard'))
    }),
    sync('symbolic link', () => {
      symlinkSync(input.source, join(input.target, 'soft'))
    }),
    sync('spawn', () => {
      const result = spawnSync(process.execPath, ['-e', '0'])
      if (result.error) {
        throw result.error
      }
    }),
    sync('fork', () => {
      fork(input.source)
    }),
  ]
  results.push(
    await network('connect', (settle) => {
      const socket = connect({ port: input.port, host: '127.0.0.1' })
      socket.on('connect', () => {
        socket.destroy()
        settle({ name: 'connect', outcome: 'allowed' })
      })
      socket.on('error', (error) => {
        settle(refusal('connect', error))
      })
    }),
    await network('server', (settle) => {
      const server = createServer()
      server.on('listening', () => {
        server.close()
        settle({ name: 'server', outcome: 'allowed' })
      })
      server.on('error', (error) => {
        settle(refusal('server', error))
      })
      // Node.js throws a refusal of `listen` in a later tick.
      process.once('uncaughtException', (error) => {
        settle(refusal('server', error))
      })
      server.listen(0, '127.0.0.1')
    }),
  )
  return results
}

const environment = (): string[] => Object.keys(process.env)

if (isMainThread) {
  const input = JSON.parse(process.argv[2] ?? '{}') as Input
  const main = await attempts(input)
  const worker = await new Promise<{ attempts: Attempt[]; env: string[]; cwd: string }>((resolve, reject) => {
    const thread = new Worker(new URL(import.meta.url), { ...input.workerOptions, workerData: input })
    thread.on('message', resolve)
    thread.on('error', reject)
  })
  process.send?.({ main, env: environment(), cwd: process.cwd(), worker })
  process.disconnect?.()
} else {
  const result = await attempts(workerData as Input)
  parentPort?.postMessage({ attempts: result, env: environment(), cwd: process.cwd() })
}
