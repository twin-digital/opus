import { Worker } from 'node:worker_threads'
import type { FromProcess, FromWorker, ToProcess } from './messages.js'
import { workerOptions } from './options.js'

const WORKER_FILE = new URL('./worker.js', import.meta.url)

const memoryMb = Number(process.argv[2])
const timeoutMs = Number(process.argv[3])

const stop = (): never => {
  process.kill(process.pid, 'SIGKILL')
  return process.exit(1)
}

// The listener comes first, so a parent that dies at any time ends the process.
process.on('disconnect', stop)
if (!process.connected || process.send === undefined) {
  stop()
}

const send = (message: FromProcess): void => {
  process.send?.(message)
}

let worker: Worker | undefined
let currentId: number | undefined
let timer: NodeJS.Timeout | undefined

const finish = (): void => {
  clearTimeout(timer)
  timer = undefined
  currentId = undefined
}

const startWorker = (): Worker => {
  const created = new Worker(WORKER_FILE, workerOptions(memoryMb))
  created.on('message', (message: FromWorker) => {
    if (message.id !== currentId) {
      return
    }
    if (message.kind === 'result' || message.kind === 'resolved' || message.kind === 'failed') {
      finish()
    }
    send(message)
  })
  created.on('error', (error: NodeJS.ErrnoException) => {
    if (worker === created) {
      worker = undefined
    }
    if (currentId === undefined) {
      return
    }
    const id = currentId
    finish()
    if (error.code === 'ERR_WORKER_OUT_OF_MEMORY') {
      send({ kind: 'limit', id, reason: 'memory' })
    } else {
      send({ kind: 'failed', id, message: error.message })
    }
  })
  created.on('exit', () => {
    if (worker === created) {
      worker = undefined
    }
    if (currentId !== undefined) {
      const id = currentId
      finish()
      send({ kind: 'failed', id, message: 'The worker of the check ended.' })
    }
  })
  return created
}

process.on('message', (message: ToProcess) => {
  if (message.kind === 'check' || message.kind === 'resolve') {
    clearTimeout(timer)
    currentId = message.id
    worker ??= startWorker()
    const { id } = message
    timer = setTimeout(() => {
      const ending = worker
      worker = undefined
      finish()
      send({ kind: 'limit', id, reason: 'time' })
      void ending?.terminate()
    }, timeoutMs)
    worker.postMessage(message)
  } else if (message.id === currentId) {
    worker?.postMessage(message)
  }
})
