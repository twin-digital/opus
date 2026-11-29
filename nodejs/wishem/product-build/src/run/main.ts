// The entry of run.mjs, the product process. Usage: node run.mjs [--port <number>] [--paused] [--godot <path>] [-- <godot argument>...]
// It starts the construct process construct.mjs and the Godot application. It loads no script and no module of the hub.
// The first lines register the signal listeners and load nothing else, so that a signal during the start is not lost.
import { fork } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { constructProcessOptions } from './construct-options.js'
import { startGodot } from './godot.js'
import type { GodotRun } from './godot.js'
import { nodeVersionProblem } from './node-version.js'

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
let stopRequested = false
let stopping = false
let exitCode = 0

/** Ends the construct process and the Godot application. `run.mjs` ends with `code` when the construct process ends. */
const beginStop = (code: number) => {
  if (stopping) {
    return
  }
  stopping = true
  exitCode = code
  void godot?.stop()
  if (construct?.exitCode === null && construct.signalCode === null) {
    construct.kill('SIGTERM')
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
    [...(port === undefined ? [] : ['--port', String(port)]), ...(values.paused === true ? ['--paused'] : [])],
    {
      execArgv: options.execArgv,
      env: options.env,
      stdio: ['inherit', 'inherit', 'inherit', 'ipc'],
    },
  )
  construct = child

  child.on('message', (message: { type?: unknown; linkUrl?: unknown }) => {
    const linkUrl = message.linkUrl
    if (message.type !== 'listening' || typeof linkUrl !== 'string' || godotCommand === undefined || stopping) {
      return
    }
    startGodot({ command: godotCommand, args: godotArgs, root, linkUrl, log: say }).then(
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

  child.on('exit', (code) => {
    if (!stopping) {
      beginStop(code ?? 1)
    }
    const finish = () => process.exit(exitCode)
    void (godot === undefined ? Promise.resolve() : godot.stop()).then(finish, finish)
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
