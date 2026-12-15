import type { Id } from '@thrashplay/wishem-core'
import type { Hub, HubEvent, Port } from '@thrashplay/wishem-hub'
import { errorText, type TaskSignal } from '@thrashplay/wishem-scripts'
import {
  TASK_RUNNER_ID,
  TASKS_ID,
  TASKS_INTERRUPT,
  TASKS_PROGRESS,
  TASKS_RESULT,
  TASKS_STOP,
  UPDATE_ID,
} from './names.js'
import type { TaskEntry, TasksPart, UpdatePart } from './part.js'
import type { TaskOutcome, TaskRequest } from './run-task.js'
import { TASK_STOPPED } from './tasks.js'

export type { TaskOutcome, TaskRequest } from './run-task.js'

export { TASK_RUNNER_ID } from './names.js'
export const TASK_RUNNER_READER_ID = 'task-runner-reader'

// The package has neither DOM types nor Node.js types. Each runtime that runs a task has these globals.
declare const AbortController: new () => { readonly signal: TaskSignal; abort: () => void }
declare const setTimeout: (run: () => void, ms: number) => unknown
declare const clearTimeout: (timer: unknown) => void

const REWIND = 'hub/rewind'
const BYTES_ADD = 'bytes/add'
const PROGRESS_LIMIT = 200
/**
 * The time that a task with `partial` has to return after a stop or its time limit.
 */
const STOP_WAIT_MS = 10_000

/**
 * Runs the code of a task. It resolves the outcome, and never needs to reject.
 */
export type TaskExecutor = (
  request: TaskRequest,
  signal: TaskSignal,
  progress: (message: string) => void,
) => Promise<TaskOutcome>

export interface TaskRunnerOptions {
  execute: TaskExecutor
  /**
   * Gets the lines `the task <event> of <component> started`, `... ended`, and `... failed: <error>`.
   * Each run gets one of the last two lines. It shows the outcome that the hub applied for the result of the run.
   * A run that called `eachImage` ends with `... ended (eachImage: <run> run, <cached> from the cache)`.
   */
  onLine?: (line: string) => void
  /**
   * The period of the progress throttle in milliseconds. Default 1000.
   */
  progressMs?: number
  /**
   * Starts a timer and gives the function that cancels it. Default: `setTimeout`.
   */
  setTimer?: (ms: number, run: () => void) => () => void
}

/**
 * The payload of `bytes/add`.
 */
export interface BytesAddPayload {
  hash: string
  mediaType: string
  size: number
  width?: number
  height?: number
}

export interface TaskRunner {
  /**
   * Submits `bytes/add` from the port `task-runner`. It resolves after the hub applies it, and rejects when the hub refuses it.
   */
  addBytes(payload: BytesAddPayload): Promise<void>
  /**
   * Aborts each running task, and closes the ports.
   */
  close(): void
}

/**
 * One running task.
 */
interface Run {
  readonly component: Id
  readonly seq: number
  readonly controller: { readonly signal: TaskSignal; abort: () => void }
  live: boolean
  /**
   * The error of a run that is stopping and gives no result. No value: the run is not stopping.
   */
  stopError: string | undefined
  /**
   * Cancels the timer of the time limit, or of the wait of a stopping run.
   */
  cancelLimit: () => void
  cancelCooldown: () => void
  /**
   * True from a sent progress message until the cooldown timer ends.
   */
  cooling: boolean
  /**
   * The waiting message.
   */
  pending: string | undefined
  /**
   * The last sent message.
   */
  sent: string | null
}

const defaultTimer = (ms: number, run: () => void): (() => void) => {
  const timer = setTimeout(run, ms)
  return () => {
    clearTimeout(timer)
  }
}

const none = (): void => undefined

const reportKey = (component: Id, seq: number) => `${component}:${String(seq)}`

/**
 * Attaches the input subsystem `task-runner` and the output subsystem `task-runner-reader`. Attach it before
 * `attachScripts`, so it sees the `applied` event of `update/start`.
 *
 * For each applied input that is not a rewind, the runner starts each `working` entry whose `seq` is the sequence
 * number of that input, and sends `tasks/result` for its outcome, with the `path` of the entry. After a rewind, it
 * aborts each task whose entry is not `working` with its `seq`, and sends `tasks/interrupt` for each `working` entry
 * that it does not run. At the attach, it sends `tasks/interrupt` for each `working` entry of the state. Such an entry
 * comes from a record.
 *
 * The time limit of a task ends it with no writes. For a task with `partial`, the runner sends `tasks/stop` at the time
 * limit. When an entry gets `stopping`, the runner aborts the task and waits 10 seconds for its result. An error, or no
 * result in that time, ends the task with the error of the stop or of the time limit.
 */
