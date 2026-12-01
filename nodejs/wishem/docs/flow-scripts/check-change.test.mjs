// Usage: node --test check-change.test.mjs
import assert from 'node:assert/strict'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { changedPackages, discoverPackages, main, withDependents } from './check-change.mjs'

const HEAD = 'a'.repeat(40)
const TREE = 'b'.repeat(40)
const FLOW = 'nodejs/wishem/docs/flow-scripts'

/** Makes a workspace of four packages: c uses b, b uses a, d stands alone. */
const makeWorld = (options = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'check-change-'))
  const root = join(dir, 'repo')
  const receiptsDir = join(dir, 'receipts')
  const packages = {
    a: { name: '@t/a', scripts: { build: 'x', typecheck: 'x', lint: 'x', test: 'x' } },
    b: {
      name: '@t/b',
      scripts: { build: 'x', typecheck: 'x', lint: 'x', test: 'x' },
      dependencies: { '@t/a': 'workspace:*' },
    },
    c: {
      name: '@t/c',
      scripts: { build: 'x', typecheck: 'x', lint: 'x', test: 'x', 'test:ui': 'x' },
      devDependencies: { '@t/b': 'workspace:*' },
    },
    d: { name: '@t/d', scripts: { build: 'x', typecheck: 'x', lint: 'x', test: 'x' } },
    ...(options.withDocsCheck ?
      { e: { name: '@thrashplay/wishem-docs-check', scripts: { build: 'x', test: 'x' } } }
    : {}),
    ...(options.withNoScripts ? { f: { name: '@t/f', scripts: {} } } : {}),
  }
  mkdirSync(root, { recursive: true })
  writeFileSync(join(root, 'pnpm-workspace.yaml'), "packages:\n  - nodejs/*/*\n  - 'tools/one'\n")
  for (const [key, json] of Object.entries(packages)) {
    const place =
      key === 'd' ? 'tools/one'
      : key === 'e' ? 'nodejs/wishem/docs-check'
      : `nodejs/g/${key}`
    mkdirSync(join(root, place, 'src'), { recursive: true })
    writeFileSync(join(root, place, 'package.json'), JSON.stringify(json))
    writeFileSync(join(root, place, 'src', 'x.test.ts'), '')
    writeFileSync(join(root, place, 'src', 'y.test.ts'), '')
    writeFileSync(join(root, place, 'src', 'z.test.ts'), '')
  }
  const world = {
    dir,
    root,
    receiptsDir,
    head: HEAD,
    tree: TREE,
    changed: ['nodejs/g/a/src/index.ts'],
    status: '',
    now: 1_000_000,
    execCalls: [],
    script: [],
    stepMs: 1000,
    out: [],
    onExec: undefined,
    alive: false,
    ancestor: true,
    baseFiles: {},
    untracked: false,
    nodeDefault: 'v24.16.0',
    ...options,
  }
  if (options.engines) writeFileSync(join(root, 'package.json'), JSON.stringify({ engines: { node: options.engines } }))
  if (options.flowScripts) {
    mkdirSync(join(root, FLOW), { recursive: true })
    for (const name of options.flowScripts) writeFileSync(join(root, FLOW, name), '')
  }
  world.git = (args) => {
    const key = args.join(' ')
    if (key === 'rev-parse HEAD') return { status: 0, stdout: `${world.head}\n` }
    if (key === 'rev-parse HEAD^{tree}') return { status: 0, stdout: `${world.tree}\n` }
    if (/^rev-parse [0-9a-f]{40}\^\{tree\}$/.test(key))
      return { status: 0, stdout: `${key.includes(HEAD) ? TREE : 'c'.repeat(40)}\n` }
    if (/^rev-parse [0-9a-f]{40}$/.test(key)) return { status: 0, stdout: `${args[1]}\n` }
    if (key.startsWith('merge-base --is-ancestor')) return { status: world.ancestor ? 0 : 1, stdout: '' }
    if (args[0] === 'ls-tree') return { status: 0, stdout: Object.keys(world.baseFiles).join('\n') + '\n' }
    if (args[0] === 'show') return { status: 0, stdout: world.baseFiles[args[1].split(':')[1]] }
    if (args[0] === 'ls-files') {
      if (world.untracked) return { status: 0, stdout: '' }
      const walk = (dir) =>
        readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) =>
          entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)],
        )
      return { status: 0, stdout: walk(args[2]).join('\n') + '\n' }
    }
    if (args[0] === 'merge-base') return { status: 0, stdout: `${'f'.repeat(40)}\n` }
    if (args[0] === 'diff') return { status: 0, stdout: world.changed.join('\n') + '\n' }
    if (args[0] === 'status') return { status: 0, stdout: world.status }
    throw new Error(`unexpected git ${key}`)
  }
  world.exec = ({ command, node26 }) => {
    world.execCalls.push({ command, node26 })
    world.now += world.stepMs
    const next = world.script.shift()
    world.onExec?.(command, node26)
    const status = typeof next === 'number' ? next : (next?.status ?? 0)
    const output =
      status === 0 ?
        `Tests  3 passed (3)\nℹ tests 3\nCached:    ${world.hits ?? 0} cached, 2 total\n`
      : 'FAIL src/x.test.ts > boom\nAssertionError: expected 1 to be 2\n'
    return { status, output: world.output ?? output, node: node26 ? 'v26.13.1' : world.nodeDefault }
  }
  world.io = {
    root,
    receiptsDir,
    git: world.git,
    exec: (request) => world.exec(request),
    now: () => world.now,
    isAlive: () => world.alive,
    pid: 4242,
    out: (line) => world.out.push(line),
  }
  return world
}

