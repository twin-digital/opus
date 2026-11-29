// Runs in the child process of `load-version.permission.test.ts`, under `--permission`.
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

const entry = './node.ts'
const { loadScriptSet } = (await import(entry)) as typeof import('./node.js')

const send = (message: unknown) => {
  process.send?.(message)
}
const waitFor = (type: string) =>
  new Promise<void>((resolve) => {
    const listener = (message: { type?: string }) => {
      if (message.type === type) {
        process.off('message', listener)
        resolve()
      }
    }
    process.on('message', listener)
  })

const folder = process.argv[2]
const firstColor = async () => {
  const set = await loadScriptSet(folder)
  const handler = set.scripts.find((script) => script.name === 'Color')?.handlers.start as () => { color: string }
  return handler().color
}

send({ type: 'first', color: await firstColor() })
await waitFor('changed')
send({ type: 'second', color: await firstColor() })
await waitFor('broken')
const failure = await firstColor().then(
  () => 'loaded',
  (error: unknown) => (error as Error).message,
)
send({ type: 'failed', failure })
await waitFor('corrected')
send({ type: 'third', color: await firstColor() })
process.exit(0)
