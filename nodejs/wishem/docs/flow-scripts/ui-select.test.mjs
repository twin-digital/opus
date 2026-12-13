// Usage: node --test ui-select.test.mjs
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { after, test } from 'node:test'
import { discoverPackages } from './check-change.mjs'
import { SPEC_LEVEL, UI_MAP, selectUi, specFiles } from './ui-select.mjs'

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
    'pk/lib/package.json': pkg(LIB, false),
    'pk/lib/src/lib.ts': '',
    'pk/lib/src/link.ts': '',
    'docs/heavy.mjs': '',
  })
  return { root, packages: discoverPackages(root) }
}

const MAP = [
  {
    package: APP,
    name: 'one',
    sources: ['pk/lib/src/lib.ts', 'pk/app/data/'],
    specs: ['tests/d.guide.spec.ts', 'tests/a.spec.ts'],
  },
  { package: APP, name: 'two', sources: ['pk/lib/src/'], specs: ['tests/b.spec.ts'] },
]

const select = (files, map = MAP) => {
  const { root, packages } = makeRepo()
  return selectUi(packages, files, root, map)
}

const NONE = new Map([
  [APP, 'none'],
  [PIXI, 'none'],
  [LEVEL, 'none'],
])

test('gives one result for each package with test:ui and none for a change with no UI code', () => {
  assert.deepEqual(select(['docs/heavy.mjs', 'pk/lib/src/link.ts', 'nodejs/wishem/hub/src/link.ts'], []), NONE)
})

test('text, unit test, and screenshot files select nothing', () => {
  const files = ['pk/app/README.md', 'pk/app/src/hot.test.ts', 'pk/app/tests/__screenshots__/a.png', 'docs/x.md']
  assert.deepEqual(select(files), NONE)
})

test('a .test. file under tests is a support file, not a unit test', () => {
  assert.equal(select(['pk/app/tests/support.test.ts']).get(APP), 'all')
})

test('a source of a map entry selects the specs of that entry, sorted', () => {
  const result = select(['pk/app/data/x.json'])
  assert.deepEqual(result.get(APP), ['tests/a.spec.ts', 'tests/d.guide.spec.ts'])
})

test('a map source under the tests folder of a spec-level package selects the specs of its entry, not all', () => {
  const map = [
    {
      package: APP,
      name: 'fx',
      sources: ['pk/app/tests/fixtures/', 'pk/app/tests/asset.json'],
      specs: ['tests/b.spec.ts'],
    },
  ]
  assert.deepEqual(select(['pk/app/tests/fixtures/stage/product.json'], map).get(APP), ['tests/b.spec.ts'])
  assert.deepEqual(select(['pk/app/tests/asset.json'], map).get(APP), ['tests/b.spec.ts'])
  assert.equal(select(['pk/app/tests/orphan.ts'], map).get(APP), 'all')
})

test('a source with no trailing slash matches only that file; a folder source matches its files', () => {
  assert.deepEqual(select(['pk/lib/src/lib.ts']).get(APP), [
    'tests/a.spec.ts',
    'tests/b.spec.ts',
    'tests/d.guide.spec.ts',
  ])
  assert.deepEqual(select(['pk/lib/src/link.ts']).get(APP), ['tests/b.spec.ts'])
  assert.equal(select(['pk/lib/src/lib.tsx'], [MAP[0]]).get(APP), 'none')
})

test('the pixel view specs run for each folder that their server reads', () => {
  const { sources } = UI_MAP.find(({ name }) => name === 'pixel-view')
  for (const folder of ['sample-product/', 'tests/fixtures/asset-list/', 'tests/fixtures/pixel-view/'])
    assert.ok(
      sources.some((source) => source.endsWith(folder)),
      folder,
    )
})

test('the tool tab specs run for the React renderer', () => {
  const { sources } = UI_MAP.find(({ name }) => name === 'tool-tabs')
  assert.ok(sources.some((source) => source.endsWith('renderer-react/')))
})

test('the project build spec runs for the product build and the command', () => {
  const { sources } = UI_MAP.find(({ name }) => name === 'project-build')
  for (const folder of ['product-build/', 'command/'])
    assert.ok(
      sources.some((source) => source.endsWith(folder)),
      folder,
    )
})

test('a source in a package with no test:ui selects through the map', () => {
  assert.equal(select(['pk/lib/src/link.ts']).get(LIB), undefined)
  assert.deepEqual(select(['pk/lib/src/link.ts']).get(APP), ['tests/b.spec.ts'])
})

test('a changed spec file selects itself and each other package has none', () => {
  assert.deepEqual(select(['pk/pix/tests/reconnect.spec.ts']), new Map([...NONE, [PIXI, ['tests/reconnect.spec.ts']]]))
})

test('a deleted spec file selects nothing', () => {
  assert.deepEqual(select(['pk/pix/tests/gone.spec.ts']), NONE)
  assert.deepEqual(select(['pk/pix/tests/gone.spec.ts', 'pk/pix/tests/other.spec.ts']).get(PIXI), [
    'tests/other.spec.ts',
  ])
})

