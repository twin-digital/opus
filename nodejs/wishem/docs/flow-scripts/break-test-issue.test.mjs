// Usage: node --test break-test-issue.test.mjs
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import {
  changeMode,
  decide,
  isSourceFile,
  libraryPackages,
  mergeBody,
  parseBody,
  renderBody,
  sourceFilesByPackage,
  titleOf,
} from './break-test-issue.mjs'

const manifests = [
  { dir: 'core', json: { name: '@thrashplay/wishem-core', dependencies: {} } },
  { dir: 'hub', json: { name: '@thrashplay/wishem-hub', dependencies: { '@thrashplay/wishem-core': 'workspace:*' } } },
  {
    dir: 'docs-check',
    json: {
      name: '@thrashplay/wishem-docs-check',
      devDependencies: { '@thrashplay/wishem-core': 'workspace:*', '@thrashplay/wishem-hub': 'workspace:*' },
    },
  },
  { dir: 'solo', json: { name: '@thrashplay/wishem-solo', dependencies: { zod: '1' } } },
  { dir: 'selfish', json: { name: '@thrashplay/wishem-selfish', dependencies: { '@thrashplay/wishem-selfish': '1' } } },
]

describe('libraryPackages', () => {
  test('a package in dependencies of a different package is a library', () => {
    assert.deepEqual(libraryPackages(manifests), new Set(['core']))
  })
  test('a package in devDependencies only is not a library', () => {
    assert.equal(libraryPackages(manifests).has('hub'), false)
  })
  test('a dependency on itself does not count', () => {
    assert.equal(libraryPackages(manifests).has('selfish'), false)
  })
  test('a manifest with no dependencies is accepted', () => {
    assert.deepEqual(libraryPackages([{ dir: 'a', json: { name: 'a' } }]), new Set())
  })
})

describe('isSourceFile', () => {
  const yes = ['src/a.ts', 'src/deep/b.tsx', 'src/c.mjs', 'godot/wishem/x.gd', 'godot/views/v.gd']
  const no = [
    'src/a.test.ts',
    'src/a.spec.tsx',
    'src/__tests__/a.ts',
    'src/__mocks__/a.ts',
    'src/test/a.ts',
    'godot/tests/test_main.gd',
    'README.md',
    'src/README.md',
    'package.json',
    'eslint.config.js',
    'vitest.config.ts',
    'src/image.png',
    'CHANGELOG.md',
  ]
  for (const path of yes) test(`counts ${path}`, () => assert.equal(isSourceFile(path), true))
  for (const path of no) test(`skips ${path}`, () => assert.equal(isSourceFile(path), false))
})

describe('sourceFilesByPackage', () => {
  const libs = new Set(['core', 'clock'])
  test('groups the source files of library packages and sorts them', () => {
    const files = [
      'nodejs/wishem/core/src/b.ts',
      'nodejs/wishem/core/src/a.ts',
      'nodejs/wishem/clock/src/c.ts',
      'nodejs/wishem/hub/src/h.ts',
    ]
    assert.deepEqual(
      [...sourceFilesByPackage(files, libs)],
      [
        ['clock', ['nodejs/wishem/clock/src/c.ts']],
        ['core', ['nodejs/wishem/core/src/a.ts', 'nodejs/wishem/core/src/b.ts']],
      ],
    )
  })
  test('a package with tests and documents only gets no entry', () => {
    const files = [
      'nodejs/wishem/core/src/a.test.ts',
      'nodejs/wishem/core/README.md',
      'nodejs/wishem/docs/x.md',
      '.changeset/x.md',
    ]
    assert.equal(sourceFilesByPackage(files, libs).size, 0)
  })
})

describe('body', () => {
  const body = renderBody('core', [5, 3], ['nodejs/wishem/core/src/b.ts', 'nodejs/wishem/core/src/a.ts'])
  test('renders sorted pull requests and files', () => {
    assert.deepEqual(parseBody(body), {
      prs: [3, 5],
      files: ['nodejs/wishem/core/src/a.ts', 'nodejs/wishem/core/src/b.ts'],
    })
  })
  test('names the package and links the rules', () => {
    assert.match(body, /library package `core`/)
    assert.match(body, /flow\/break-tests\.md/)
    assert.match(body, /break-test-rules\.md/)
  })
  test('merge adds a pull request and new files, with no duplicate', () => {
    const merged = mergeBody(body, 'core', 7, ['nodejs/wishem/core/src/a.ts', 'nodejs/wishem/core/src/z.ts'])
    assert.deepEqual(parseBody(merged), {
      prs: [3, 5, 7],
      files: ['nodejs/wishem/core/src/a.ts', 'nodejs/wishem/core/src/b.ts', 'nodejs/wishem/core/src/z.ts'],
    })
  })
  test('merge of a listed pull request and listed files gives the same body', () => {
    assert.equal(mergeBody(body, 'core', 5, ['nodejs/wishem/core/src/a.ts']), body)
  })
  test('merge throws for a body with no scope section', () => {
    assert.throws(() => mergeBody('free text', 'core', 5, ['x']), /scope/)
  })
  test('parse returns null for a body with no scope section', () => {
    assert.equal(parseBody('free text'), null)
  })
})

