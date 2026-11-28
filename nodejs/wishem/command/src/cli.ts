#!/usr/bin/env node
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { createConstructList } from '@thrashplay/wishem-construct-manager'
import {
  attachConstructManager,
  checkProductCode,
  childProcessLauncher,
} from '@thrashplay/wishem-construct-manager/node'
import type { ConstructManager } from '@thrashplay/wishem-construct-manager/node'
import { ModelError } from '@thrashplay/wishem-core'
import type { Model } from '@thrashplay/wishem-core'
import { DEFAULT_PORT, PRODUCT_ID, startConstruct } from '@thrashplay/wishem-host-nodejs'
import type { Construct } from '@thrashplay/wishem-host-nodejs'
import { describeCounts, formatProblem } from '@thrashplay/wishem-host-nodejs/format'

const USAGE = [
  'usage: wishem start <folder> [--product <folder>] [--product-code <module>] [--port <number>]',
  '       wishem build --product <folder> --out <folder> [--product-code <module>] [--product-views <folder>] [--godot-views <folder>] [--name <name>] [--step-ms <number>]',
].join('\n')

const isPathValue = (value: string) => value.startsWith('.') || value.startsWith('/')

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error))

const say = (line: string) => {
  console.log(line)
}

const usageError = (message?: string): never => {
  if (message) {
    console.error(`wishem: ${message}`)
  }
  console.error(USAGE)
  process.exit(2)
}

const OPTIONS = {
  port: { type: 'string' },
  product: { type: 'string' },
  'product-code': { type: 'string' },
  'product-views': { type: 'string' },
  'godot-views': { type: 'string' },
  name: { type: 'string' },
  'step-ms': { type: 'string' },
  out: { type: 'string' },
} as const

const START_OPTIONS: readonly string[] = ['port', 'product', 'product-code']
const BUILD_OPTIONS: readonly string[] = [
  'product',
  'product-code',
  'product-views',
  'godot-views',
  'name',
  'step-ms',
  'out',
]

/** Exits with a usage error for the first option that the subcommand does not accept. */
const checkOptions = (command: 'start' | 'build', values: object): void => {
  const accepted = command === 'start' ? START_OPTIONS : BUILD_OPTIONS
  const foreign = Object.keys(values).find((name) => !accepted.includes(name))
  if (foreign !== undefined) {
    usageError(`--${foreign} is not an option of wishem ${command}`)
  }
}

type Values = ReturnType<typeof parseArgs<{ allowPositionals: true; options: typeof OPTIONS }>>['values']

/** Resolves the value of `--product-code`: a path, or a package name from the command package. */
const resolveProductCode = (productCode: string): string =>
  isPathValue(productCode) ? pathToFileURL(path.resolve(productCode)).href : import.meta.resolve(productCode)

const DEFAULT_STEP_MS = 50

const build = async (values: Values, positionals: string[]): Promise<void> => {
  const { product, out } = values
  const productCode = values['product-code']
  const productViews = values['product-views']
  const godotViews = values['godot-views']
  if (positionals.length !== 1) {
    return usageError()
  }
  if (product === undefined || out === undefined) {
    return usageError('a build needs --product and --out')
  }
  if ([product, out, productCode, productViews, godotViews, values.name].includes('')) {
    return usageError()
  }
  if (productViews === undefined && godotViews === undefined) {
    return usageError('a build needs --product-views or --godot-views')
  }
  const stepText = values['step-ms']
  const stepMs =
    stepText === undefined ? DEFAULT_STEP_MS
    : /^\d+$/.test(stepText) ? Number(stepText)
    : NaN
  if (!(stepMs > 0) || !Number.isSafeInteger(stepMs)) {
    return usageError(`--step-ms must be a number above 0, not "${stepText ?? ''}"`)
  }

  say(`wishem: product ${path.resolve(product)}`)
  let productCodeUrl: string | undefined
  if (productCode !== undefined) {
    say(`wishem: product code ${productCode}`)
    try {
      productCodeUrl = resolveProductCode(productCode)
    } catch (error) {
      console.error(`wishem: the product code ${productCode} cannot be loaded: ${errorText(error)}`)
      process.exit(1)
    }
  }
  if (productViews !== undefined) {
    say(`wishem: views ${path.resolve(productViews)}`)
  }
  if (godotViews !== undefined) {
    say(`wishem: Godot views ${path.resolve(godotViews)}`)
  }

  const { buildProduct, BuildError } = await import('@thrashplay/wishem-product-build')
  try {
    const result = await buildProduct({
      product: path.resolve(product),
      productCodeUrl,
      productCodeName: productCode,
      productViews: productViews === undefined ? undefined : path.resolve(productViews),
      godotViews: godotViews === undefined ? undefined : path.resolve(godotViews),
      name: values.name ?? path.basename(path.resolve(out)),
      stepMs,
      out: path.resolve(out),
      log: say,
    })
    say(`wishem: build at ${result.folder}`)
    say(`wishem: archive at ${result.archive}`)
  } catch (error) {
    if (error instanceof BuildError) {
      error.lines.forEach((line) => {
        console.error(line)
      })
    } else {
      console.error(`wishem: ${errorText(error)}`)
    }
    process.exit(1)
  }
}

