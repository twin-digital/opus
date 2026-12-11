// Runs in the child process of `read-sources.slots.test.ts`, under `--permission`.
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

// argv: folder, productProcess ('' for none), the function to call.
const entry = './node.ts'
const { readScriptSources, loadScriptSet, loadScripts } = (await import(entry)) as typeof import('./node.js')
const productProcess = (process.argv[3] || undefined) as 'play' | 'play-test' | 'check' | undefined
const options = { productProcess }
const call = {
  readScriptSources: () => readScriptSources(process.argv[2], options),
  loadScriptSet: () => loadScriptSet(process.argv[2], options),
  loadScripts: () => loadScripts(process.argv[2], options),
}[process.argv[4] || 'readScriptSources'] as () => Promise<unknown>

const result = await call().then(
  () => ({ message: 'loaded' }),
  (error: unknown) => {
    const { message, packageFolder } = error as { message: string; packageFolder?: string }
    return { message, packageFolder }
  },
)
process.send?.(result, () => {
  process.exit(0)
})