const receiptPath = (world) => join(world.receiptsDir, `${HEAD.slice(0, 8)}-${hashOf(world)}.json`)
const hashOf = (world) => {
  const line = world.out.find((text) => text.includes('.json'))
  return line.match(/-([0-9a-f]{12})\.json/)[1]
}
const lastReceipt = (world) => {
  const path = world.out.find((text) => text.endsWith('.json'))
  return { path, json: JSON.parse(readFileSync(path, 'utf8')) }
}
const cleanup = (world) => rmSync(world.dir, { recursive: true, force: true })
const verify = (world, path, ...rest) => {
  world.out.length = 0
  const code = main(['verify', path, ...rest], world.io)
  return { code, text: world.out.join('\n') }
}

test('discoverPackages reads the workspace globs and the workspace dependencies', () => {
  const world = makeWorld()
  const found = discoverPackages(world.root)
  assert.deepEqual([...found.keys()].sort(), ['@t/a', '@t/b', '@t/c', '@t/d'])
  assert.deepEqual(found.get('@t/c').dependencies, ['@t/b'])
  cleanup(world)
})

test('dependents are found through two levels', () => {
  const world = makeWorld()
  const found = discoverPackages(world.root)
  assert.deepEqual(changedPackages(found, ['nodejs/g/a/src/index.ts']), ['@t/a'])
  assert.deepEqual(withDependents(found, ['@t/a']), ['@t/a', '@t/b', '@t/c'])
  assert.deepEqual(withDependents(found, ['@t/d']), ['@t/d'])
  cleanup(world)
})

test('run passes, writes a receipt, and verify accepts it', () => {
  const world = makeWorld()
  const code = main(['run'], world.io)
  assert.equal(code, 0)
  assert.match(
    world.out.find((line) => line.startsWith('CHECK ')),
    /^CHECK passed: 6 parts/,
  )
  const { path, json } = lastReceipt(world)
  assert.equal(json.commit, HEAD)
  assert.equal(json.tree, TREE)
  assert.deepEqual(json.packages, ['@t/a', '@t/b', '@t/c'])
  assert.ok(json.parts.every((part) => part.cleanBefore && part.cleanAfter && part.result === 'passed'))
  assert.ok(json.parts.every((part) => part.node === 'v24.16.0' && part.exit === 0 && part.logSha256))
  const result = verify(world, path)
  assert.equal(result.code, 0)
  assert.equal(
    result.text,
    'RECEIPT valid: 6 parts, 3 packages, kinds build,lint,test,typecheck, base ffffffff, replayed 0',
  )
  cleanup(world)
})

test('the output has at most 40 lines and names the receipt', () => {
  const world = makeWorld()
  main(['run'], world.io)
  assert.ok(world.out.length <= 40)
  assert.ok(world.out.at(-1).endsWith('.json'))
  cleanup(world)
})

test('a failed check gives a failed receipt, and verify fails', () => {
  const world = makeWorld()
  world.script = [0, 0, 0, 0, 1]
  const code = main(['run'], world.io)
  assert.equal(code, 1)
  assert.match(world.out[0], /^CHECK FAILED/)
  assert.ok(world.out.some((line) => line.includes('AssertionError')))
  const { path, json } = lastReceipt(world)
  assert.equal(json.parts.filter((part) => part.result === 'failed').length, 1)
  const result = verify(world, path)
  assert.equal(result.code, 1)
  assert.match(result.text, /^RECEIPT not valid: .*failed/)
  cleanup(world)
})

test('a changed file after the run makes the receipt not valid', () => {
  const world = makeWorld()
  main(['run'], world.io)
  const { path } = lastReceipt(world)
  world.status = ' M nodejs/g/a/src/index.ts\n'
  const result = verify(world, path)
  assert.equal(result.code, 1)
  assert.match(result.text, /worktree is not clean/)
  cleanup(world)
})

test('an untracked file makes the receipt not valid', () => {
  const world = makeWorld()
  main(['run'], world.io)
  const { path } = lastReceipt(world)
  world.status = '?? notes.txt\n'
  const result = verify(world, path)
  assert.equal(result.code, 1)
  assert.match(result.text, /worktree is not clean/)
  cleanup(world)
})

test('run refuses to start in a dirty worktree', () => {
  const world = makeWorld({ status: '?? notes.txt\n' })
  const code = main(['run'], world.io)
  assert.equal(code, 2)
  assert.equal(world.execCalls.length, 0)
  assert.match(world.out.join('\n'), /not clean/)
  cleanup(world)
})

test('a receipt of another commit is not valid', () => {
  const world = makeWorld()
  main(['run'], world.io)
  const { path } = lastReceipt(world)
  world.head = 'd'.repeat(40)
  const result = verify(world, path)
  assert.equal(result.code, 1)
  assert.match(result.text, /commit/)
  cleanup(world)
})