export const attachTaskRunner = (hub: Pick<Hub, 'attach'>, options: TaskRunnerOptions): TaskRunner => {
  const input: Port = hub.attach({ id: TASK_RUNNER_ID, kind: 'input' })
  const reader: Port = hub.attach({ id: TASK_RUNNER_READER_ID, kind: 'output' })
  const { execute } = options
  const print = options.onLine ?? none
  const progressMs = options.progressMs ?? 1000
  const setTimer = options.setTimer ?? defaultTimer
  const runs = new Map<Id, Run>()
  const interrupting = new Set<string>()
  /**
   * The label and the line suffix of each run that waits for the applied outcome of its result.
   */
  const reports = new Map<string, { label: string; counts: string }>()
  let closed = false

  const entries = (): TasksPart => (reader.read()[TASKS_ID] ?? {}) as TasksPart

  const send = (type: string, payload: unknown) => input.submit({ type, payload }).then(none, none)

  const finish = (run: Run) => {
    run.live = false
    run.cancelLimit()
    run.cancelCooldown()
    run.pending = undefined
    if (runs.get(run.component) === run) {
      runs.delete(run.component)
    }
  }

  const abort = (run: Run) => {
    finish(run)
    run.controller.abort()
  }

  const end = (run: Run, outcome: TaskOutcome, entry: TaskEntry) => {
    if (!run.live) {
      return
    }
    finish(run)
    const given = run.stopError !== undefined && 'error' in outcome ? { error: run.stopError } : outcome
    const key = reportKey(run.component, run.seq)
    const images = 'error' in given ? undefined : given.images
    reports.set(key, {
      label: `the task ${entry.event?.type ?? ''} of ${run.component}`,
      counts:
        images === undefined ? '' : ` (eachImage: ${String(images.run)} run, ${String(images.cached)} from the cache)`,
    })
    void input
      .submit({
        type: TASKS_RESULT,
        payload: {
          component: run.component,
          seq: run.seq,
          path: entry.path,
          ...('error' in given ? { error: given.error } : {}),
          ...('result' in given && given.result !== undefined ? { result: given.result } : {}),
        },
      })
      .then((sent) => {
        const label = reports.get(key)?.label
        if (label !== undefined) {
          reports.delete(key)
          const reason = sent.ok ? '' : sent.problems.map((problem) => problem.message).join('; ') || sent.reason
          print(`${label} failed: ${reason}`)
        }
      }, none)
  }

  /**
   * Prints the one line of a run from the outcome that the hub applied.
   */
  const report = (state: Record<string, unknown>, payload: unknown) => {
    const { component, seq } = (payload ?? {}) as { component?: Id; seq?: number }
    if (component === undefined || seq === undefined) {
      return
    }
    const key = reportKey(component, seq)
    const waiting = reports.get(key)
    const outcome = (state[UPDATE_ID] as UpdatePart | undefined)?.taskResult
    if (waiting === undefined || outcome?.component !== component || outcome.seq !== seq) {
      return
    }
    reports.delete(key)
    const { label, counts } = waiting
    print(outcome.error === null ? `${label} ended${counts}` : `${label} failed: ${outcome.error}`)
  }

  const flush = (run: Run) => {
    const message = run.pending
    run.pending = undefined
    if (message === undefined || message === run.sent) {
      return
    }
    run.sent = message
    void send(TASKS_PROGRESS, { component: run.component, seq: run.seq, message })
    run.cooling = true
    run.cancelCooldown = setTimer(progressMs, () => {
      run.cooling = false
      if (run.live) {
        flush(run)
      }
    })
  }

  const timeLimitError = (entry: TaskEntry) => `The task did not end in ${String(entry.timeLimit)} seconds.`

  const beginStop = (run: Run, entry: TaskEntry, error: string) => {
    run.stopError = error
    run.cancelLimit()
    run.cancelLimit = setTimer(STOP_WAIT_MS, () => {
      end(run, { error }, entry)
    })
    run.controller.abort()
  }

  const start = (component: Id, entry: TaskEntry) => {
    const run: Run = {
      component,
      seq: entry.seq,
      controller: new AbortController(),
      live: true,
      stopError: undefined,
      cancelLimit: none,
      cancelCooldown: none,
      cooling: false,
      pending: undefined,
      sent: entry.progress,
    }
    runs.set(component, run)
    const label = `the task ${entry.event?.type ?? ''} of ${component}`
    print(`${label} started`)
    run.cancelLimit = setTimer(entry.timeLimit * 1000, () => {
      if (!run.live) {
        return
      }
      if (entry.partial === true) {
        void send(TASKS_STOP, { component })
        return
      }
      run.controller.abort()
      end(run, { error: timeLimitError(entry) }, entry)
    })
    const progress = (message: unknown) => {
      if (!run.live) {
        return
      }
      try {
        run.pending = String(message).slice(0, PROGRESS_LIMIT)
      } catch {
        return
      }
      if (!run.cooling) {
        flush(run)
      }
    }
    let outcome: Promise<TaskOutcome>
    try {
      outcome = execute({ component, mark: entry, state: reader.read() }, run.controller.signal, progress)
    } catch (error) {
      outcome = Promise.reject(error instanceof Error ? error : new Error(errorText(error)))
    }
    outcome.then(
      (value) => {
        end(run, value, entry)
      },
      (error: unknown) => {
        end(run, { error: errorText(error) }, entry)
      },
    )
  }

  /**
   * Aborts each run whose entry is not `working` with its `seq`, and each stopping run whose entry is not `stopping`.
   */
  const abortStale = (state: TasksPart) => {
    for (const run of [...runs.values()]) {
      const entry = state[run.component] as TaskEntry | undefined
      const rewound = run.stopError !== undefined && entry?.stopping !== true
      if (entry?.status !== 'working' || entry.seq !== run.seq || rewound) {
        abort(run)
      }
    }
  }

  /**
   * Begins the wait of each run whose entry got `stopping` at the input of `source`.
   */
  const stopMarked = (state: TasksPart, source: string) => {
    for (const run of [...runs.values()]) {
      const entry = state[run.component] as TaskEntry | undefined
      if (entry?.stopping === true && run.stopError === undefined) {
        // Only the time limit makes the runner send tasks/stop.
        beginStop(run, entry, source === TASK_RUNNER_ID ? timeLimitError(entry) : TASK_STOPPED)
      }
    }
  }

  const interruptOnce = (component: Id, seq: number) => {
    const key = `${component}:${String(seq)}`
    if (!interrupting.has(key)) {
      interrupting.add(key)
      void send(TASKS_INTERRUPT, { component, seq }).then(() => interrupting.delete(key))
    }
  }

  const interruptWorking = (once: boolean) => {
    for (const [component, entry] of Object.entries(entries())) {
      if (entry.status === 'working' && runs.get(component)?.seq !== entry.seq) {
        if (once) {
          interruptOnce(component, entry.seq)
        } else {
          void send(TASKS_INTERRUPT, { component, seq: entry.seq })
        }
      }
    }
  }

  const unsubscribe = reader.subscribe((event: HubEvent) => {
    if (closed) {
      return
    }
    if (event.type === 'started') {
      interruptWorking(false)
    } else if (event.type === 'stopping') {
      for (const run of [...runs.values()]) {
        abort(run)
      }
    } else {
      if (event.input.type === TASKS_RESULT) {
        report(reader.read(), event.input.payload)
      }
      const state = entries()
      abortStale(state)
      stopMarked(state, event.input.source)
      if (event.input.type === REWIND) {
        interruptWorking(true)
        return
      }
      for (const [component, entry] of Object.entries(state)) {
        if (entry.status === 'working' && entry.seq === event.input.seq && !runs.has(component)) {
          start(component, entry)
        }
      }
    }
  })

  interruptWorking(false)

  return {
    addBytes: async (payload) => {
      const result = await input.submit({ type: BYTES_ADD, payload })
      if (!result.ok) {
        throw new Error(result.problems.map((problem) => problem.message).join('; ') || result.reason)
      }
    },
    close: () => {
      closed = true
      unsubscribe()
      for (const run of [...runs.values()]) {
        abort(run)
      }
      input.close()
      reader.close()
    },
  }
}
