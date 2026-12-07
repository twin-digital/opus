// Runs in the child process of `scripts-import-hook.test.ts`, under `--permission`.
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'

// Node.js strips types but does not map the `.js` paths of the sources to `.ts`.
registerHooks({
  resolve: (specifier, context, next) => {
    if (specifier.startsWith('.') && specifier.endsWith('.js') && context.parentURL !== undefined) {
      const target = new URL(specifier.replace(/\.js$/, '.ts'), context.parentURL)
      if (existsSync(fileURLToPath(target))) {
        return next(target.href, context)
      }
    }
    return next(specifier, context)
  },
})

const nodeEntry = './node.ts'
const rootEntry = './index.ts'
const { loadScriptSet } = (await import(nodeEntry)) as typeof import('./node.js')
const { taskNames, taskOptions } = (await import(rootEntry)) as typeof import('./index.js')

const folder = process.argv[2]
const report = await loadScriptSet(folder).then(
  (set) => ({
    names: set.scripts.flatMap((script) => taskNames(script)),
    options: taskOptions(set.scripts[0].handlers.start),
  }),
  (error: unknown) => ({ failure: (error as Error).message }),
)
process.send?.(report)
process.exit(0)