test('a support file selects the specs that import it', () => {
  assert.deepEqual(select(['pk/app/tests/support.ts']).get(APP), ['tests/a.spec.ts'])
})

test('a support file selects the specs that import it through other support files', () => {
  assert.deepEqual(select(['pk/app/tests/deep.ts']).get(APP), ['tests/b.spec.ts'])
  assert.deepEqual(select(['pk/app/tests/types.ts']).get(APP), ['tests/b.spec.ts'])
})

test('a deleted support file selects the specs that import it', () => {
  assert.deepEqual(select(['pk/app/tests/gone-support.ts']).get(APP), ['tests/c.spec.ts'])
})

test('a support file that no spec imports selects all', () => {
  assert.equal(select(['pk/app/tests/orphan.ts']).get(APP), 'all')
})

test('a source with no map entry selects all specs of its UI package', () => {
  assert.equal(select(['pk/app/playwright.config.ts']).get(APP), 'all')
  assert.equal(select(['pk/app/src/page.ts']).get(APP), 'all')
})

test('a package-level UI package gets all for each other file', () => {
  const result = select(['pk/level/src/index.ts'])
  assert.equal(result.get(LEVEL), 'all')
  assert.equal(result.get(APP), 'none')
})

test('a file of a package with no test:ui selects nothing', () => {
  assert.deepEqual(select(['pk/lib/src/link.ts'], []), NONE)
})

test('the join: all wins over a list, and a list wins over none', () => {
  assert.equal(select(['pk/app/playwright.config.ts', 'pk/app/tests/a.spec.ts']).get(APP), 'all')
  assert.equal(select(['pk/app/tests/a.spec.ts', 'pk/app/playwright.config.ts']).get(APP), 'all')
  assert.deepEqual(select(['pk/app/tests/b.spec.ts', 'pk/app/README.md']).get(APP), ['tests/b.spec.ts'])
  assert.deepEqual(select(['pk/app/tests/b.spec.ts', 'pk/app/tests/a.spec.ts', 'pk/app/tests/b.spec.ts']).get(APP), [
    'tests/a.spec.ts',
    'tests/b.spec.ts',
  ])
})

test('specFiles lists the spec files sorted and relative to the package', () => {
  const { root } = makeRepo()
  assert.deepEqual(specFiles(root, 'pk/app'), [
    'tests/a.spec.ts',
    'tests/b.spec.ts',
    'tests/c.spec.ts',
    'tests/d.guide.spec.ts',
    'tests/style-guide.spec.ts',
  ])
  assert.deepEqual(specFiles(root, 'pk/level'), [])
})

test('the spec-level packages are the workbench app and the pixi page', () => {
  assert.deepEqual(SPEC_LEVEL, [APP, PIXI])
})

const real = () => {
  const packages = discoverPackages(REPO)
  return { packages, dirOf: (name) => packages.get(name)?.dir }
}

test('the real map names each spec file of each spec-level package', () => {
  const { dirOf } = real()
  for (const name of SPEC_LEVEL) {
    const named = new Set(UI_MAP.filter((entry) => entry.package === name).flatMap((entry) => entry.specs))
    const missing = specFiles(REPO, dirOf(name)).filter((spec) => !named.has(spec))
    assert.deepEqual(missing, [], `${name}: no UI map entry names ${missing.join(', ')}`)
  }
})

test('each source and each spec of the real map exists', () => {
  const { dirOf } = real()
  for (const entry of UI_MAP) {
    assert.ok(SPEC_LEVEL.includes(entry.package), `${entry.name}: ${entry.package} is not spec-level`)
    for (const source of entry.sources) {
      assert.ok(existsSync(join(REPO, source)), `${entry.name}: the source ${source} does not exist`)
      if (source.endsWith('/')) assert.ok(source.startsWith('nodejs/'), `${entry.name}: ${source}`)
    }
    for (const spec of entry.specs) {
      const file = join(REPO, dirOf(entry.package), spec)
      assert.ok(existsSync(file), `${entry.name}: the spec ${spec} does not exist`)
    }
  }
})

test('the real map has one entry for each Playwright project and no name twice', () => {
  const { dirOf } = real()
  const names = UI_MAP.map((entry) => entry.name)
  assert.equal(new Set(names).size, names.length)
  for (const [name, config] of [
    [APP, 'workbench-app/playwright.config.ts'],
    [PIXI, 'pixi-page/playwright.config.ts'],
  ]) {
    const text = readFileSync(join(REPO, 'nodejs/wishem', config), 'utf8')
    const projects = text.slice(text.indexOf('projects: [')).match(/^ {6}name: '([^']+)'/gm) ?? []
    assert.ok(projects.length > 0, `${config} has no project`)
    for (const line of projects) {
      const project = /'([^']+)'/.exec(line)[1]
      assert.ok(
        UI_MAP.some((entry) => entry.package === name && entry.name === project),
        `${name}: no UI map entry for the project ${project}`,
      )
    }
    assert.ok(dirOf(name))
  }
})