test('--commit checks the receipt against that commit and its tree', () => {
  const world = makeWorld()
  main(['run'], world.io)
  const { path } = lastReceipt(world)
  world.head = 'd'.repeat(40)
  world.status = ' M anything\n'
  assert.equal(verify(world, path, '--commit', HEAD).code, 0)
  assert.equal(verify(world, path, '--commit', 'e'.repeat(40)).code, 1)
  cleanup(world)
})

test('a tree that differs from the recorded tree is not valid', () => {
  const world = makeWorld()
  main(['run'], world.io)
  const { path, json } = lastReceipt(world)
  json.tree = 'e'.repeat(40)
  writeFileSync(path, JSON.stringify(json))
  const result = verify(world, path)
  assert.equal(result.code, 1)
  assert.match(result.text, /tree/)
  cleanup(world)
})

test('a missing part makes the receipt not valid', () => {
  const world = makeWorld()
  main(['run'], world.io)
  const { path, json } = lastReceipt(world)
  json.parts = json.parts.filter((part) => part.kind !== 'lint')
  writeFileSync(path, JSON.stringify(json))
  const result = verify(world, path)
  assert.equal(result.code, 1)
  assert.match(result.text, /@t\/b.*lint/)
  cleanup(world)
})

test('a missing package makes the receipt not valid, and the needed packages come from git', () => {
  const world = makeWorld({ changed: ['nodejs/g/d/x'] })
  world.changed = ['tools/one/src/x.ts']
  main(['run'], world.io)
  const { path } = lastReceipt(world)
  world.changed = ['nodejs/g/a/src/index.ts']
  const result = verify(world, path)
  assert.equal(result.code, 1)
  assert.match(result.text, /@t\/a.*no part/)
  assert.match(result.text, /@t\/c.*no part/)
  cleanup(world)
})

test('--packages sets the needed packages of verify', () => {
  const world = makeWorld()
  main(['run', '--packages', '@t/d'], world.io)
  const { path } = lastReceipt(world)
  assert.equal(verify(world, path, '--packages', '@t/d').code, 0)
  assert.equal(verify(world, path).code, 1)
  cleanup(world)
})

test('an edited log makes the receipt not valid', () => {
  const world = makeWorld()
  main(['run'], world.io)
  const { path, json } = lastReceipt(world)
  writeFileSync(json.parts[3].log, 'Tests  99 passed (99)\n')
  const result = verify(world, path)
  assert.equal(result.code, 1)
  assert.match(result.text, /log.*changed|hash/)
  cleanup(world)
})

test('a missing log makes the receipt not valid', () => {
  const world = makeWorld()
  main(['run'], world.io)
  const { path, json } = lastReceipt(world)
  rmSync(json.parts[0].log)
  const result = verify(world, path)
  assert.equal(result.code, 1)
  assert.match(result.text, /log.*missing/)
  cleanup(world)
})

test('a malformed, missing, or older-format receipt fails closed', () => {
  const world = makeWorld()
  mkdirSync(world.receiptsDir, { recursive: true })
  const bad = join(world.receiptsDir, 'bad.json')
  writeFileSync(bad, '{not json')
  assert.equal(verify(world, bad).code, 1)
  assert.match(verify(world, bad).text, /^RECEIPT not valid: .*malformed/)
  assert.equal(verify(world, join(world.receiptsDir, 'none.json')).code, 1)
  const old = join(world.receiptsDir, 'old.json')
  writeFileSync(old, JSON.stringify({ commit: HEAD, parts: [] }))
  assert.equal(verify(world, old).code, 1)
  assert.match(verify(world, old).text, /format/)
  const hollow = join(world.receiptsDir, 'hollow.json')
  writeFileSync(hollow, JSON.stringify({ format: 2, commit: HEAD, tree: TREE, packages: [], parts: [{}] }))
  assert.equal(verify(world, hollow).code, 1)
  assert.match(verify(world, hollow).text, /malformed/)
  cleanup(world)
})

test('a part whose tree got dirty during the run makes the receipt not valid', () => {
  const world = makeWorld()
  world.onExec = () => {
    if (world.execCalls.length === 2) world.status = ' M generated.txt\n'
  }
  const code = main(['run'], world.io)
  assert.equal(code, 2)
  assert.equal(world.execCalls.length, 2)
  const { path, json } = lastReceipt(world)
  assert.equal(json.parts.at(-1).cleanAfter, false)
  assert.equal(json.parts.at(-1).result, 'dirty')
  world.status = ''
  const result = verify(world, path)
  assert.equal(result.code, 1)
  assert.match(result.text, /dirty|not clean/)
  cleanup(world)
})

test('exit 75 is tried again until a slot is free', () => {
  const world = makeWorld()
  world.script = [75, 75, 0]
  main(['run', '--packages', '@t/d'], world.io)
  assert.equal(world.execCalls.length, 4 + 2)
  const { json } = lastReceipt(world)
  assert.equal(json.parts[0].result, 'passed')
  assert.equal(json.parts[0].exit, 0)
  cleanup(world)
})

test('exit 75 for 40 tries fails the part', () => {
  const world = makeWorld()
  world.script = Array.from({ length: 40 }, () => 75)
  const code = main(['run', '--packages', '@t/d'], world.io)
  assert.equal(code, 1)
  assert.equal(world.execCalls.length, 40 + 3)
  const { json } = lastReceipt(world)
  assert.equal(json.parts[0].result, 'noslot')
  cleanup(world)
})

