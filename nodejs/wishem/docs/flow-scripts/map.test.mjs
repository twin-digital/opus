// Usage: node --test map.test.mjs
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { run } from './map.mjs'

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'map.mjs')
const temps = []
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true })
})

const tree = (files) => {
  const root = mkdtempSync(join(tmpdir(), 'map-test-'))
  temps.push(root)
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), text)
  }
  return root
}

const json = (value) => JSON.stringify(value)

const BASE = {
  '.gitignore': '.superpowers/\ndist/\n',
  'nodejs/wishem/core/package.json': json({
    name: '@x/core',
    exports: { '.': { source: './src/index.ts' }, './util': { source: './src/util.ts' } },
  }),
  'nodejs/wishem/core/src/index.ts': "export * from './store.js'\nexport { helper } from './util.js'\n",
  'nodejs/wishem/core/src/store.ts':
    '/** The store holds entities. */\nexport const createStore = () => 1\n\nexport interface Model {}\n',
  'nodejs/wishem/core/src/util.ts': 'export const helper = () => 2\n',
  'nodejs/wishem/core/src/store.test.ts':
    "import { createStore } from './index.js'\n\ndescribe('store', () => {\n  it('creates a store', () => {\n    createStore()\n  })\n})\n",
  'nodejs/wishem/hub/package.json': json({ name: '@x/hub', exports: { '.': { source: './src/hub.ts' } } }),
  'nodejs/wishem/hub/src/hub.ts':
    "import { createStore } from '@x/core'\nimport { helper } from '@x/core/util'\nimport { gone } from './missing.js'\n\nexport const startHub = () => createStore() + helper() + gone\n",
  'nodejs/wishem/hub/src/hub.test.ts':
    "import { startHub } from './hub.js'\n\ntest('starts a hub', () => startHub())\n",
  'nodejs/wishem/hub/node_modules/junk/index.ts': 'export const junk = 1\n',
  'nodejs/wishem/hub/dist/out.ts': 'export const built = 1\n',
  'nodejs/wishem/docs/glossary.md':
    '# Glossary\n\n## Things\n\n**Hub**: The part that connects subsystems.\n\n## Terms that are not used\n\n| Do not use | Use | Reason |\n| --- | --- | --- |\n| Kernel, microkernel | Hub | One word. |\n| Core, for the hub | Store, for the entities | Two meanings. |\n',
  'nodejs/wishem/docs/rules.md':
    '# Rules\n\n## R1. Keep one store\n\nCall `createStore` once. Use `StoreLimit` for the size.\n',
  'nodejs/wishem/agent/guide/script-api.md': '# Script API\n\nUse `createStore` in a script.\n',
  'nodejs/wishem/hub/tsconfig.json': '{}\n',
  'openspec/specs/wishem/core/store/spec.md':
    '# Store\n\n## Requirements\n\n### Requirement: The store keeps entities\n\nThe store SHALL expose `createStore` and `StoreLimit`.\n\n#### Scenario: Create\n\n- **WHEN** a script calls `createStore`\n- **THEN** a store exists\n',
  'openspec/changes/7-grow/proposal.md': '# Grow the store\n',
  'openspec/changes/7-grow/specs/wishem/core/store/spec.md':
    '## MODIFIED Requirements\n\n### Requirement: The store keeps entities\n\nThe store SHALL grow.\n\n## ADDED Requirements\n\n### Requirement: A new thing\n\nText.\n',
  'openspec/changes/archive/2026-01-01-1-old/proposal.md': '# Old oldmarker\n',
}

const q = (root, args) => run([...args, '--root', root])

test('maps roots, kinds, and skipped folders', () => {
  const root = tree(BASE)
  const all = JSON.parse(q(root, ['find', 'store', 'script', '--json', '--max', '60000']).output)
  assert.deepEqual(Object.keys(all.groups).toSorted(), ['change', 'config', 'doc', 'guide', 'source', 'spec', 'test'])
  const paths = Object.values(all.groups).flatMap((g) => g.entries.map((e) => e.path))
  assert.ok(!paths.some((p) => p.includes('node_modules') || p.includes('/dist/')))
  assert.ok(!paths.some((p) => p.includes('archive')))
  assert.ok(paths.includes('nodejs/wishem/agent/guide/script-api.md'))
})

