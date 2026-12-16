// Usage: node --test lint-cache.test.mjs
// Runs tooling/scripts/bin/lint.js in a temporary package with real eslint and prettier processes.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..')
const LINT = join(ROOT, 'tooling', 'scripts', 'bin', 'lint.js')
const BIN = join(ROOT, 'tooling', 'scripts', 'node_modules', '.bin')
const CACHE = join('node_modules', '.cache', 'eslint', '.eslintcache')
/** One lint run takes about 3 s: the limit is more than 3 times that. */
const RUN_LIMIT_MS = 60_000
const TEST_LIMIT_MS = 180_000

const dirs = []
after(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

const pluginSource = (version) =>
  `export default {
  meta: { name: 'probe', version: '${version}' },
  rules: {
    'by-version': {
      create: (context) => ({
        Program: (node) => {
          if (${JSON.stringify(version)} === '2') context.report({ node, message: 'version 2' })
        },
      }),
    },
  },
}
`

const CONFIG = (rules) => `import probe from './probe.mjs'

export default [{ files: ['**/*.js'], plugins: { probe }, rules: { ${rules} } }]
`

/** A formatted package with one source file and a config that passes. */
const makePackage = () => {
  const dir = mkdtempSync(join(tmpdir(), 'lint-cache-'))
  dirs.push(dir)
  writeFileSync(join(dir, 'package.json'), '{\n  "name": "probe-package"\n}\n')
  writeFileSync(join(dir, 'a.js'), 'export const a = 1;\n')
  writeFileSync(join(dir, 'probe.mjs'), pluginSource('1'))
  writeFileSync(join(dir, 'eslint.config.mjs'), CONFIG("'probe/by-version': 'error'"))
  return dir
}

const lint = (dir, env = {}) => {
  const clean = { ...process.env, PATH: `${BIN}:${process.env.PATH ?? ''}` }
  delete clean.CI
  const result = spawnSync('node', [LINT], {
    cwd: dir,
    env: { ...clean, ...env },
    encoding: 'utf8',
    timeout: RUN_LIMIT_MS,
    killSignal: 'SIGKILL',
  })
  return { status: result.status, output: `${result.stdout}${result.stderr}` }
}

const options = { timeout: TEST_LIMIT_MS }

test('a local run writes the cache in node_modules and a second run passes', options, () => {
  const dir = makePackage()
  const first = lint(dir)
  assert.equal(first.status, 0, first.output)
  assert.ok(existsSync(join(dir, CACHE)), 'no cache file after the first run')
  assert.match(readFileSync(join(dir, CACHE), 'utf8'), /a\.js/)
  const second = lint(dir)
  assert.equal(second.status, 0, second.output)
})

test('a run with CI set writes no cache', options, () => {
  const dir = makePackage()
  const run = lint(dir, { CI: 'true' })
  assert.equal(run.status, 0, run.output)
  assert.equal(existsSync(join(dir, CACHE)), false)
  assert.equal(existsSync(join(dir, '.eslintcache')), false)
})

test('a change of the ESLint configuration invalidates the cache', options, () => {
  const dir = makePackage()
  writeFileSync(join(dir, 'a.js'), 'export var a = 1;\n')
  assert.equal(lint(dir).status, 0)
  writeFileSync(join(dir, 'eslint.config.mjs'), CONFIG("'probe/by-version': 'error', 'no-var': 'error'"))
  const run = lint(dir)
  assert.equal(run.status, 1, run.output)
  assert.match(run.output, /no-var/)
})

test('a change of a plugin version invalidates the cache', options, () => {
  const dir = makePackage()
  assert.equal(lint(dir).status, 0)
  writeFileSync(join(dir, 'probe.mjs'), pluginSource('2'))
  const run = lint(dir)
  assert.equal(run.status, 1, run.output)
  assert.match(run.output, /version 2/)
})

test('a change of a file is linted again', options, () => {
  const dir = makePackage()
  writeFileSync(join(dir, 'eslint.config.mjs'), CONFIG("'probe/by-version': 'error', 'no-var': 'error'"))
  assert.equal(lint(dir).status, 0)
  writeFileSync(join(dir, 'a.js'), 'export var a = 1;\n')
  const run = lint(dir)
  assert.equal(run.status, 1, run.output)
  assert.match(run.output, /no-var/)
})

test('a stale cache entry is a fault with no CI, and a run with CI does not use it', options, () => {
  const dir = makePackage()
  writeFileSync(
    join(dir, 'probe.mjs'),
    `import { existsSync } from 'node:fs'
export default {
  meta: { name: 'probe', version: '1' },
  rules: {
    'by-version': {
      create: (context) => ({
        Program: (node) => {
          if (!existsSync('dist.flag')) context.report({ node, message: 'no dist' })
        },
      }),
    },
  },
}
`,
  )
  const first = lint(dir)
  assert.equal(first.status, 1, first.output)
  writeFileSync(join(dir, 'dist.flag'), '')
  const stale = lint(dir)
  assert.equal(stale.status, 1, 'the cache entry is not stale: ' + stale.output)
  const fresh = lint(dir, { CI: 'true' })
  assert.equal(fresh.status, 0, fresh.output)
})