describe('decide', () => {
  const files = ['nodejs/wishem/core/src/a.ts']
  const issue = (status, over = {}) => ({
    number: 10,
    title: titleOf('core'),
    state: 'open',
    status,
    body: renderBody('core', [3], files),
    ...over,
  })
  test('no issue gives create', () => {
    assert.deepEqual(decide('core', 5, files, []), { action: 'create' })
  })
  test('an issue of another package gives create', () => {
    assert.deepEqual(decide('core', 5, files, [issue('Todo', { title: titleOf('hub') })]), { action: 'create' })
  })
  test('a waiting issue gives add with the merged body', () => {
    const result = decide('core', 5, files, [issue('Todo')])
    assert.equal(result.action, 'add')
    assert.equal(result.number, 10)
    assert.deepEqual(parseBody(result.body).prs, [3, 5])
  })
  test('an issue in progress gives create', () => {
    assert.deepEqual(decide('core', 5, files, [issue('In Progress')]), { action: 'create' })
  })
  test('a done issue gives create', () => {
    assert.deepEqual(decide('core', 5, files, [issue('Done')]), { action: 'create' })
  })
  test('a blocked issue gives create', () => {
    assert.deepEqual(decide('core', 5, files, [issue('Blocked')]), { action: 'create' })
  })
  test('a closed issue gives create, whatever its status', () => {
    assert.deepEqual(decide('core', 5, files, [issue('Todo', { state: 'closed' })]), { action: 'create' })
  })
  test('a pull request that an issue lists gives none, also when the issue is in progress', () => {
    assert.equal(decide('core', 3, files, [issue('Todo')]).action, 'none')
    assert.equal(decide('core', 3, files, [issue('In Progress')]).action, 'none')
    assert.equal(decide('core', 3, files, [issue('Done', { state: 'closed' })]).action, 'none')
  })
  test('with two waiting issues the lowest number gets the pull request', () => {
    const result = decide('core', 5, files, [issue('Todo', { number: 12 }), issue('Todo', { number: 11 })])
    assert.equal(result.number, 11)
  })
  test('an open issue with no status throws, not create', () => {
    assert.throws(() => decide('core', 5, files, [issue(undefined)]), /status/)
  })
  test('an open issue with an unknown status throws', () => {
    assert.throws(() => decide('core', 5, files, [issue('Weird')]), /status/)
  })
  test('a waiting issue with a body that has no scope throws', () => {
    assert.throws(() => decide('core', 5, files, [issue('Todo', { body: 'free' })]), /scope/)
  })
})

