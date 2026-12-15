import { fork } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { BuildChildAnswer } from './build-child.js'
import { BuildError } from './build-error.js'
import type { BuildProductOptions, ProductBuild } from './build-product.js'

/**
 * The file of the build process. It is the same path from `src/build/` and from `dist/build/`: Node.js cannot run the
 * `.js` imports of `src/`, so the process runs the built file.
 */
const CHILD_FILE = fileURLToPath(new URL('../../dist/build/build-child.js', import.meta.url))

/**
 * Drops the `--conditions` flags: the process runs the built file with the built packages.
 */
const withoutConditions = (execArgv: readonly string[]) =>
  execArgv.filter(
    (argument, index) =>
      !/^(--conditions|-C)(=|$)/.test(argument) && !/^(--conditions|-C)$/.test(execArgv[index - 1] ?? ''),
  )

/**
 * Runs `buildProduct` in a child Node.js process with `NODE_ENV=production`, so the build has the same files as
 * `wishem build`, also when the parent runs in development mode (the Vite development server).
 * The options go over IPC: `log` and `exportPack` are functions and are not allowed.
 * A `BuildError` of the child rejects as a `BuildError` with the same lines.
 */
export const buildProductInChild = (options: BuildProductOptions): Promise<ProductBuild> => {
  if (options.log !== undefined || options.exportPack !== undefined) {
    return Promise.reject(new Error('buildProductInChild takes no function option (log, exportPack)'))
  }
  if (!existsSync(CHILD_FILE)) {
    return Promise.reject(
      new Error(`wishem: the build process file is missing: ${CHILD_FILE}. Build @thrashplay/wishem-product-build.`),
    )
  }
  return new Promise<ProductBuild>((resolve, reject) => {
    const child = fork(CHILD_FILE, [], {
      execArgv: withoutConditions(process.execArgv),
      env: { ...process.env, NODE_ENV: 'production' },
      stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
    })
    let answered = false
    child.once('message', (message: BuildChildAnswer) => {
      answered = true
      if (message.ok) {
        resolve(message.build)
      } else if ('lines' in message) {
        reject(new BuildError(message.reason, ...message.lines))
      } else {
        reject(new Error(message.message))
      }
    })
    child.once('error', reject)
    child.once('exit', (code, signal) => {
      if (!answered) {
        reject(new Error(`the build process ended with no answer (${String(signal ?? code)})`))
      }
    })
    child.send(options)
  })
}
