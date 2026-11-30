// The launcher bin refuses an old Node.js before it loads the launcher modules.
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { cleanup, PACKAGE, run } from './support.ts'

// Measured: 0.1 s.
const BIN_MS = 15_000

after(cleanup)

// Pretends to be Node.js 20.10, where `import.meta.dirname` does not exist: the launcher modules fail when they load.
const OLD_NODE = `
import { registerHooks } from 'node:module'
Object.defineProperty(process.versions, 'node', { value: '20.10.0' })
registerHooks({
  load(url, context, next) {
    if (url.endsWith('/dist/launcher/workbench.js')) {
      throw new TypeError('The paths argument must be of type string. Received undefined')
    }
    return next(url, context)
  },
})
`

await test('the bin refuses an old Node.js with one line and no stack trace', async () => {
  const result = await run(
    'the bin',
    process.execPath,
    ['--import', `data:text/javascript,${encodeURIComponent(OLD_NODE)}`, join(PACKAGE, 'bin', 'wishem.js'), 'new', 'x'],
    BIN_MS,
  )
  assert.equal(result.code, 1, result.lines.join('\n'))
  assert.deepEqual(result.lines, ['wishem: the workbench needs Node.js 26 or later. This is Node.js 20.10.0.'])
})
