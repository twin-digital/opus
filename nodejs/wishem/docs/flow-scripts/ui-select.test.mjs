// Usage: node --test ui-select.test.mjs
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { after, test } from 'node:test'
import { discoverPackages } from './check-change.mjs'
import { directSteps, isDirect, selectUi } from './ui-select.mjs'

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..')
const APP = '@thrashplay/wishem-workbench-app'
const PIXI = '@thrashplay/wishem-pixi-page'
const LEVEL = '@t/level'
const LIB = '@t/lib'
const TMP = join(REPO, '.superpowers')
mkdirSync(TMP, { recursive: true })
const made = []
after(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true })
})

/** Writes files (path to text) under a root and returns the root. */
const write = (root, files) => {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), text)
  }
  return root
}

const pkg = (name, uiScript) =>
  JSON.stringify({ name, scripts: uiScript ? { 'test:ui': 'x', test: 'x' } : { test: 'x' } })

/** A repository with two spec-level packages, one package-level package, and one package with no `test:ui`. */
const makeRepo = () => {
  const root = mkdtempSync(join(TMP, 'ui-select-'))
  made.push(root)
  write(root, {
    'pnpm-workspace.yaml': "packages:\n  - 'pk/*'\n",
    'pk/app/package.json': pkg(APP, true),
    'pk/app/playwright.config.ts': '',
    'pk/app/src/page.ts': '',
    'pk/app/src/hot.test.ts': '',
    'pk/app/README.md': '',
    'pk/app/tests/__screenshots__/a.png': '',
    'pk/app/tests/a.spec.ts': "import { x } from './support.js'\n",
    'pk/app/tests/b.spec.ts': "import { y } from './mid.js'\nimport type { Z } from './types.ts'\n",
    'pk/app/tests/c.spec.ts': "const f = await import('./gone-support.js')\n",
    'pk/app/tests/d.guide.spec.ts': '',
    'pk/app/tests/style-guide.spec.ts': '',
    'pk/app/tests/support.ts': '',
    'pk/app/tests/mid.ts': "export { z } from './deep.js'\n",
    'pk/app/tests/deep.ts': '',
    'pk/app/tests/types.ts': '',
    'pk/app/tests/orphan.ts': '',
    'pk/app/tests/node_modules/x.spec.ts': '',
    'pk/pix/package.json': pkg(PIXI, true),
    'pk/pix/tests/reconnect.spec.ts': '',
    'pk/pix/tests/other.spec.ts': '',
    'pk/level/package.json': pkg(LEVEL, true),
    'pk/level/src/index.ts': '',
    'pk/level/tests/x.ui.test.ts': "import { h } from './help.ts'\n",
    'pk/level/tests/y.guide.test.ts': '',
    'pk/level/tests/help.ts': '',
    'pk/level/tests/local-registry.test.ts': '',
    'pk/lib/package.json': pkg(LIB, false),
    'pk/lib/src/lib.ts': '',
    'pk/lib/src/link.ts': '',
    'docs/heavy.mjs': '',
  })
  return { root, packages: discoverPackages(root) }
}

const select = (files) => {
  const { root, packages } = makeRepo()
  return selectUi(packages, files, root)
}

const ALL_APP = [
  'tests/a.spec.ts',
  'tests/b.spec.ts',
  'tests/c.spec.ts',
  'tests/d.guide.spec.ts',
  'tests/style-guide.spec.ts',
]
const ALL_LEVEL = ['tests/local-registry.test.ts', 'tests/x.ui.test.ts', 'tests/y.guide.test.ts']

const NONE = new Map([
  [APP, 'none'],
  [PIXI, 'none'],
  [LEVEL, 'none'],
])

test('config, text, screenshot, and unit test files select no spec', () => {
  const files = [
    'pk/app/playwright.config.ts',
    'pk/app/README.md',
    'pk/app/src/hot.test.ts',
    'pk/app/tests/__screenshots__/a.png',
    'pk/lib/src/lib.ts',
    'nodejs/wishem/sample-product/model/x.json',
  ]
  assert.deepEqual(select(files), NONE)
})

test('a changed file of src/ selects each spec of its package, also the style guide spec', () => {
  assert.deepEqual(select(['pk/app/src/page.ts']), new Map([...NONE, [APP, ALL_APP]]))
  assert.deepEqual(select(['pk/level/src/index.ts']).get(LEVEL), ALL_LEVEL)
  assert.deepEqual(select(['pk/app/src/page.ts', 'pk/level/src/index.ts']).get(LEVEL), ALL_LEVEL)
})