test('only a folder pattern of .gitignore hides a folder, and a bare name does not', () => {
  const root = tree({
    ...BASE,
    '.gitignore': '.superpowers/\ncore\nout/\n',
    'nodejs/wishem/core/src/kept.ts': 'export const keptMarker = 1\n',
    'nodejs/wishem/hub/out/gone.ts': 'export const goneMarker = 1\n',
    'nodejs/wishem/hub/dist-style/gone2.ts': 'export const goneTwoMarker = 1\n',
  })
  assert.match(q(root, ['find', 'keptMarker']).output, /kept\.ts:1 +export keptMarker/)
  assert.doesNotMatch(q(root, ['find', 'goneMarker']).output, /gone\.ts/)
  assert.doesNotMatch(q(root, ['find', 'goneTwoMarker']).output, /gone2\.ts/)
})

test('a file row has its first doc line, and exports have lines', () => {
  const root = tree(BASE)
  const out = [q(root, ['find', 'store']).output, q(root, ['find', 'model']).output].join('\n')
  assert.match(out, /nodejs\/wishem\/core\/src\/store\.ts:1 +file The store holds entities\./)
  assert.match(out, /nodejs\/wishem\/core\/src\/store\.ts:2 +export createStore/)
  assert.match(out, /nodejs\/wishem\/core\/src\/store\.ts:4 +export Model/)
})

test('Markdown headings, requirements, scenarios, and test titles have lines', () => {
  const root = tree(BASE)
  const out = ['keeps', 'creates', 'create'].map((term) => q(root, ['find', term]).output).join('\n')
  assert.match(out, /spec\.md:5 +requirement The store keeps entities/)
  assert.match(out, /spec\.md:9 +scenario Create/)
  assert.match(out, /store\.test\.ts:4 +test creates a store/)
  assert.match(q(root, ['find', 'keep']).output, /rules\.md:3 +heading R1\. Keep one store/)
})

test('around a symbol: definition, importers through names, subpaths, and barrels, and tests', () => {
  const root = tree(BASE)
  const out = q(root, ['around', 'createStore']).output
  assert.match(out, /EXACT/)
  assert.match(out, /definition +nodejs\/wishem\/core\/src\/store\.ts:2/)
  assert.match(out, /importer +nodejs\/wishem\/hub\/src\/hub\.ts:1/)
  assert.match(out, /importer +nodejs\/wishem\/core\/src\/index\.ts/)
  assert.match(out, /test +nodejs\/wishem\/core\/src\/store\.test\.ts:1/)
  const sub = q(root, ['around', 'helper']).output
  assert.match(sub, /importer +nodejs\/wishem\/hub\/src\/hub\.ts:2/)
  assert.doesNotMatch(sub, /missing\.js/)
})

test('around a symbol follows a destructured dynamic import and lists a use of the name with no import', () => {
  const root = tree({
    ...BASE,
    'nodejs/wishem/hub/src/lazy.ts':
      "export const load = async () => {\n  const { helper } = await import('@x/core/util')\n  return helper()\n}\n",
    'nodejs/wishem/hub/src/same-name.ts': 'const helper = 1\nexport const other = helper\n',
  })
  const out = q(root, ['around', 'helper']).output
  assert.match(out, /importer +nodejs\/wishem\/hub\/src\/lazy\.ts:2/)
  const [exact, shared] = out.split(/BY SHARED IDENTIFIERS/)
  assert.doesNotMatch(exact, /same-name\.ts/)
  assert.match(shared, /same-name\.ts:1 +uses the name, no import/)
})

