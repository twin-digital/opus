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

const entry = './read-sources.ts'
const { readScriptSources } = (await import(entry)) as typeof import('./read-sources.js')

const result = await readScriptSources(process.argv[2]).then(
  () => ({ message: 'loaded' }),
  (error: unknown) => {
    const { message, packageFolder } = error as { message: string; packageFolder?: string }
    return { message, packageFolder }
  },
)
process.send?.(result, () => {
  process.exit(0)
})