const main = async () => {
  let parsed
  try {
    parsed = parseArgs({ allowPositionals: true, options: OPTIONS })
  } catch (error) {
    return usageError(error instanceof Error ? error.message : String(error))
  }

  const [command, folder] = parsed.positionals
  if (command === 'build' || command === 'start') {
    checkOptions(command, parsed.values)
  }
  if (command === 'build') {
    return build(parsed.values, parsed.positionals)
  }
  if (command !== 'start' || parsed.positionals.length < 2) {
    return usageError()
  }

  const product = parsed.values.product
  if (product === '') {
    return usageError()
  }

  const productCode = parsed.values['product-code']
  if (productCode === '') {
    return usageError()
  }
  if (productCode !== undefined && product === undefined) {
    return usageError('--product-code needs --product')
  }

  const portText = parsed.values.port
  const port =
    portText === undefined ? DEFAULT_PORT
    : /^\d+$/.test(portText) ? Number(portText)
    : NaN
  if (!Number.isInteger(port) || port > 65535) {
    return usageError(`the port must be a number from 0 to 65535, not "${parsed.values.port ?? ''}"`)
  }

  say(`wishem: model ${path.resolve(folder)}`)
  if (product !== undefined) {
    say(`wishem: product ${path.resolve(product)}`)
  }

  let construct: Construct | undefined
  let manager: ConstructManager | undefined
  const stopState = { requested: false }
  const closeAndExit = (target: Construct, code = 0) => {
    // The manager stops each product construct before the hub closes.
    const closing =
      manager === undefined ?
        target.close()
      : manager.close().then(
          () => target.close(),
          (error: unknown) =>
            target.close().then(() => {
              throw error
            }),
        )
    closing.then(
      () => process.exit(code),
      (error: unknown) => {
        console.error(`wishem: cannot stop: ${String(error)}`)
        process.exit(1)
      },
    )
  }
  const stopRequested = () => stopState.requested
  const stop = () => {
    if (stopState.requested) {
      return
    }
    stopState.requested = true
    if (construct !== undefined) {
      closeAndExit(construct)
    }
  }
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)

  let productCodeUrl: string | undefined
  if (productCode !== undefined) {
    say(`wishem: product code ${productCode}`)
    try {
      productCodeUrl = resolveProductCode(productCode)
    } catch (error) {
      console.error(`wishem: the product code ${productCode} cannot be loaded: ${errorText(error)}`)
      process.exit(1)
    }
    const check = await checkProductCode(productCodeUrl)
    if (stopRequested()) {
      process.exit(0)
      return
    }
    if (!check.ok) {
      console.error(
        check.reason === 'behaviors' ?
          `wishem: the product code has no correct list behaviors: ${check.message}`
        : `wishem: the product code ${productCode} cannot be loaded: ${check.message}`,
      )
      process.exit(1)
    }
  }
  if (stopRequested()) {
    process.exit(0)
    return
  }

  try {
    const started = await startConstruct({
      folder,
      product,
      port,
      log: say,
      subsystems: product === undefined ? undefined : [createConstructList()],
      onWatchError: () => {
        if (construct === undefined) {
          process.exit(1)
        } else {
          closeAndExit(construct, 1)
        }
      },
    })
    construct = started
    if (stopRequested()) {
      closeAndExit(started)
      return
    }
    if (product !== undefined) {
      try {
        manager = attachConstructManager({
          hub: started.hub,
          launch: childProcessLauncher({ productCode: productCodeUrl }),
          log: say,
        })
      } catch (error) {
        await started.close()
        throw error
      }
    }
    say(`wishem: ${describeCounts(started.hub.read().store as Model)}`)
    if (product !== undefined) {
      say(`wishem: product: ${describeCounts(started.hub.read()[PRODUCT_ID] as Model)}`)
    }
    say(`wishem: link at ${started.linkUrl}`)
  } catch (error) {
    if (error instanceof ModelError) {
      error.problems.forEach((problem) => {
        console.error(formatProblem(problem))
      })
      console.error('wishem: the model is not correct, so the hub did not start')
    } else if ((error as NodeJS.ErrnoException).code === 'EADDRINUSE') {
      console.error(`wishem: port ${port} is in use`)
    } else {
      console.error(`wishem: ${error instanceof Error ? error.message : String(error)}`)
    }
    process.exit(1)
  }
}

await main()