test('around a symbol names the links by shared identifiers separately', () => {
  const root = tree(BASE)
  const out = q(root, ['around', 'createStore']).output
  const [exact, shared] = out.split(/BY SHARED IDENTIFIERS/)
  assert.match(exact, /importer/)
  assert.doesNotMatch(exact, /rules\.md/)
  assert.match(shared, /rules\.md/)
  assert.match(shared, /spec\.md:7/)
})

test('an import of a built file resolves to its source file', () => {
  const root = tree({
    ...BASE,
    'nodejs/wishem/docs/demo.mjs': "const { startHub } = await import('../hub/dist/hub.js')\nstartHub()\n",
  })
  assert.match(q(root, ['around', 'startHub']).output, /importer +nodejs\/wishem\/docs\/demo\.mjs:1/)
})

test('a requirement with no usable identifier lists the files of its spec area', () => {
  const root = tree({
    ...BASE,
    'openspec/specs/wishem/hub/hub/spec.md': '# Hub\n\n### Requirement: A hub starts\n\nThe hub SHALL start.\n',
  })
  const out = q(root, ['around', 'A hub starts']).output
  assert.match(out, /area +nodejs\/wishem\/hub\/src\/hub\.ts:1 +same area: hub\/hub/)
  assert.match(out, /area +nodejs\/wishem\/hub\/src\/hub\.test\.ts/)
  assert.doesNotMatch(out, /area +nodejs\/wishem\/core/)
})

test('a requirement row of a symbol points into its own requirement', () => {
  const root = tree({
    ...BASE,
    'openspec/specs/wishem/core/store/spec.md': `${BASE['openspec/specs/wishem/core/store/spec.md']}\n### Requirement: A second one\n\nThe store SHALL also use \`createStore\`.\n`,
  })
  const out = q(root, ['around', 'createStore']).output
  assert.match(out, /spec\.md:7 +requirement The store keeps entities/)
  assert.match(out, /spec\.md:16 +requirement A second one/)
})

test('around a requirement: code, tests, docs by shared identifiers, and the open change', () => {
  const root = tree(BASE)
  const out = q(root, ['around', 'The store keeps entities']).output
  const [exact, shared] = out.split(/BY SHARED IDENTIFIERS/)
  assert.match(shared, /store\.ts:2/)
  assert.match(shared, /store\.test\.ts/)
  assert.match(shared, /rules\.md/)
  assert.match(shared, /script-api\.md/)
  assert.match(shared, /createStore/)
  assert.match(exact, /change +openspec\/changes\/7-grow\/specs\/wishem\/core\/store\/spec\.md:3 +modifies/)
})

test('a common identifier is left out and the limit is printed', () => {
  const files = { ...BASE }
  for (let i = 0; i < 6; i += 1) files[`nodejs/wishem/core/src/c${i}.ts`] = `export const c${i} = 'StoreLimit'\n`
  const root = tree(files)
  const out = q(root, ['around', 'The store keeps entities', '--common-limit', '5']).output
  assert.match(out, /common-identifier limit: 5 files/)
  assert.match(out, /ignored: .*StoreLimit/)
  assert.doesNotMatch(out, /c0\.ts/)
})

test('glossary table gives synonyms only from the glossary', () => {
  const root = tree(BASE)
  const out = q(root, ['find', 'kernel']).output
  assert.match(out, /synonyms: .*hub/i)
  assert.match(out, /hub\.ts/)
  assert.doesNotMatch(q(root, ['find', 'zebra']).output, /synonyms:/)
  assert.doesNotMatch(q(root, ['find', 'store']).output, /kernel/i)
})

test('find ranks, groups by kind, and says which kinds have no hit', () => {
  const root = tree(BASE)
  const out = q(root, ['find', 'startHub']).output
  assert.match(out, /source: \d+ hits?/)
  assert.match(out, /test: 1 hit/)
  assert.match(out, /spec: no hit/)
  assert.match(out, /guide: no hit/)
  assert.ok(out.indexOf('hub.ts:5') < out.indexOf('hub.test.ts'))
})

