// Usage: node --test break-test-issue.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, test } from 'node:test'
import * as bt from './break-test-issue.mjs'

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
const SHA = 'a'.repeat(40)
const RANGE = `${SHA}^..${SHA}`
const FILE = 'nodejs/wishem/core/src/a.ts'

describe('titleOf', () => {
  test('has no backticks', () => assert.equal(bt.titleOf('agent'), 'Break-test: agent'))
})

describe('libraryPackages', () => {
  test('a package in dependencies of a different package is a library', () => {
    assert.deepEqual(bt.libraryPackages(manifests), new Set(['core']))
  })
  test('a package in devDependencies only is not a library', () => {
    assert.equal(bt.libraryPackages(manifests).has('hub'), false)
  })
  test('a dependency on itself does not count', () => {
    assert.equal(bt.libraryPackages(manifests).has('selfish'), false)
  })
  test('a manifest with no dependencies is accepted', () => {
    assert.deepEqual(bt.libraryPackages([{ dir: 'a', json: { name: 'a' } }]), new Set())
  })
})

describe('isSourceFile', () => {
  const yes = [
    'src/a.ts',
    'src/deep/b.tsx',
    'src/c.mjs',
    'src/d.cjs',
    'src/e.js',
    'godot/wishem/x.gd',
    'Scripts/Player.cs',
    'index.ts',
    'bin/cli.mjs',
    'lib/util.js',
    'src/contest.ts',
  ]
  const no = [
    'src/a.test.ts',
    'src/a.spec.tsx',
    'src/__tests__/a.ts',
    'src/__mocks__/a.ts',
    'src/test/a.ts',
    'src/tests/a.ts',
    'godot/tests/test_main.gd',
    'e2e/flow.ts',
    'src/e2e/flow.ts',
    'src/test-support/helper.ts',
    'src/test-support.ts',
    'test-support/helper.ts',
    'src/fixtures/data.ts',
    'fixtures/data.mjs',
    'no-node-types-fixture/consumer.ts',
    'src/schema.gen.ts',
    'src/api.gen.js',
    'docs/example.ts',
    'src/docs/example.mjs',
    'README.md',
    'package.json',
    'eslint.config.js',
    'vitest.config.ts',
    'tsdown.config.ts',
    'playwright.config.ts',
    'src/other.config.mjs',
    'eslint.config.d/10-style.js',
    'src/image.png',
    'CHANGELOG.md',
  ]
  for (const path of yes) test(`counts ${path}`, () => assert.equal(bt.isSourceFile(path), true))
  for (const path of no) test(`skips ${path}`, () => assert.equal(bt.isSourceFile(path), false))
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
      [...bt.sourceFilesByPackage(files, libs)],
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
    assert.equal(bt.sourceFilesByPackage(files, libs).size, 0)
  })
  test('a code file outside src counts', () => {
    assert.deepEqual([...bt.sourceFilesByPackage(['nodejs/wishem/core/bin/cli.mjs'], libs).keys()], ['core'])
  })
})

