// The entry of construct.mjs, the construct process. `run.mjs` starts it with the flags of the permission model.
// It runs the hub, the subsystems, the clock, and the scripts, serves the page and the link, and sends `listening`.
// The first lines register the signal listeners and load only `script-errors`, so that a signal during the start is not lost.
import { parseArgs } from 'node:util'
import { handleScriptErrors, inScript } from '@thrashplay/wishem-scripts/script-errors'
import type { ProductProcess } from './product-process.js'

const say = (line: string) => {
  console.log(line)
}

const complain = (line: string) => {
  console.error(line)
}

handleScriptErrors((line) => {
  complain(`wishem: ${line}`)
})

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
// The IPC channel closes when run.mjs ends, also after SIGKILL.
process.on('disconnect', stop)

const main = async () => {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: { port: { type: 'string' }, paused: { type: 'boolean' } },
  })
  const port = values.port === undefined ? undefined : Number(values.port)

  const { startProductProcess } = await import('./product-process.js')
  const { load } = await import('./product-scripts.js')
  const sources = await load(inScript)
  const { checkScripts, ScriptError } = await import('@thrashplay/wishem-scripts')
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

  try {
    const started = await startProductProcess({
      root: import.meta.dirname,
      ...(port === undefined ? {} : { port }),
      paused: values.paused === true,
      scripts,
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