test('find with no hit says so for each kind', () => {
  const root = tree(BASE)
  const { output, code } = q(root, ['find', 'zzzunknown'])
  assert.equal(code, 0)
  for (const kind of ['source', 'test', 'spec', 'change', 'guide', 'doc', 'config'])
    assert.match(output, new RegExp(`${kind}: no hit`))
})

test('a cut shows the count of left-out entries', () => {
  const files = { ...BASE }
  for (let i = 0; i < 12; i += 1) files[`nodejs/wishem/core/src/w${i}.ts`] = `export const widget${i} = 1\n`
  const root = tree(files)
  const out = q(root, ['find', 'widget', '--cap', '3']).output
  assert.match(out, /source: 12 hits, 3 shown/)
  assert.match(out, /9 more source hits not shown/)
  const all = JSON.parse(q(root, ['find', 'widget', '--cap', '3', '--json']).output)
  assert.equal(all.groups.source.total, 12)
  assert.equal(all.groups.source.entries.length, 3)
})

test('the output stays under --max and cuts with a count', () => {
  const files = { ...BASE }
  for (let i = 0; i < 80; i += 1) files[`nodejs/wishem/core/src/w${i}.ts`] = `export const widget${i} = 1\n`
  const root = tree(files)
  const out = q(root, ['find', 'widget', '--max', '1500']).output
  assert.ok(Buffer.byteLength(out) <= 1600)
  assert.match(out, /more source hits not shown/)
  assert.ok(Buffer.byteLength(q(root, ['find', 'widget']).output) <= 6600)
})

