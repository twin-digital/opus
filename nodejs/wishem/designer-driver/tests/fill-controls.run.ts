import { join } from 'node:path'
import { runBrowserServer } from '@thrashplay/wishem-browser-server/browser-server'

// Runs tests/fill-controls.page.ts in the browser container. Usage: node fill-controls.run.ts <container>
const container = process.argv.at(2)
if (container === undefined) {
  throw new Error('usage: fill-controls.run.ts <container>')
}
process.argv = [
  process.execPath,
  import.meta.filename,
  process.execPath,
  join(import.meta.dirname, 'fill-controls.page.ts'),
]
await runBrowserServer({
  packageDir: join(import.meta.dirname, '..'),
  container,
  idleLimitSeconds: 120,
})
