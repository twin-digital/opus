#!/usr/bin/env node
import { existsSync, statSync } from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { createConstructList } from '@thrashplay/wishem-construct-manager'
import {
  attachConstructManager,
  checkProductScripts,
  childProcessLauncher,
  projectLinks,
} from '@thrashplay/wishem-construct-manager/node'
import type { ConstructManager } from '@thrashplay/wishem-construct-manager/node'
import { ModelError } from '@thrashplay/wishem-core'
import type { Model } from '@thrashplay/wishem-core'
import { DEFAULT_PORT, PRODUCT_ID, startConstruct } from '@thrashplay/wishem-host-nodejs'
import type { Construct } from '@thrashplay/wishem-host-nodejs'
import { createByteStore } from '@thrashplay/wishem-host-nodejs/byte-store'
import { describeCounts, formatProblem } from '@thrashplay/wishem-host-nodejs/format'
import { userSecretReader } from '@thrashplay/wishem-host-nodejs/secret-store'
import { runTestCommand } from './test-command.js'

const USAGE = [
  'usage: wishem start <folder> [--product <folder>] [--product-scripts <folder>] [--port <number>]',
  '       wishem build --product <folder> --out <folder> [--product-scripts <folder>] [--product-views <folder>] [--godot-views <folder>] [--name <name>] [--step-ms <number>] [--replace]',
  '       wishem export --build <folder> --out <file.zip> [--replace]',
  '       wishem test --product <folder> [--product-scripts <folder>] [--tests <folder>]',
].join('\n')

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
  'product-scripts': { type: 'string' },
  'product-views': { type: 'string' },
  'godot-views': { type: 'string' },
  name: { type: 'string' },
  'step-ms': { type: 'string' },
  out: { type: 'string' },
  tests: { type: 'string' },
  build: { type: 'string' },
  replace: { type: 'boolean' },
} as const

const START_OPTIONS: readonly string[] = ['port', 'product', 'product-scripts']
const TEST_OPTIONS: readonly string[] = ['product', 'product-scripts', 'tests']
const BUILD_OPTIONS: readonly string[] = [
  'product',
  'product-scripts',
  'product-views',
  'godot-views',
  'name',
  'step-ms',
  'out',
  'replace',
]
const EXPORT_OPTIONS: readonly string[] = ['build', 'out', 'replace']
const OPTIONS_OF = { start: START_OPTIONS, build: BUILD_OPTIONS, export: EXPORT_OPTIONS, test: TEST_OPTIONS }

/**
 * Exits with a usage error for the first option that the subcommand does not accept.
 */
const checkOptions = (command: keyof typeof OPTIONS_OF, values: object): void => {
  const foreign = Object.keys(values).find((name) => !OPTIONS_OF[command].includes(name))
  if (foreign !== undefined) {
    usageError(`--${foreign} is not an option of wishem ${command}`)
  }
}

type Values = ReturnType<typeof parseArgs<{ allowPositionals: true; options: typeof OPTIONS }>>['values']

const DEFAULT_STEP_MS = 50