test('exit 124 is a failed part with the word CUT', () => {
  const world = makeWorld()
  world.script = [124]
  const code = main(['run', '--packages', '@t/d'], world.io)
  assert.equal(code, 1)
  assert.ok(world.out.some((line) => line.includes('CUT')))
  const { json } = lastReceipt(world)
  assert.equal(json.parts[0].result, 'cut')
  cleanup(world)
})

test('--max-minutes stops between parts, and a second run resumes', () => {
  const world = makeWorld({ stepMs: 60_000 })
  const code = main(['run', '--packages', '@t/d', '--max-minutes', '3'], world.io)
  assert.equal(code, 3)
  assert.ok(world.execCalls.length < 4)
  assert.ok(world.out.some((line) => /\d+ parts remain/.test(line)))
  const done = world.execCalls.length
  world.out.length = 0
  world.stepMs = 1000
  world.execCalls.length = 0
  assert.equal(main(['run', '--packages', '@t/d', '--max-minutes', '3'], world.io), 0)
  assert.equal(world.execCalls.length, 4 - done)
  const { path } = lastReceipt(world)
  assert.equal(verify(world, path, '--packages', '@t/d').code, 0)
  cleanup(world)
})

test('a resume runs again a part that failed', () => {
  const world = makeWorld()
  world.script = [0, 1]
  assert.equal(main(['run', '--packages', '@t/d'], world.io), 1)
  world.out.length = 0
  world.execCalls.length = 0
  assert.equal(main(['run', '--packages', '@t/d'], world.io), 0)
  assert.equal(world.execCalls.length, 1)
  cleanup(world)
})

test('a resume for another commit starts a new receipt', () => {
  const world = makeWorld()
  main(['run', '--packages', '@t/d'], world.io)
  world.head = 'd'.repeat(40)
  world.out.length = 0
  world.execCalls.length = 0
  main(['run', '--packages', '@t/d'], world.io)
  assert.equal(world.execCalls.length, 4)
  cleanup(world)
})

test('--node26 adds a test part on Node 26 that verify can require', () => {
  const world = makeWorld()
  main(['run', '--packages', '@t/d', '--node26'], world.io)
  assert.equal(world.execCalls.at(-1).node26, true)
  assert.equal(world.execCalls.filter((call) => call.node26).length, 1)
  const { path, json } = lastReceipt(world)
  assert.equal(json.parts.at(-1).node, 'v26.13.1')
  assert.equal(verify(world, path, '--packages', '@t/d', '--need', 'build,test,node26').code, 0)
  cleanup(world)
})

test('verify fails for a needed Node 26 part that the run did not make', () => {
  const world = makeWorld()
  main(['run', '--packages', '@t/d'], world.io)
  const { path } = lastReceipt(world)
  const result = verify(world, path, '--packages', '@t/d', '--need', 'node26')
  assert.equal(result.code, 1)
  assert.match(result.text, /node26/)
  cleanup(world)
})

test('a Node 26 part that ran on another version is not valid', () => {
  const world = makeWorld()
  main(['run', '--packages', '@t/d', '--node26'], world.io)
  const { path, json } = lastReceipt(world)
  json.parts.at(-1).node = 'v24.16.0'
  writeFileSync(path, JSON.stringify(json))
  const result = verify(world, path, '--packages', '@t/d', '--need', 'node26')
  assert.equal(result.code, 1)
  assert.match(result.text, /Node/)
  cleanup(world)
})

test('--repeat adds repeat parts, and verify counts them', () => {
  const world = makeWorld()
  main(['run', '--packages', '@t/d', '--repeat', '2'], world.io)
  assert.equal(world.execCalls.length, 6)
  const { path } = lastReceipt(world)
  const need = ['--packages', '@t/d', '--need']
  assert.equal(verify(world, path, ...need, 'repeat:2').code, 0)
  const result = verify(world, path, ...need, 'repeat:3')
  assert.equal(result.code, 1)
  assert.match(result.text, /repeat/)
  cleanup(world)
})

test('--ui adds test:ui only for a package that has the script', () => {
  const world = makeWorld({ changed: ['nodejs/g/c/src/x.ts'] })
  main(['run', '--ui'], world.io)
  assert.equal(world.execCalls.filter((call) => call.command.includes('test:ui')).length, 1)
  const { path } = lastReceipt(world)
  assert.equal(verify(world, path, '--need', 'build,ui').code, 0)
  cleanup(world)
})

test('verify requires the ui part when the package has the script', () => {
  const world = makeWorld({ changed: ['nodejs/g/c/src/x.ts'] })
  main(['run'], world.io)
  const { path } = lastReceipt(world)
  const result = verify(world, path, '--need', 'ui')
  assert.equal(result.code, 1)
  assert.match(result.text, /@t\/c.*ui/)
  cleanup(world)
})

test('--test-groups splits the test by file and verify needs each group', () => {
  const world = makeWorld()
  main(['run', '--packages', '@t/d', '--test-groups', '2'], world.io)
  const tests = world.execCalls.filter((call) => call.command.includes('test') && call.command.includes('--'))
  assert.equal(tests.length, 2)
  const files = tests.flatMap((call) => call.command.slice(call.command.indexOf('--') + 1)).sort()
  assert.deepEqual(files, ['src/x.test.ts', 'src/y.test.ts', 'src/z.test.ts'])
  const { path, json } = lastReceipt(world)
  assert.equal(verify(world, path, '--packages', '@t/d').code, 0)
  json.parts = json.parts.filter((part) => !(part.kind === 'test' && part.group?.index === 2))
  writeFileSync(path, JSON.stringify(json))
  const result = verify(world, path, '--packages', '@t/d')
  assert.equal(result.code, 1)
  assert.match(result.text, /test/)
  cleanup(world)
})

