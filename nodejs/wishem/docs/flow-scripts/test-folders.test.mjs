// Usage: node --test test-folders.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { pathToFileURL } from 'node:url'

const root = mkdtempSync(join(tmpdir(), 'test-folders-'))
after(() => rmSync(root, { recursive: true, force: true }))

const from = (name) => JSON.stringify(pathToFileURL(join(import.meta.dirname, name)).href)

// Runs `code` as a test file in `root`. The file prints `made <folder>` for each folder that it makes.
const runFile = (name, code) => {
  const file = join(root, `${name}.mjs`)
  writeFileSync(file, code)
  const env = { ...process.env }
  delete env.NODE_TEST_CONTEXT
  const result = spawnSync(process.execPath, [file], { cwd: root, env, encoding: 'utf8', timeout: 20_000 })
  const made = [...result.stdout.matchAll(/^made (.+)$/gm)].map((match) => join(match[1]))
  return { code: result.status, made, output: result.stdout + result.stderr }
}

const absolute = (folder) => (folder.startsWith('/') ? folder : join(root, folder))

test('testFolder removes its folders when a test fails', { timeout: 60_000 }, () => {
  const result = runFile(
    'failed-test',
    `import { writeFileSync } from 'node:fs'
import { test } from 'node:test'
import { testFolder } from ${from('test-folders.mjs')}
const first = testFolder('first-')
const second = testFolder('second-', first)
writeFileSync(second + '/file', 'x')
console.log('made ' + first)
console.log('made ' + second)
test('fails', () => { throw new Error('expected') })
`,
  )
  assert.equal(result.code, 1, result.output)
  assert.equal(result.made.length, 2, result.output)
  for (const folder of result.made) assert.equal(existsSync(absolute(folder)), false, folder)
})

test('testFolder removes its folder when the file throws outside a test', { timeout: 60_000 }, () => {
  const result = runFile(
    'thrown',
    `import { testFolder } from ${from('test-folders.mjs')}
console.log('made ' + testFolder('thrown-'))
throw new Error('expected')
`,
  )
  assert.equal(result.code, 1, result.output)
  assert.equal(result.made.length, 1, result.output)
  assert.equal(existsSync(absolute(result.made[0])), false)
})

test('a state folder of the control fixture is removed when a test fails', { timeout: 60_000 }, () => {
  const result = runFile(
    'fixture',
    `import { test } from 'node:test'
import { fresh } from ${from('control-fixture.mjs')}
test('fails', () => {
  console.log('made ' + fresh())
  throw new Error('expected')
})
`,
  )
  assert.equal(result.code, 1, result.output)
  assert.equal(result.made.length, 1, result.output)
  assert.equal(existsSync(result.made[0]), false, result.made[0])
})