const build = async (values: Values, positionals: string[]): Promise<void> => {
  const { product, out } = values
  const productScripts = values['product-scripts']
  const productViews = values['product-views']
  const godotViews = values['godot-views']
  if (positionals.length !== 1) {
    return usageError()
  }
  if (product === undefined || out === undefined) {
    return usageError('a build needs --product and --out')
  }
  if ([product, out, productScripts, productViews, godotViews, values.name].includes('')) {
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
  if (productScripts !== undefined) {
    say(`wishem: product scripts ${path.resolve(productScripts)}`)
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
      productScripts: productScripts === undefined ? undefined : path.resolve(productScripts),
      productViews: productViews === undefined ? undefined : path.resolve(productViews),
      godotViews: godotViews === undefined ? undefined : path.resolve(godotViews),
      name: values.name ?? path.basename(path.resolve(out)),
      stepMs,
      out: path.resolve(out),
      replace: values.replace === true,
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

const exportGame = async (values: Values, positionals: string[]): Promise<void> => {
  const { build: folder, out } = values
  if (positionals.length !== 1) {
    return usageError()
  }
  if (folder === undefined || out === undefined) {
    return usageError('an export needs --build and --out')
  }
  if ([folder, out].includes('')) {
    return usageError()
  }

  const { ELECTRON_RELEASE, ExportError, exportWindows, releaseFromEnv } =
    await import('@thrashplay/wishem-windows-export')
  try {
    const release = releaseFromEnv()
    const { version } = release ?? ELECTRON_RELEASE
    await exportWindows({
      build: folder,
      out,
      replace: values.replace === true,
      release,
      onStep: (step) => {
        say(step === 'electron' ? `wishem: getting Electron ${version}` : 'wishem: writing the zip')
      },
    })
    say(`wishem: Windows export at ${out}`)
  } catch (error) {
    if (error instanceof ExportError) {
      error.lines.forEach((line) => {
        console.error(line)
      })
    } else {
      console.error(`wishem: ${errorText(error)}`)
    }
    process.exit(1)
  }
}

const test = async (values: Values, positionals: string[]): Promise<void> => {
  const { product, tests } = values
  const productScripts = values['product-scripts']
  if (positionals.length !== 1) {
    return usageError()
  }
  if (product === undefined) {
    return usageError('a test needs --product')
  }
  if ([product, productScripts, tests].includes('')) {
    return usageError()
  }
  if (!existsSync(product) || !statSync(product).isDirectory()) {
    return usageError(`the product folder ${path.resolve(product)} does not exist`)
  }
  const controller = new AbortController()
  const abort = () => {
    controller.abort()
  }
  process.on('SIGINT', abort)
  process.on('SIGTERM', abort)
  const code = await runTestCommand({
    product,
    ...(productScripts === undefined ? {} : { productScripts }),
    ...(tests === undefined ? {} : { tests }),
    signal: controller.signal,
    out: say,
    err: (line) => {
      console.error(line)
    },
    ...(process.env.WISHEM_TEST_PROCESS_LINES === '1' ?
      {
        onProcess: (pid: number) => {
          say(`wishem: test: construct process ${String(pid)}`)
        },
        onLine: (line: string) => {
          say(`wishem: test: output: ${line}`)
        },
      }
    : {}),
  })
  process.exit(code)
}

const main = async () => {
  let parsed
  try {
    parsed = parseArgs({ allowPositionals: true, options: OPTIONS })
  } catch (error) {
    return usageError(error instanceof Error ? error.message : String(error))
  }

  const [command, folder] = parsed.positionals
  if (command === 'build' || command === 'export' || command === 'start' || command === 'test') {
    checkOptions(command, parsed.values)
  }
  if (command === 'test') {
    return test(parsed.values, parsed.positionals)
  }
  if (command === 'export') {
    return exportGame(parsed.values, parsed.positionals)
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

  const productScripts = parsed.values['product-scripts']
  if (productScripts === '') {
    return usageError()
  }
  if (productScripts !== undefined && product === undefined) {
    return usageError('--product-scripts needs --product')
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

  let links: ReturnType<typeof projectLinks>
  const scriptsFolder = productScripts === undefined ? undefined : path.resolve(productScripts)
  if (scriptsFolder !== undefined) {
    if (!existsSync(scriptsFolder) || !statSync(scriptsFolder).isDirectory()) {
      console.error(`wishem: the product scripts folder ${scriptsFolder} does not exist`)
      process.exit(1)
    }
    say(`wishem: product scripts ${scriptsFolder}`)
    links = projectLinks(scriptsFolder)
    const check = await checkProductScripts(scriptsFolder, {
      ...(links === undefined ? {} : { links }),
      onLine: (line) => {
        say(`wishem: check: ${line}`)
      },
    })
    if (stopRequested()) {
      process.exit(0)
      return
    }
    if (!check.ok) {
      console.error(
        check.reason === 'scripts' ?
          `wishem: the product scripts are not correct: ${check.message}`
        : `wishem: the product scripts ${scriptsFolder} cannot be loaded: ${check.message}`,
      )
      process.exit(1)
    }
  }
  if (stopRequested()) {
    process.exit(0)
    return
  }

  const testEvents = process.env.WISHEM_TEST_ASSET_EVENTS === '1'
  try {
    const started = await startConstruct({
      folder,
      product,
      port,
      log: say,
      onAssetScan:
        testEvents ?
          (store, scan) => {
            say(
              `wishem: test: asset scan of ${store}: read ${String(scan.read.length)}, sent ${String(scan.submitted.length)}`,
            )
          }
        : undefined,
      onAssetWrite:
        testEvents ?
          (store, write) => {
            say(
              write.held ?
                `wishem: test: asset write of ${store}: held`
              : `wishem: test: asset write of ${store}: wrote ${String(write.written.length)}, removed ${String(write.removed.length)}`,
            )
          }
        : undefined,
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
          launch: childProcessLauncher({
            productScripts: scriptsFolder,
            ...(links === undefined ? {} : { links }),
            readBytes: (hash) => started.bytes.product.read(hash),
            writeBytes: (data) => createByteStore({ folder: product }).write(data),
            readSecrets: userSecretReader(),
          }),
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
