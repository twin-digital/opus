import { fork } from 'node:child_process'
import { createInterface } from 'node:readline'
import type { Readable } from 'node:stream'
import { workerData } from 'node:worker_threads'
import { startReaper } from '../reaper.js'
import type { FromWorker, ToWorker, WorkerInput } from './call-sync.js'

const input = workerData as WorkerInput
const { port, flag } = input

/** Posts a message to the thread that started the bridge, and wakes its wait. */
const emit = (message: FromWorker): void => {
  port.postMessage(message)
  Atomics.add(flag, 0, 1)
  Atomics.notify(flag, 0)
}

const child = fork(input.modulePath, [], {
  execArgv: [...input.execArgv],
  env: input.env,
  stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
  serialization: 'json',
})
startReaper(child.pid)

const pending = new Set<number>()
let exited = false
const exit = new Promise<void>((resolve) => {
  child.once('close', (code, signal) => {
    exited = true
    emit({ kind: 'ended', code, signal })
    resolve()
  })
})
child.on('error', () => undefined)

const lines = (stream: Readable | null): void => {
  if (stream === null) {
    return
  }
  createInterface({ input: stream }).on('line', (text) => {
    emit({ kind: 'message', message: { type: 'line', text } })
  })
}
lines(child.stdout)
lines(child.stderr)

child.on('message', (message: unknown) => {
  const id = (message as { id?: unknown } | null)?.id
  if (typeof id === 'number') {
    if (pending.delete(id)) {
      emit({ kind: 'reply', reply: message })
    }
    return
  }
  emit({ kind: 'message', message })
})

const send = (message: unknown): void => {
  if (!exited && child.connected) {
    child.send(message as never, () => undefined)
  }
}

port.on('message', (message: ToWorker) => {
  switch (message.kind) {
    case 'call':
      pending.add(message.id)
      send(message.request)
      break
    case 'post':
      send(message.message)
      break
    case 'close':
      if (!exited) {
        child.kill('SIGKILL')
      }
      void exit.then(() => {
        port.close()
      })
      break
  }
})
