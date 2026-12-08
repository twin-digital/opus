import { fork } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { errorText, type TaskBytes } from '@thrashplay/wishem-scripts'
import type { PackageLink } from '@thrashplay/wishem-scripts/node'
import type { TaskExecutor, TaskOutcome, TaskRequest } from '@thrashplay/wishem-update'
import { startReaper } from './reaper.js'
import { scriptProcessOptions } from './script-process.js'

export { serveTasks } from './task-process-child.js'

const ENTRY_FILE = fileURLToPath(new URL('../dist/task-process-entry.js', import.meta.url))
const DEFAULT_STOP_MS = 5000
const MAX_BYTES = 32 * 1024 * 1024

/**
 * The messages of the parent to the task process.
 */
export type ToTaskProcess =
  | { t: 'init'; targets: readonly string[] }
  | { t: 'run'; task: number; request: TaskRequest }
  | { t: 'stop'; task: number }
  | { t: 'bytes-answer'; request: number; hash?: string; base64?: string; error?: string }

/**
 * The messages of the task process to the parent.
 */
export type FromTaskProcess =
  | { t: 'progress'; task: number; message: string }
  | { t: 'bytes-put'; task: number; request: number; base64: string; mediaType: string }
  | { t: 'bytes-get'; task: number; request: number; hash: string }
  | { t: 'done'; task: number; outcome: TaskOutcome }

export interface TaskProcessOptions {
  /**
   * The scripts folder. Absent for an entry with its own code.
   */
  folder?: string
  links?: readonly PackageLink[]
  /**
   * The IDs of the target stores of the construct. The process gives them to `runTask`. Default: none.
   */
  targets?: readonly string[]
  /**
   * The byte services of the place of the parent.
   */
  bytes: () => Promise<TaskBytes>
  /**
   * The file that the process runs. Default: the task process entry of construct-manager.
   */
  entry?: string
  /**
   * The arguments of the entry. Default: the scripts folder, when there is one.
   */
  args?: readonly string[]
  /**
   * Default: the flags of `scriptProcessOptions(folder, { link: false, net: true })`.
   */
  execArgv?: readonly string[]
  /**
   * Gets each line that the process writes, except the warning of `--allow-net`.
   */
  onLine?: (line: string) => void
  /**
   * The milliseconds that a stopped task has to give `done` before the process is killed. Default 5000.
   */
  stopMs?: number
}

/**
 * A task process that starts at its first task.
 */
export interface TaskProcess {
  /**
   * Runs a task in the process. It starts the process at the first call and never rejects.
   */
  execute: TaskExecutor
  /**
   * Kills the process and resolves when it has ended. Each open task fails.
   */
  close(): Promise<void>
}

interface OpenTask {
  resolve: (outcome: TaskOutcome) => void
  progress: (message: string) => void
  stopTimer: NodeJS.Timeout | undefined
}

const WARNING = 'ExperimentalWarning: The flag --allow-net is under experimental phase'
const WARNING_HINT = '(Use `node --trace-warnings'

/**
 * A filter that drops the warning of `--allow-net` and its hint line, and passes each other line.
 */
const warningFilter = (pass: (line: string) => void): ((line: string) => void) => {
  let hint = false
  return (line) => {
    const afterWarning = hint
    hint = false
    if (line.includes(WARNING)) {
      hint = true
    } else if (!(afterWarning && line.startsWith(WARNING_HINT))) {
      pass(line)
    }
  }
}

/**
 * The environment of a task process with its own flags: empty, or only `SystemRoot` on Windows.
 */
const systemEnv = (): Record<string, string> =>
  process.platform === 'win32' && process.env.SystemRoot !== undefined ? { SystemRoot: process.env.SystemRoot } : {}

const normalized = (outcome: TaskOutcome): TaskOutcome =>
  'error' in outcome ? { error: outcome.error } : { result: outcome.result }

/**
 * Starts the parent of a task process. The process starts at the first `execute` and runs until `close`. When it ends,
 * each open task gets `{ error: 'The task process ended (<exit code or signal>).' }`, and the next task starts a new process.
 * The process reaches the bytes of the parent only through the messages `bytes-put` and `bytes-get`.
 */
