import { parentPort } from 'node:worker_threads'
import { resolvePackage, startCheck } from './check-program.js'
import type { FromWorker, ToProcess } from './messages.js'
import type { FileAnswer } from './problems.js'

const MAX_ROUNDS = 1000

const port = parentPort
if (port === null) {
  throw new Error('The code check worker runs in a worker thread.')
}

const waiting = new Map<number, (files: Record<string, FileAnswer>) => void>()

const send = (message: FromWorker): void => {
  port.postMessage(message)
}

const run = async (message: Extract<ToProcess, { kind: 'check' }>): Promise<void> => {
  const { id, request } = message
  try {
    send({ kind: 'started', id })
    const running = startCheck(request)
    for (let round = 0; ; round += 1) {
      const paths = running.needs()
      if (paths.length === 0) {
        break
      }
      if (round >= MAX_ROUNDS) {
        throw new Error('The check asks for too many files.')
      }
      const answered = new Promise<Record<string, FileAnswer>>((resolve) => {
        waiting.set(id, resolve)
      })
      send({ kind: 'need', id, paths })
      running.give(await answered)
    }
    send({ kind: 'result', id, check: running.run() })
  } catch (error) {
    send({ kind: 'failed', id, message: error instanceof Error ? error.message : String(error) })
  } finally {
    waiting.delete(id)
  }
}

const resolve = (message: Extract<ToProcess, { kind: 'resolve' }>): void => {
  const { id, request } = message
  try {
    send({ kind: 'resolved', id, paths: resolvePackage(request) })
  } catch (error) {
    send({ kind: 'failed', id, message: error instanceof Error ? error.message : String(error) })
  }
}

port.on('message', (message: ToProcess) => {
  if (message.kind === 'check') {
    void run(message)
  } else if (message.kind === 'resolve') {
    resolve(message)
  } else {
    waiting.get(message.id)?.(message.files)
  }
})
