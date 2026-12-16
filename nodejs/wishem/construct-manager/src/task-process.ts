import { fork } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { secretValueProblem } from '@thrashplay/wishem-host-nodejs/secret-store'
import {
  ModelCommandError,
  errorText,
  type ModelAnswer,
  type ModelRequest,
  type TaskBytes,
} from '@thrashplay/wishem-scripts'
import type { PackageLink } from '@thrashplay/wishem-scripts/node'
import { NO_MODEL_SERVICE, SECRET_MISSING } from '@thrashplay/wishem-update/run-task'
import type { TaskExecutor, TaskOutcome, TaskRequest } from '@thrashplay/wishem-update'
import { childEnded } from './child-ended.js'
import { startReaper } from './reaper.js'
import { createSecretGuard } from './secret-guard.js'
import type { SecretGuard } from './secret-guard.js'
import { scriptProcessOptions } from './script-process.js'

export { serveTasks } from './task-process-child.js'

const ENTRY_FILE = fileURLToPath(new URL('../dist/task-process-entry.js', import.meta.url))
const DEFAULT_STOP_MS = 5000
// Above the 10 s that the task runner waits for a stopped task with `partial`.
const PARTIAL_STOP_MS = 12_000
const MAX_BYTES = 32 * 1024 * 1024
const STOPPED = 'The task was stopped.'
const GUARD_FAILED_LINE = '[the guard failed]'
const INVALID_OUTCOME = 'The task process sent an outcome that is not valid.'

/**
 * The text of the outcome of a task whose result holds the value of the secret `name`.
 */
export const SECRET_REFUSAL = (name: string): string =>
  `The task result holds the value of the secret "${name}". The result is refused.`

/**
 * The text of the outcome of a task whose result or values the guard cannot check.
 */
export const SECRET_GUARD_FAILED = 'The guard cannot check the task result. The result is refused.'

/**
 * Reads the values of the secrets by name. It has the shape of `SecretStore.get`.
 */
export type SecretReader = (names: readonly string[]) => Promise<Readonly<Record<string, string>>>

/**
 * The messages of the parent to the task process.
 */
export type ToTaskProcess =
  | { t: 'init'; targets: readonly string[] }
  | {
      t: 'run'
      task: number
      request: TaskRequest
      secrets: Readonly<Record<string, string>>
      /**
       * The mark of the criteria of the model host. No value: `none`.
       */
      criteriaMark?: string
    }
  | { t: 'stop'; task: number }
  | { t: 'bytes-answer'; request: number; hash?: string; base64?: string; error?: string }
  | { t: 'model-answer'; request: number; text?: string; tokens?: number; error?: string; kind?: 'command' }

/**
 * The messages of the task process to the parent.
 */
export type FromTaskProcess =
  | { t: 'progress'; task: number; message: string }
  | { t: 'bytes-put'; task: number; request: number; base64: string; mediaType: string }
  | { t: 'bytes-get'; task: number; request: number; hash: string }
  | { t: 'model-ask'; task: number; request: number; model: string; system: string; text: string; images: string[] }
  | { t: 'done'; task: number; outcome: TaskOutcome }

export interface TaskProcessOptions {
  /**
   * The scripts folder. Absent for an entry with its own code.
   */
  folder?: string
  /**
   * The built-in scripts folder that the process loads with `folder`.
   */
  builtInScripts?: string | undefined
  links?: readonly PackageLink[]
  /**
   * The option `slots` of `scriptProcessOptions`.
   */
  slots?: boolean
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
   * The arguments of the entry. Default: the scripts folder and then `builtInScripts`, when there is a scripts folder.
   */
  args?: readonly string[]
  /**
   * Default: the flags of `scriptProcessOptions(folder, { link: false, net: true, builtInScripts })`.
   */
  execArgv?: readonly string[]
  /**
   * Gets each line that the process writes, except the warning of `--allow-net`.
   */
  onLine?: (line: string) => void
  /**
   * Reads the values of the declared secrets of a task. The parent calls it at each run of a task that declares a
   * secret, before it sends the task to the process. Default: gives no value, so such a task fails as missing.
   */
  readSecrets?: SecretReader
  /**
   * The milliseconds that a stopped task has to give `done` before the process is killed. Default 5000. A task with
   * the option `partial` has at least 12 000.
   */
  stopMs?: number
  /**
   * The model service of the tasks. Default: none, so an ask of a task fails with `This host has no model service.`
   */
  model?: TaskModelHost
}

/**
 * The model service that the parent gives to the tasks: the model host of the workbench process.
 */