test('a part whose command differs from the expected command is not valid', () => {
  const world = makeWorld()
  main(['run', '--packages', '@t/d'], world.io)
  const { path, json } = lastReceipt(world)
  json.parts[2].command = ['true']
  writeFileSync(path, JSON.stringify(json))
  const result = verify(world, path, '--packages', '@t/d')
  assert.equal(result.code, 1)
  assert.match(result.text, /command/)
  cleanup(world)
})

test('a second writer is refused while a live run holds the lock', () => {
  const world = makeWorld({ alive: true })
  main(['run', '--packages', '@t/d'], world.io)
  const first = lastReceipt(world)
  writeFileSync(`${first.path}.lock`, '9999')
  world.out.length = 0
  world.execCalls.length = 0
  assert.equal(main(['run', '--packages', '@t/d'], world.io), 2)
  assert.equal(world.execCalls.length, 0)
  world.alive = false
  assert.equal(main(['run', '--packages', '@t/d'], world.io), 0)
  cleanup(world)
})

test('the output stays within 40 lines with many failures', () => {
  const world = makeWorld()
  world.exec = (request) => {
    world.execCalls.push(request)
    const lines = Array.from({ length: 80 }, (_, index) => `FAIL src/f${index}.test.ts > case ${index}`)
    return { status: 1, output: lines.join('\n'), node: 'v24.16.0' }
  }
  main(['run'], world.io)
  assert.ok(world.out.length <= 40)
  cleanup(world)
})

test('no changed package gives a short answer and no receipt', () => {
  const world = makeWorld({ changed: ['.changeset/x.md'] })
  assert.equal(main(['run'], world.io), 0)
  assert.match(world.out.join('\n'), /not needed/)
  assert.equal(world.execCalls.length, 0)
  cleanup(world)
})

test('a group set that misses a test file now is not valid', () => {
  const world = makeWorld()
  main(['run', '--packages', '@t/d', '--test-groups', '2'], world.io)
  const { path } = lastReceipt(world)
  writeFileSync(join(world.root, 'tools/one/src/w.test.ts'), '')
  const result = verify(world, path, '--packages', '@t/d')
  assert.equal(result.code, 1)
  assert.match(result.text, /test files/)
  cleanup(world)
})

test('verify skips a needed kind for a package that has no such script', () => {
  const world = makeWorld()
  main(['run', '--ui'], world.io)
  const { path } = lastReceipt(world)
  assert.equal(verify(world, path, '--need', 'build,ui').code, 0)
  cleanup(world)
})

test('a clean flag of false in any part makes the receipt not valid', () => {
  for (const flag of ['cleanBefore', 'cleanAfter']) {
    const world = makeWorld()
    main(['run', '--packages', '@t/d'], world.io)
    const { path, json } = lastReceipt(world)
    json.parts[1][flag] = false
    writeFileSync(path, JSON.stringify(json))
    const result = verify(world, path, '--packages', '@t/d')
    assert.equal(result.code, 1)
    assert.match(result.text, /clean false|clean .*false/)
    cleanup(world)
  }
})

test('a package that is not in the workspace is named', () => {
  const world = makeWorld()
  main(['run', '--packages', '@t/d'], world.io)
  const { path } = lastReceipt(world)
  assert.match(verify(world, path, '--packages', '@t/none').text, /@t\/none is not in the workspace/)
  cleanup(world)
})

const ran = (world) => world.execCalls.map((call) => call.command.join(' '))
const FILTER_ALL = '--filter @t/a --filter @t/b --filter @t/c --filter @t/d'

test('a file that no package owns needs all packages, with a reason line', () => {
  for (const file of [
    'pnpm-lock.yaml',
    'turbo.json',
    'pnpm-workspace.yaml',
    '.github/workflows/ci.yaml',
    '.prettierrc',
    'tooling/x.sh',
  ]) {
    const world = makeWorld({ changed: [file] })
    assert.equal(main(['run'], world.io), 0)
    assert.ok(ran(world).includes(`pnpm exec turbo run build ${FILTER_ALL}`), file)
    const reason = world.out.filter((line) => line.startsWith('CHECK scope:'))
    assert.equal(reason.length, 1)
    assert.ok(reason[0].includes(file))
    assert.ok(reason[0].includes('all packages'))
    cleanup(world)
  }
})

test('a changeset file needs no check, and verify says not needed with exit 3', () => {
  const world = makeWorld({ changed: ['.changeset/a.md', '.changeset/config.json'] })
  assert.equal(main(['run'], world.io), 0)
  assert.equal(world.execCalls.length, 0)
  const result = verify(world, join(world.receiptsDir, 'none.json'))
  assert.equal(result.code, 3)
  assert.match(result.text, /^RECEIPT not needed: /)
  cleanup(world)
})