describe('changeMode', () => {
  const PR = { merged: true, merge_commit_sha: 'a'.repeat(40) }
  const make = ({ pull = PR, files = [], issues = [], failStatus = false, created = 50 } = {}) => {
    const calls = []
    const store = issues.map((entry) => ({ ...entry }))
    const deps = {
      readPull: (n) => {
        calls.push(['pull', n])
        return pull
      },
      readFiles: () => files,
      readManifests: () => manifests,
      readIssues: () => {
        if (failStatus) throw new Error('status read failed')
        return store.map((entry) => ({ ...entry }))
      },
      createIssue: (title, body) => {
        calls.push(['create', title, body])
        store.push({ number: created, title, body, state: 'open', status: 'Todo' })
        return created
      },
      updateBody: (number, body) => {
        calls.push(['update', number, body])
        store.find((entry) => entry.number === number).body = body
      },
    }
    return { deps, calls, store }
  }
  const writes = (calls) => calls.filter((call) => call[0] !== 'pull')

  test('creates an issue for a library package with a source change', async () => {
    const { deps, calls } = make({ files: ['nodejs/wishem/core/src/a.ts', 'nodejs/wishem/hub/src/h.ts'] })
    const result = await changeMode({ pr: 7, dry: false }, deps)
    assert.equal(result.code, 0)
    assert.equal(writes(calls).length, 1)
    assert.equal(writes(calls)[0][1], 'Break-test: `core`')
    assert.deepEqual(parseBody(writes(calls)[0][2]).prs, [7])
    assert.match(result.output, /core.*created #50/)
  })
  test('a package with no source change gets no issue', async () => {
    const { deps, calls } = make({ files: ['nodejs/wishem/core/src/a.test.ts', 'nodejs/wishem/core/README.md'] })
    const result = await changeMode({ pr: 7, dry: false }, deps)
    assert.equal(result.code, 0)
    assert.deepEqual(writes(calls), [])
    assert.match(result.output, /no source file of a library package/)
  })
  test('adds to a waiting issue', async () => {
    const { deps, calls } = make({
      files: ['nodejs/wishem/core/src/a.ts'],
      issues: [
        {
          number: 9,
          title: titleOf('core'),
          state: 'open',
          status: 'Todo',
          body: renderBody('core', [3], ['nodejs/wishem/core/src/z.ts']),
        },
      ],
    })
    const result = await changeMode({ pr: 7, dry: false }, deps)
    assert.equal(result.code, 0)
    assert.equal(writes(calls)[0][0], 'update')
    assert.deepEqual(parseBody(writes(calls)[0][2]).prs, [3, 7])
    assert.match(result.output, /core: #7 added to #9/)
  })
  test('creates a new issue when the issue is in progress', async () => {
    const { deps, calls } = make({
      files: ['nodejs/wishem/core/src/a.ts'],
      issues: [
        {
          number: 9,
          title: titleOf('core'),
          state: 'open',
          status: 'In Progress',
          body: renderBody('core', [3], ['x']),
        },
      ],
    })
    await changeMode({ pr: 7, dry: false }, deps)
    assert.equal(writes(calls)[0][0], 'create')
  })
  test('a rerun for the same pull request changes nothing', async () => {
    const { deps, calls } = make({ files: ['nodejs/wishem/core/src/a.ts'] })
    await changeMode({ pr: 7, dry: false }, deps)
    const before = writes(calls).length
    const again = await changeMode({ pr: 7, dry: false }, deps)
    assert.equal(again.code, 0)
    assert.equal(writes(calls).length, before)
    assert.match(again.output, /already lists #7/)
  })
  test('a rerun after an add changes nothing', async () => {
    const { deps, calls } = make({
      files: ['nodejs/wishem/core/src/a.ts'],
      issues: [
        { number: 9, title: titleOf('core'), state: 'open', status: 'Todo', body: renderBody('core', [3], ['x']) },
      ],
    })
    await changeMode({ pr: 7, dry: false }, deps)
    await changeMode({ pr: 7, dry: false }, deps)
    assert.equal(writes(calls).length, 1)
  })
  test('--dry writes nothing and prints the body', async () => {
    const { deps, calls } = make({ files: ['nodejs/wishem/core/src/a.ts'] })
    const result = await changeMode({ pr: 7, dry: true }, deps)
    assert.equal(result.code, 0)
    assert.deepEqual(writes(calls), [])
    assert.match(result.output, /would create/)
    assert.match(result.output, /library package `core`/)
  })
  test('a pull request that is not merged exits 1 and writes nothing', async () => {
    const { deps, calls } = make({ pull: { merged: false }, files: ['nodejs/wishem/core/src/a.ts'] })
    const result = await changeMode({ pr: 7, dry: false }, deps)
    assert.equal(result.code, 1)
    assert.match(result.output, /not merged/)
    assert.deepEqual(writes(calls), [])
  })
  test('a failed status read fails with a message and creates nothing', async () => {
    const { deps, calls } = make({ files: ['nodejs/wishem/core/src/a.ts'], failStatus: true })
    const result = await changeMode({ pr: 7, dry: false }, deps)
    assert.equal(result.code, 1)
    assert.match(result.output, /status read failed/)
    assert.deepEqual(writes(calls), [])
  })
  test('an open issue with no status fails and creates nothing', async () => {
    const { deps, calls } = make({
      files: ['nodejs/wishem/core/src/a.ts'],
      issues: [{ number: 9, title: titleOf('core'), state: 'open', body: renderBody('core', [3], ['x']) }],
    })
    const result = await changeMode({ pr: 7, dry: false }, deps)
    assert.equal(result.code, 1)
    assert.match(result.output, /core.*status/)
    assert.deepEqual(writes(calls), [])
  })
  test('an error for one package does not stop the next package', async () => {
    const { deps, calls } = make({
      files: ['nodejs/wishem/core/src/a.ts', 'nodejs/wishem/clock/src/c.ts'],
      issues: [{ number: 9, title: titleOf('clock'), state: 'open', body: 'x' }],
    })
    deps.readManifests = () => [
      ...manifests,
      { dir: 'clock', json: { name: '@thrashplay/wishem-clock' } },
      { dir: 'user', json: { name: 'u', dependencies: { '@thrashplay/wishem-clock': '1' } } },
    ]
    const result = await changeMode({ pr: 7, dry: false }, deps)
    assert.equal(result.code, 1)
    assert.equal(writes(calls).length, 1)
    assert.equal(result.output.split('\n').length, 2)
  })
})