export interface TaskModelHost {
  readonly criteriaMark: string
  ask(request: ModelRequest, signal?: AbortSignal): Promise<ModelAnswer>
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
   * The number of tasks that run now.
   */
  readonly running: number
  /**
   * Kills the process and resolves when it has ended. Each open task fails.
   */
  close(): Promise<void>
  /**
   * Closes when no task runs.
   */
  closeWhenIdle(): Promise<void>
}

interface OpenTask {
  signal: AbortSignal
  resolve: (outcome: TaskOutcome) => void
  progress: (message: string) => void
  stopTimer: NodeJS.Timeout | undefined
  target: ChildProcess
  partialStopping: boolean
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

/**
 * A value that the guard can mask in each line: a value that the rule of the secret store accepts.
 */
const isUsableValue = (value: unknown): boolean => secretValueProblem(value) === undefined

/**
 * The declared secret names of a request. A request with no mark declares none (the child reports it).
 */
const declaredSecrets = (request: TaskRequest): readonly string[] => {
  try {
    return request.mark.secrets ?? []
  } catch {
    return []
  }
}

/**
 * Whether the task of a request has the option `partial`. A request with no mark has not.
 */
const isPartial = (request: TaskRequest): boolean => {
  try {
    return request.mark.partial === true
  } catch {
    return false
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isCount = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0

/**
 * The `images` member of a success outcome: only two valid counts, or nothing.
 */
const countsOf = (images: unknown): { images?: { run: number; cached: number } } =>
  isRecord(images) && isCount(images.run) && isCount(images.cached) ?
    { images: { run: images.run, cached: images.cached } }
  : {}

/**
 * The outcome of a `done` message after the guard: a refused result, a masked error, or an invalid outcome.
 */
const guardedOutcome = (guard: SecretGuard, outcome: unknown): TaskOutcome => {
  try {
    if (!isRecord(outcome)) {
      return { error: INVALID_OUTCOME }
    }
    if ('error' in outcome) {
      return { error: guard.mask(String(outcome.error)) }
    }
    const name = guard.resultHolds(outcome.result)
    if (name !== undefined) {
      return { error: SECRET_REFUSAL(name) }
    }
    const counts = guard.resultHolds(outcome.images) === undefined ? countsOf(outcome.images) : {}
    return { result: outcome.result as Record<string, unknown>, ...counts }
  } catch {
    return { error: SECRET_GUARD_FAILED }
  }
}

/**
 * The text of a progress message after the mask.
 */
const guardedProgress = (guard: SecretGuard, message: unknown): string => {
  try {
    return guard.mask(typeof message === 'string' ? message : String(message))
  } catch {
    return GUARD_FAILED_LINE
  }
}

/**
 * Starts the parent of a task process. The process starts at the first `execute` and runs until `close`. When it ends,
 * each of its open tasks gets `{ error: 'The task process ended (<exit code or signal>).' }`, and the next task starts a
 * new process. A process with a stopped task with `partial` gets no new task: it ends after its last task.
 * The process reaches the bytes of the parent only through the messages `bytes-put` and `bytes-get`.
 */
export const startTaskProcess = (options: TaskProcessOptions): TaskProcess => {
  const stopMs = options.stopMs ?? DEFAULT_STOP_MS
  const tasks = new Map<number, OpenTask>()
  const guards = new WeakMap<ChildProcess, SecretGuard>()
  let child: ChildProcess | undefined
  // The processes that have not ended, the retired ones also.
  const live = new Map<ChildProcess, Promise<void>>()
  let counter = 0
  let closed = false

  const send = (target: ChildProcess, message: ToTaskProcess): void => {
    if (target.connected) {
      target.send(message, () => undefined)
    }
  }

  const guardOf = (target: ChildProcess): SecretGuard => {
    let guard = guards.get(target)
    if (guard === undefined) {
      guard = createSecretGuard()
      guards.set(target, guard)
    }
    return guard
  }

  /**
   * The text of the refusal when `find` gives the name of a secret, or `undefined`. A throw of `find` refuses.
   */
  const refusalOfBytes = (verb: 'put' | 'get', find: () => string | undefined): string | undefined => {
    try {
      const name = find()
      return name === undefined ? undefined : (
          `The ${verb} holds the value of the secret "${name}". The ${verb} is refused.`
        )
    } catch {
      return `The guard cannot check the bytes. The ${verb} is refused.`
    }
  }

  const answerBytes = async (
    target: ChildProcess,
    guard: SecretGuard,
    message: Record<string, unknown>,
    request: number,
  ): Promise<void> => {
    try {
      if (message.t === 'bytes-put') {
        const { base64, mediaType } = message
        if (typeof base64 !== 'string' || typeof mediaType !== 'string') {
          throw new Error('The put message is not valid. The put is refused.')
        }
        const data = new Uint8Array(Buffer.from(base64, 'base64'))
        if (data.byteLength > MAX_BYTES) {
          throw new Error('The bytes are larger than 32 MiB.')
        }
        const refusal = refusalOfBytes('put', () => guard.bytesHold(data) ?? guard.found(mediaType))
        if (refusal !== undefined) {
          send(target, { t: 'bytes-answer', request, error: refusal })
          return
        }
        const bytes = await options.bytes()
        const hash = await bytes.put(data, mediaType)
        send(target, { t: 'bytes-answer', request, hash })
      } else {
        const { hash } = message
        if (typeof hash !== 'string') {
          throw new Error('The get message is not valid. The get is refused.')
        }
        const refusal = refusalOfBytes('get', () => guard.found(hash))
        if (refusal !== undefined) {
          send(target, { t: 'bytes-answer', request, error: refusal })
          return
        }
        const bytes = await options.bytes()
        const data = await bytes.get(hash)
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

  const answerModel = async (
    target: ChildProcess,
    open: OpenTask,
    message: Record<string, unknown>,
    request: number,
  ): Promise<void> => {
    try {
      const { model, system, text, images } = message
      if (
        options.model === undefined ||
        typeof model !== 'string' ||
        typeof system !== 'string' ||
        typeof text !== 'string' ||
        !Array.isArray(images) ||
        !images.every((image): image is string => typeof image === 'string')
      ) {
        throw new Error(options.model === undefined ? NO_MODEL_SERVICE : 'The ask message is not valid.')
      }
      const answer = await options.model.ask(
        { model, system, text, images: images.map((image) => new Uint8Array(Buffer.from(image, 'base64'))) },
        open.signal,
      )
      send(target, { t: 'model-answer', request, text: answer.text, tokens: answer.tokens })
    } catch (error) {
      send(target, {
        t: 'model-answer',
        request,
        error: errorText(error),
        ...(error instanceof ModelCommandError ? { kind: 'command' as const } : {}),
      })
    }
  }

  const openTasksOf = (target: ChildProcess): OpenTask[] => [...tasks.values()].filter((open) => open.target === target)

  /**
   * Handles one message of the process. It never throws: a message that is not valid is dropped.
   */
  const onMessage = (target: ChildProcess, message: unknown): void => {
    try {
      if (!isRecord(message) || typeof message.task !== 'number') {
        return
      }
      const open = tasks.get(message.task)
      if (open?.target !== target) {
        return
      }
      const guard = guardOf(target)
      switch (message.t) {
        case 'progress':
          open.progress(guardedProgress(guard, message.message))
          break
        case 'done': {
          const outcome = guardedOutcome(guard, message.outcome)
          clearTimeout(open.stopTimer)
          tasks.delete(message.task)
          open.resolve(outcome)
          if (target !== child && !openTasksOf(target).length) {
            kill(target)
          }
          break
        }
        case 'model-ask':
          if (typeof message.request === 'number') {
            void answerModel(target, open, message, message.request)
          }
          break
        case 'bytes-put':
        case 'bytes-get':
          if (typeof message.request === 'number') {
            void answerBytes(target, guard, message, message.request)
          }
          break
      }
    } catch {
      // A message that makes the handler throw is dropped.
    }
  }

  const spawn = (): ChildProcess => {
    // With `execArgv`, the default flags are not made: a bundle cannot find the package.json of this package.
    const flags =
      options.execArgv === undefined ?
        scriptProcessOptions(options.folder, {
          link: false,
          net: true,
          ...(options.builtInScripts === undefined ? {} : { builtInScripts: options.builtInScripts }),
          ...(options.links === undefined ? {} : { links: options.links }),
          ...(options.slots === undefined ? {} : { slots: options.slots }),
        })
      : { execArgv: [...options.execArgv], env: systemEnv() }
    const folders = [options.folder, options.builtInScripts].filter((folder) => folder !== undefined)
    const target = fork(
      options.entry ?? ENTRY_FILE,
      [...(options.args ?? (options.folder === undefined ? [] : folders))],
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
    const guard = guardOf(target)
    const lines = (line: string): void => {
      let text: string
      try {
        text = guard.mask(line)
      } catch {
        text = GUARD_FAILED_LINE
      }
      options.onLine?.(text)
    }
    if (target.stdout) {
      createInterface({ input: target.stdout }).on('line', lines)
    }
    if (target.stderr) {
      createInterface({ input: target.stderr }).on('line', warningFilter(lines))
    }
    target.on('message', (message: unknown) => {
      onMessage(target, message)
    })
    const ended = new Promise<void>((resolve) => {
      let finished = false
      const end = (text: string): void => {
        if (finished) {
          return
        }
        finished = true
        if (child === target) {
          child = undefined
        }
        live.delete(target)
        for (const [id, open] of [...tasks]) {
          if (open.target !== target) {
            continue
          }
          clearTimeout(open.stopTimer)
          tasks.delete(id)
          open.resolve({ error: `The task process ended (${text}).` })
        }
        resolve()
      }
      void childEnded(target).then(({ code, signal }) => {
        end(signal ?? String(code))
      })
      target.on('error', () => {
        target.kill('SIGKILL')
      })
    })
    live.set(target, ended)
    return target
  }

  const kill = (target: ChildProcess): void => {
    target.kill('SIGKILL')
  }

  /**
   * Reads the declared secrets. It gives their values, or the outcome that ends the task.
   */
  const readValues = async (
    names: readonly string[],
    signal: AbortSignal,
  ): Promise<{ values: Readonly<Record<string, string>> } | { outcome: TaskOutcome }> => {
    let onAbort: (() => void) | undefined
    const stopped = new Promise<Readonly<Record<string, string>>>((resolve) => {
      onAbort = () => {
        resolve({})
      }
      signal.addEventListener('abort', onAbort, { once: true })
    })
    try {
      const read: SecretReader = options.readSecrets ?? (() => Promise.resolve({}))
      const values = await Promise.race([read(names), stopped])
      if (signal.aborted) {
        return { outcome: { error: STOPPED } }
      }
      const held = (name: string): unknown => (Object.hasOwn(values, name) ? values[name] : undefined)
      const missing = names.find((name) => held(name) === undefined)
      if (missing !== undefined) {
        return { outcome: { error: SECRET_MISSING(missing) } }
      }
      const unusable = names.find((name) => !isUsableValue(held(name)))
      if (unusable !== undefined) {
        return { outcome: { error: `The secret "${unusable}" has no usable value.` } }
      }
      return { values: Object.fromEntries(names.map((name) => [name, held(name) as string])) }
    } catch (error) {
      return { outcome: { error: errorText(error) } }
    } finally {
      if (onAbort !== undefined) {
        signal.removeEventListener('abort', onAbort)
      }
    }
  }

  const isClosed = (): boolean => closed

  const startOne: TaskExecutor = async (request, signal, progress) => {
    if (closed) {
      return { error: 'The task process is closed.' }
    }
    const names = declaredSecrets(request)
    let secrets: Readonly<Record<string, string>> = {}
    if (names.length > 0) {
      const read = await readValues(names, signal)
      if ('outcome' in read) {
        return read.outcome
      }
      secrets = read.values
      if (isClosed()) {
        return { error: 'The task process is closed.' }
      }
    }
    // The stop timer of a stopping partial task kills its process, so a new task goes to a new one.
    if (child !== undefined && openTasksOf(child).some((open) => open.partialStopping)) {
      child = undefined
    }
    let target: ChildProcess
    try {
      target = child ?? (child = spawn())
    } catch (error) {
      return { error: errorText(error) }
    }
    try {
      guardOf(target).add(secrets)
    } catch {
      return { error: SECRET_GUARD_FAILED }
    }
    const id = ++counter
    return new Promise<TaskOutcome>((resolve) => {
      const open: OpenTask = { signal, resolve, progress, stopTimer: undefined, target, partialStopping: false }
      tasks.set(id, open)
      const wait = isPartial(request) ? Math.max(stopMs, PARTIAL_STOP_MS) : stopMs
      const stop = (): void => {
        if (!tasks.has(id)) {
          return
        }
        open.partialStopping = isPartial(request)
        send(target, { t: 'stop', task: id })
        open.stopTimer = setTimeout(() => {
          kill(target)
        }, wait)
      }
      send(target, {
        t: 'run',
        task: id,
        request,
        secrets,
        ...(options.model === undefined ? {} : { criteriaMark: options.model.criteriaMark }),
      })
      if (signal.aborted) {
        stop()
      } else {
        signal.addEventListener('abort', stop, { once: true })
      }
    })
  }

  let running = 0
  const idleListeners = new Set<() => void>()

  const execute: TaskExecutor = async (request, signal, progress) => {
    running += 1
    try {
      return await startOne(request, signal, progress)
    } finally {
      running -= 1
      if (running === 0) {
        for (const listener of [...idleListeners]) {
          idleListeners.delete(listener)
          listener()
        }
      }
    }
  }

  const close = async (): Promise<void> => {
    closed = true
    const ends = [...live].map(([target, ended]) => {
      kill(target)
      return ended
    })
    await Promise.all(ends)
  }

  const closeWhenIdle = async (): Promise<void> => {
    if (running > 0) {
      await new Promise<void>((resolve) => idleListeners.add(resolve))
    }
    await close()
  }

  return {
    execute,
    get running() {
      return running
    },
    close,
    closeWhenIdle,
  }
}