test('documentation that tests read needs the packages in the table', () => {
  const world = makeWorld({ changed: ['nodejs/wishem/docs/architecture/c4.md'], withDocsCheck: true })
  assert.equal(main(['run'], world.io), 0)
  assert.ok(ran(world).includes('pnpm exec turbo run build --filter @thrashplay/wishem-docs-check'))
  assert.equal(world.execCalls.filter((call) => call.command.includes('@t/a')).length, 0)
  const { path } = lastReceipt(world)
  assert.equal(verify(world, path).code, 0)
  cleanup(world)
})

test('documentation that no test reads is not needed and says so', () => {
  for (const file of ['README.md', 'openspec/changes/x/proposal.md', 'docs/x.md', 'nodejs/wishem/docs/flow/x.md']) {
    const world = makeWorld({ changed: [file] })
    assert.equal(main(['run'], world.io), 0)
    assert.equal(world.execCalls.length, 0)
    assert.match(world.out.join('\n'), /documentation that no test reads/)
    assert.equal(verify(world, join(world.receiptsDir, 'none.json')).code, 3)
    cleanup(world)
  }
})

test('a changed flow script runs node --test of the test files of its folder', () => {
  const world = makeWorld({
    changed: [`${FLOW}/x.mjs`],
    flowScripts: ['x.mjs', 'x.test.mjs', 'y.test.mjs'],
  })
  assert.equal(main(['run'], world.io), 0)
  assert.deepEqual(ran(world), [`node --test ${FLOW}/x.test.mjs ${FLOW}/y.test.mjs`])
  const { path, json } = lastReceipt(world)
  assert.equal(verify(world, path).code, 0)
  json.parts = []
  writeFileSync(path, JSON.stringify(json))
  const result = verify(world, path)
  assert.equal(result.code, 1)
  assert.match(result.text, /flow script/)
  cleanup(world)
})

test('run and verify give the same needed packages for an unowned file', () => {
  const world = makeWorld({ changed: ['pnpm-lock.yaml'] })
  main(['run', '--packages', '@t/d'], world.io)
  const { path } = lastReceipt(world)
  const result = verify(world, path)
  assert.equal(result.code, 1)
  assert.match(result.text, /@t\/a.*no part/)
  assert.match(result.text, /@t\/c.*no part/)
  cleanup(world)
})

test('a deleted package needs the dependents of the base commit', () => {
  const baseFiles = {
    'nodejs/g/z/package.json': JSON.stringify({ name: '@t/z' }),
    'nodejs/g/a/package.json': JSON.stringify({ name: '@t/a', dependencies: { '@t/z': 'workspace:*' } }),
  }
  const world = makeWorld({ changed: ['nodejs/g/z/src/x.ts'], baseFiles })
  assert.equal(main(['run'], world.io), 0)
  assert.ok(ran(world).includes('pnpm exec turbo run build --filter @t/a --filter @t/b --filter @t/c'))
  cleanup(world)
})

test('verify prints the counts, the kinds, the base, and the replayed parts', () => {
  const world = makeWorld({ hits: 1 })
  main(['run', '--packages', '@t/d'], world.io)
  const { path, json } = lastReceipt(world)
  assert.deepEqual(json.parts[0].cached, { hit: 1, total: 2 })
  const result = verify(world, path, '--packages', '@t/d')
  assert.match(
    result.text,
    /^RECEIPT valid: 4 parts, 1 packages, kinds build,lint,test,typecheck, base ffffffff, replayed 3\n/,
  )
  cleanup(world)
})

test('verify prints a NARROWED line for --packages, --need, and --base', () => {
  const world = makeWorld()
  main(['run', '--packages', '@t/d'], world.io)
  const { path } = lastReceipt(world)
  const result = verify(world, path, '--packages', '@t/d', '--need', 'build', '--base', 'origin/main')
  const lines = result.text.split('\n')
  assert.equal(lines.length, 2)
  assert.match(lines[1], /^NARROWED by --packages @t\/d, --need build, --base origin\/main$/)
  cleanup(world)
})

test('verify prints no NARROWED line without a narrowing option', () => {
  const world = makeWorld()
  main(['run'], world.io)
  const { path } = lastReceipt(world)
  assert.equal(verify(world, path).text.includes('NARROWED'), false)
  cleanup(world)
})

test('an empty list value, a missing value, or a bad --base is a usage error', () => {
  const world = makeWorld()
  assert.equal(main(['run', '--packages', ''], world.io), 2)
  assert.equal(main(['run', '--packages', ','], world.io), 2)
  assert.equal(main(['run', '--packages'], world.io), 2)
  assert.equal(world.execCalls.length, 0)
  main(['run', '--packages', '@t/d'], world.io)
  const { path } = lastReceipt(world)
  assert.equal(verify(world, path, '--packages', '').code, 2)
  assert.equal(verify(world, path, '--need', '').code, 2)
  world.ancestor = false
  assert.equal(verify(world, path, '--base', 'abc').code, 2)
  assert.match(world.out.join('\n'), /ancestor of origin\/main/)
  assert.equal(main(['run', '--base', 'abc'], world.io), 2)
  cleanup(world)
})