describe('body', () => {
  const body = bt.renderBody('core', 5, RANGE, [FILE])
  test('names the package and links the rules', () => {
    assert.match(body, /library package `core`/)
    assert.match(body, /flow\/break-tests\.md/)
    assert.match(body, /break-test-rules\.md/)
  })
  test('a new body ends with the block of the pull request', () => {
    assert.ok(body.endsWith(bt.renderBlock(5, RANGE, [FILE])))
  })
  test('the block has the heading, the marker, the range, and the sorted files', () => {
    const block = bt.renderBlock(5, RANGE, ['nodejs/wishem/core/src/b.ts', FILE])
    assert.match(block, /^## Added by #5\n/)
    assert.match(block, /<!-- break-test-pr:5 -->/)
    assert.ok(block.includes(`\`${RANGE}\``))
    assert.ok(block.indexOf(FILE) < block.indexOf('core/src/b.ts'))
  })
  test('append keeps the old body unchanged and adds the block at the end', () => {
    const old = 'Own text of the owner.\n\n- #3: x\n'
    const next = bt.appendBlock(old, 7, RANGE, [FILE])
    assert.ok(next.startsWith(old))
    assert.ok(next.endsWith(bt.renderBlock(7, RANGE, [FILE])))
  })
  test('append to a CRLF body uses CRLF only', () => {
    const next = bt.appendBlock('one\r\ntwo\r\n', 7, RANGE, [FILE])
    assert.equal(next.replaceAll('\r\n', '').includes('\n'), false)
    assert.equal(bt.listsPr(next, 7), true)
  })
  test('append to an empty body or a null body gives the block', () => {
    assert.equal(bt.appendBlock('', 7, RANGE, [FILE]), bt.renderBlock(7, RANGE, [FILE]))
    assert.equal(bt.appendBlock(null, 7, RANGE, [FILE]), bt.renderBlock(7, RANGE, [FILE]))
  })
})

describe('listsPr', () => {
  test('finds the marker', () => assert.equal(bt.listsPr('x\n<!-- break-test-pr:12 -->\n', 12), true))
  test('finds the marker with CRLF', () => assert.equal(bt.listsPr('x\r\n<!-- break-test-pr:12 -->\r\n', 12), true))
  test('does not mix 12 with 1 or 123', () => {
    assert.equal(bt.listsPr('<!-- break-test-pr:123 -->', 12), false)
    assert.equal(bt.listsPr('<!-- break-test-pr:12 -->', 1), false)
  })
  test('finds a list line of the old form', () => {
    assert.equal(bt.listsPr('## Scope\n- #12: Source\n- #13: x', 12), true)
    assert.equal(bt.listsPr('- #12: x\r\n', 12), true)
    assert.equal(bt.listsPr('## Scope\n  - #928: x', 928), true)
  })
  test('the old form needs the colon and the line start', () => {
    assert.equal(bt.listsPr('- #12\n', 12), false)
    assert.equal(bt.listsPr('see - #12: x', 12), false)
    assert.equal(bt.listsPr('- #123: x', 12), false)
  })
  test('a null body lists nothing', () => assert.equal(bt.listsPr(null, 1), false))
})

describe('decide', () => {
  const issue = (status, over = {}) => ({
    number: 10,
    title: bt.titleOf('core'),
    state: 'open',
    status,
    body: bt.renderBody('core', 3, RANGE, [FILE]),
    ...over,
  })
  test('no issue gives create', () => {
    assert.deepEqual(bt.decide('core', 5, []), { action: 'create' })
  })
  test('an issue of another package gives create', () => {
    assert.deepEqual(bt.decide('core', 5, [issue('Todo', { title: bt.titleOf('hub') })]), { action: 'create' })
  })
  test('a waiting issue gives add', () => {
    const result = bt.decide('core', 5, [issue('Todo')])
    assert.equal(result.action, 'add')
    assert.equal(result.issue.number, 10)
  })
  test('an issue in progress, blocked, or done gives create', () => {
    for (const status of ['In Progress', 'Blocked', 'Done']) {
      assert.deepEqual(bt.decide('core', 5, [issue(status)]), { action: 'create' })
    }
  })
  test('a closed issue gives create, whatever its status', () => {
    assert.deepEqual(bt.decide('core', 5, [issue('Todo', { state: 'closed' })]), { action: 'create' })
  })
  test('a pull request that an issue lists gives none, also when the issue is in progress or closed', () => {
    assert.equal(bt.decide('core', 3, [issue('Todo')]).action, 'none')
    assert.equal(bt.decide('core', 3, [issue('In Progress')]).action, 'none')
    assert.equal(bt.decide('core', 3, [issue('Done', { state: 'closed' })]).action, 'none')
  })
  test('with two waiting issues the lowest number gets the pull request', () => {
    const result = bt.decide('core', 5, [issue('Todo', { number: 12 }), issue('Todo', { number: 11 })])
    assert.equal(result.issue.number, 11)
  })
  test('an open issue with no status waits', () => {
    assert.equal(bt.decide('core', 5, [issue(undefined)]).action, 'add')
  })
  test('an open issue with an unknown status throws', () => {
    assert.throws(() => bt.decide('core', 5, [issue('Weird')]), /status/)
  })
})

describe('changeMode', () => {
  const PULL = { merged: true, merge_commit_sha: SHA }
  const make = ({ pull = PULL, files = [], issues = [], failRead = false, created = 50 } = {}) => {
    const calls = []
    const store = issues.map((entry) => ({ ...entry }))
    const deps = {
      readPull: () => pull,
      readFiles: () => files,
      readManifests: () => manifests,
      readIssues: () => {
        if (failRead) throw new Error('status read failed')
        return store.map((entry) => ({ ...entry }))
      },
      createIssue: (title, body) => {
        calls.push(['create', title, body])
        return { number: created, url: `https://x/${created}` }
      },
      updateBody: (number, body) => calls.push(['update', number, body]),
      setType: (number) => calls.push(['type', number]),
      addItem: (number) => {
        calls.push(['item', number])
        return `item-${number}`
      },
      setTodo: (id) => calls.push(['todo', id]),
    }
    return { deps, calls }
  }
  const whole = (over = {}) => ({
    number: 9,
    title: bt.titleOf('core'),
    state: 'open',
    status: 'Todo',
    type: 'Review',
    url: 'https://x/9',
    item6: 'i6',
    body: bt.renderBody('core', 3, RANGE, ['nodejs/wishem/core/src/z.ts']),
    ...over,
  })
  const listed = (over = {}) => whole({ body: bt.renderBody('core', 7, RANGE, [FILE]), ...over })
  const kinds = (calls) => calls.map((call) => call[0])

  test('creates an issue, sets its type, adds project 6, and sets Todo', async () => {
    const { deps, calls } = make({ files: [FILE, 'nodejs/wishem/hub/src/h.ts'] })
    const result = await bt.changeMode({ pr: 7, dry: false }, deps)
    assert.equal(result.code, 0)
    assert.deepEqual(kinds(calls), ['create', 'type', 'item', 'todo'])
    assert.equal(calls[0][1], 'Break-test: core')
    assert.equal(bt.listsPr(calls[0][2], 7), true)
    assert.deepEqual(
      calls.filter((call) => call[0] === 'item').map((call) => call[1]),
      [50],
    )
    assert.match(result.output, /core: created #50/)
  })
  test('the item of the project 6 gets the status Todo', async () => {
    const { deps, calls } = make({ files: [FILE], issues: [whole({ item6: undefined, status: undefined })] })
    await bt.changeMode({ pr: 7, dry: false }, deps)
    assert.deepEqual(
      calls.filter((call) => ['item', 'todo'].includes(call[0])).map((call) => call.slice(0, 2)),
      [
        ['item', 9],
        ['todo', 'item-9'],
      ],
    )
  })
  test('a package with no source change gets no issue', async () => {
    const { deps, calls } = make({ files: ['nodejs/wishem/core/src/a.test.ts', 'nodejs/wishem/core/README.md'] })
    const result = await bt.changeMode({ pr: 7, dry: false }, deps)
    assert.equal(result.code, 0)
    assert.deepEqual(calls, [])
    assert.match(result.output, /no source file of a library package/)
  })
  test('adds to a waiting issue by appending, and keeps the old text', async () => {
    const { deps, calls } = make({ files: [FILE], issues: [whole()] })
    const result = await bt.changeMode({ pr: 7, dry: false }, deps)
    assert.equal(result.code, 0)
    assert.deepEqual(kinds(calls), ['update'])
    assert.ok(calls[0][2].startsWith(whole().body))
    assert.equal(bt.listsPr(calls[0][2], 7), true)
    assert.match(result.output, /core: #7 added to #9/)
  })
  test('a free-text body is kept and gets the block', async () => {
    const { deps, calls } = make({ files: [FILE], issues: [whole({ body: 'Free text\n- #3: old\n' })] })
    await bt.changeMode({ pr: 7, dry: false }, deps)
    assert.ok(calls[0][2].startsWith('Free text\n- #3: old\n'))
  })
  test('creates a new issue when the issue is in progress', async () => {
    const { deps, calls } = make({ files: [FILE], issues: [whole({ status: 'In Progress' })] })
    await bt.changeMode({ pr: 7, dry: false }, deps)
    assert.equal(calls[0][0], 'create')
  })
  test('a rerun for a listed pull request of a whole issue changes nothing', async () => {
    const { deps, calls } = make({ files: [FILE], issues: [listed()] })
    const result = await bt.changeMode({ pr: 7, dry: false }, deps)
    assert.equal(result.code, 0)
    assert.deepEqual(calls, [])
    assert.match(result.output, /already lists #7/)
  })
  test('a rerun after a half-done create repairs the type, project 6, and the status', async () => {
    const { deps, calls } = make({
      files: [FILE],
      issues: [listed({ type: undefined, status: undefined, item6: undefined })],
    })
    const result = await bt.changeMode({ pr: 7, dry: false }, deps)
    assert.equal(result.code, 0)
    assert.deepEqual(kinds(calls), ['type', 'item', 'todo'])
    assert.match(result.output, /already lists #7/)
    assert.match(result.output, /repaired/)
  })
  test('an add to an issue that is already in project 6 adds no project item', async () => {
    const { deps, calls } = make({ files: [FILE], issues: [whole()] })
    await bt.changeMode({ pr: 7, dry: false }, deps)
    assert.deepEqual(
      calls.filter((call) => call[0] === 'item'),
      [],
    )
    assert.equal(kinds(calls).includes('update'), true)
  })
  test('a missing status of an item is set to Todo', async () => {
    const { deps, calls } = make({ files: [FILE], issues: [whole({ status: undefined })] })
    await bt.changeMode({ pr: 7, dry: false }, deps)
    assert.deepEqual(
      calls.filter((call) => call[0] === 'todo'),
      [['todo', 'i6']],
    )
  })
  test('the status In Progress, Blocked, or Done is never set to Todo', async () => {
    for (const status of ['In Progress', 'Blocked', 'Done']) {
      const { deps, calls } = make({ files: [FILE], issues: [listed({ status })] })
      await bt.changeMode({ pr: 7, dry: false }, deps)
      assert.equal(kinds(calls).includes('todo'), false)
    }
  })
  test('a closed issue that lists the pull request is not repaired', async () => {
    const { deps, calls } = make({
      files: [FILE],
      issues: [listed({ state: 'closed', status: 'Done', type: undefined })],
    })
    await bt.changeMode({ pr: 7, dry: false }, deps)
    assert.deepEqual(calls, [])
  })
  test('--dry writes nothing and prints the block of an add', async () => {
    const { deps, calls } = make({ files: [FILE], issues: [whole()] })
    const result = await bt.changeMode({ pr: 7, dry: true }, deps)
    assert.equal(result.code, 0)
    assert.deepEqual(calls, [])
    assert.match(result.output, /core: would add #7 to #9/)
    assert.ok(result.output.includes(bt.renderBlock(7, RANGE, [FILE])))
  })
  test('--dry of a listed pull request says already lists and writes nothing', async () => {
    const { deps, calls } = make({ files: [FILE], issues: [listed({ type: undefined })] })
    const result = await bt.changeMode({ pr: 7, dry: true }, deps)
    assert.deepEqual(calls, [])
    assert.match(result.output, /already lists #7/)
    assert.match(result.output, /would repair/)
  })
  test('--dry of a new package prints the title and the body and writes nothing', async () => {
    const { deps, calls } = make({ files: [FILE] })
    const result = await bt.changeMode({ pr: 7, dry: true }, deps)
    assert.deepEqual(calls, [])
    assert.match(result.output, /would create "Break-test: core"/)
    assert.match(result.output, /library package `core`/)
  })
  test('a pull request that is not merged exits 1 and writes nothing', async () => {
    const { deps, calls } = make({ pull: { merged: false }, files: [FILE] })
    const result = await bt.changeMode({ pr: 7, dry: false }, deps)
    assert.equal(result.code, 1)
    assert.match(result.output, /not merged/)
    assert.deepEqual(calls, [])
  })
  test('a failed read fails with a message and creates nothing', async () => {
    const { deps, calls } = make({ files: [FILE], failRead: true })
    const result = await bt.changeMode({ pr: 7, dry: false }, deps)
    assert.equal(result.code, 1)
    assert.match(result.output, /status read failed/)
    assert.deepEqual(calls, [])
  })
  test('zero manifests is an error', async () => {
    const { deps, calls } = make({ files: [FILE] })
    deps.readManifests = () => []
    await assert.rejects(() => bt.changeMode({ pr: 7, dry: false }, deps), /no package/)
    assert.deepEqual(calls, [])
  })
  test('an open issue with an unknown status fails for its package and creates nothing', async () => {
    const { deps, calls } = make({ files: [FILE], issues: [whole({ status: 'Weird' })] })
    const result = await bt.changeMode({ pr: 7, dry: false }, deps)
    assert.equal(result.code, 1)
    assert.match(result.output, /core.*status/)
    assert.deepEqual(calls, [])
  })
  test('an error for one package does not stop the next package', async () => {
    const { deps, calls } = make({
      files: [FILE, 'nodejs/wishem/clock/src/c.ts'],
      issues: [whole({ title: bt.titleOf('clock'), status: 'Weird' })],
    })
    deps.readManifests = () => [
      ...manifests,
      { dir: 'clock', json: { name: '@thrashplay/wishem-clock' } },
      { dir: 'user', json: { name: 'u', dependencies: { '@thrashplay/wishem-clock': '1' } } },
    ]
    const result = await bt.changeMode({ pr: 7, dry: false }, deps)
    assert.equal(result.code, 1)
    assert.equal(calls.filter((call) => call[0] === 'create').length, 1)
    assert.equal(result.output.split('\n').length, 2)
  })
})

describe('defaults', () => {
  const OPTION = { Todo: 'd9fe5c0f', 'In Progress': 'f04b0216', Blocked: '6e1cb228', Done: 'f27ade21' }
  const ITEM = (id, number, status) =>
    JSON.stringify({ id, number, option: status === undefined ? undefined : (OPTION[status] ?? status) })
  const ITEMS = (...items) => items.join('\n')
  const LINE = (number, title, state = 'open') =>
    JSON.stringify({ number, title, state, body: 'b', url: 'u', type: 'Review' })
  const makeExec = (answer = {}) => {
    const calls = []
    const exec = (command, args, options = {}) => {
      calls.push({ command, args, options })
      const key = `${command} ${args.join(' ')}`
      for (const [pattern, value] of Object.entries(answer)) {
        if (key.includes(pattern)) {
          if (value instanceof Error) throw value
          return typeof value === 'string' ? value : JSON.stringify(value)
        }
      }
      return ''
    }
    return { exec, calls }
  }
  const build = (answer) => {
    const { exec, calls } = makeExec(answer)
    const deps = bt.defaults({ exec, root: '/the/root' })
    return { deps, calls }
  }
  const gh = (calls) => calls.filter((call) => call.command === 'gh')
  const LS = 'ls-tree origin/main nodejs/wishem/'
  const lsPackage = (dir) => `ls-tree --name-only origin/main nodejs/wishem/${dir}/package.json`

  test('readIssues reads all states of the milestone 33 with pagination', () => {
    const { deps, calls } = build({
      'repos/twin-digital/opus/issues?':
        '{"number":9,"title":"Break-test: core","state":"open","body":"b","url":"u","type":"Review"}',
      'projectsV2/6/items': ITEMS(ITEM('i6', 9, 'Todo'), ITEM('i5', 5)),
    })
    const issues = deps.readIssues(['Break-test: core'])
    const api = gh(calls).find((call) => call.args.some((arg) => arg.includes('/issues?')))
    assert.ok(api.args.includes('--paginate'))
    const url = api.args.find((arg) => arg.includes('/issues?'))
    assert.match(url, /state=all/)
    assert.match(url, /milestone=33(&|$)/)
    assert.deepEqual(issues, [
      {
        number: 9,
        title: 'Break-test: core',
        state: 'open',
        body: 'b',
        url: 'u',
        type: 'Review',
        status: 'Todo',
        item6: 'i6',
      },
    ])
  })
  test('readIssues reads the items of the open issues with a given title only', () => {
    const { deps, calls } = build({
      'repos/twin-digital/opus/issues?': [
        LINE(9, 'Break-test: core'),
        LINE(10, 'Break-test: hub'),
        LINE(11, 'Break-test: core', 'closed'),
      ].join('\n'),
      'projectsV2/6/items': ITEMS(),
    })
    assert.equal(deps.readIssues(['Break-test: core']).length, 3)
    const reads = gh(calls).filter((call) => call.args.some((arg) => arg.includes('projectsV2/6/items')))
    assert.equal(reads.length, 1)
    assert.ok(reads[0].args.includes('--paginate'))
    assert.ok(reads[0].args.includes('orgs/twin-digital/projectsV2/6/items?per_page=100&fields[]=451429469'))
    const jq = reads[0].args[reads[0].args.indexOf('--jq') + 1]
    for (const part of ['select(.id == 451429469)', 'endswith("/opus")', 'test("/issues/")', '.value.id']) {
      assert.ok(jq.includes(part), part)
    }
    assert.equal(
      gh(calls).some((call) => call.args.includes('graphql') || call.args[0] === 'project'),
      false,
    )
  })
  test('readIssues reads no item when no open issue has a given title', () => {
    const { deps, calls } = build({ 'repos/twin-digital/opus/issues?': LINE(10, 'Break-test: hub') })
    deps.readIssues(['Break-test: core'])
    assert.equal(
      gh(calls).some((call) => call.args.some((arg) => arg.includes('projectsV2'))),
      false,
    )
  })
  test('readIssues reads the status name of each option', () => {
    const lines = [9, 10, 11, 12].map((n) => LINE(n, 't'))
    const { deps } = build({
      'repos/twin-digital/opus/issues?': lines.join('\n'),
      'projectsV2/6/items': ITEMS(
        ITEM('a', 9, 'Todo'),
        ITEM('b', 10, 'In Progress'),
        ITEM('c', 11, 'Done'),
        ITEM('d', 12, 'zzz'),
      ),
    })
    assert.deepEqual(
      deps.readIssues(['t']).map((issue) => issue.status),
      ['Todo', 'In Progress', 'Done', 'zzz'],
    )
  })
  test('readIssues gives no status and no item to an issue that is not on the board', () => {
    const { deps } = build({
      'repos/twin-digital/opus/issues?': '{"number":9,"title":"t","state":"open","body":null,"url":"u","type":null}',
      'projectsV2/6/items': ITEMS(),
    })
    const [issue] = deps.readIssues(['t'])
    assert.equal(issue.status, undefined)
    assert.equal(issue.item6, undefined)
  })
  test('a refused call names the limit and the time of the reset', () => {
    const { deps } = build({
      'projectsV2/6/items': Object.assign(new Error('x'), { stderr: 'API rate limit exceeded' }),
      rate_limit: { limit: 5000, remaining: 0, reset: 1796688000 },
    })
    assert.throws(() => deps.addItem(51), /REST rate limit: 0 of 5000 left, reset at 2026-12-08T00:00:00.000Z/)
  })
  test('readFiles uses pagination', () => {
    const { deps, calls } = build({ 'pulls/7/files': 'a\nb\n' })
    assert.deepEqual(deps.readFiles(7), ['a', 'b'])
    assert.ok(gh(calls)[0].args.includes('--paginate'))
  })
  test('every gh call runs with the organization twin-digital', () => {
    const { deps, calls } = build({ 'pulls/7': { merged: true } })
    deps.readPull(7)
    assert.equal(gh(calls)[0].options.env.GH_ORG, 'twin-digital')
  })
  test('createIssue posts the label and the milestone 33 and returns the number and the url', () => {
    const { deps, calls } = build({ '--method POST': { number: 51, html_url: 'https://h/51' } })
    assert.deepEqual(deps.createIssue('Break-test: core', 'body'), { number: 51, url: 'https://h/51' })
    const sent = JSON.parse(gh(calls)[0].options.input)
    assert.equal(sent.milestone, 33)
    assert.deepEqual(sent.labels, ['app:wishem'])
    assert.equal(sent.title, 'Break-test: core')
    assert.equal(sent.body, 'body')
  })
  test('setType patches the type Review', () => {
    const { deps, calls } = build({ '--method PATCH': {} })
    deps.setType(51)
    assert.ok(gh(calls)[0].args.includes('repos/twin-digital/opus/issues/51'))
    assert.deepEqual(JSON.parse(gh(calls)[0].options.input), { type: 'Review' })
  })
  test('updateBody patches the body', () => {
    const { deps, calls } = build({ '--method PATCH': {} })
    deps.updateBody(51, 'new')
    assert.deepEqual(JSON.parse(gh(calls)[0].options.input), { body: 'new' })
  })
  test('addItem posts the issue to the project with REST and returns the item id', () => {
    const { deps, calls } = build({ 'projectsV2/6/items': { id: 777 } })
    assert.equal(deps.addItem(51), '777')
    const { args, options } = gh(calls)[0]
    assert.deepEqual(args.slice(0, 4), ['api', '--method', 'POST', 'orgs/twin-digital/projectsV2/6/items'])
    assert.deepEqual(JSON.parse(options.input), { type: 'Issue', owner: 'twin-digital', repo: 'opus', number: 51 })
  })
  test('setTodo patches the status field of the item with REST', () => {
    const { deps, calls } = build({ 'projectsV2/6/items/777': {} })
    deps.setTodo('777')
    const { args, options } = gh(calls)[0]
    assert.deepEqual(args.slice(0, 4), ['api', '--method', 'PATCH', 'orgs/twin-digital/projectsV2/6/items/777'])
    assert.deepEqual(JSON.parse(options.input), { fields: [{ id: 451429469, value: 'd9fe5c0f' }] })
  })
  test('readManifests fetches and reads at the repository root', () => {
    const { deps, calls } = build({
      [LS]: '040000 tree abc\tnodejs/wishem/core\n',
      [lsPackage('core')]: 'nodejs/wishem/core/package.json\n',
      'show origin/main:nodejs/wishem/core/package.json': { name: 'core' },
    })
    assert.deepEqual(deps.readManifests(), [{ dir: 'core', json: { name: 'core' } }])
    const git = calls.filter((call) => call.command === 'git')
    assert.ok(git.length >= 4)
    for (const call of git) assert.equal(call.options.cwd, '/the/root')
    assert.deepEqual(git[0].args.slice(0, 2), ['fetch', '-q'])
  })
  test('a folder with no package.json is skipped', () => {
    const { deps } = build({
      [LS]: '040000 tree abc\tnodejs/wishem/docs\n040000 tree abd\tnodejs/wishem/core\n',
      [lsPackage('docs')]: '',
      [lsPackage('core')]: 'nodejs/wishem/core/package.json\n',
      'show origin/main:nodejs/wishem/core/package.json': { name: 'core' },
    })
    assert.deepEqual(
      deps.readManifests().map((entry) => entry.dir),
      ['core'],
    )
  })
  test('a failed git show is an error', () => {
    const { deps } = build({
      [LS]: '040000 tree abc\tnodejs/wishem/core\n',
      [lsPackage('core')]: 'nodejs/wishem/core/package.json\n',
      'show origin/main': new Error('fatal: bad object'),
    })
    assert.throws(() => deps.readManifests(), /bad object/)
  })
  test('a manifest with bad JSON is an error', () => {
    const { deps } = build({
      [LS]: '040000 tree abc\tnodejs/wishem/core\n',
      [lsPackage('core')]: 'nodejs/wishem/core/package.json\n',
      'show origin/main': '{ not json',
    })
    assert.throws(() => deps.readManifests(), /JSON/)
  })
  test('zero manifests is an error', () => {
    const { deps } = build({ [LS]: '' })
    assert.throws(() => deps.readManifests(), /no package/)
  })
  test('a dry run through the real reads writes nothing', async () => {
    const { deps, calls } = build({
      'pulls/7/files': 'nodejs/wishem/core/src/a.ts\n',
      'pulls/7': { merged: true, merge_commit_sha: SHA },
      [LS]: '040000 tree a\tnodejs/wishem/core\n040000 tree b\tnodejs/wishem/hub\n',
      [lsPackage('core')]: 'x',
      [lsPackage('hub')]: 'x',
      'show origin/main:nodejs/wishem/core/package.json': { name: 'c' },
      'show origin/main:nodejs/wishem/hub/package.json': { name: 'h', dependencies: { c: '1' } },
    })
    const result = await bt.changeMode({ pr: 7, dry: true }, deps)
    assert.match(result.output, /would create/)
    assert.ok(calls.length > 5)
    for (const call of calls) {
      const method = call.args.includes('--method') ? call.args[call.args.indexOf('--method') + 1] : 'GET'
      assert.equal(method, 'GET')
      assert.equal(call.args.includes('graphql') || call.args[0] === 'project', false)
    }
  })
  test('readFiles drops removed files and readIssues drops pull requests', () => {
    const { deps, calls } = build({ 'pulls/7/files': '', 'issues?': '' })
    deps.readFiles(7)
    deps.readIssues([])
    const jq = (call) => call.args[call.args.indexOf('--jq') + 1]
    const [files, issues] = gh(calls).filter((call) => call.args.includes('--jq'))
    assert.match(jq(files), /select\(\.status != "removed"\)/)
    assert.match(jq(issues), /select\(\.pull_request == null\)/)
  })
  test('the root is read from the working directory', () => {
    const { exec, calls } = makeExec({ 'rev-parse --show-toplevel': '/the/root\n' })
    bt.defaults({ exec })
    assert.equal(calls[0].options.cwd, process.cwd())
  })
})

describe('the command line', () => {
  test('a call without --change exits with code 2', () => {
    for (const args of [[], ['--pr', '5']]) {
      const result = spawnSync(process.execPath, [join(import.meta.dirname, 'break-test-issue.mjs'), ...args], {
        encoding: 'utf8',
      })
      assert.equal(result.status, 2)
      assert.match(result.stderr, /usage:/)
    }
  })
  test('a copy of the script in a folder with no git finds the repository from the working directory', () => {
    const copy = mkdtempSync(join(tmpdir(), 'bt-copy-'))
    const plain = mkdtempSync(join(tmpdir(), 'bt-plain-'))
    try {
      for (const file of ['break-test-issue.mjs', 'main-guard.mjs', 'board.mjs', 'rate-limit.mjs'])
        copyFileSync(join(import.meta.dirname, file), join(copy, file))
      const bin = join(copy, 'bin')
      mkdirSync(bin)
      writeFileSync(join(bin, 'gh'), "#!/bin/sh\necho 'gh stub' >&2\nexit 1\n")
      chmodSync(join(bin, 'gh'), 0o755)
      const run = (cwd) =>
        spawnSync(process.execPath, [join(copy, 'break-test-issue.mjs'), '--change', '--pr', '1', '--dry'], {
          cwd,
          encoding: 'utf8',
          timeout: 10_000,
          env: { ...process.env, PATH: `${bin}:${dirname(process.execPath)}:/usr/bin:/bin` },
        })
      const inRepo = run(import.meta.dirname).stderr
      assert.doesNotMatch(inRepo, /not a git repository/)
      assert.match(inRepo, /gh stub/)
      assert.match(run(plain).stderr, /not a git repository/)
    } finally {
      rmSync(copy, { recursive: true, force: true })
      rmSync(plain, { recursive: true, force: true })
    }
  })
})
