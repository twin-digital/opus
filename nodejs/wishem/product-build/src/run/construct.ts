// The entry of construct.mjs, the construct process. `run.mjs` starts it with the flags of the permission model.
// It runs the hub, the subsystems, the clock, and the scripts, serves the page and the link, and sends `listening`.
// The first lines register the signal listeners and load only `script-errors`, so that a signal during the start is not lost.
// `--tasks` runs the task process of the build: it loads the scripts and runs their tasks for `run.mjs`.
import { parseArgs } from 'node:util'
import { handleScriptErrors, inScript } from '@thrashplay/wishem-scripts/script-errors'
import type { TaskExecutor } from '@thrashplay/wishem-update'
import type { ProductProcess } from './product-process.js'
import type { TaskBytesStore } from './task-bytes.js'

const say = (line: string) => {
  console.log(line)
}

const complain = (line: string) => {
  console.error(line)
}

// `--tasks` sets the mask of its secret guard.
let mask = (text: string): string => text

handleScriptErrors(
  (line) => {
    complain(`wishem: ${line}`)
  },
  (text) => mask(text),
)

const tasksMode = process.argv.includes('--tasks')
let product: ProductProcess | undefined
let stopRequested = false
let ending = false

const finish = (code: number) => {
  if (ending) {
    return
  }
  ending = true
  const closing = product === undefined ? Promise.resolve() : product.close()
  closing.then(
    () => process.exit(code),
    (error: unknown) => {
      complain(`wishem: cannot stop: ${error instanceof Error ? error.message : String(error)}`)
      process.exit(1)
    },
  )
}

const stop = () => {
  stopRequested = true
  if (tasksMode) {
    process.exit(0)
  }
  if (product !== undefined) {
    finish(0)
  }
}

process.on('SIGINT', stop)
process.on('SIGTERM', stop)
// The IPC channel closes when run.mjs ends, also after SIGKILL.
process.on('disconnect', stop)

/**
 * The `stack` string of a thrown value, or an empty string when it is no string or its read throws.
 */
const stackOf = (error: unknown): string => {
  try {
    const { stack } = error as { stack?: unknown }
    return typeof stack === 'string' ? stack : ''
  } catch {
    return ''
  }
}

/**
 * Sends `message` over the IPC channel, when there is one, and resolves after the callback of `process.send`.
 */
const sendMessage = (message: object): Promise<void> =>
  new Promise((resolve) => {
    if (process.send === undefined) {
      resolve()
      return
    }
    process.send(message, () => {
      resolve()
    })
  })

/**
 * `--check`: loads and checks the scripts, reports, and ends, also when a package keeps the event loop alive.
 */
const checkLoad = async (): Promise<never> => {
  try {
    const { load } = await import('./product-scripts.js')
    const { checkScripts } = await import('@thrashplay/wishem-scripts')
    const sources = await load(inScript)
    checkScripts(sources, { inScript: (source, body) => inScript(source.scope ?? source, body) })
  } catch (error) {
    const { errorText } = await import('@thrashplay/wishem-scripts')
    const text = errorText(error)
    await sendMessage({ type: 'load-failed', text, stack: stackOf(error) })
    complain(`wishem: the scripts of the build cannot be loaded: ${text}`)
    return process.exit(1)
  }
  await sendMessage({ type: 'loaded' })
  say('wishem: the scripts of the build are loaded')
  return process.exit(0)
}

/**
 * `--tasks`: serves the tasks of the scripts of the build over the IPC channel of `run.mjs`. It starts no product construct
 * and listens on no port.
 */
const serveTaskProcess = async (): Promise<void> => {
  const { load } = await import('./product-scripts.js')
  const { checkScripts } = await import('@thrashplay/wishem-scripts')
  const { serveTasks } = await import('@thrashplay/wishem-construct-manager/task-process')
  const { createSecretGuard } = await import('@thrashplay/wishem-construct-manager/secret-guard')
  const guard = createSecretGuard()
  mask = (text) => guard.mask(text)
  serveTasks(
    async () => ({
      scripts: checkScripts(await load(inScript), {
        inScript: (source, body) => inScript(source.scope ?? source, body),
      }),
      digests: {},
      digest: '',
    }),
    guard,
  )
}

const main = async () => {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      port: { type: 'string' },
      paused: { type: 'boolean' },
      godot: { type: 'boolean' },
      check: { type: 'boolean' },
      tasks: { type: 'boolean' },
    },
  })
  const port = values.port === undefined ? undefined : Number(values.port)

  if (values.check === true) {
    return checkLoad()
  }
  if (values.tasks === true) {
    return serveTaskProcess()
  }

  const { startProductProcess } = await import('./product-process.js')
  const { load } = await import('./product-scripts.js')
  const sources = await load(inScript)
  const { checkScripts, ScriptError, taskNames } = await import('@thrashplay/wishem-scripts')
  const { ModelError } = await import('@thrashplay/wishem-core')
  const { formatProblem } = await import('@thrashplay/wishem-host-nodejs/format')

  let scripts
  try {
    scripts = checkScripts(sources, { inScript: (source, body) => inScript(source.scope ?? source, body) })
  } catch (error) {
    if (!(error instanceof ScriptError)) {
      throw error
    }
    complain(`wishem: the product scripts are not correct: ${error.message}`)
    return process.exit(1)
  }

  // A build with a task sends the tasks to `run.mjs`, which runs them in the task process.
  let tasks: { execute: TaskExecutor; taskBytes: TaskBytesStore } | undefined
  if (scripts.some((script) => taskNames(script).length > 0)) {
    const { createTaskCalls } = await import('@thrashplay/wishem-construct-manager/process-bytes')
    const { createTaskBytes } = await import('./task-bytes.js')
    const calls = createTaskCalls({ send: sendMessage })
    const taskBytes = createTaskBytes()
    process.on('message', (message: unknown) => {
      calls.message(message)
      void taskBytes.answer(message).then((answer) => (answer === undefined ? undefined : sendMessage(answer)))
    })
    tasks = { execute: calls.execute, taskBytes }
  }

  try {
    const started = await startProductProcess({
      root: import.meta.dirname,
      ...(port === undefined ? {} : { port }),
      paused: values.paused === true,
      godot: values.godot === true,
      scripts,
      ...tasks,
      log: say,
    })
    product = started
    if (stopRequested) {
      finish(0)
      return
    }
    process.send?.({ type: 'listening', linkUrl: started.linkUrl })
  } catch (error) {
    if (stopRequested) {
      process.exit(0)
    }
    if (error instanceof ModelError) {
      error.problems.forEach((problem) => {
        complain(formatProblem(problem))
      })
      complain('wishem: the model is not correct, so the product did not start')
    } else if ((error as NodeJS.ErrnoException).code === 'EADDRINUSE') {
      complain(`wishem: port ${String(port ?? 4770)} is in use`)
    } else {
      complain(`wishem: ${error instanceof Error ? error.message : String(error)}`)
    }
    process.exit(1)
  }
}

await main()