test('a changed spec file selects itself and each other package has none', () => {
  assert.deepEqual(select(['pk/pix/tests/reconnect.spec.ts']), new Map([...NONE, [PIXI, ['tests/reconnect.spec.ts']]]))
})

test('a changed node test file of a UI package selects itself', () => {
  assert.deepEqual(select(['pk/level/tests/y.guide.test.ts']).get(LEVEL), ['tests/y.guide.test.ts'])
  assert.deepEqual(select(['pk/level/tests/local-registry.test.ts']).get(LEVEL), ['tests/local-registry.test.ts'])
})

test('a deleted spec file selects nothing', () => {
  assert.deepEqual(select(['pk/pix/tests/gone.spec.ts']), NONE)
})

test('a helper file selects the specs that import it, also through other helpers', () => {
  assert.deepEqual(select(['pk/app/tests/support.ts']).get(APP), ['tests/a.spec.ts'])
  assert.deepEqual(select(['pk/app/tests/deep.ts']).get(APP), ['tests/b.spec.ts'])
  assert.deepEqual(select(['pk/app/tests/types.ts']).get(APP), ['tests/b.spec.ts'])
  assert.deepEqual(select(['pk/app/tests/gone-support.ts']).get(APP), ['tests/c.spec.ts'])
  assert.deepEqual(select(['pk/level/tests/help.ts']).get(LEVEL), ['tests/x.ui.test.ts'])
})

test('a helper file that no spec imports selects nothing', () => {
  assert.deepEqual(select(['pk/app/tests/orphan.ts']), NONE)
})

test('the results of the files join to one sorted list with no double entry', () => {
  const files = ['pk/app/tests/b.spec.ts', 'pk/app/tests/support.ts', 'pk/app/tests/b.spec.ts']
  assert.deepEqual(select(files).get(APP), ['tests/a.spec.ts', 'tests/b.spec.ts'])
})

const scriptOf = (name) => discoverPackages(REPO).get(name).scripts['test:ui']

test('a package is direct when its test:ui runs node --test', () => {
  assert.equal(isDirect(scriptOf(APP)), false)
  assert.equal(isDirect(scriptOf(PIXI)), false)
  assert.equal(isDirect('x'), false)
  for (const name of ['bench', 'renderer-godot', 'product-build', 'designer-driver', 'three-renderers'])
    assert.equal(isDirect(scriptOf(`@thrashplay/wishem-${name}`)), true, name)
  assert.equal(isDirect(scriptOf('@thrashplay/wishem')), true)
})

const steps = (name, files) => directSteps(scriptOf(name), files).map((step) => step.join(' '))

test('directSteps puts the selected files in place of the globs', () => {
  assert.deepEqual(steps('@thrashplay/wishem-bench', ['tests/frame-case.ui.test.ts']), [
    'node scripts/browser-server.ts node --test --test-concurrency=1 tests/frame-case.ui.test.ts',
  ])
  assert.deepEqual(steps('@thrashplay/wishem', ['tests/install.guide.test.ts']), [
    'node --test --test-global-setup=tests/global-setup.ts tests/install.guide.test.ts',
  ])
})

test('directSteps runs no step that has no selected file', () => {
  assert.deepEqual(steps('@thrashplay/wishem-renderer-godot', ['tests/pack.ui.test.ts']), [
    'node --test --test-concurrency=1 tests/pack.ui.test.ts',
  ])
})

test('directSteps gives the files of no node step to the Playwright step', () => {
  assert.deepEqual(steps('@thrashplay/wishem-product-build', ['tests/page.ui.test.ts']), [
    'node scripts/browser-server.ts playwright test tests/page.ui.test.ts',
  ])
  assert.deepEqual(steps('@thrashplay/wishem-product-build', ['tests/godot.ui.test.ts', 'tests/page.ui.test.ts']), [
    'node --test --test-concurrency=1 tests/godot.ui.test.ts',
    'node scripts/browser-server.ts playwright test tests/page.ui.test.ts',
  ])
})

test('directSteps refuses a file that no step can run', () => {
  assert.throws(() => directSteps('node --test tests/a.test.ts', ['tests/b.test.ts']), /tests\/b\.test\.ts/)
})