test('test parts run with no cache read or write, and the other parts may replay', () => {
  const world = makeWorld()
  main(['run', '--packages', '@t/d', '--node26', '--repeat', '1'], world.io)
  const noCache = ['--only', '--cache=local:,remote:']
  const test = ['pnpm', 'exec', 'turbo', 'run', 'test', '--filter', '@t/d', ...noCache]
  assert.deepEqual(world.execCalls.at(-3).command, test)
  assert.deepEqual(world.execCalls.at(-2).command, test)
  assert.equal(world.execCalls.at(-2).node26, true)
  assert.deepEqual(world.execCalls.at(-1).command, test)
  assert.equal(world.execCalls.at(-1).node26, false)
  assert.deepEqual(world.execCalls[0].command, ['pnpm', 'exec', 'turbo', 'run', 'build', '--filter', '@t/d'])
  cleanup(world)
})

test('the ui part runs with no cache', () => {
  const world = makeWorld({ changed: ['nodejs/g/c/src/x.ts'] })
  main(['run', '--ui'], world.io)
  assert.deepEqual(world.execCalls.at(-1).command, [
    ...['pnpm', 'exec', 'turbo', 'run', 'test:ui', '--filter', '@t/c'],
    ...['--only', '--cache=local:,remote:'],
  ])
  cleanup(world)
})

test('build, typecheck, and lint are one group for all packages', () => {
  const world = makeWorld()
  main(['run'], world.io)
  assert.deepEqual(ran(world).slice(0, 3), [
    'pnpm exec turbo run build --filter @t/a --filter @t/b --filter @t/c',
    'pnpm exec turbo run typecheck --filter @t/a --filter @t/b --filter @t/c',
    'pnpm exec turbo run lint --filter @t/a --filter @t/b --filter @t/c',
  ])
  const { json } = lastReceipt(world)
  assert.deepEqual(json.parts[0].packages, ['@t/a', '@t/b', '@t/c'])
  cleanup(world)
})

test('the build group holds vitest-config when a test part needs it', () => {
  const world = makeWorld()
  const config = join(world.root, 'nodejs/g/vitest-config')
  mkdirSync(config, { recursive: true })
  writeFileSync(
    join(config, 'package.json'),
    JSON.stringify({ name: '@twin-digital/vitest-config', scripts: { build: 'x' } }),
  )
  main(['run', '--packages', '@t/d'], world.io)
  assert.equal(ran(world)[0], 'pnpm exec turbo run build --filter @t/d --filter @twin-digital/vitest-config')
  const { path } = lastReceipt(world)
  assert.equal(verify(world, path, '--packages', '@t/d').code, 0)
  cleanup(world)
})

test('a cut group splits in halves, and the receipt names each package', () => {
  const world = makeWorld()
  world.script = [124, 0, 0]
  assert.equal(main(['run'], world.io), 0)
  assert.deepEqual(ran(world).slice(0, 3), [
    'pnpm exec turbo run build --filter @t/a --filter @t/b --filter @t/c',
    'pnpm exec turbo run build --filter @t/a --filter @t/b',
    'pnpm exec turbo run build --filter @t/c',
  ])
  const { path, json } = lastReceipt(world)
  const builds = json.parts.filter((part) => part.kind === 'build').map((part) => part.packages)
  assert.deepEqual(builds, [['@t/a', '@t/b'], ['@t/c']])
  assert.equal(verify(world, path).code, 0)
  world.execCalls.length = 0
  assert.equal(main(['run'], world.io), 0)
  assert.equal(world.execCalls.length, 0)
  cleanup(world)
})

test('a cut of a group with one package is a failed part', () => {
  const world = makeWorld()
  world.script = [124]
  assert.equal(main(['run', '--packages', '@t/d'], world.io), 1)
  assert.equal(lastReceipt(world).json.parts[0].result, 'cut')
  cleanup(world)
})

test('the receipt records the number of tests and the worktree', () => {
  const world = makeWorld()
  main(['run', '--packages', '@t/d'], world.io)
  const parts = lastReceipt(world).json.parts
  assert.equal(parts.at(-1).tests, 3)
  assert.equal(parts.at(-1).worktree, world.root)
  cleanup(world)
})

test('the number of tests is read from colored vitest output of turbo', () => {
  const esc = String.fromCharCode(27)
  const output = `@t/d:test: ${esc}[2m      Tests ${esc}[22m ${esc}[1m${esc}[32m7 passed${esc}[39m${esc}[22m${esc}[90m (7)${esc}[39m\n`
  const world = makeWorld({ output })
  assert.equal(main(['run', '--packages', '@t/d'], world.io), 0)
  assert.equal(lastReceipt(world).json.parts.at(-1).tests, 7)
  cleanup(world)
})

test('a test part with 0 tests fails when git tracks a test file', () => {
  const world = makeWorld({ output: 'Tests  0 passed (0)\n' })
  assert.equal(main(['run', '--packages', '@t/d'], world.io), 1)
  assert.equal(lastReceipt(world).json.parts.at(-1).result, 'zero')
  assert.ok(world.out.some((line) => line.includes('0 TESTS')))
  cleanup(world)
})

test('a test part with 0 tests is no tests when git tracks no test file', () => {
  const world = makeWorld({ output: 'No test files found\n', untracked: true })
  assert.equal(main(['run', '--packages', '@t/d'], world.io), 0)
  const { path, json } = lastReceipt(world)
  assert.equal(json.parts.at(-1).result, 'notests')
  assert.equal(verify(world, path, '--packages', '@t/d').code, 0)
  cleanup(world)
})

