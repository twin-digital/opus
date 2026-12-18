// The entry of run.mjs, the product process. Usage: node run.mjs [--port <number>] [--paused] [--godot <path>] [-- <godot argument>...]
// It starts the construct process construct.mjs and the Godot application. It loads no script and no module of the hub.
// The first lines register the signal listeners and load nothing else, so that a signal during the start is not lost.
import { fork } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { startReaper } from '@thrashplay/wishem-construct-manager/reaper'
import { userSecretReader } from '@thrashplay/wishem-host-nodejs/secret-store'
import { constructProcessOptions } from './construct-options.js'
import { startGodot } from './godot.js'
import type { GodotRun } from './godot.js'
import { nodeVersionProblem } from './node-version.js'
import { relayTasks } from './task-relay.js'
import type { TaskRelay } from './task-relay.js'

const START_LIMIT_MS = 20_000
const STOP_LIMIT_MS = 5000
// The wait for the own signal of run.mjs after the construct process ended from SIGINT or SIGTERM.
const SIGNAL_WAIT_MS = 500

const USAGE = 'usage: node run.mjs [--port <number>] [--paused] [--godot <path> [-- <godot argument>...]]'

const say = (line: string) => {
  console.log(line)
}

const complain = (line: string) => {
  console.error(line)
}

const usageError = (message?: string): never => {
  if (message !== undefined) {
    complain(`wishem: ${message}`)
  }
  complain(USAGE)
  return process.exit(2)
}

let construct: ChildProcess | undefined
let godot: GodotRun | undefined
let relay: TaskRelay | undefined
let stopRequested = false
let stopping = false
let exitCode = 0
let stopTimer: NodeJS.Timeout | undefined

const secondsText = (ms: number): string => String(ms / 1000)

const constructRuns = (): boolean => construct?.exitCode === null && construct.signalCode === null

/**
 * Ends the construct process and the Godot application. `run.mjs` ends with `code` when the construct process ends.
 */
const beginStop = (code: number) => {
  if (stopping) {
    return
  }
  stopping = true
  exitCode = code
  void godot?.stop()
  void relay?.close()
  if (constructRuns()) {
    construct?.kill('SIGTERM')
    stopTimer = setTimeout(() => {
      if (constructRuns()) {
        construct?.kill('SIGKILL')
        complain(`wishem: the construct process did not stop in ${secondsText(STOP_LIMIT_MS)} seconds`)
        exitCode = 1
      }
    }, STOP_LIMIT_MS)
  }
}

const stop = () => {
  stopRequested = true
  if (construct !== undefined) {
    beginStop(0)
  }
}

process.on('SIGINT', stop)
process.on('SIGTERM', stop)

interface Manifest {
  godot?: unknown
}

const readManifest = async (root: string): Promise<Manifest | undefined> => {
  try {
    return JSON.parse(await readFile(join(root, 'product.json'), 'utf8')) as Manifest
  } catch {
    // The construct process reports a manifest that cannot be read.
    return undefined
  }
}