export const startTaskProcess = (options: TaskProcessOptions): TaskProcess => {
  const stopMs = options.stopMs ?? DEFAULT_STOP_MS
  const tasks = new Map<number, OpenTask>()
  let child: ChildProcess | undefined
  let ended: Promise<void> = Promise.resolve()
  let counter = 0
  let closed = false

  const send = (target: ChildProcess, message: ToTaskProcess): void => {
    if (target.connected) {
      target.send(message, () => undefined)
    }
  }

  const answerBytes = async (target: ChildProcess, message: FromTaskProcess): Promise<void> => {
    if (message.t !== 'bytes-put' && message.t !== 'bytes-get') {
      return
    }
    const { request } = message
    try {
      if (message.t === 'bytes-put') {
        const data = new Uint8Array(Buffer.from(message.base64, 'base64'))
        if (data.byteLength > MAX_BYTES) {
          throw new Error('The bytes are larger than 32 MiB.')
        }
        const bytes = await options.bytes()
        const hash = await bytes.put(data, message.mediaType)
        send(target, { t: 'bytes-answer', request, hash })
      } else {
        const bytes = await options.bytes()
        const data = await bytes.get(message.hash)
        send(target, {
          t: 'bytes-answer',
          request,
          ...(data === undefined ? {} : { base64: Buffer.from(data).toString('base64') }),
        })
      }
    } catch (error) {
      send(target, { t: 'bytes-answer', request, error: errorText(error) })
    }
  }

  const onMessage = (target: ChildProcess, message: FromTaskProcess): void => {
    const open = tasks.get(message.task)
    if (open === undefined) {
      return
    }
    switch (message.t) {
      case 'progress':
        open.progress(message.message)
        break
      case 'done':
        clearTimeout(open.stopTimer)
        tasks.delete(message.task)
        open.resolve(normalized(message.outcome))
        break
      default:
        void answerBytes(target, message)
    }
  }

  const spawn = (): ChildProcess => {
    // With `execArgv`, the default flags are not made: a bundle cannot find the package.json of this package.
    const flags =
      options.execArgv === undefined ?
        scriptProcessOptions(options.folder, {
          link: false,
          net: true,
          ...(options.links === undefined ? {} : { links: options.links }),
        })
      : { execArgv: [...options.execArgv], env: systemEnv() }
    const target = fork(
      options.entry ?? ENTRY_FILE,
      [...(options.args ?? (options.folder === undefined ? [] : [options.folder]))],
      {
        execArgv: flags.execArgv,
        env: flags.env,
        stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
        serialization: 'json',
      },
    )
    startReaper(target.pid)
    if (options.targets !== undefined) {
      send(target, { t: 'init', targets: options.targets })
    }
    const lines = (line: string): void => {
      options.onLine?.(line)
    }
    if (target.stdout) {
      createInterface({ input: target.stdout }).on('line', lines)
    }
    if (target.stderr) {
      createInterface({ input: target.stderr }).on('line', warningFilter(lines))
    }
    target.on('message', (message: FromTaskProcess) => {
      onMessage(target, message)
    })
    ended = new Promise<void>((resolve) => {
      let finished = false
      const end = (text: string): void => {
        if (finished) {
          return
        }
        finished = true
        if (child === target) {
          child = undefined
        }
        for (const [id, open] of [...tasks]) {
          clearTimeout(open.stopTimer)
          tasks.delete(id)
          open.resolve({ error: `The task process ended (${text}).` })
        }
        resolve()
      }
      target.once('close', (code, signal) => {
        end(signal ?? String(code))
      })
      target.on('error', () => {
        target.kill('SIGKILL')
      })
    })
    return target
  }

  const kill = (target: ChildProcess): void => {
    target.kill('SIGKILL')
  }

  const execute: TaskExecutor = (request, signal, progress) => {
    if (closed) {
      return Promise.resolve({ error: 'The task process is closed.' })
    }
    let target: ChildProcess
    try {
      target = child ?? (child = spawn())
    } catch (error) {
      return Promise.resolve({ error: errorText(error) })
    }
    const id = ++counter
    return new Promise<TaskOutcome>((resolve) => {
      const open: OpenTask = { resolve, progress, stopTimer: undefined }
      tasks.set(id, open)
      const stop = (): void => {
        if (!tasks.has(id)) {
          return
        }
        send(target, { t: 'stop', task: id })
        open.stopTimer = setTimeout(() => {
          kill(target)
        }, stopMs)
      }
      send(target, { t: 'run', task: id, request })
      if (signal.aborted) {
        stop()
      } else {
        signal.addEventListener('abort', stop, { once: true })
      }
    })
  }

  const close = async (): Promise<void> => {
    closed = true
    if (child !== undefined) {
      kill(child)
    }
    await ended
  }

  return { execute, close }
}