test('an ambiguous name lists the candidates', () => {
  const root = tree({ ...BASE, 'nodejs/wishem/hub/src/other.ts': 'export const helper = 3\n' })
  const { output, code } = q(root, ['around', 'helper'])
  assert.equal(code, 3)
  assert.match(output, /ambiguous: 2 candidates/)
  assert.match(output, /nodejs\/wishem\/core\/src\/util\.ts#helper:1 +symbol/)
  assert.match(output, /nodejs\/wishem\/hub\/src\/other\.ts#helper:1 +symbol/)
  const picked = q(root, ['around', 'nodejs/wishem/hub/src/other.ts#helper'])
  assert.equal(picked.code, 0)
  assert.match(picked.output, /definition +nodejs\/wishem\/hub\/src\/other\.ts:1/)
})

test('a name that exists nowhere exits 1, and a missing root exits 2', () => {
  const root = tree(BASE)
  const none = q(root, ['around', 'nothingHere'])
  assert.equal(none.code, 1)
  assert.match(none.output, /not found: "nothingHere"/)
  const bad = run(['find', 'x', '--root', join(root, 'nope')])
  assert.equal(bad.code, 2)
  assert.match(bad.output, /root not found/)
})

test('hyphen, underscore, and case differences in terms match', () => {
  const root = tree({ ...BASE, 'nodejs/wishem/core/src/rp.ts': 'export const readPack = 1\n' })
  for (const term of ['Read-Pack', 'read_pack', 'READPACK', 'readPack', 'read pack']) {
    assert.match(q(root, ['find', term]).output, /rp\.ts:1 +export readPack/, term)
  }
})

test('archive changes are off by default and on with --archive', () => {
  const root = tree(BASE)
  assert.match(q(root, ['find', 'oldmarker']).output, /change: no hit/)
  assert.match(q(root, ['find', 'oldmarker', '--archive']).output, /archive\/2026-01-01-1-old\/proposal\.md:1/)
})

test('the cache serves the same map, and a content change invalidates it', () => {
  const root = tree(BASE)
  const first = q(root, ['find', 'createStore'])
  assert.ok(first.stats.parsed > 0)
  assert.equal(first.stats.cached, 0)
  const second = q(root, ['find', 'createStore'])
  assert.equal(second.stats.parsed, 0)
  assert.equal(second.output, first.output)
  writeFileSync(join(root, 'nodejs/wishem/core/src/util.ts'), 'export const helper = () => 2\nexport const fresh = 1\n')
  const third = q(root, ['find', 'fresh'])
  assert.equal(third.stats.parsed, 1)
  assert.match(third.output, /util\.ts:2 +export fresh/)
})

test('no cache is written when .superpowers is not ignored', () => {
  const root = tree({ ...BASE, '.gitignore': 'dist/\n' })
  q(root, ['find', 'store'])
  const again = q(root, ['find', 'store'])
  assert.equal(again.stats.cached, 0)
})

test('output is deterministic and --json parses', () => {
  const root = tree(BASE)
  const a = q(root, ['around', 'createStore', '--no-cache']).output
  const b = q(root, ['around', 'createStore']).output
  assert.equal(a, b)
  const data = JSON.parse(q(root, ['around', 'createStore', '--json']).output)
  assert.equal(data.target.name, 'createStore')
  assert.ok(data.exact.source.length > 0)
  assert.ok(data.shared.doc.length > 0)
})

test('the command line works with --root and prints usage on a bad call', () => {
  const root = tree(BASE)
  const out = execFileSync('node', [SCRIPT, 'find', 'createStore', '--root', root], { encoding: 'utf8' })
  assert.match(out, /store\.ts:2/)
  const bad = run(['frob'])
  assert.equal(bad.code, 2)
  assert.match(bad.output, /usage:/)
})

const git = (root, ...args) =>
  execFileSync(
    'git',
    ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-C', root, ...args],
    { encoding: 'utf8' },
  )
const commit = (root, message) => {
  git(root, 'add', '-A')
  git(root, 'commit', '-q', '-m', message)
  return git(root, 'rev-parse', '--short', 'HEAD').trim()
}
const HEADING = '### Requirement: A hub starts cleanly\n\nThe hub SHALL start.\n'
const SPEC = 'openspec/specs/wishem/hub/hub/spec.md'

const historyTree = () => {
  const root = tree({
    '.gitignore': '.superpowers/\n',
    'nodejs/wishem/hub/package.json': json({ name: '@x/hub' }),
  })
  git(root, 'init', '-q', '-b', 'main')
  commit(root, 'base')
  mkdirSync(join(root, 'openspec/specs/wishem/hub/hub'), { recursive: true })
  writeFileSync(join(root, SPEC), `# Hub\n\n${HEADING}\n#### Scenario: Boot\n\n- **WHEN** it boots\n`)
  writeFileSync(join(root, 'nodejs/wishem/hub/src-boot.ts'), 'export const boot = 1\n')
  writeFileSync(join(root, 'nodejs/wishem/hub/src-boot.test.ts'), "test('starts the hub cleanly', () => {})\n")
  const first = commit(root, 'add the requirement')
  for (let i = 0; i < 70; i += 1)
    writeFileSync(join(root, `nodejs/wishem/hub/bulk-${i}.ts`), `export const b${i} = 1\n`)
  mkdirSync(join(root, 'openspec/changes/9-x/specs/wishem/hub/hub'), { recursive: true })
  writeFileSync(
    join(root, 'openspec/changes/9-x/specs/wishem/hub/hub/spec.md'),
    `## MODIFIED Requirements\n\n${HEADING}`,
  )
  const bulk = commit(root, 'bulk')
  return { root, first, bulk }
}

test('around a requirement lists the files of the commits that added it, as class history', () => {
  const { root, first, bulk } = historyTree()
  const out = q(root, ['around', 'A hub starts cleanly']).output
  assert.match(out, /BY HISTORY \(class history, not exact/)
  assert.match(out, new RegExp(`history +nodejs/wishem/hub/src-boot\\.ts:1 +commit ${first}`))
  assert.match(out, /history +nodejs\/wishem\/hub\/src-boot\.test\.ts/)
  assert.match(out, new RegExp(`history skipped: ${bulk} \\(\\d+ files\\)`))
  assert.doesNotMatch(out, /bulk-1\.ts/)
})

test('history uses only commits reachable from HEAD of the root', () => {
  const { root } = historyTree()
  git(root, 'switch', '-q', '-c', 'later', 'HEAD~1')
  writeFileSync(join(root, 'nodejs/wishem/hub/late.ts'), 'export const late = 1\n')
  mkdirSync(join(root, 'openspec/changes'), { recursive: true })
  writeFileSync(join(root, 'openspec/changes/8-y.md'), `${HEADING}\n`)
  const later = commit(root, 'later knowledge')
  git(root, 'switch', '-q', 'main')
  const out = q(root, ['around', 'A hub starts cleanly']).output
  assert.doesNotMatch(out, new RegExp(later))
  assert.doesNotMatch(out, /late\.ts/)
})

test('a checkout with no history says that history is not available', () => {
  const root = tree({ ...BASE, 'openspec/specs/wishem/hub/hub/spec.md': `# Hub\n\n${HEADING}` })
  const out = q(root, ['around', 'A hub starts cleanly']).output
  assert.match(out, /history: not available \(no git history in this checkout\)/)
})

const TITLES = {
  ...BASE,
  'openspec/specs/wishem/hub/link/spec.md':
    '# Link\n\n### Requirement: A remote port reports the end of its link\n\nProse only.\n\n#### Scenario: The wire closes\n\n- **WHEN** it closes\n',
  'nodejs/wishem/hub/src/a.test.ts':
    "test('a remote port reports the end of the link', () => {})\ntest('a port opens', () => {})\ntest('a port closes', () => {})\ntest('a port waits', () => {})\ntest('the wire closes at once', () => {})\n",
  'nodejs/wishem/hub/src/b.test.ts': "test('a link has a port', () => {})\ntest('a port is a port', () => {})\n",
}

test('around a requirement ranks tests by rare words of its title and scenarios, as class title words', () => {
  const root = tree(TITLES)
  const out = q(root, ['around', 'A remote port reports the end of its link']).output
  assert.match(out, /BY TITLE WORDS \(class title words, not exact/)
  const part = out.split('BY TITLE WORDS')[1].split('BY SHARED')[0]
  assert.match(part, /title words +nodejs\/wishem\/hub\/src\/a\.test\.ts:1 +test a remote port reports/)
  assert.match(part, /a\.test\.ts:5 +test the wire closes at once/)
  assert.doesNotMatch(part, /a port opens/)
})

test('find ranks by rare words and keeps a hit only with half of the weight of the query', () => {
  const root = tree(TITLES)
  const out = q(root, ['find', 'port', 'reports', 'wire']).output
  assert.doesNotMatch(out, /a port opens/)
  assert.doesNotMatch(out, /a port waits/)
  assert.match(out, /a\.test\.ts:1 /)
})

test('find with no entry at half weight gives the best hits of each kind', () => {
  const root = tree(TITLES)
  const out = q(root, ['find', 'port', 'zzzunknown', 'wire', 'closes', 'reports', 'yyyunknown']).output
  assert.match(out, /test: [1-9]/)
  assert.match(out, /closes at once|reports the end/)
})

test('verb forms and plurals share a stem', () => {
  const root = tree(TITLES)
  assert.match(q(root, ['find', 'closed']).output, /a\.test\.ts:3 +test a port closes/)
  assert.match(q(root, ['find', 'report']).output, /a\.test\.ts:1 +test a remote port reports/)
  assert.match(q(root, ['find', 'createstore']).output, /store\.ts:2 +export createStore/)
})

test('around ends with the kinds that have no hit in any class', () => {
  const root = tree(TITLES)
  const out = q(root, ['around', 'A remote port reports the end of its link']).output
  assert.match(out, /no hit after all classes: .*change/)
  assert.doesNotMatch(out, /no hit after all classes: .*test/)
})

test('synonyms keep only pairs of noun phrases and drop a cell with a cut word', () => {
  const root = tree({
    ...BASE,
    'nodejs/wishem/docs/glossary.md':
      '# Glossary\n\n## Terms that are not used\n\n| Do not use | Use | Reason |\n| --- | --- | --- |\n| Sim | Model, or the renderer\'s objects | R. |\n| Client | The hub and the remote port, or the two sides of a link | R. |\n| Kernel, microkernel | Hub | R. |\n| Slot | No term. Write "the product". | R. |\n',
  })
  assert.doesNotMatch(q(root, ['find', 'sim']).output, /synonyms:/)
  assert.doesNotMatch(q(root, ['find', 'client']).output, /synonyms:/)
  assert.doesNotMatch(q(root, ['find', 'slot']).output, /synonyms:/)
  assert.match(q(root, ['find', 'kernel']).output, /synonyms: kernel -> .*hub/)
})

test('title words ignore words that are in more than 5% of the test titles', () => {
  const titles = Array.from({ length: 40 }, (_, i) => `test('alpha beta gamma delta epsilon zeta item${i}', () => {})`)
  titles.push("test('the rare thing', () => {})", "test('rare again', () => {})")
  const root = tree({
    ...BASE,
    'nodejs/wishem/hub/src/many.test.ts': `${titles.join('\n')}\n`,
    'openspec/specs/wishem/hub/words/spec.md':
      '# Words\n\n### Requirement: Alpha beta gamma delta epsilon zeta rare\n\nProse only.\n',
  })
  const part = q(root, ['around', 'Alpha beta gamma delta epsilon zeta rare']).output.split('BY TITLE WORDS')[1]
  assert.match(part, /test the rare thing/)
  assert.doesNotMatch(part, /alpha beta gamma delta epsilon zeta item/)
})

test('--history-repo and --at read history of a repository for a root with no .git', () => {
  const { root, first } = historyTree()
  const snap = tree({ 'nodejs/wishem/hub/src-boot.ts': 'export const boot = 1\n', [SPEC]: `# Hub\n\n${HEADING}\n` })
  const none = run(['around', 'A hub starts cleanly', '--root', snap]).output
  assert.match(none, /history: not available/)
  const out = run(['around', 'A hub starts cleanly', '--root', snap, '--history-repo', root, '--at', first]).output
  assert.match(out, new RegExp(`history +nodejs/wishem/hub/src-boot\\.ts:1 +commit ${first}`))
  const bad = run(['around', 'A hub starts cleanly', '--root', snap, '--history-repo', root, '--at', 'nope']).output
  assert.match(bad, /history: not available/)
})

test('--top gives one ranked list with exact links first and a count of all places', () => {
  const root = tree(BASE)
  const out = q(root, ['around', 'createStore', '--top', '2']).output
  const lines = out.split('\n')
  assert.match(lines[1], /^top 2 of \d+ places, best first$/)
  assert.equal(lines.length, 4)
  assert.match(lines[2], /definition +nodejs\/wishem\/core\/src\/store\.ts:2/)
  const data = JSON.parse(q(root, ['around', 'createStore', '--top', '3', '--json']).output)
  assert.equal(data.ranked.length, 3)
  assert.ok(data.total >= 3)
  assert.equal(new Set(data.ranked.map((r) => r.path)).size, 3)
})

test('--title-cap limits the rows of class title words', () => {
  const root = tree(TITLES)
  const some = q(root, ['around', 'A remote port reports the end of its link', '--title-cap', '5']).output
  const none = q(root, ['around', 'A remote port reports the end of its link', '--title-cap', '0']).output
  assert.match(some, /title words +nodejs/)
  assert.doesNotMatch(none, /title words +nodejs/)
})

test('find scans lines for a literal term when the entries give no hit', () => {
  const root = tree({
    ...BASE,
    'nodejs/wishem/core/src/permit.ts': "export const run = () => {\n  const flag = '--zzflagzz'\n  return flag\n}\n",
  })
  const out = q(root, ['find', 'zzflagzz']).output
  assert.match(out, /nodejs\/wishem\/core\/src\/permit\.ts:2 +line .*zzflagzz/)
})