const main = async () => {
  const versionProblem = nodeVersionProblem(process.versions.node)
  if (versionProblem !== undefined) {
    complain(versionProblem)
    process.exit(1)
  }

  const argv = process.argv.slice(2)
  const separator = argv.indexOf('--')
  const own = separator === -1 ? argv : argv.slice(0, separator)
  const godotArgs = separator === -1 ? [] : argv.slice(separator + 1)

  let values
  try {
    ;({ values } = parseArgs({
      args: own,
      options: {
        port: { type: 'string' },
        paused: { type: 'boolean' },
        godot: { type: 'string' },
      },
    }))
  } catch (error) {
    return usageError(error instanceof Error ? error.message : String(error))
  }

  const portText = values.port
  const port =
    portText === undefined ? undefined
    : /^\d+$/.test(portText) ? Number(portText)
    : NaN
  if (port !== undefined && (!Number.isInteger(port) || port > 65535)) {
    return usageError(`the port must be a number from 0 to 65535, not "${portText ?? ''}"`)
  }
  if (values.godot === '') {
    return usageError('--godot needs a path')
  }
  if (godotArgs.length > 0 && values.godot === undefined) {
    return usageError('the arguments after -- need --godot')
  }

  const limitText = process.env.WISHEM_TEST_START_LIMIT_MS
  const startLimit =
    limitText === undefined ? START_LIMIT_MS
    : /^[1-9]\d*$/.test(limitText) ? Number(limitText)
    : NaN
  if (!Number.isSafeInteger(startLimit)) {
    return usageError(`WISHEM_TEST_START_LIMIT_MS must be a positive integer, not "${limitText ?? ''}"`)
  }

  const killText = process.env.WISHEM_TEST_GODOT_KILL_MS
  const killAfterMs =
    killText === undefined ? undefined
    : /^[1-9]\d*$/.test(killText) ? Number(killText)
    : NaN
  if (killAfterMs !== undefined && !Number.isSafeInteger(killAfterMs)) {
    return usageError(`WISHEM_TEST_GODOT_KILL_MS must be a positive integer, not "${killText ?? ''}"`)
  }

  const root = import.meta.dirname
  const godotCommand = values.godot
  if (godotCommand !== undefined && (await readManifest(root))?.godot === false) {
    complain('wishem: this build has no Godot application')
    return process.exit(2)
  }

  const preload = process.env.WISHEM_TEST_CONSTRUCT_PRELOAD
  const options = constructProcessOptions(root, preload === undefined ? {} : { preload: resolve(preload) })
  const child = fork(
    join(root, 'construct.mjs'),
    [
      ...(port === undefined ? [] : ['--port', String(port)]),
      ...(values.paused === true ? ['--paused'] : []),
      ...(godotCommand === undefined ? [] : ['--godot']),
    ],
    {
      execArgv: options.execArgv,
      env: options.env,
      stdio: ['inherit', 'inherit', 'inherit', 'ipc'],
    },
  )
  construct = child
  startReaper(child.pid)
  relay = relayTasks(child, { root, execArgv: options.execArgv, onLine: complain, readSecrets: userSecretReader() })

  let listening = false
  const startTimer = setTimeout(() => {
    if (!listening && !stopping && constructRuns()) {
      stopping = true
      exitCode = 1
      child.kill('SIGKILL')
      complain(`wishem: the construct process did not start in ${secondsText(startLimit)} seconds`)
    }
  }, startLimit)

  child.on('message', (message: { type?: unknown; linkUrl?: unknown }) => {
    const linkUrl = message.linkUrl
    if (message.type !== 'listening' || typeof linkUrl !== 'string') {
      return
    }
    listening = true
    clearTimeout(startTimer)
    if (godotCommand === undefined || stopping) {
      return
    }
    startGodot({
      command: godotCommand,
      args: godotArgs,
      root,
      linkUrl,
      log: say,
      ...(killAfterMs === undefined ? {} : { killAfterMs }),
    }).then(
      (run) => {
        godot = run
        if (stopping) {
          void run.stop()
          return
        }
        void run.ended.then(() => {
          beginStop(0)
        })
      },
      (error: unknown) => {
        complain(`wishem: ${error instanceof Error ? error.message : String(error)}`)
        beginStop(1)
      },
    )
  })

  child.on('exit', (code, signal) => {
    clearTimeout(startTimer)
    clearTimeout(stopTimer)
    const finish = () => process.exit(exitCode)
    const end = () => {
      if (!stopping) {
        beginStop(code ?? 1)
      }
      void Promise.all([godot?.stop(), relay?.close()]).then(finish, finish)
    }
    if (!stopping && (signal === 'SIGINT' || signal === 'SIGTERM')) {
      setTimeout(end, SIGNAL_WAIT_MS)
      return
    }
    end()
  })
  child.on('error', (error) => {
    complain(`wishem: cannot start the construct process: ${error.message}`)
    process.exit(1)
  })

  if (stopRequested) {
    beginStop(0)
  }
}

await main()
