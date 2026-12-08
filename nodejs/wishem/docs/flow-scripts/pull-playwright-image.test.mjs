// Usage: node --test pull-playwright-image.test.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { imageTemplate, playwrightImage, pull } from './pull-playwright-image.mjs'

const ROOT = join(import.meta.dirname, '../../../..')
const read = (path) => readFileSync(join(ROOT, path), 'utf8')

test('the image has the template of the browser server and the version of the catalog', () => {
  const version = /'@playwright\/test': (\S+)/.exec(read('pnpm-workspace.yaml'))[1]
  assert.equal(playwrightImage(ROOT), `mcr.microsoft.com/playwright:v${version}-noble`)
})
test('each browser server of the tests names the same image', () => {
  assert.equal(
    imageTemplate(read('nodejs/wishem/product-build/scripts/browser-server.ts')),
    imageTemplate(read('nodejs/wishem/browser-server/src/browser-server.ts')),
  )
})
test('a source with no image template is an error', () => {
  assert.throws(() => imageTemplate('const other = 1'), /no image template/)
})
test('pull runs docker pull and gives its exit code', () => {
  const calls = []
  const code = pull('image:1', (command, args) => {
    calls.push([command, ...args])
    return { status: 3 }
  })
  assert.deepEqual(calls, [['docker', 'pull', '--quiet', 'image:1']])
  assert.equal(code, 3)
})
test('the job ui-tests pulls the image before test:ui', () => {
  const job = read('.github/workflows/ci.yaml').split('\n  ui-tests:\n')[1]
  const step = job.indexOf('node nodejs/wishem/docs/flow-scripts/pull-playwright-image.mjs')
  assert.ok(step !== -1 && step < job.indexOf('turbo run test:ui'))
})
