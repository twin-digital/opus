// Usage: node --test check-change.test.mjs
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { changedPackages, discoverPackages, main, withDependents } from './check-change.mjs'

const HEAD = 'a'.repeat(40)
const TREE = 'b'.repeat(40)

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
  }
  mkdirSync(root, { recursive: true })
  writeFileSync(join(root, 'pnpm-workspace.yaml'), "packages:\n  - nodejs/*/*\n  - 'tools/one'\n")
  for (const [key, json] of Object.entries(packages)) {
    const place = key === 'd' ? 'tools/one' : `nodejs/g/${key}`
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
    ...options,
  }
  world.git = (args) => {
    const key = args.join(' ')
    if (key === 'rev-parse HEAD') return { status: 0, stdout: `${world.head}\n` }
    if (key === 'rev-parse HEAD^{tree}') return { status: 0, stdout: `${world.tree}\n` }
    if (/^rev-parse [0-9a-f]{40}\^\{tree\}$/.test(key))
      return { status: 0, stdout: `${key.includes(HEAD) ? TREE : 'c'.repeat(40)}\n` }
    if (/^rev-parse [0-9a-f]{40}$/.test(key)) return { status: 0, stdout: `${args[1]}\n` }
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
      status === 0 ? 'Tests  3 passed (3)\n' : 'FAIL src/x.test.ts > boom\nAssertionError: expected 1 to be 2\n'
    return { status, output, node: node26 ? 'v26.13.1' : 'v24.16.0' }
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
  assert.match(world.out[0], /^CHECK passed: 12 parts/)
  const { path, json } = lastReceipt(world)
  assert.equal(json.commit, HEAD)
  assert.equal(json.tree, TREE)
  assert.deepEqual(json.packages, ['@t/a', '@t/b', '@t/c'])
  assert.ok(json.parts.every((part) => part.cleanBefore && part.cleanAfter && part.result === 'passed'))
  assert.ok(json.parts.every((part) => part.node === 'v24.16.0' && part.exit === 0 && part.logSha256))
  const result = verify(world, path)
  assert.equal(result.code, 0)
  assert.equal(result.text, 'RECEIPT valid: 12 parts')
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
  json.parts = json.parts.filter((part) => !(part.package === '@t/b' && part.kind === 'lint'))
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
  writeFileSync(hollow, JSON.stringify({ format: 1, commit: HEAD, tree: TREE, packages: [], parts: [{}] }))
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
  const world = makeWorld({ changed: ['README.md'] })
  assert.equal(main(['run'], world.io), 0)
  assert.match(world.out.join('\n'), /no changed package/)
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
