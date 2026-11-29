// The entry of run.mjs. Usage: node run.mjs [--port <number>] [--paused] [--godot <path>] [-- <godot argument>...]
// The first lines register the signal listeners and load nothing else, so that a signal during the start is not lost.
import { parseArgs } from 'node:util'
import { nodeVersionProblem } from './node-version.js'
import type { ProductProcess } from './product-process.js'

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
  if (product !== undefined) {
    finish(0)
  }
}

process.on('SIGINT', stop)
process.on('SIGTERM', stop)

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
        root: { type: 'string' },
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

  const { startProductProcess, ProductProcessError } = await import('./product-process.js')
  const { sources } = await import('./product-scripts.js')
  const { checkScripts, ScriptError } = await import('@thrashplay/wishem-scripts')
  const { ModelError } = await import('@thrashplay/wishem-core')
  const { formatProblem } = await import('@thrashplay/wishem-host-nodejs/format')

  let scripts
  try {
    scripts = checkScripts(sources)
  } catch (error) {
    if (!(error instanceof ScriptError)) {
      throw error
    }
    complain(`wishem: the product scripts are not correct: ${error.message}`)
    return process.exit(1)
  }

  try {
    const started = await startProductProcess({
      root: values.root ?? import.meta.dirname,
      ...(port === undefined ? {} : { port }),
      paused: values.paused === true,
      scripts,
      ...(values.godot === undefined ? {} : { godot: { command: values.godot, args: godotArgs } }),
      log: say,
    })
    product = started
    void started.godotEnded?.then(() => {
      finish(0)
    })
    if (stopRequested) {
      finish(0)
    }
  } catch (error) {
    if (stopRequested) {
      process.exit(0)
    }
    if (error instanceof ModelError) {
      error.problems.forEach((problem) => {
        complain(formatProblem(problem))
      })
      complain('wishem: the model is not correct, so the product did not start')
    } else if (error instanceof ProductProcessError) {
      complain(`wishem: ${error.message}`)
      process.exit(error.reason === 'no-godot' ? 2 : 1)
    } else if ((error as NodeJS.ErrnoException).code === 'EADDRINUSE') {
      complain(`wishem: port ${String(port ?? 4770)} is in use`)
    } else {
      complain(`wishem: ${error instanceof Error ? error.message : String(error)}`)
    }
    process.exit(1)
  }
}

await main()
