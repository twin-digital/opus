// Starts the workbench for the browser tests, on a copy of the model folder in `.e2e-model/`.
// Usage: node e2e-server.ts [--product | --run | --list | --scripts] [--port <number>] [--model-copy <folder>]
// With `--product`, the workbench mounts a copy of the sample product from `.e2e-product/`, and its model is in
// `.e2e-product-model/`.
// With `--list`, the workbench mounts a copy of the fixture product `tests/fixtures/list-product` (a deck of cards) from
// `.e2e-list-product/`, and its model is in `.e2e-list-model/`.
// With `--run`, the workbench mounts a copy of the sample product from `.e2e-run-product/`, with the scripts of the
// sample product copied to `.e2e-run-scripts/` and its view files (no test file) copied to `.e2e-run-views/`, which
// ESLint ignores, and its model is in `.e2e-run-model/`.
// With `--scripts`, the workbench runs the scripts of the base workbench from a copy in `.e2e-scripts/`, and its model is
// in `.e2e-scripts-model/`.
import { cp } from 'node:fs/promises'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { modelFolder, scriptsFolder } from '@thrashplay/wishem-workbench'

const { values } = parseArgs({
  options: {
    product: { type: 'boolean' },
    run: { type: 'boolean' },
    list: { type: 'boolean' },
    scripts: { type: 'boolean' },
    port: { type: 'string' },
    'model-copy': { type: 'string' },
  },
})
const withRun = values.run === true
const withList = values.list === true
const withScripts = values.scripts === true
const withProduct = values.product === true || withRun || withList

/** The port of the page. `playwright.config.ts` uses the same numbers. */
const PAGE_PORT =
  values.port !== undefined ? Number(values.port)
  : withScripts ? 4189
  : withList ? 4188
  : withRun ? 4186
  : withProduct ? 4184
  : 4180
const root = resolve(import.meta.dirname, '..')
const copy = resolve(
  root,
  values['model-copy'] !== undefined ? resolve(values['model-copy'])
  : withScripts ? '.e2e-scripts-model'
  : withList ? '.e2e-list-model'
  : withRun ? '.e2e-run-model'
  : withProduct ? '.e2e-product-model'
  : '.e2e-model',
)
const productCopy = resolve(
  root,
  withList ? '.e2e-list-product'
  : withRun ? '.e2e-run-product'
  : '.e2e-product',
)
const viewsCopy = resolve(root, '.e2e-run-views')
const scriptsCopy = resolve(root, '.e2e-run-scripts')
const workbenchScriptsCopy = resolve(root, '.e2e-scripts')

// Overwrites files. Deletes nothing.
await cp(modelFolder, copy, { recursive: true })
if (withList) {
  await cp(resolve(root, 'tests', 'fixtures', 'list-product'), productCopy, { recursive: true })
} else if (withProduct) {
  await cp(resolve(root, '..', 'sample-product', 'model'), productCopy, { recursive: true })
}
if (withScripts) {
  await cp(scriptsFolder, workbenchScriptsCopy, { recursive: true })
}
if (withRun) {
  await cp(resolve(root, '..', 'sample-product', 'scripts'), scriptsCopy, { recursive: true })
  // The views need the `node_modules` of the package, so the copy stays here. It holds no test file.
  await cp(resolve(root, '..', 'sample-product', 'views', 'react'), viewsCopy, {
    recursive: true,
    filter: (source) => !/\.test\.tsx?$/.test(source),
  })
}

// Node.js needs the `.ts` extension. TypeScript reads the types through `.js`.
const startModule = './start.ts'
const { startWorkbench } = (await import(startModule)) as typeof import('./start.js')

// The handlers are in place before the start. A signal during the start stops the workbench when the start ends.
const state: { requested: boolean; run?: () => void } = { requested: false }
const stop = () => {
  if (state.requested) {
    return
  }
  process.exitCode = 0 // Vite keeps an exit code that is set
  state.requested = true
  state.run?.()
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)

// The generator stays off so that the tests change no file of the repository.
const workbench = await startWorkbench({
  model: copy,
  ...(withScripts ? { scripts: workbenchScriptsCopy } : {}),
  product: withProduct ? productCopy : undefined,
  productScripts: withRun ? scriptsCopy : undefined,
  productViews: withRun ? viewsCopy : undefined,
  port: PAGE_PORT,
  hubPort: 0,
  viewTypes: false,
})

state.run = () => {
  workbench.close().then(
    () => process.exit(0),
    () => process.exit(1),
  )
}
if (state.requested) {
  state.run()
}
