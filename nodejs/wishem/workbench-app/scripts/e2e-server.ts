// Starts the workbench for the browser tests, on a copy of the model folder in `.e2e-model/`.
// Usage: node e2e-server.ts [--product | --run | --list | --refs] [--port <number>] [--model-copy <folder>]
// With `--product`, the workbench mounts a copy of the sample product from `.e2e-product/`, and its model is in
// `.e2e-product-model/`.
// With `--list`, the workbench mounts a copy of the fixture product `tests/fixtures/list-product` (a deck of cards) from
// `.e2e-list-product/`, and its model is in `.e2e-list-model/`.
// With `--refs`, the workbench model is the base model with the fixture `tests/fixtures/refs/model` in `.e2e-refs-model/`,
// and the product is the sample product with the fixture `tests/fixtures/refs/product` in `.e2e-refs-product/`.
// With `--run`, the workbench mounts a copy of the sample product from `.e2e-run-product/`, with the scripts of the
// sample product copied to `.e2e-run-scripts/` and its view files (no test file) copied to `.e2e-run-views/`, which
// ESLint ignores, and its model is in `.e2e-run-model/`.
import { cp } from 'node:fs/promises'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { modelFolder } from '@thrashplay/wishem-workbench'

const { values } = parseArgs({
  options: {
    product: { type: 'boolean' },
    run: { type: 'boolean' },
    list: { type: 'boolean' },
    refs: { type: 'boolean' },
    port: { type: 'string' },
    'model-copy': { type: 'string' },
  },
})
const withRun = values.run === true
const withList = values.list === true
const withRefs = values.refs === true
const withProduct = values.product === true || withRun || withList || withRefs

/** The port of the page. `playwright.config.ts` uses the same numbers. */
const PAGE_PORT =
  values.port !== undefined ? Number(values.port)
  : withList ? 4188
  : withRefs ? 4192
  : withRun ? 4186
  : withProduct ? 4184
  : 4180
const root = resolve(import.meta.dirname, '..')
const copy = resolve(
  root,
  values['model-copy'] !== undefined ? resolve(values['model-copy'])
  : withList ? '.e2e-list-model'
  : withRefs ? '.e2e-refs-model'
  : withRun ? '.e2e-run-model'
  : withProduct ? '.e2e-product-model'
  : '.e2e-model',
)
const productCopy = resolve(
  root,
  withList ? '.e2e-list-product'
  : withRefs ? '.e2e-refs-product'
  : withRun ? '.e2e-run-product'
  : '.e2e-product',
)
const viewsCopy = resolve(root, '.e2e-run-views')
const scriptsCopy = resolve(root, '.e2e-run-scripts')

// Overwrites files. Deletes nothing.
await cp(modelFolder, copy, { recursive: true })
if (withRefs) {
  await cp(resolve(root, 'tests', 'fixtures', 'refs', 'model'), copy, { recursive: true })
  await cp(resolve(root, '..', 'sample-product', 'model'), productCopy, { recursive: true })
  await cp(resolve(root, 'tests', 'fixtures', 'refs', 'product'), productCopy, { recursive: true })
} else if (withList) {
  await cp(resolve(root, 'tests', 'fixtures', 'list-product'), productCopy, { recursive: true })
} else if (withProduct) {
  await cp(resolve(root, '..', 'sample-product', 'model'), productCopy, { recursive: true })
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