test('--max-minutes below 3 is a usage error', () => {
  const world = makeWorld()
  assert.equal(main(['run', '--max-minutes', '2'], world.io), 2)
  assert.equal(main(['run', '--max-minutes', '3', '--packages', '@t/d'], world.io), 0)
  cleanup(world)
})

test('the default test part needs the Node major of the repo', () => {
  const world = makeWorld({ engines: '26.x' })
  assert.equal(main(['run', '--packages', '@t/d'], world.io), 1)
  assert.equal(lastReceipt(world).json.parts.at(-1).result, 'wrongnode')
  assert.ok(world.out.some((line) => line.includes('WRONG NODE')))
  cleanup(world)
})

test('verify fails a default test part with another Node major than the repo', () => {
  const world = makeWorld({ engines: '24.x' })
  assert.equal(main(['run', '--packages', '@t/d'], world.io), 0)
  const { path } = lastReceipt(world)
  assert.equal(verify(world, path, '--packages', '@t/d').code, 0)
  writeFileSync(join(world.root, 'package.json'), JSON.stringify({ engines: { node: '26.x' } }))
  const result = verify(world, path, '--packages', '@t/d')
  assert.equal(result.code, 1)
  assert.match(result.text, /Node/)
  cleanup(world)
})

test('a changed package with no script is recorded as no scripts and does not block', () => {
  const world = makeWorld({ withNoScripts: true, changed: ['nodejs/g/f/src/x.ts', 'tools/one/src/x.ts'] })
  assert.equal(main(['run'], world.io), 0)
  assert.ok(world.out.some((line) => line.includes('@t/f: no scripts')))
  const { path, json } = lastReceipt(world)
  assert.deepEqual(json.noScripts, ['@t/f'])
  assert.equal(verify(world, path).code, 0)
  cleanup(world)
})

test('--commit other than HEAD is not valid when the tree of HEAD differs', () => {
  const world = makeWorld()
  main(['run'], world.io)
  const { path } = lastReceipt(world)
  world.head = 'd'.repeat(40)
  world.tree = 'e'.repeat(40)
  const result = verify(world, path, '--commit', HEAD)
  assert.equal(result.code, 1)
  assert.match(result.text, /not HEAD/)
  cleanup(world)
})

test('a resume reuses only the parts of the same worktree path', () => {
  const world = makeWorld()
  main(['run', '--packages', '@t/d'], world.io)
  const { path, json } = lastReceipt(world)
  json.parts[1].worktree = '/other/worktree'
  writeFileSync(path, JSON.stringify(json))
  world.execCalls.length = 0
  assert.equal(main(['run', '--packages', '@t/d'], world.io), 0)
  assert.equal(world.execCalls.length, 1)
  cleanup(world)
})

test('run removes old receipts and logs of its own name form, and no other file', () => {
  const world = makeWorld()
  world.now = Date.now()
  mkdirSync(join(world.receiptsDir, 'logs', '12345678-123456789abc'), { recursive: true })
  mkdirSync(join(world.receiptsDir, 'logs', 'keepme'), { recursive: true })
  const old = [
    join(world.receiptsDir, '12345678-123456789abc.json'),
    join(world.receiptsDir, 'logs', '12345678-123456789abc', '@t_a__build.log'),
    join(world.receiptsDir, 'notes.json'),
    join(world.receiptsDir, 'logs', 'keepme', 'x__y.log'),
    join(world.receiptsDir, 'logs', '12345678-123456789abc', 'readme.txt'),
  ]
  const recent = join(world.receiptsDir, '23456789-123456789abc.json')
  for (const file of [...old, recent]) writeFileSync(file, 'x')
  const long = (world.now - 8 * 86_400_000) / 1000
  for (const file of old) utimesSync(file, long, long)
  main(['run', '--packages', '@t/d'], world.io)
  assert.equal(existsSync(old[0]), false)
  assert.equal(existsSync(old[1]), false)
  for (const file of old.slice(2)) assert.equal(existsSync(file), true, file)
  assert.equal(existsSync(recent), true)
  cleanup(world)
})

test('a tree that is dirty before a part stops the run with no part run', () => {
  const world = makeWorld()
  let statusCalls = 0
  const inner = world.io.git
  world.io.git = (args) => {
    if (args[0] === 'status') statusCalls += 1
    return statusCalls >= 4 && args[0] === 'status' ? { status: 0, stdout: ' M x\n' } : inner(args)
  }
  assert.equal(main(['run', '--packages', '@t/d'], world.io), 2)
  assert.equal(world.execCalls.length, 1)
  cleanup(world)
})

test('a part that leaves the tree dirty ends the run with code 2, also for the last part', () => {
  const world = makeWorld()
  world.onExec = () => {
    if (world.execCalls.length === 4) world.status = ' M generated.txt\n'
  }
  assert.equal(main(['run', '--packages', '@t/d'], world.io), 2)
  assert.equal(lastReceipt(world).json.parts.at(-1).result, 'dirty')
  cleanup(world)
})

test('transitive dependents are found when one pass cannot solve the order', () => {
  const link = (name, dependencies) => [name, { name, dependencies }]
  const map = new Map([link('c', ['b']), link('b', ['a']), link('a', []), link('x', [])])
  assert.deepEqual(withDependents(map, ['a']), ['a', 'b', 'c'])
})
