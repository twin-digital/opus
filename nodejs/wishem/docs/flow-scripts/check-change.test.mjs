// Usage: node --test check-change.test.mjs
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { hostname, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, test } from 'node:test'
import { spawn, spawnSync } from 'node:child_process'
import {
  READERS,
  UI_SPECS_PER_PART,
  changedPackages,
  commandFor,
  discoverPackages,
  lockScope,
  main,
  uiParts,
  withDependents,
} from './check-change.mjs'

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
    ...(options.withWorkbench ?
      { w: { name: '@thrashplay/wishem-workbench-app', scripts: { test: 'x', 'test:ui': 'x' } } }
    : {}),
    ...(options.withPixiPage ?
      { p: { name: '@thrashplay/wishem-pixi-page', scripts: { build: 'x', test: 'x', 'test:ui': 'x' } } }
    : {}),
    ...(options.withNoScripts ? { f: { name: '@t/f', scripts: {} } } : {}),
    ...(options.withPixi ?
      {
        g: { name: '@thrashplay/wishem-agent', scripts: { build: 'x', test: 'x' } },
        h: { name: '@thrashplay/wishem-renderer-pixi', scripts: { build: 'x', test: 'x' } },
      }
    : {}),
  }
  mkdirSync(root, { recursive: true })
  writeFileSync(join(root, 'pnpm-workspace.yaml'), "packages:\n  - nodejs/*/*\n  - 'tools/one'\n")
  for (const [key, json] of Object.entries(packages)) {
    const place =
      key === 'd' ? 'tools/one'
      : key === 'e' ? 'nodejs/wishem/docs-check'
      : key === 'g' ? 'nodejs/wishem/agent'
      : key === 'h' ? 'nodejs/wishem/renderer-pixi'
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
    if (args[0] === 'show' && args[1].endsWith(':pnpm-lock.yaml')) {
      const text = world.locks?.[args[1].split(':')[0]]
      return text === undefined ? { status: 1, stdout: '' } : { status: 0, stdout: text }
    }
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
    if (args[0] === 'diff') {
      if (world.since !== undefined && args.at(-2) === HEAD) return { status: 0, stdout: world.since.join('\n') + '\n' }
      const moved = (world.renames ?? []).map(([from]) => from)
      return {
        status: 0,
        stdout: [...world.changed, ...(args.includes('--no-renames') ? moved : [])].join('\n') + '\n',
      }
    }
    if (args[0] === 'status') return { status: 0, stdout: world.status }
    throw new Error(`unexpected git ${key}`)
  }
  world.exec = ({ command, env, wait }) => {
    world.execCalls.push({ command, env, wait })
    world.now += world.stepMs
    const next = world.script.shift()
    world.onExec?.(command)
    const status = typeof next === 'number' ? next : (next?.status ?? 0)
    const output =
      status === 0 ?
        `Tests  3 passed (3)\nℹ pass 3\n  3 passed (1.0s)\nCached:    ${world.hits ?? 0} cached, 2 total\n`
      : (next?.output ?? 'FAIL src/x.test.ts > boom\nAssertionError: expected 1 to be 2\n')
    const filtered = command.filter((_word, at) => command[at - 1] === '--filter')
    const given = next?.output ?? world.output ?? output
    // Plain output of a grouped test run is the output of each of its packages.
    const text =
      command.includes('--log-prefix=task') && !given.includes(':test:') ?
        filtered.flatMap((name) => given.split('\n').map((line) => `${name}:test: ${line}`)).join('\n')
      : given
    return { status, output: text, node: world.nodeDefault, peakBytes: 2_000_000_000 }
  }
  world.io = {
    root,
    receiptsDir,
    git: world.git,
    exec: (request) => world.exec(request),
    now: () => world.now,
    nodeVersion: () => world.nodeDefault,
    nodeFolder: (wanted) => world.nodeFolders?.[wanted],
    isAlive: () => world.alive,
    unitLog: join(dir, 'unit-parts.csv'),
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

test('run passes, writes a receipt, and verify accepts it', async () => {
  const world = makeWorld()
  const code = await main(['run'], world.io)
  assert.equal(code, 0)
  assert.match(
    world.out.find((line) => line.startsWith('CHECK ')),
    /^CHECK passed: 5 parts/,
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
    'RECEIPT valid: 5 parts, 3 packages, kinds build,lint,test,typecheck, base ffffffff, replayed 0',
  )
  cleanup(world)
})

test('the output has at most 40 lines and names the receipt', async () => {
  const world = makeWorld()
  await main(['run'], world.io)
  assert.ok(world.out.length <= 40)
  assert.ok(world.out.at(-1).endsWith('.json'))
  cleanup(world)
})

test('a failed check gives a failed receipt, and verify fails', async () => {
  const world = makeWorld()
  world.script = [0, 0, 0, 0, 1]
  const code = await main(['run'], world.io)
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

test('a changed file after the run makes the receipt not valid', async () => {
  const world = makeWorld()
  await main(['run'], world.io)
  const { path } = lastReceipt(world)
  world.status = ' M nodejs/g/a/src/index.ts\n'
  const result = verify(world, path)
  assert.equal(result.code, 1)
  assert.match(result.text, /worktree is not clean/)
  cleanup(world)
})

test('an untracked file makes the receipt not valid', async () => {
  const world = makeWorld()
  await main(['run'], world.io)
  const { path } = lastReceipt(world)
  world.status = '?? notes.txt\n'
  const result = verify(world, path)
  assert.equal(result.code, 1)
  assert.match(result.text, /worktree is not clean/)
  cleanup(world)
})

test('run refuses to start in a dirty worktree', async () => {
  const world = makeWorld({ status: '?? notes.txt\n' })
  const code = await main(['run'], world.io)
  assert.equal(code, 2)
  assert.equal(world.execCalls.length, 0)
  assert.match(world.out.join('\n'), /not clean/)
  cleanup(world)
})

test('a receipt of another commit is not valid', async () => {
  const world = makeWorld()
  await main(['run'], world.io)
  const { path } = lastReceipt(world)
  world.head = 'd'.repeat(40)
  const result = verify(world, path)
  assert.equal(result.code, 1)
  assert.match(result.text, /commit/)
  cleanup(world)
})

/** Runs the checks at HEAD, then moves HEAD to a later commit with the files `since` after it. */
const verifyLater = async (since, options = {}) => {
  const world = makeWorld()
  await main(['run'], world.io)
  const { path } = lastReceipt(world)
  Object.assign(world, { head: 'd'.repeat(40), since, ...options })
  const result = verify(world, path)
  cleanup(world)
  return result
}

test('a receipt of an earlier commit is valid when only changesets differ', async () => {
  const result = await verifyLater(['.changeset/one.md', '.changeset/two.md'])
  assert.equal(result.code, 0, result.text)
  assert.match(result.text, /^RECEIPT valid: /)
})

for (const file of [
  'nodejs/g/a/src/index.ts',
  '.changeset/config.json',
  '.changeset/sub/one.md',
  'nodejs/g/a/.changeset/one.md',
  'nodejs/g/a/README.md',
])
  test(`a receipt of an earlier commit is not valid when ${file} differs too`, async () => {
    const result = await verifyLater(['.changeset/one.md', file])
    assert.equal(result.code, 1)
    assert.match(result.text, /^RECEIPT not valid: receipt commit a{8} is not commit d{8}/)
  })

test('a receipt of a commit that is not an ancestor is not valid', async () => {
  const result = await verifyLater(['.changeset/one.md'], { ancestor: false })
  assert.equal(result.code, 1)
  assert.match(result.text, /is not commit/)
})

test('real git: a changeset commit keeps the receipt, and a rename into .changeset does not', async () => {
  const world = makeWorld()
  const git = (...args) => {
    const result = spawnSync('git', args, {
      cwd: world.root,
      encoding: 'utf8',
      timeout: 10_000,
      env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' },
    })
    return { status: result.status ?? 1, stdout: result.stdout ?? '' }
  }
  const write = (file, text) => {
    mkdirSync(dirname(join(world.root, file)), { recursive: true })
    writeFileSync(join(world.root, file), text)
  }
  const commit = () => {
    assert.equal(git('add', '-A').status, 0)
    const made = git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--no-verify', '-m', 'x')
    assert.equal(made.status, 0)
  }
  world.io.git = (args) => git(...args)
  try {
    assert.equal(git('init', '-q').status, 0)
    write('nodejs/g/a/src/index.md', 'one\n'.repeat(20))
    commit()
    assert.equal(git('update-ref', 'refs/remotes/origin/main', 'HEAD').status, 0)
    write('nodejs/g/a/src/index.ts', 'export {}\n')
    commit()
    await main(['run'], world.io)
    const { path } = lastReceipt(world)
    write('.changeset/one.md', '---\n---\n')
    commit()
    const kept = verify(world, path)
    assert.equal(kept.code, 0, kept.text)
    assert.equal(git('mv', 'nodejs/g/a/src/index.md', '.changeset/moved.md').status, 0)
    commit()
    const lost = verify(world, path)
    assert.equal(lost.code, 1)
    assert.match(lost.text, /is not commit/)
  } finally {
    cleanup(world)
  }
})

test('--commit checks the receipt against that commit and its tree', async () => {
  const world = makeWorld()
  await main(['run'], world.io)
  const { path } = lastReceipt(world)
  world.head = 'd'.repeat(40)
  world.status = ' M anything\n'
  assert.equal(verify(world, path, '--commit', HEAD).code, 0)
  assert.equal(verify(world, path, '--commit', 'e'.repeat(40)).code, 1)
  cleanup(world)
})

test('a tree that differs from the recorded tree is not valid', async () => {
  const world = makeWorld()
  await main(['run'], world.io)
  const { path, json } = lastReceipt(world)
  json.tree = 'e'.repeat(40)
  writeFileSync(path, JSON.stringify(json))
  const result = verify(world, path)
  assert.equal(result.code, 1)
  assert.match(result.text, /tree/)
  cleanup(world)
})

test('a missing part makes the receipt not valid', async () => {
  const world = makeWorld()
  await main(['run'], world.io)
  const { path, json } = lastReceipt(world)
  json.parts = json.parts.filter((part) => part.kind !== 'lint')
  writeFileSync(path, JSON.stringify(json))
  const result = verify(world, path)
  assert.equal(result.code, 1)
  assert.match(result.text, /@t\/b.*lint/)
  cleanup(world)
})

test('a missing package makes the receipt not valid, and the needed packages come from git', async () => {
  const world = makeWorld({ changed: ['nodejs/g/d/x'] })
  world.changed = ['tools/one/src/x.ts']
  await main(['run'], world.io)
  const { path } = lastReceipt(world)
  world.changed = ['nodejs/g/a/src/index.ts']
  const result = verify(world, path)
  assert.equal(result.code, 1)
  assert.match(result.text, /@t\/a.*no part/)
  assert.match(result.text, /@t\/c.*no part/)
  cleanup(world)
})

test('--packages sets the needed packages of verify', async () => {
  const world = makeWorld()
  await main(['run', '--packages', '@t/d'], world.io)
  const { path } = lastReceipt(world)
  assert.equal(verify(world, path, '--packages', '@t/d').code, 0)
  assert.equal(verify(world, path).code, 1)
  cleanup(world)
})

test('an edited log makes the receipt not valid', async () => {
  const world = makeWorld()
  await main(['run'], world.io)
  const { path, json } = lastReceipt(world)
  writeFileSync(json.parts[3].log, 'Tests  99 passed (99)\n')
  const result = verify(world, path)
  assert.equal(result.code, 1)
  assert.match(result.text, /log.*changed|hash/)
  cleanup(world)
})

test('a missing log makes the receipt not valid', async () => {
  const world = makeWorld()
  await main(['run'], world.io)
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
  writeFileSync(hollow, JSON.stringify({ format: 3, commit: HEAD, tree: TREE, packages: [], parts: [{}] }))
  assert.equal(verify(world, hollow).code, 1)
  assert.match(verify(world, hollow).text, /malformed/)
  cleanup(world)
})

test('a part whose tree got dirty during the run makes the receipt not valid', async () => {
  const world = makeWorld()
  world.onExec = () => {
    if (world.execCalls.length === 2) world.status = ' M generated.txt\n'
  }
  const code = await main(['run'], world.io)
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

test('exit 75 is tried again until a slot is free', async () => {
  const world = makeWorld()
  world.script = [75, 75, 0]
  await main(['run', '--packages', '@t/d'], world.io)
  assert.equal(world.execCalls.length, 4 + 2)
  const { json } = lastReceipt(world)
  assert.equal(json.parts[0].result, 'passed')
  assert.equal(json.parts[0].exit, 0)
  cleanup(world)
})

test('exit 75 for 40 tries fails the part', async () => {
  // The 43 calls stay in the start window of the unit-test part.
  const world = makeWorld({ stepMs: 100 })
  world.script = Array.from({ length: 40 }, () => 75)
  const code = await main(['run', '--packages', '@t/d'], world.io)
  assert.equal(code, 1)
  assert.equal(world.execCalls.length, 40 + 3)
  const { json } = lastReceipt(world)
  assert.equal(json.parts[0].result, 'noslot')
  cleanup(world)
})

test('each try gets a queue wait of at most the rest of --max-minutes less 140 seconds', async () => {
  const world = makeWorld({ stepMs: 5000 })
  const waits = []
  const exec = world.exec
  world.exec = (request) => {
    // A unit-test part has its own start window.
    if (request.env === undefined) waits.push(request.wait)
    return exec(request)
  }
  const code = await main(['run', '--packages', '@t/d', '--max-minutes', '3'], world.io)
  assert.equal(code, 0)
  assert.ok(waits.length > 1)
  assert.equal(waits[0], 40_000)
  assert.ok(waits.every((wait) => wait >= 1000 && wait <= 100_000))
  assert.ok(waits.every((wait, at) => at === 0 || wait < waits[at - 1]))
  cleanup(world)
})

test('a run stops with exit 3 when less than 1 second of the queue wait remains', async () => {
  const world = makeWorld({ stepMs: 39_500 })
  const code = await main(['run', '--packages', '@t/d', '--max-minutes', '3'], world.io)
  assert.equal(code, 3)
  assert.equal(world.execCalls.length, 1)
  cleanup(world)
})

test('exit 124 is a failed part with the word CUT', async () => {
  const world = makeWorld()
  world.script = [124]
  const code = await main(['run', '--packages', '@t/d'], world.io)
  assert.equal(code, 1)
  assert.ok(world.out.some((line) => line.includes('CUT')))
  const { json } = lastReceipt(world)
  assert.equal(json.parts[0].result, 'cut')
  cleanup(world)
})

test('--max-minutes stops between parts, and a second run resumes', async () => {
  const world = makeWorld({ stepMs: 60_000 })
  const code = await main(['run', '--packages', '@t/d', '--max-minutes', '3'], world.io)
  assert.equal(code, 3)
  assert.ok(world.execCalls.length < 4)
  assert.ok(world.out.some((line) => /\d+ parts remain/.test(line)))
  const done = world.execCalls.length
  world.out.length = 0
  world.stepMs = 1000
  world.execCalls.length = 0
  assert.equal(await main(['run', '--packages', '@t/d', '--max-minutes', '3'], world.io), 0)
  assert.equal(world.execCalls.length, 4 - done)
  const { path } = lastReceipt(world)
  assert.equal(verify(world, path, '--packages', '@t/d').code, 0)
  cleanup(world)
})

test('a resume runs again a part that failed', async () => {
  const world = makeWorld()
  world.script = [0, 1]
  assert.equal(await main(['run', '--packages', '@t/d'], world.io), 1)
  world.out.length = 0
  world.execCalls.length = 0
  assert.equal(await main(['run', '--packages', '@t/d'], world.io), 0)
  assert.equal(world.execCalls.length, 1)
  cleanup(world)
})

test('a resume for another commit starts a new receipt', async () => {
  const world = makeWorld()
  await main(['run', '--packages', '@t/d'], world.io)
  world.head = 'd'.repeat(40)
  world.out.length = 0
  world.execCalls.length = 0
  await main(['run', '--packages', '@t/d'], world.io)
  assert.equal(world.execCalls.length, 4)
  cleanup(world)
})

test('--repeat adds repeat parts, and verify counts them', async () => {
  const world = makeWorld()
  await main(['run', '--packages', '@t/d', '--repeat', '2'], world.io)
  assert.equal(world.execCalls.length, 6)
  const { path } = lastReceipt(world)
  const need = ['--packages', '@t/d', '--need']
  assert.equal(verify(world, path, ...need, 'repeat:2').code, 0)
  const result = verify(world, path, ...need, 'repeat:3')
  assert.equal(result.code, 1)
  assert.match(result.text, /repeat/)
  cleanup(world)
})

test('--ui adds test:ui only for a package that has the script', async () => {
  const world = makeWorld({ changed: ['nodejs/g/c/src/x.ts'] })
  await main(['run', '--ui', '--ui-all'], world.io)
  assert.equal(world.execCalls.filter((call) => call.command.includes('test:ui')).length, 1)
  const { path } = lastReceipt(world)
  assert.equal(verify(world, path, '--need', 'build,ui').code, 0)
  cleanup(world)
})

test('verify requires the ui part when the package has the script', async () => {
  const world = makeWorld({ changed: ['nodejs/g/c/src/x.ts'] })
  await main(['run'], world.io)
  const { path } = lastReceipt(world)
  const result = verify(world, path, '--need', 'ui', '--ui-all')
  assert.equal(result.code, 1)
  assert.match(result.text, /@t\/c.*ui/)
  cleanup(world)
})

test('--test-groups splits the test by file and verify needs each group', async () => {
  const world = makeWorld()
  await main(['run', '--packages', '@t/d', '--test-groups', '2'], world.io)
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

test('a part whose command differs from the expected command is not valid', async () => {
  const world = makeWorld()
  await main(['run', '--packages', '@t/d'], world.io)
  const { path, json } = lastReceipt(world)
  json.parts[2].command = ['true']
  writeFileSync(path, JSON.stringify(json))
  const result = verify(world, path, '--packages', '@t/d')
  assert.equal(result.code, 1)
  assert.match(result.text, /command/)
  cleanup(world)
})

test('a second writer is refused while a live run holds the lock', async () => {
  const world = makeWorld({ alive: true })
  await main(['run', '--packages', '@t/d'], world.io)
  const first = lastReceipt(world)
  writeFileSync(`${first.path}.lock`, '9999')
  world.out.length = 0
  world.execCalls.length = 0
  assert.equal(await main(['run', '--packages', '@t/d'], world.io), 2)
  assert.equal(world.execCalls.length, 0)
  world.alive = false
  assert.equal(await main(['run', '--packages', '@t/d'], world.io), 0)
  cleanup(world)
})

test('the output stays within 40 lines with many failures', async () => {
  const world = makeWorld()
  world.exec = (request) => {
    world.execCalls.push(request)
    const lines = Array.from({ length: 80 }, (_, index) => `FAIL src/f${index}.test.ts > case ${index}`)
    return { status: 1, output: lines.join('\n'), node: 'v24.16.0' }
  }
  await main(['run'], world.io)
  assert.ok(world.out.length <= 40)
  cleanup(world)
})

test('no changed package gives a short answer and no receipt', async () => {
  const world = makeWorld({ changed: ['.changeset/x.md'] })
  assert.equal(await main(['run'], world.io), 0)
  assert.match(world.out.join('\n'), /not needed/)
  assert.equal(world.execCalls.length, 0)
  cleanup(world)
})

test('--test-groups gives no test group to a test-like file under fixtures', async () => {
  const world = makeWorld()
  mkdirSync(join(world.root, 'tools/one/tests/fixtures/deep'), { recursive: true })
  writeFileSync(join(world.root, 'tools/one/tests/fixtures/a.test.ts'), '')
  writeFileSync(join(world.root, 'tools/one/tests/fixtures/deep/b.test.ts'), '')
  await main(['run', '--packages', '@t/d', '--test-groups', '2'], world.io)
  const tests = world.execCalls.filter((call) => call.command.includes('test') && call.command.includes('--'))
  const files = tests.flatMap((call) => call.command.slice(call.command.indexOf('--') + 1)).sort()
  assert.deepEqual(files, ['src/x.test.ts', 'src/y.test.ts', 'src/z.test.ts'])
  cleanup(world)
})

const withManyFiles = (world, count) => {
  const folder = join(world.root, 'nodejs/g/w/src')
  for (let at = 0; at < count; at += 1) writeFileSync(join(folder, `f${String(at).padStart(2, '0')}.test.ts`), '')
}
const testCalls = (world) =>
  world.execCalls.filter((call) => call.command.includes('test') && call.command.includes('--'))

const ROOT_APP = '@thrashplay/wishem-workbench-app'
const UNIT_FLAGS = ['--only', '--cache=local:,remote:', '--concurrency=4', '--log-prefix=task']
const runUnits = async (options = {}, ...args) => {
  const world = makeWorld({ withWorkbench: true, ...options })
  const code = await main(['run', '--packages', `@t/a,@t/d,${ROOT_APP}`, ...args], world.io)
  const unit = world.execCalls.filter((call) => call.command.includes('test'))
  return { world, code, unit }
}

test('one part runs the tests of all packages but workbench-app, and a second one runs workbench-app', async () => {
  const { world, code, unit } = await runUnits()
  assert.equal(code, 0, world.out.join('\n'))
  assert.deepEqual(
    unit.map((call) => {
      assert.match(call.env.WISHEM_HEAVY_PLACE, /^[0-9a-f]{16}$/)
      const { WISHEM_HEAVY_PLACE: _place, ...env } = call.env
      return [call.command.join(' '), env]
    }),
    [
      [
        `pnpm exec turbo run test --filter @t/a --filter @t/d ${UNIT_FLAGS.join(' ')}`,
        { WISHEM_HEAVY_UNIT: '1', VITEST_MAX_WORKERS: '4' },
      ],
      [
        `pnpm exec turbo run test --filter ${ROOT_APP} --only --cache=local:,remote:`,
        { WISHEM_HEAVY_UNIT: '1', VITEST_MAX_WORKERS: '8' },
      ],
    ],
  )
  // The other parts keep their limits.
  assert.ok(world.execCalls.every((call) => call.command.includes('test') || call.env === undefined))
  const { path, json } = lastReceipt(world)
  const group = json.parts.find((part) => part.kind === 'test' && part.packages)
  assert.deepEqual(group.packageTests, {
    '@t/a': { tests: 3, skipped: 0, failed: 0, result: 'passed' },
    '@t/d': { tests: 3, skipped: 0, failed: 0, result: 'passed' },
  })
  assert.equal(verify(world, path, '--packages', `@t/a,@t/d,${ROOT_APP}`).code, 0, world.out.join('\n'))
  cleanup(world)
})

test('each repeat has the same two parts, and verify counts them', async () => {
  const { world, code, unit } = await runUnits({}, '--repeat', '2')
  assert.equal(code, 0, world.out.join('\n'))
  assert.equal(unit.length, 6)
  const { path } = lastReceipt(world)
  const scope = ['--packages', `@t/a,@t/d,${ROOT_APP}`]
  assert.equal(verify(world, path, ...scope, '--need', 'test,repeat:2').code, 0, world.out.join('\n'))
  assert.match(verify(world, path, ...scope, '--need', 'repeat:3').text, /repeat:3 missing/)
  cleanup(world)
})

test('--test-groups runs each package alone in file groups, with the usual limits', async () => {
  const { world, code, unit } = await runUnits({}, '--test-groups', '2')
  assert.equal(code, 0, world.out.join('\n'))
  assert.equal(unit.length, 6)
  assert.ok(unit.every((call) => call.env === undefined))
  cleanup(world)
})

/** The output of turbo for a failed group: \`@t/a\` failed and \`@t/d\` was stopped. */
const FAILED_GROUP = [
  '@t/a:test:       Tests  1 failed | 2 passed (3)',
  '@t/a#test:  ERROR  command (/x) pnpm run test exited (1)',
].join('\n')

test('a failed test group names its package, and the other packages are not known', async () => {
  const world = makeWorld()
  world.script = [0, 0, 0, { status: 1, output: FAILED_GROUP }]
  const code = await main(['run', '--packages', '@t/a,@t/d'], world.io)
  assert.equal(code, 1)
  assert.match(world.out.join('\n'), /@t\/a: .*FAILED test/)
  assert.match(world.out.join('\n'), /@t\/d: .*NOT KNOWN test/)
  const { path, json } = lastReceipt(world)
  const failed = json.parts.find((part) => part.kind === 'test' && part.result === 'failed')
  assert.deepEqual(failed.packages, ['@t/a'])
  assert.equal(failed.packageTests['@t/a'].failed, 1)
  assert.equal(verify(world, path, '--packages', '@t/a,@t/d').code, 1)
  cleanup(world)
})

test('a package of a test group with 0 tests fails, and only that package', async () => {
  const world = makeWorld()
  world.script = [0, 0, 0, { status: 0, output: '@t/a:test:  Tests  3 passed (3)\n' }]
  const code = await main(['run', '--packages', '@t/a,@t/d'], world.io)
  assert.equal(code, 1)
  assert.match(world.out.join('\n'), /@t\/d: .*0 TESTS RAN/)
  assert.doesNotMatch(world.out.join('\n'), /@t\/a: .*FAILED/)
  cleanup(world)
})

test('verify rejects a test group that lacks the result or the count of a package', async () => {
  for (const change of [
    (part) => delete part.packageTests,
    (part) => delete part.packageTests['@t/d'],
    (part) => (part.packageTests['@t/d'].tests = 0),
    (part) => (part.packageTests['@t/d'].result = 'failed'),
    (part) => part.command.splice(part.command.indexOf('--concurrency=4'), 1),
  ]) {
    const world = makeWorld()
    await main(['run', '--packages', '@t/a,@t/d'], world.io)
    const { path, json } = lastReceipt(world)
    change(json.parts.find((part) => part.kind === 'test'))
    writeFileSync(path, JSON.stringify(json))
    const result = verify(world, path, '--packages', '@t/a,@t/d')
    assert.equal(result.code, 1, result.text)
    assert.match(result.text, /@t\/d: /)
    cleanup(world)
  }
})

test('a unit-test part that the time limit cuts fails as one part, and is not split', async () => {
  const world = makeWorld()
  world.script = [0, 0, 0, 124]
  const code = await main(['run', '--packages', '@t/a,@t/d'], world.io)
  assert.equal(code, 1)
  assert.equal(world.execCalls.filter((call) => call.command.includes('test')).length, 1)
  assert.match(world.out.join('\n'), /@t\/d: .*\(CUT\)/)
  cleanup(world)
})

test('a unit-test part starts only in the first 30 seconds of a run, so that it ends within 10 minutes', async () => {
  const world = makeWorld({ stepMs: 11_000 })
  assert.equal(await main(['run', '--packages', '@t/a,@t/d'], world.io), 3)
  assert.ok(!world.execCalls.some((call) => call.command.includes('test')))
  world.out.length = 0
  assert.equal(await main(['run', '--packages', '@t/a,@t/d'], world.io), 0, world.out.join('\n'))
  const last = world.execCalls.at(-1)
  assert.equal(last.wait, 30_000)
  cleanup(world)
})

test('the start window of a unit-test part counts the time before the parts', async () => {
  const world = makeWorld()
  world.io.endOrphans = async () => {
    world.now += 31_000
    return false
  }
  assert.equal(await main(['run', '--packages', '@t/a,@t/d'], world.io), 3)
  assert.ok(!world.execCalls.some((call) => call.command.includes('test')))
  cleanup(world)
})

test('a unit-test part that waits for the unit lock says so', async () => {
  const held = 'heavy: The lock wishem-unit.lock is held by a different unit-test part.\n'
  const world = makeWorld({ stepMs: 8000 })
  world.script = [0, 0, 0, { status: 75, output: held }]
  assert.equal(await main(['run', '--packages', '@t/a,@t/d'], world.io), 3, world.out.join('\n'))
  assert.equal(world.out.at(-1), 'WAIT unit lock wishem-unit.lock is held; run the same command again')
  cleanup(world)
})

test('a failed unit-test part ends run with exit code 1 when the start window stops the next one', async () => {
  const world = makeWorld({ withWorkbench: true })
  const { exec } = world.io
  world.io.exec = async (call) => {
    if (!call.command.includes('test')) return exec(call)
    world.now += 31_000
    return { ...(await exec(call)), status: 1, output: FAILED_GROUP }
  }
  assert.equal(await main(['run', '--packages', `@t/a,@t/d,${ROOT_APP}`], world.io), 1, world.out.join('\n'))
  const output = world.out.join('\n')
  assert.match(world.out[0], /^CHECK FAILED/)
  assert.ok(output.includes(`${ROOT_APP}: 0/1 parts passed, 1 not run`), output)
  assert.doesNotMatch(output, /CHECK STOPPED|WAIT/)
  cleanup(world)
})

test('a failed unit-test part ends run with exit code 1 when the unit lock stops the next one', async () => {
  const held = 'heavy: The lock wishem-unit.lock is held by a different unit-test part.\n'
  const world = makeWorld({ withWorkbench: true, stepMs: 2000 })
  const { exec } = world.io
  let units = 0
  world.io.exec = async (call) => {
    const result = await exec(call)
    if (!call.command.includes('test')) return result
    units += 1
    return units === 1 ? { ...result, status: 1, output: FAILED_GROUP } : { ...result, status: 75, output: held }
  }
  assert.equal(await main(['run', '--packages', `@t/a,@t/d,${ROOT_APP}`], world.io), 1, world.out.join('\n'))
  assert.ok(units > 1, world.out.join('\n'))
  assert.doesNotMatch(world.out.join('\n'), /WAIT/)
  cleanup(world)
})

test('a failed part ends run with exit code 1 when --max-minutes stops a UI part', async () => {
  const world = makeWorld({ changed: ['nodejs/g/c/src/x.ts'] })
  const { exec } = world.io
  world.io.exec = async (call) => {
    if (call.env === undefined) return exec(call)
    world.now += 400_000
    return { ...(await exec(call)), status: 1, output: FAILED_GROUP }
  }
  assert.equal(await main(['run', '--ui', '--ui-all'], world.io), 1, world.out.join('\n'))
  const output = world.out.join('\n')
  assert.ok(
    world.out.some((line) => line.startsWith('CHECK FAILED')),
    output,
  )
  assert.match(output, /@t\/c: .*1 not run/)
  assert.doesNotMatch(output, /CHECK STOPPED|WAIT/)
  cleanup(world)
})

const NO_SLOTS = Array.from({ length: 40 }, () => 75)
const SHORT_RUN = ['run', '--packages', '@t/d', '--max-minutes', '3']

test('a failed part ends run with exit code 1 when the next part gets no slot', async () => {
  const world = makeWorld({ stepMs: 5000, script: [1, ...NO_SLOTS] })
  assert.equal(await main(SHORT_RUN, world.io), 1, world.out.join('\n'))
  assert.doesNotMatch(world.out.join('\n'), /CHECK STOPPED|WAIT/)
  cleanup(world)
})

test('a run in which no part ended prints a WAIT line', async () => {
  const world = makeWorld({ stepMs: 5000, script: [...NO_SLOTS] })
  assert.equal(await main(SHORT_RUN, world.io), 3, world.out.join('\n'))
  assert.equal(world.out.at(-1), 'WAIT no part ended in this call; run the same command again')
  cleanup(world)
})

test('a stop after a passed part prints no WAIT line, and a resume with no new part does', async () => {
  const world = makeWorld({ stepMs: 5000, script: [0, ...NO_SLOTS] })
  assert.equal(await main(SHORT_RUN, world.io), 3, world.out.join('\n'))
  assert.match(world.out[0], /^CHECK STOPPED/)
  assert.doesNotMatch(world.out.join('\n'), /WAIT/)
  world.out.length = 0
  world.script = [...NO_SLOTS]
  assert.equal(await main(SHORT_RUN, world.io), 3, world.out.join('\n'))
  assert.equal(world.out.at(-1), 'WAIT no part ended in this call; run the same command again')
  cleanup(world)
})

test('with deferred unit-test parts, run does the other parts and names the call for the rest', async () => {
  for (const [flags, again, caller] of [
    [['--lint-test'], 'run --lint-test', 'ship.mjs'],
    [[], 'run', 'finish-change.mjs'],
  ]) {
    const world = makeWorld()
    world.io.deferUnits = true
    const args = ['run', '--packages', '@t/a,@t/d', ...flags]
    assert.equal(await main(args, world.io), 3, world.out.join('\n'))
    assert.ok(world.execCalls.length > 0)
    assert.ok(!world.execCalls.some((call) => call.command.includes('test')))
    assert.ok(world.out.includes('CHECK DEFERRED: 1 unit-test part(s) left for their own call'), world.out.join('\n'))
    assert.doesNotMatch(world.out.join('\n'), /Run the same command again/)
    assert.equal(
      world.out.at(-1),
      `run check-change.mjs ${again} in its own Bash call (timeout 600000 ms), then run ${caller} again`,
    )
    world.io.deferUnits = false
    assert.equal(await main(args, world.io), 0, world.out.join('\n'))
    world.execCalls.length = 0
    world.io.deferUnits = true
    assert.equal(await main(args, world.io), 0, world.out.join('\n'))
    assert.equal(world.execCalls.length, 0)
    cleanup(world)
  }
})

test('with deferred unit-test parts, a failed part ends run with exit code 1', async () => {
  const world = makeWorld({ script: [1] })
  world.io.deferUnits = true
  assert.equal(await main(['run', '--packages', '@t/a,@t/d'], world.io), 1, world.out.join('\n'))
  cleanup(world)
})

test('a resume does not count the result of one repeat for a different repeat', async () => {
  const scope = ['run', '--packages', '@t/a,@t/d', '--repeat', '2']
  const bothFilters = ['--filter', '@t/a', '--filter', '@t/d'].join(' ')
  for (const first of [0, { status: 1, output: FAILED_GROUP }]) {
    const world = makeWorld()
    // build, typecheck, lint, test, repeat 1, then repeat 2 is cut.
    world.script = [0, 0, 0, 0, first, 124]
    assert.equal(await main(scope, world.io), 1, world.out.join('\n'))
    world.execCalls.length = 0
    assert.equal(await main(scope, world.io), 0, world.out.join('\n'))
    const last = world.execCalls.at(-1).command.join(' ')
    assert.equal(world.execCalls.length, first === 0 ? 1 : 3)
    assert.ok(last.includes(bothFilters), last)
    cleanup(world)
  }
})

test('verify refuses a test group part that holds workbench-app', async () => {
  const { world, code } = await runUnits()
  assert.equal(code, 0, world.out.join('\n'))
  const { path, json } = lastReceipt(world)
  const group = json.parts.find((part) => part.kind === 'test' && part.packages)
  group.packages.push(ROOT_APP)
  group.command = commandFor('test', group.packages)
  group.packageTests[ROOT_APP] = { tests: 3, skipped: 0, failed: 0, result: 'passed' }
  json.parts = json.parts.filter((part) => part.kind !== 'test' || part === group)
  writeFileSync(path, JSON.stringify(json))
  const result = verify(world, path, '--packages', `@t/a,@t/d,${ROOT_APP}`)
  assert.equal(result.code, 1, result.text)
  assert.match(result.text, /workbench-app: command of part test differs/)
  cleanup(world)
})

test('each unit-test part adds a line with its time, peak memory, and failed tests to the log', async () => {
  const world = makeWorld()
  world.script = [0, 0, 0, { status: 1, output: FAILED_GROUP }]
  await main(['run', '--packages', '@t/a,@t/d'], world.io)
  const [header, row, ...more] = readFileSync(world.io.unitLog, 'utf8').trimEnd().split('\n')
  assert.equal(header, 'time,commit,part,packages,exit,duration_ms,peak_anon_mb,tests,failed,failed_packages')
  assert.equal(more.length, 0)
  assert.match(row, /^[^,]+,a{8},test,2,1,1000,1907,3,1,@t\/a$/)
  cleanup(world)
})

test('a group set that misses a test file now is not valid', async () => {
  const world = makeWorld()
  await main(['run', '--packages', '@t/d', '--test-groups', '2'], world.io)
  const { path } = lastReceipt(world)
  writeFileSync(join(world.root, 'tools/one/src/w.test.ts'), '')
  const result = verify(world, path, '--packages', '@t/d')
  assert.equal(result.code, 1)
  assert.match(result.text, /test files/)
  cleanup(world)
})

test('verify skips a needed kind for a package that has no such script', async () => {
  const world = makeWorld()
  await main(['run', '--ui', '--ui-all'], world.io)
  const { path } = lastReceipt(world)
  assert.equal(verify(world, path, '--need', 'build,ui').code, 0)
  cleanup(world)
})

test('a clean flag of false in any part makes the receipt not valid', async () => {
  for (const flag of ['cleanBefore', 'cleanAfter']) {
    const world = makeWorld()
    await main(['run', '--packages', '@t/d'], world.io)
    const { path, json } = lastReceipt(world)
    json.parts[1][flag] = false
    writeFileSync(path, JSON.stringify(json))
    const result = verify(world, path, '--packages', '@t/d')
    assert.equal(result.code, 1)
    assert.match(result.text, /clean false|clean .*false/)
    cleanup(world)
  }
})

test('a package that is not in the workspace is named', async () => {
  const world = makeWorld()
  await main(['run', '--packages', '@t/d'], world.io)
  const { path } = lastReceipt(world)
  assert.match(verify(world, path, '--packages', '@t/none').text, /@t\/none is not in the workspace/)
  cleanup(world)
})

const ran = (world) => world.execCalls.map((call) => call.command.join(' '))
const FILTER_ALL = '--filter @t/a --filter @t/b --filter @t/c --filter @t/d'

test('a file that no package owns needs all packages, with a reason line', async () => {
  for (const file of [
    'pnpm-lock.yaml',
    'turbo.json',
    'pnpm-workspace.yaml',
    '.github/workflows/ci.yaml',
    '.prettierrc',
    'tooling/x.sh',
  ]) {
    const world = makeWorld({ changed: [file] })
    assert.equal(await main(['run'], world.io), 0)
    assert.ok(ran(world).includes(`pnpm exec turbo run build ${FILTER_ALL}`), file)
    const reason = world.out.filter((line) => line.startsWith('CHECK scope:'))
    assert.equal(reason.length, 1)
    assert.ok(reason[0].includes(file))
    assert.ok(reason[0].includes('all packages'))
    cleanup(world)
  }
})

const MERGE_BASE = 'f'.repeat(40)

/** Builds a lock file text from top-level sections: { key: { entry: [lines] } } or { key: 'text' }. */
const lockText = (sections) =>
  [
    "lockfileVersion: '9.0'",
    '',
    ...Object.entries({ importers: {}, packages: {}, snapshots: {}, ...sections }).flatMap(([key, value]) => {
      if (typeof value === 'string') return [`${key}:`, value, '']
      return [
        `${key}:`,
        '',
        ...Object.entries(value).flatMap(([entry, body]) =>
          body === '{}' ? [`  ${entry}: {}`, ''] : [`  ${entry}:`, ...body.map((line) => `    ${line}`), ''],
        ),
      ]
    }),
  ].join('\n')

const lockWorld = (before, after, options = {}) => {
  const world = makeWorld({ locks: { [MERGE_BASE]: before, [HEAD]: after }, ...options })
  return { world, packages: discoverPackages(world.root) }
}
const scopeOf = (before, after, options) => {
  const { world, packages } = lockWorld(before, after, options)
  const result = lockScope(world.io, packages, MERGE_BASE, HEAD)
  cleanup(world)
  return result
}
const dep = (name, version) => ['dependencies:', `  ${name}:`, `    specifier: ${version}`, `    version: ${version}`]

test('lockScope: a new importer selects its package only', () => {
  const before = lockText({ importers: { 'nodejs/g/a': dep('x', '1.0.0') } })
  const after = lockText({
    importers: { 'nodejs/g/a': dep('x', '1.0.0'), 'nodejs/g/b': dep('y', '1.0.0') },
    packages: { 'y@1.0.0': ['resolution: {integrity: sha512-y}'] },
    snapshots: { 'y@1.0.0': [] },
  })
  const found = scopeOf(before, after)
  assert.deepEqual(found.names, ['@t/b'])
  assert.match(found.reason, /^pnpm-lock\.yaml: importers of @t\/b changed$/)
})

test('lockScope: a changed importer selects its package only', () => {
  const found = scopeOf(
    lockText({ importers: { 'nodejs/g/a': dep('x', '1.0.0'), 'tools/one': dep('x', '1.0.0') } }),
    lockText({ importers: { 'nodejs/g/a': dep('x', '1.0.0'), 'tools/one': dep('x', '2.0.0') } }),
  )
  assert.deepEqual(found.names, ['@t/d'])
})

test('lockScope: a removed importer of a deleted package selects the dependents at the base', () => {
  const baseFiles = {
    'nodejs/g/z/package.json': JSON.stringify({ name: '@t/z' }),
    'nodejs/g/a/package.json': JSON.stringify({ name: '@t/a', dependencies: { '@t/z': 'workspace:*' } }),
  }
  const found = scopeOf(
    lockText({ importers: { 'nodejs/g/z': dep('x', '1.0.0'), 'nodejs/g/a': dep('x', '1.0.0') } }),
    lockText({ importers: { 'nodejs/g/a': dep('x', '1.0.0') } }),
    { baseFiles },
  )
  assert.deepEqual(found.names, ['@t/a', '@t/z'])
})

test('lockScope: an added or removed entry of packages and snapshots adds nothing', () => {
  const before = lockText({ packages: { 'old@1.0.0': ['resolution: {}'] }, snapshots: { 'old@1.0.0': [] } })
  const after = lockText({ packages: { 'new@1.0.0': ['resolution: {}'] }, snapshots: { 'new@1.0.0': [] } })
  const found = scopeOf(before, after)
  assert.deepEqual(found.names, [])
  assert.match(found.reason, /no importer changed/)
})

test('lockScope: a changed entry of packages or snapshots selects all packages', () => {
  for (const section of ['packages', 'snapshots']) {
    const found = scopeOf(
      lockText({ [section]: { 'x@1.0.0': ['resolution: {integrity: sha512-a}'] } }),
      lockText({ [section]: { 'x@1.0.0': ['resolution: {integrity: sha512-b}'] } }),
    )
    assert.equal(found.all, true)
    assert.match(found.reason, /entry x@1\.0\.0 of /)
  }
})

test('lockScope: an added entry that is written as {} adds nothing and hides no change', () => {
  const body = ['resolution: {integrity: sha512-a}']
  const found = scopeOf(
    lockText({ importers: { 'nodejs/g/a': dep('x', '1.0.0') }, snapshots: { 'old@1.0.0': body } }),
    lockText({ importers: { 'nodejs/g/a': dep('x', '2.0.0') }, snapshots: { 'old@1.0.0': body, 'x@1.0.0': '{}' } }),
  )
  assert.deepEqual(found.names, ['@t/a'])
})

test('lockScope: a changed entry with a quoted key names the key without quotes', () => {
  const found = scopeOf(
    lockText({ snapshots: { "'@s/x@1.0.0'": ['resolution: {integrity: sha512-a}'] } }),
    lockText({ snapshots: { "'@s/x@1.0.0'": ['resolution: {integrity: sha512-b}'] } }),
  )
  assert.equal(found.all, true)
  assert.match(found.reason, /entry @s\/x@1\.0\.0 of snapshots changed/)
})

test('lockScope: a changed catalogs section selects all packages and names catalogs', () => {
  const found = scopeOf(
    lockText({ catalogs: '  default:\n    x:\n      version: 1.0.0' }),
    lockText({ catalogs: '  default:\n    x:\n      version: 1.0.1' }),
  )
  assert.equal(found.all, true)
  assert.match(found.reason, /section catalogs changed/)
})

test('lockScope: a changed root importer selects all packages', () => {
  const found = scopeOf(
    lockText({ importers: { '.': dep('x', '1.0.0') } }),
    lockText({ importers: { '.': dep('x', '2.0.0') } }),
  )
  assert.equal(found.all, true)
  assert.match(found.reason, /root importer/)
})

test('lockScope: an importer that is no package selects all packages', () => {
  const found = scopeOf(lockText({ importers: {} }), lockText({ importers: { 'nodejs/g/nope': dep('x', '1.0.0') } }))
  assert.equal(found.all, true)
  assert.match(found.reason, /importer nodejs\/g\/nope is not a package/)
})

test('lockScope: a lock file that git cannot read selects all packages', () => {
  const world = makeWorld({ locks: { [HEAD]: lockText({}) } })
  const found = lockScope(world.io, discoverPackages(world.root), MERGE_BASE, HEAD)
  assert.equal(found.all, true)
  assert.match(found.reason, /cannot compare the lock file/)
  cleanup(world)
})

test('lockScope: a difference of blank lines only selects nothing', () => {
  const before = lockText({ importers: { 'nodejs/g/a': dep('x', '1.0.0') } })
  const after = before.replaceAll('\n\n', '\n\n\n')
  const found = scopeOf(before, `${after}\n\n`)
  assert.deepEqual(found.names, [])
})

const NEW_IMPORTER_LOCKS = {
  [MERGE_BASE]: lockText({ importers: { 'nodejs/g/b': dep('x', '1.0.0') } }),
  [HEAD]: lockText({
    importers: { 'nodejs/g/b': dep('x', '1.0.0'), 'nodejs/g/a': dep('y', '1.0.0') },
    packages: { 'y@1.0.0': ['resolution: {}'] },
  }),
}

test('run with a new importer checks only that package and its dependents, and verify accepts it', async () => {
  const world = makeWorld({
    changed: ['nodejs/g/a/package.json', 'pnpm-lock.yaml', 'README.md'],
    locks: NEW_IMPORTER_LOCKS,
  })
  assert.equal(await main(['run'], world.io), 0)
  assert.ok(ran(world).includes('pnpm exec turbo run build --filter @t/a --filter @t/b --filter @t/c'))
  assert.match(
    world.out.find((line) => line.startsWith('CHECK scope:')),
    /pnpm-lock\.yaml: importers of @t\/a changed/,
  )
  const { path, json } = lastReceipt(world)
  assert.deepEqual(json.packages, ['@t/a', '@t/b', '@t/c'])
  assert.equal(verify(world, path).code, 0)
  cleanup(world)
})

test('the lock file reason is shown before 4 documentation reasons', async () => {
  const docs = ['a', 'b', 'c', 'd'].map((name) => `openspec/changes/x/${name}.md`)
  const world = makeWorld({ changed: [...docs, 'README.md', 'pnpm-lock.yaml'], locks: NEW_IMPORTER_LOCKS })
  assert.equal(await main(['run'], world.io), 0)
  const line = world.out.find((text) => text.startsWith('CHECK scope:'))
  assert.match(line, /pnpm-lock\.yaml: importers of @t\/a changed/)
  assert.ok(line.indexOf('pnpm-lock.yaml') < line.indexOf('.md'))
  cleanup(world)
})

test('a changeset file needs no check, and verify says not needed with exit 3', async () => {
  const world = makeWorld({ changed: ['.changeset/a.md', '.changeset/config.json'] })
  assert.equal(await main(['run'], world.io), 0)
  assert.equal(world.execCalls.length, 0)
  const result = verify(world, join(world.receiptsDir, 'none.json'))
  assert.equal(result.code, 3)
  assert.match(result.text, /^RECEIPT not needed: /)
  cleanup(world)
})

test('documentation that tests read needs the packages in the table', async () => {
  const world = makeWorld({ changed: ['nodejs/wishem/docs/architecture/c4.md'], withDocsCheck: true })
  assert.equal(await main(['run'], world.io), 0)
  assert.ok(ran(world).includes('pnpm exec turbo run build --filter @thrashplay/wishem-docs-check'))
  assert.equal(world.execCalls.filter((call) => call.command.includes('@t/a')).length, 0)
  const { path } = lastReceipt(world)
  assert.equal(verify(world, path).code, 0)
  cleanup(world)
})

test('documentation that no test reads is not needed and says so', async () => {
  for (const file of ['README.md', 'openspec/changes/x/proposal.md', 'docs/x.md', 'nodejs/wishem/docs/flow/x.md']) {
    const world = makeWorld({ changed: [file] })
    assert.equal(await main(['run'], world.io), 0)
    assert.equal(world.execCalls.length, 0)
    assert.match(world.out.join('\n'), /documentation that no test reads/)
    assert.equal(verify(world, join(world.receiptsDir, 'none.json')).code, 3)
    cleanup(world)
  }
})

test('a changed flow script runs node --test of the test files of its folder', async () => {
  const world = makeWorld({
    changed: [`${FLOW}/x.mjs`],
    flowScripts: ['x.mjs', 'x.test.mjs', 'y.test.mjs'],
  })
  assert.equal(await main(['run'], world.io), 0)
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

test('verify fails a flow script part that ran on another Node major than the repo', async () => {
  const world = makeWorld({ engines: '24.x', changed: [`${FLOW}/x.mjs`], flowScripts: ['x.mjs', 'x.test.mjs'] })
  assert.equal(await main(['run'], world.io), 0)
  const { path, json } = lastReceipt(world)
  json.parts[0].node = 'v22.1.0'
  writeFileSync(path, JSON.stringify(json))
  assert.match(verify(world, path).text, /flow script tests ran on Node v22\.1\.0, the repo needs Node 24/)
  cleanup(world)
})

test('run and verify give the same needed packages for an unowned file', async () => {
  const world = makeWorld({ changed: ['pnpm-lock.yaml'] })
  await main(['run', '--packages', '@t/d'], world.io)
  const { path } = lastReceipt(world)
  const result = verify(world, path)
  assert.equal(result.code, 1)
  assert.match(result.text, /@t\/a.*no part/)
  assert.match(result.text, /@t\/c.*no part/)
  cleanup(world)
})

test('a deleted package needs the dependents of the base commit', async () => {
  const baseFiles = {
    'nodejs/g/z/package.json': JSON.stringify({ name: '@t/z' }),
    'nodejs/g/a/package.json': JSON.stringify({ name: '@t/a', dependencies: { '@t/z': 'workspace:*' } }),
  }
  const world = makeWorld({ changed: ['nodejs/g/z/src/x.ts'], baseFiles })
  assert.equal(await main(['run'], world.io), 0)
  assert.ok(ran(world).includes('pnpm exec turbo run build --filter @t/a --filter @t/b --filter @t/c'))
  cleanup(world)
})

test('verify prints the counts, the kinds, the base, and the replayed parts', async () => {
  const world = makeWorld({ hits: 1 })
  await main(['run', '--packages', '@t/d'], world.io)
  const { path, json } = lastReceipt(world)
  assert.deepEqual(json.parts[0].cached, { hit: 1, total: 2 })
  const result = verify(world, path, '--packages', '@t/d')
  assert.match(
    result.text,
    /^RECEIPT valid: 4 parts, 1 packages, kinds build,lint,test,typecheck, base ffffffff, replayed 3\n/,
  )
  cleanup(world)
})

test('verify prints a NARROWED line for --packages, --need, and --base', async () => {
  const world = makeWorld()
  await main(['run', '--packages', '@t/d'], world.io)
  const { path } = lastReceipt(world)
  const result = verify(world, path, '--packages', '@t/d', '--need', 'build', '--base', 'origin/main')
  const lines = result.text.split('\n')
  assert.equal(lines.length, 2)
  assert.match(lines[1], /^NARROWED by --packages @t\/d, --need build, --base origin\/main$/)
  cleanup(world)
})

test('verify prints no NARROWED line without a narrowing option', async () => {
  const world = makeWorld()
  await main(['run'], world.io)
  const { path } = lastReceipt(world)
  assert.equal(verify(world, path).text.includes('NARROWED'), false)
  cleanup(world)
})

test('an empty list value, a missing value, or a bad --base is a usage error', async () => {
  const world = makeWorld()
  assert.equal(await main(['run', '--packages', ''], world.io), 2)
  assert.equal(await main(['run', '--packages', ','], world.io), 2)
  assert.equal(await main(['run', '--packages'], world.io), 2)
  assert.equal(world.execCalls.length, 0)
  await main(['run', '--packages', '@t/d'], world.io)
  const { path } = lastReceipt(world)
  assert.equal(verify(world, path, '--packages', '').code, 2)
  assert.equal(verify(world, path, '--need', '').code, 2)
  world.ancestor = false
  assert.equal(verify(world, path, '--base', 'abc').code, 2)
  assert.match(world.out.join('\n'), /ancestor of origin\/main/)
  assert.equal(await main(['run', '--base', 'abc'], world.io), 2)
  cleanup(world)
})

test('lint parts run with CI set, so that eslint keeps no cache', async () => {
  const world = makeWorld()
  await main(['run', '--packages', '@t/d'], world.io)
  const lint = world.execCalls.filter((call) => call.command.includes('lint'))
  assert.ok(lint.length > 0)
  for (const call of lint) assert.deepEqual(call.command.slice(0, 2), ['env', 'CI=true'], call.command.join(' '))
  assert.deepEqual(commandFor('lint', '@t/d').slice(0, 5), ['env', 'CI=true', 'pnpm', 'exec', 'turbo'])
  cleanup(world)
})

test('test parts run with no cache read or write, and the other parts may replay', async () => {
  const world = makeWorld()
  await main(['run', '--packages', '@t/d', '--repeat', '1'], world.io)
  const noCache = ['--only', '--cache=local:,remote:']
  const unit = ['--concurrency=4', '--log-prefix=task']
  const test = ['pnpm', 'exec', 'turbo', 'run', 'test', '--filter', '@t/d', ...noCache, ...unit]
  assert.deepEqual(world.execCalls.at(-2).command, test)
  assert.deepEqual(world.execCalls.at(-1).command, test)
  assert.deepEqual(world.execCalls[0].command, ['pnpm', 'exec', 'turbo', 'run', 'build', '--filter', '@t/d'])
  cleanup(world)
})

test('the ui part runs with no cache', async () => {
  const world = makeWorld({ changed: ['nodejs/g/c/src/x.ts'] })
  await main(['run', '--ui', '--ui-all'], world.io)
  assert.deepEqual(world.execCalls.at(-1).command, [
    ...['pnpm', 'exec', 'turbo', 'run', 'test:ui', '--filter', '@t/c'],
    ...['--only', '--cache=local:,remote:'],
  ])
  cleanup(world)
})

test('build and typecheck are one group for all packages, and lint runs 2 packages in each part', async () => {
  const world = makeWorld()
  await main(['run'], world.io)
  assert.deepEqual(ran(world).slice(0, 4), [
    'pnpm exec turbo run build --filter @t/a --filter @t/b --filter @t/c',
    'pnpm exec turbo run typecheck --filter @t/a --filter @t/b --filter @t/c',
    'env CI=true pnpm exec turbo run lint --filter @t/a --filter @t/b',
    'env CI=true pnpm exec turbo run lint --filter @t/c',
  ])
  const { json } = lastReceipt(world)
  assert.deepEqual(json.parts[0].packages, ['@t/a', '@t/b', '@t/c'])
  assert.deepEqual(
    json.parts.filter((part) => part.kind === 'lint').map((part) => part.packages),
    [['@t/a', '@t/b'], ['@t/c']],
  )
  cleanup(world)
})

test('verify refuses a lint part of more than 2 packages', async () => {
  const world = makeWorld()
  await main(['run'], world.io)
  const { path, json } = lastReceipt(world)
  const [first, second] = json.parts.filter((part) => part.kind === 'lint')
  first.packages = [...first.packages, ...second.packages]
  first.command = ['pnpm', 'exec', 'turbo', 'run', 'lint', ...first.packages.flatMap((name) => ['--filter', name])]
  json.parts = json.parts.filter((part) => part !== second)
  writeFileSync(path, JSON.stringify(json))
  assert.equal(verify(world, path).code, 1)
  cleanup(world)
})

test('the build group holds vitest-config when a test part needs it', async () => {
  const world = makeWorld()
  const config = join(world.root, 'nodejs/g/vitest-config')
  mkdirSync(config, { recursive: true })
  writeFileSync(
    join(config, 'package.json'),
    JSON.stringify({ name: '@twin-digital/vitest-config', scripts: { build: 'x' } }),
  )
  await main(['run', '--packages', '@t/d'], world.io)
  assert.equal(ran(world)[0], 'pnpm exec turbo run build --filter @t/d --filter @twin-digital/vitest-config')
  const { path } = lastReceipt(world)
  assert.equal(verify(world, path, '--packages', '@t/d').code, 0)
  cleanup(world)
})

test('a cut group splits in halves, and the receipt names each package', async () => {
  const world = makeWorld()
  world.script = [124, 0, 0]
  assert.equal(await main(['run'], world.io), 0)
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
  assert.equal(await main(['run'], world.io), 0)
  assert.equal(world.execCalls.length, 0)
  cleanup(world)
})

test('a cut of a group with one package is a failed part', async () => {
  const world = makeWorld()
  world.script = [124]
  assert.equal(await main(['run', '--packages', '@t/d'], world.io), 1)
  assert.equal(lastReceipt(world).json.parts[0].result, 'cut')
  cleanup(world)
})

test('the receipt records the number of tests and the worktree', async () => {
  const world = makeWorld()
  await main(['run', '--packages', '@t/d'], world.io)
  const parts = lastReceipt(world).json.parts
  assert.equal(parts.at(-1).tests, 3)
  assert.equal(parts.at(-1).worktree, world.root)
  cleanup(world)
})

test('the number of tests is read from colored vitest output of turbo', async () => {
  const esc = String.fromCharCode(27)
  const output = `@t/d:test: ${esc}[2m      Tests ${esc}[22m ${esc}[1m${esc}[32m7 passed${esc}[39m${esc}[22m${esc}[90m (7)${esc}[39m\n`
  const world = makeWorld({ output })
  assert.equal(await main(['run', '--packages', '@t/d'], world.io), 0)
  assert.equal(lastReceipt(world).json.parts.at(-1).tests, 7)
  cleanup(world)
})

test('a test part with 0 tests fails when git tracks a test file', async () => {
  const world = makeWorld({ output: 'Tests  0 passed (0)\n' })
  assert.equal(await main(['run', '--packages', '@t/d'], world.io), 1)
  assert.equal(lastReceipt(world).json.parts.at(-1).result, 'zero')
  assert.ok(world.out.some((line) => line.includes('0 TESTS')))
  cleanup(world)
})

test('a test part with 0 tests is no tests when git tracks no test file', async () => {
  const world = makeWorld({ output: 'No test files found\n', untracked: true })
  assert.equal(await main(['run', '--packages', '@t/d'], world.io), 0)
  const { path, json } = lastReceipt(world)
  assert.equal(json.parts.at(-1).result, 'notests')
  assert.equal(verify(world, path, '--packages', '@t/d').code, 0)
  cleanup(world)
})

test('--max-minutes below 3 is a usage error', async () => {
  const world = makeWorld()
  assert.equal(await main(['run', '--max-minutes', '2'], world.io), 2)
  assert.equal(await main(['run', '--max-minutes', '3', '--packages', '@t/d'], world.io), 0)
  cleanup(world)
})

test('run stops with one line and exit 2 when the Node of PATH is not the required major', async () => {
  const world = makeWorld({ engines: '26.x' })
  assert.equal(await main(['run', '--packages', '@t/d'], world.io), 2)
  assert.equal(world.execCalls.length, 0)
  assert.equal(world.out.length, 1)
  assert.match(world.out[0], /required Node 26, found v24\.16\.0/)
  assert.equal(existsSync(world.receiptsDir), false)
  cleanup(world)
})

test('the Node line names the PATH prefix when a matching Node is installed', async () => {
  const folder = '/home/x/.nvm/versions/node/v26.13.1/bin'
  const world = makeWorld({ engines: '26.x', nodeFolders: { 26: folder } })
  assert.equal(await main(['run', '--packages', '@t/d'], world.io), 2)
  assert.equal(world.out.length, 1)
  assert.ok(world.out[0].includes(`PATH=${folder}:$PATH`))
  cleanup(world)
})

test('run starts when the Node of PATH is the required major', async () => {
  const world = makeWorld({ engines: '24.x' })
  assert.equal(await main(['run', '--packages', '@t/d'], world.io), 0)
  assert.ok(lastReceipt(world).json.parts.every((part) => part.node === 'v24.16.0'))
  cleanup(world)
})

test('verify fails a build part that ran on another Node major than the repo', async () => {
  const world = makeWorld({ engines: '24.x' })
  assert.equal(await main(['run', '--packages', '@t/d'], world.io), 0)
  const { path, json } = lastReceipt(world)
  json.parts.find((part) => part.kind === 'build').node = 'v22.1.0'
  writeFileSync(path, JSON.stringify(json))
  const result = verify(world, path, '--packages', '@t/d')
  assert.equal(result.code, 1)
  assert.match(result.text, /@t\/d: part build ran on Node v22\.1\.0, the repo needs Node 24/)
  cleanup(world)
})

test('the need node26 is not known', async () => {
  const world = makeWorld({ engines: '24.x' })
  await main(['run', '--packages', '@t/d'], world.io)
  const { path } = lastReceipt(world)
  assert.match(verify(world, path, '--packages', '@t/d', '--need', 'node26').text, /need node26 is not known/)
  cleanup(world)
})

test('a changed package with no script is recorded as no scripts and does not block', async () => {
  const world = makeWorld({ withNoScripts: true, changed: ['nodejs/g/f/src/x.ts', 'tools/one/src/x.ts'] })
  assert.equal(await main(['run'], world.io), 0)
  assert.ok(world.out.some((line) => line.includes('@t/f: no scripts')))
  const { path, json } = lastReceipt(world)
  assert.deepEqual(json.noScripts, ['@t/f'])
  assert.equal(verify(world, path).code, 0)
  cleanup(world)
})

test('--commit other than HEAD is not valid when the tree of HEAD differs', async () => {
  const world = makeWorld()
  await main(['run'], world.io)
  const { path } = lastReceipt(world)
  world.head = 'd'.repeat(40)
  world.tree = 'e'.repeat(40)
  const result = verify(world, path, '--commit', HEAD)
  assert.equal(result.code, 1)
  assert.match(result.text, /not HEAD/)
  cleanup(world)
})

test('a resume reuses only the parts of the same worktree path', async () => {
  const world = makeWorld()
  await main(['run', '--packages', '@t/d'], world.io)
  const { path, json } = lastReceipt(world)
  json.parts[1].worktree = '/other/worktree'
  writeFileSync(path, JSON.stringify(json))
  world.execCalls.length = 0
  assert.equal(await main(['run', '--packages', '@t/d'], world.io), 0)
  assert.equal(world.execCalls.length, 1)
  cleanup(world)
})

test('run removes old receipts and logs of its own name form, and no other file', async () => {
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
  await main(['run', '--packages', '@t/d'], world.io)
  assert.equal(existsSync(old[0]), false)
  assert.equal(existsSync(old[1]), false)
  for (const file of old.slice(2)) assert.equal(existsSync(file), true, file)
  assert.equal(existsSync(recent), true)
  cleanup(world)
})

test('run keeps the logs of a run in work, and removes those of a stopped run', async () => {
  for (const alive of [true, false]) {
    const world = makeWorld()
    world.now = Date.now()
    world.alive = alive
    const logs = join(world.receiptsDir, 'logs')
    const empty = join(logs, '12345678-123456789abc')
    const log = join(logs, '23456789-123456789abc', '@t_a__build.log')
    mkdirSync(empty, { recursive: true })
    mkdirSync(dirname(log))
    writeFileSync(log, 'x')
    const long = (world.now - 8 * 86_400_000) / 1000
    utimesSync(log, long, long)
    for (const key of ['12345678-123456789abc', '23456789-123456789abc'])
      writeFileSync(join(world.receiptsDir, `${key}.json.lock`), '999')
    await main(['run', '--packages', '@t/d'], world.io)
    assert.equal(existsSync(empty), alive)
    assert.equal(existsSync(log), alive)
    cleanup(world)
  }
})

test('a tree that is dirty before a part stops the run with no part run', async () => {
  const world = makeWorld()
  let statusCalls = 0
  const inner = world.io.git
  world.io.git = (args) => {
    if (args[0] === 'status') statusCalls += 1
    return statusCalls >= 4 && args[0] === 'status' ? { status: 0, stdout: ' M x\n' } : inner(args)
  }
  assert.equal(await main(['run', '--packages', '@t/d'], world.io), 2)
  assert.equal(world.execCalls.length, 1)
  cleanup(world)
})

test('a part that leaves the tree dirty ends the run with code 2, also for the last part', async () => {
  const world = makeWorld()
  world.onExec = () => {
    if (world.execCalls.length === 4) world.status = ' M generated.txt\n'
  }
  assert.equal(await main(['run', '--packages', '@t/d'], world.io), 2)
  assert.equal(lastReceipt(world).json.parts.at(-1).result, 'dirty')
  cleanup(world)
})

test('transitive dependents are found when one pass cannot solve the order', () => {
  const link = (name, dependencies) => [name, { name, dependencies }]
  const map = new Map([link('c', ['b']), link('b', ['a']), link('a', []), link('x', [])])
  assert.deepEqual(withDependents(map, ['a']), ['a', 'b', 'c'])
})

test('a file moved out of a package needs that package and its dependents', async () => {
  const world = makeWorld({
    changed: ['tools/one/src/x.ts'],
    renames: [['nodejs/g/a/src/x.ts', 'tools/one/src/x.ts']],
  })
  assert.equal(await main(['run'], world.io), 0)
  assert.ok(ran(world).includes(`pnpm exec turbo run build ${FILTER_ALL}`))
  cleanup(world)
})

const TESTS = '@t/d:test: \x1b[2m      Tests \x1b[22m '
const COUNT_SAMPLES = [
  [
    'vitest colored, mixed',
    `${TESTS}\x1b[1m\x1b[31m1 failed\x1b[39m\x1b[22m\x1b[2m | \x1b[22m\x1b[1m\x1b[32m1 passed\x1b[39m\x1b[22m\x1b[2m | \x1b[22m\x1b[33m1 skipped\x1b[39m\x1b[2m | \x1b[22m\x1b[90m1 todo\x1b[39m\x1b[90m (4)\x1b[39m\n`,
    2,
  ],
  ['vitest plain, mixed', '      Tests  2 failed | 5 passed | 1 skipped | 1 todo (9)\n', 7],
  [
    'vitest colored, all skipped',
    `${TESTS}\x1b[33m1 skipped\x1b[39m\x1b[2m | \x1b[22m\x1b[90m1 todo\x1b[39m\x1b[90m (2)\x1b[39m\n`,
    0,
  ],
  ['vitest plain, all skipped', '      Tests  3 skipped (3)\n', 0],
  ['node plain, mixed', 'ℹ tests 4\nℹ suites 0\nℹ pass 1\nℹ fail 1\nℹ cancelled 0\nℹ skipped 1\nℹ todo 1\n', 2],
  [
    'node colored, mixed',
    ['tests 4', 'suites 0', 'pass 1', 'fail 1', 'cancelled 0', 'skipped 1', 'todo 1']
      .map((text) => `\x1b[34mℹ ${text}\x1b[39m\n`)
      .join(''),
    2,
  ],
  ['node plain, all skipped', 'ℹ tests 2\nℹ pass 0\nℹ fail 0\nℹ skipped 1\nℹ todo 1\n', 0],
  ['node tap, passed', '# tests 3\n# pass 3\n# fail 0\n# skipped 0\n', 3],
]

test('the number of tests counts only tests that passed or failed', async () => {
  for (const [label, output, expected] of COUNT_SAMPLES) {
    const world = makeWorld({ output })
    const code = await main(['run', '--packages', '@t/d'], world.io)
    const part = lastReceipt(world).json.parts.at(-1)
    assert.equal(part.tests, expected, label)
    assert.equal(part.result, expected === 0 ? 'zero' : 'passed', label)
    assert.equal(code, expected === 0 ? 1 : 0, label)
    cleanup(world)
  }
})

test('a part with only skipped tests fails with a clear line', async () => {
  const world = makeWorld({ output: '      Tests  3 skipped (3)\n' })
  assert.equal(await main(['run', '--packages', '@t/d'], world.io), 1)
  assert.ok(world.out.some((line) => /d: .*test \(0 TESTS RAN, 3 skipped or todo\)/.test(line)))
  cleanup(world)
})

test('a changed file that a package owns also needs the readers of the table', async () => {
  const world = makeWorld({ withPixi: true, changed: ['nodejs/wishem/agent/guide/renderers.md'] })
  assert.equal(await main(['run'], world.io), 0)
  assert.ok(
    ran(world).includes(
      'pnpm exec turbo run build --filter @thrashplay/wishem-agent --filter @thrashplay/wishem-renderer-pixi',
    ),
  )
  cleanup(world)
})

test('the owner of a file is the package with the longest folder', () => {
  const link = (name, dir) => [name, { name, dir, scripts: {}, dependencies: [] }]
  const map = new Map([link('@t/outer', 'nodejs/g/o'), link('@t/inner', 'nodejs/g/o/inner')])
  assert.deepEqual(changedPackages(map, ['nodejs/g/o/inner/src/x.ts']), ['@t/inner'])
  assert.deepEqual(changedPackages(map, ['nodejs/g/o/src/x.ts', 'nodejs/g/o/innerx/y.ts']), ['@t/outer'])
  assert.deepEqual(changedPackages(map, ['nodejs/g/o2/x.ts', 'nodejs/g/o']), [])
})

const turboError = (name) =>
  `${name}#build:  ERROR  command (/x/${name}) /bin/pnpm run build exited (1)\n ERROR  run failed: command  exited (1)\n`

test('a failed group names the packages of the turbo ERROR lines, and a resume runs the others alone', async () => {
  const world = makeWorld()
  world.script = [{ status: 1, output: turboError('@t/b') }]
  assert.equal(await main(['run'], world.io), 1)
  const { json } = lastReceipt(world)
  const builds = json.parts.filter((part) => part.kind === 'build').map((part) => [part.packages, part.result])
  assert.deepEqual(builds, [
    [['@t/b'], 'failed'],
    [['@t/a', '@t/c'], 'unknown'],
  ])
  const text = world.out.join('\n')
  assert.match(text, /^CHECK FAILED: 1 of \d+ parts failed, 1 not known/)
  assert.match(text, /@t\/b: .*FAILED build:\w+ \(exit 1\)/)
  assert.match(text, /@t\/a: .*NOT KNOWN/)
  world.out.length = 0
  world.execCalls.length = 0
  assert.equal(await main(['run'], world.io), 0)
  assert.deepEqual(ran(world), [
    'pnpm exec turbo run build --filter @t/a --filter @t/c',
    'pnpm exec turbo run build --filter @t/b',
  ])
  assert.equal(verify(world, lastReceipt(world).path).code, 0)
  cleanup(world)
})

test('a failed group with no matching ERROR line fails for each package of the group', async () => {
  const world = makeWorld()
  world.script = [1]
  assert.equal(await main(['run'], world.io), 1)
  const builds = lastReceipt(world).json.parts.filter((part) => part.kind === 'build')
  assert.deepEqual(
    builds.map((part) => [part.packages, part.result]),
    [[['@t/a', '@t/b', '@t/c'], 'failed']],
  )
  cleanup(world)
})

// These tests name the folder and read no file of it.
const NOT_READS = [
  'nodejs/wishem/construct-manager/src/script-process.test.ts reads nodejs/wishem/workbench/scripts',
  'nodejs/wishem/scripts/src/packages.test.ts reads nodejs/wishem/workbench/scripts',
]

/** Returns the quoted texts that name a path of the repository: a `..` path, or an argument of `wishemPath`. */
const repoPaths = (text) =>
  [...text.matchAll(/(wishemPath\(\s*)?['"`]([^'"`\n]+)['"`]/g)]
    .filter(([, call, literal]) => /^\.\./.test(literal) || (call !== undefined && /^[\w-]+\//.test(literal)))
    .filter(([, , literal]) => !(literal.startsWith('..') && /\.[cm]?[jt]sx?$/.test(literal)))
    .map(([, , literal]) => literal)

test('a quoted path is a repository path only with `..` or as the argument of wishemPath', () => {
  const text = [
    "set({ 'workbench/package.json': null })",
    "key.slice('scripts/'.length)",
    "new URL('../../workbench/scripts', import.meta.url)",
    "wishemPath('sample-product/scripts')",
    "wishemPath(\n  'workbench/model/',\n)",
    "wishemPath('sample-product/scripts/Count.ts')",
    "from '../../core/src/index.js'",
  ].join('\n')
  assert.deepEqual(repoPaths(text), [
    '../../workbench/scripts',
    'sample-product/scripts',
    'workbench/model/',
    'sample-product/scripts/Count.ts',
  ])
})

test('a change of the refs fixtures of workbench-app runs the tests of command', () => {
  const file = 'nodejs/wishem/workbench-app/tests/fixtures/refs/model/model.json'
  const readers = READERS.filter(([pattern]) => pattern.test(file)).flatMap(([, names]) => names)
  assert.deepEqual(readers, ['@thrashplay/wishem-command'])
})

test('each read of a test or helper across packages is a dependency or in READERS', () => {
  const repo = join(import.meta.dirname, '../../../..')
  const packages = discoverPackages(repo)
  const listed = spawnSync('git', ['ls-files', 'nodejs/wishem'], { cwd: repo, encoding: 'utf8' }).stdout.split('\n')
  const missing = []
  for (const file of listed.filter(
    (name) => /\.[cm]?[jt]sx?$/.test(name) && /\.test\.|\/tests?\/|support/.test(name),
  )) {
    const [owner] = changedPackages(packages, [file])
    if (owner === undefined) continue
    const text = readFileSync(join(repo, file), 'utf8')
    for (const literal of repoPaths(text)) {
      const target = join(literal.startsWith('..') ? dirname(file) : 'nodejs/wishem', literal).replace(/\/$/, '')
      const hit = listed.find((name) => name === target || name.startsWith(`${target}/`))
      const [to] = hit === undefined ? [] : changedPackages(packages, [hit])
      if (hit === undefined || to === owner || packages.get(owner).dir.startsWith(`${target}/`)) continue
      const reads = READERS.some(([pattern, names]) => pattern.test(hit) && names.includes(owner))
      if (!reads && !(to && withDependents(packages, [to]).includes(owner))) missing.push(`${file} reads ${target}`)
    }
  }
  assert.deepEqual(
    missing.filter((line) => !NOT_READS.includes(line)),
    [],
  )
})

test('an unknown flag is a usage error with exit code 2 for run and verify', async () => {
  const world = makeWorld()
  assert.equal(await main(['run', '--node26'], world.io), 2)
  assert.match(world.out.join('\n'), /--node26/)
  assert.equal(world.execCalls.length, 0)
  await main(['run'], world.io)
  const { path } = lastReceipt(world)
  assert.equal(verify(world, path, '--bogus').code, 2)
  assert.equal((await main(['run', '--ui', '--ui-all'], world.io)) === 2, false)
  cleanup(world)
})

test('a flag with =value works as the flag with a separate value', async () => {
  const world = makeWorld()
  world.ancestor = false
  assert.equal(await main(['run', '--base=abc'], world.io), 2)
  assert.match(world.out.join('\n'), /ancestor of origin\/main/)
  world.out.length = 0
  assert.equal(await main(['run', '--packages='], world.io), 2)
  assert.match(world.out.join('\n'), /needs a value/)
  world.ancestor = true
  assert.notEqual(await main(['run', '--packages=@t/d'], world.io), 2)
  assert.ok(world.execCalls.length > 0)
  assert.equal(await main(['run', '--ui=1'], world.io), 2)
  cleanup(world)
})

test('a single-dash argument and a stray positional are usage errors with exit code 2', async () => {
  const world = makeWorld()
  assert.equal(await main(['run', '-x'], world.io), 2)
  assert.match(world.out.join('\n'), /-x/)
  assert.equal(await main(['run', 'stray'], world.io), 2)
  assert.match(world.out.join('\n'), /stray/)
  assert.equal(world.execCalls.length, 0)
  await main(['run'], world.io)
  const { path } = lastReceipt(world)
  assert.equal(verify(world, path, '-x').code, 2)
  assert.equal(verify(world, '-x').code, 2)
  assert.equal(verify(world, path, 'extra').code, 2)
  assert.equal(verify(world, path).code === 2, false)
  cleanup(world)
})

/** A world with a UI part of the package c, a fake room check, and a fake sleep that moves the clock. */
const roomWorld = (rooms, options = {}) => {
  const world = makeWorld({ changed: ['nodejs/g/c/src/x.ts'], ...options })
  world.roomCalls = []
  world.sleeps = []
  world.io.uiRoom = (request) => {
    world.roomCalls.push(request)
    return rooms(world.roomCalls.length)
  }
  world.io.sleep = async (ms) => {
    world.sleeps.push(ms)
    world.now += ms
  }
  return world
}
const ROOM = { ok: true, reasons: [], line: 'UI-ROOM yes' }
const noRoom = (...reasons) => ({ ok: false, reasons, line: `UI-ROOM no: ${reasons.join('; ')}` })
const FULL = '4 Playwright containers run (cap 4)'
const roomLines = (world) => world.out.filter((line) => line.startsWith('CHECK ui-room:'))

test('a UI part that gets no room waits 60 seconds, tries again, and runs one time', async () => {
  const world = roomWorld((call) => (call === 1 ? noRoom(FULL, 'docker-host.csv has no row') : ROOM))
  assert.equal(await main(['run', '--ui', '--ui-all', '--max-minutes', '60'], world.io), 0)
  assert.deepEqual(roomLines(world), [`CHECK ui-room: ${FULL}; docker-host.csv has no row`])
  assert.deepEqual(world.sleeps, [60_000])
  assert.equal(uiCalls(world).length, 1)
  assert.equal(lastReceipt(world).json.parts.find((part) => part.kind === 'ui').result, 'passed')
  cleanup(world)
})

test('the room check gets the browser container of the package folder as its own', async () => {
  const world = roomWorld(() => ROOM)
  await main(['run', '--ui', '--ui-all'], world.io)
  const hash = createHash('sha1')
    .update(`${hostname()}:${join(world.root, 'nodejs/g/c')}`)
    .digest('hex')
  assert.deepEqual(world.roomCalls, [{ own: [`wishem-playwright-${hash.slice(0, 8)}`] }])
  cleanup(world)
})

test('only a UI part asks for room', async () => {
  const world = roomWorld(() => ROOM)
  assert.equal(await main(['run', '--ui', '--ui-all'], world.io), 0)
  assert.ok(world.execCalls.length > 4)
  assert.equal(world.roomCalls.length, 1)
  assert.deepEqual(world.sleeps, [])
  cleanup(world)
})

test('a UI part asks for room before each try', async () => {
  const world = roomWorld(() => ROOM, { script: [0, 75, 0] })
  assert.equal(await main(['run', '--ui-only', '--ui-all'], world.io), 0)
  assert.equal(uiCalls(world).length, 2)
  assert.equal(world.roomCalls.length, 2)
  cleanup(world)
})

test('a UI part with no room in 40 tries does not run and has the result noslot', async () => {
  let last = 0
  const world = roomWorld((call) => noRoom(`refusal ${(last = call)}`))
  assert.equal(await main(['run', '--ui', '--ui-all', '--max-minutes', '60'], world.io), 1)
  assert.deepEqual(uiCalls(world), [])
  assert.equal(last, 40)
  assert.equal(roomLines(world).length, 40)
  const part = lastReceipt(world).json.parts.find((found) => found.kind === 'ui')
  assert.equal(part.result, 'noslot')
  assert.equal(readFileSync(part.log, 'utf8'), 'UI-ROOM no: refusal 40\n')
  cleanup(world)
})

test('a run that ends its time while it waits for room stops with exit code 3', async () => {
  const world = roomWorld(() => noRoom(FULL))
  assert.equal(await main(['run', '--ui-only', '--ui-all', '--max-minutes', '3'], world.io), 3)
  assert.deepEqual(world.sleeps, [39_000])
  assert.deepEqual(uiCalls(world), [])
  assert.equal(
    lastReceipt(world).json.parts.some((part) => part.kind === 'ui'),
    false,
  )
  cleanup(world)
})

test('a stop signal during the wait for room ends the run with no UI part', async () => {
  const world = roomWorld(() => noRoom(FULL))
  let signal
  world.io.stopSignal = () => signal
  // The hold point: the signal arrives while the run waits.
  world.io.sleep = async () => {
    signal = 'SIGTERM'
  }
  assert.equal(await main(['run', '--ui', '--ui-all', '--max-minutes', '60'], world.io), 143)
  assert.equal(world.roomCalls.length, 1)
  assert.equal(roomLines(world).length, 1)
  assert.deepEqual(uiCalls(world), [])
  cleanup(world)
})

const APP = '@thrashplay/wishem-workbench-app'
const UI_RUN = ['run', '--ui', '--ui-all', '--packages', APP, '--max-minutes', '60']
const uiCalls = (world) =>
  world.execCalls.map((call) => call.command.join(' ')).filter((line) => line.includes('test:ui'))

test('--ui runs the long test:ui of workbench-app as shards, and verify needs each one', async () => {
  const world = makeWorld({ withWorkbench: true })
  assert.equal(await main(UI_RUN, world.io), 0)
  const turbo = `pnpm exec turbo run test:ui --filter ${APP} --only --cache=local:,remote:`
  const guide = Array.from(
    { length: 8 },
    (_, at) =>
      `env WISHEM_E2E_SERVERS=none ${turbo} --env-mode=loose -- --project=style-guide --fully-parallel --shard=${at + 1}/8`,
  )
  const rest = Array.from(
    { length: 8 },
    (_, at) => `${turbo} -- --grep-invert=style-guide\\.spec\\.ts --shard=${at + 1}/8`,
  )
  assert.deepEqual(uiCalls(world), [...guide, ...rest])
  const { path, json } = lastReceipt(world)
  const ids = json.parts.filter((part) => part.kind === 'ui').map((part) => part.id)
  assert.deepEqual(
    ids,
    Array.from({ length: 16 }, (_, at) => `ui:g${at + 1}of16`),
  )
  assert.equal(verify(world, path, '--packages', APP, '--need', 'test,ui').code, 0)
  cleanup(world)
})

test('a ui shard that is missing or has another command makes the receipt not valid', async () => {
  const world = makeWorld({ withWorkbench: true })
  await main(UI_RUN, world.io)
  const { path, json } = lastReceipt(world)
  const check = (parts) => {
    writeFileSync(path, JSON.stringify({ ...json, parts }))
    return verify(world, path, '--packages', APP, '--need', 'ui', '--ui-all')
  }
  const missing = check(json.parts.filter((part) => part.id !== 'ui:g7of16'))
  assert.equal(missing.code, 1)
  assert.match(missing.text, /part ui missing or not passed/)
  const other = check(
    json.parts.map((part) =>
      part.id === 'ui:g11of16' ? { ...part, command: [...part.command.slice(0, -1), '--shard=1/8'] } : part,
    ),
  )
  assert.equal(other.code, 1)
  assert.match(other.text, /command of part ui differs/)
  const short = check(
    json.parts.map((part) => (part.kind === 'ui' ? { ...part, group: { index: 1, count: 1 } } : part)),
  )
  assert.equal(short.code, 1)
  assert.match(short.text, /command of part ui differs/)
  cleanup(world)
})

test('a ui shard that runs no test fails the part', async () => {
  const none = { status: 0, output: '@t/w:test:ui: Running 0 tests using 1 worker\n@t/w:test:ui:   2 skipped\n' }
  const world = makeWorld({ withWorkbench: true, script: [0, none] })
  assert.equal(await main(UI_RUN, world.io), 1)
  assert.match(world.out.join('\n'), /ui:g1of16 \(0 TESTS RAN/)
  const { path, json } = lastReceipt(world)
  assert.equal(json.parts.find((part) => part.id === 'ui:g1of16').result, 'zero')
  assert.equal(verify(world, path, '--packages', APP, '--need', 'ui', '--ui-all').code, 1)
  cleanup(world)
})

test('the tests of a ui shard are counted in the colored output of turbo', async () => {
  const output = '@t/w:test:ui: \x1b[32m  7 passed\x1b[39m (2.0s)\n@t/w:test:ui:   1 flaky\n'
  const world = makeWorld({ withWorkbench: true, output })
  await main(UI_RUN, world.io)
  const { json } = lastReceipt(world)
  assert.equal(json.parts.find((part) => part.id === 'ui:g1of16').tests, 8)
  cleanup(world)
})

test('the tests of a ui shard that runs node --test are counted from its summary', async () => {
  const lines = (pass, skipped) =>
    ['tests', 'suites', 'pass', 'fail', 'cancelled', 'skipped', 'todo']
      .map((key, i) => `@t/w:test:ui: \x1b[34mℹ ${key} ${[pass + skipped, 0, pass, 0, 0, skipped, 0][i]}\x1b[39m\n`)
      .join('')
  const world = makeWorld({ withWorkbench: true, output: lines(5, 1) })
  await main(UI_RUN, world.io)
  assert.equal(lastReceipt(world).json.parts.find((part) => part.id === 'ui:g1of16').tests, 5)
  cleanup(world)
  const none = makeWorld({ withWorkbench: true, output: lines(0, 2) })
  assert.equal(await main(UI_RUN, none.io), 1)
  assert.equal(lastReceipt(none).json.parts.find((part) => part.id === 'ui:g1of16').result, 'zero')
  cleanup(none)
})

test('verify rejects one unsplit ui part for a package with a split', async () => {
  const world = makeWorld({ withWorkbench: true })
  await main(UI_RUN, world.io)
  const { path, json } = lastReceipt(world)
  const shard = json.parts.find((part) => part.kind === 'ui')
  const { group: _group, ...rest } = shard
  const whole = {
    ...rest,
    id: 'ui',
    command: shard.command.slice(shard.command.indexOf('pnpm'), shard.command.indexOf('--env-mode=loose')),
  }
  writeFileSync(path, JSON.stringify({ ...json, parts: [...json.parts.filter((part) => part.kind !== 'ui'), whole] }))
  const result = verify(world, path, '--packages', APP, '--need', 'ui', '--ui-all')
  assert.equal(result.code, 1)
  assert.match(result.text, /part ui missing or not passed/)
  cleanup(world)
})

// The runs below use the real script, heavy.mjs, and git. A fake pnpm is the command of each part.
const SCRIPT = join(import.meta.dirname, 'check-change.mjs')
const startedPids = []
after(() => {
  for (const pid of startedPids) {
    try {
      process.kill(pid, 'SIGKILL')
    } catch {
      // The process ended.
    }
  }
})

const alive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

const until = async (check) => {
  const end = Date.now() + 30_000
  while (!check() && Date.now() < end) await new Promise((resolve) => setTimeout(resolve, 20))
  assert.ok(check(), 'the condition did not become true')
}

/**
 * Makes a git repository with one package. The fake pnpm stays alive in the task `holdTask` while the file `hold`
 * exists. The fake docker records each call.
 */
const makeRealWorld = ({ holdTask = 'build', extraEnv = {}, moreScripts = {} } = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'check-change-real-'))
  const root = join(dir, 'repo')
  mkdirSync(join(root, 'p', 'a'), { recursive: true })
  mkdirSync(join(dir, 'bin'))
  writeFileSync(join(root, 'pnpm-workspace.yaml'), 'packages:\n  - p/*\n')
  const scripts = { build: 'x', 'test:ui': 'x', ...moreScripts }
  writeFileSync(join(root, 'p', 'a', 'package.json'), JSON.stringify({ name: '@t/a', scripts }))
  const dockerLog = join(dir, 'docker-log')
  const roomLog = join(dir, 'room-log')
  // `docker ps` is the room check before a UI start. It has its own record.
  const docker = `#!/bin/sh\nif [ "$1" = ps ]; then echo "$@" >> '${roomLog}'; exit 0; fi\necho "$@" >> '${dockerLog}'\n`
  mkdirSync(join(dir, 'state'))
  writeFileSync(join(dir, 'state', 'docker-host.csv'), `time,mem_pct\n${new Date().toISOString()},10.0\n`)
  writeFileSync(join(dir, 'bin', 'docker'), docker, { mode: 0o755 })
  const hold = join(dir, 'hold')
  const held = join(dir, 'held')
  const overlap = join(dir, 'overlap')
  const got = join(dir, 'got')
  writeFileSync(hold, '')
  writeFileSync(
    join(dir, 'bin', 'pnpm'),
    `#!/usr/bin/env node
const fs = require('node:fs')
fs.appendFileSync(${JSON.stringify(join(dir, 'deferenv'))}, (process.env.WISHEM_UNIT_DEFER ?? '') + '\\n')
if (process.argv.includes('test'))
  fs.appendFileSync(${JSON.stringify(join(dir, 'testenv'))}, [process.env.WISHEM_HEAVY_UNIT, process.env.VITEST_MAX_WORKERS].join() + '\\n')
if (fs.existsSync(${JSON.stringify(hold)}) && process.argv.includes(${JSON.stringify(holdTask)})) {
  for (const signal of ['SIGHUP', 'SIGINT', 'SIGTERM'])
    process.on(signal, () => {
      fs.appendFileSync(${JSON.stringify(got)}, signal + '\\n')
      process.exit(0)
    })
  fs.writeFileSync(${JSON.stringify(held + '.tmp')}, String(process.pid))
  fs.renameSync(${JSON.stringify(held + '.tmp')}, ${JSON.stringify(held)})
  setInterval(() => {}, 1000)
} else if (fs.existsSync(${JSON.stringify(held)})) {
  try {
    process.kill(Number(fs.readFileSync(${JSON.stringify(held)}, 'utf8')), 0)
    fs.writeFileSync(${JSON.stringify(overlap)}, '')
  } catch {}
}
`,
    { mode: 0o755 },
  )
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')))
  Object.assign(env, {
    PATH: `${join(dir, 'bin')}:${dirname(process.execPath)}:${process.env.PATH}`,
    WISHEM_STATE_DIR: join(dir, 'state'),
    WISHEM_LOCK_DIR: dir,
    WISHEM_RECEIPTS_DIR: join(dir, 'receipts'),
    ...extraEnv,
  })
  for (const args of [
    ['init', '-q'],
    ['add', '.'],
    ['-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-qm', 'x', '--no-verify'],
    ['update-ref', 'refs/remotes/origin/main', 'HEAD'],
  ])
    assert.equal(spawnSync('git', args, { cwd: root, env }).status, 0)
  const start = () => {
    const child = spawn(process.execPath, [SCRIPT, 'run', '--ui', '--ui-all', '--packages', '@t/a'], { cwd: root, env })
    startedPids.push(child.pid)
    let output = ''
    child.stdout.on('data', (data) => (output += data))
    child.stderr.on('data', (data) => (output += data))
    const ended = new Promise((resolve) => child.on('exit', (code, signal) => resolve({ code, signal })))
    const done = new Promise((resolve) => child.on('close', () => resolve(output)))
    return { child, ended, done }
  }
  const holdPoint = async () => {
    await until(() => existsSync(held))
    const pid = Number(readFileSync(held, 'utf8'))
    startedPids.push(pid)
    return pid
  }
  const receipt = () => {
    const name = readdirSync(join(dir, 'receipts')).find((file) => file.endsWith('.json'))
    return JSON.parse(readFileSync(join(dir, 'receipts', name), 'utf8'))
  }
  const dockerCalls = () => (existsSync(dockerLog) ? readFileSync(dockerLog, 'utf8').trim().split('\n') : [])
  const hash = createHash('sha1')
    .update(`${hostname()}:${join(realpathSync(root), 'p', 'a')}`)
    .digest('hex')
  const removal = `rm -f wishem-playwright-${hash.slice(0, 8)}`
  const roomCalls = () => (existsSync(roomLog) ? readFileSync(roomLog, 'utf8').trim().split('\n') : [])
  return { dir, hold, got, overlap, start, holdPoint, receipt, dockerCalls, roomCalls, removal }
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  test(`${signal} of run in a ui part removes only the browser container of the package folder`, async () => {
    const world = makeRealWorld({ holdTask: 'test:ui' })
    const run = world.start()
    await world.holdPoint()
    assert.deepEqual(world.roomCalls(), ['ps --format {{.Names}}'])
    assert.deepEqual(world.dockerCalls(), [])
    run.child.kill(signal)
    await run.ended
    assert.deepEqual(world.dockerCalls(), [world.removal])
    cleanup(world)
  })
}

test('a ui part that the time limit cuts has its browser container removed', async () => {
  const world = makeRealWorld({ holdTask: 'test:ui', extraEnv: { WISHEM_HEAVY_TIMEOUT_MS: '3000' } })
  const run = world.start()
  assert.deepEqual(await run.ended, { code: 1, signal: null })
  assert.deepEqual(world.dockerCalls(), [world.removal])
  cleanup(world)
})

for (const [signal, code] of [
  ['SIGHUP', 129],
  ['SIGTERM', 143],
  ['SIGINT', 130],
]) {
  test(`${signal} of run ends the part with SIGTERM, and the part is not run`, async () => {
    const world = makeRealWorld()
    const run = world.start()
    const pid = await world.holdPoint()
    run.child.kill(signal)
    assert.deepEqual(await run.ended, { code, signal: null })
    assert.equal(alive(pid), false)
    assert.equal(readFileSync(world.got, 'utf8').split('\n')[0], 'SIGTERM')
    const output = await run.done
    assert.match(output, new RegExp(`CHECK STOPPED by ${signal}: the part build was not run`))
    assert.deepEqual(world.receipt().parts, [])
    assert.deepEqual(world.dockerCalls(), [])
    cleanup(world)
  })
}

test('after SIGKILL of run, the next run ends the old part before it starts one', async () => {
  const world = makeRealWorld()
  const first = world.start()
  const pid = await world.holdPoint()
  first.child.kill('SIGKILL')
  await first.ended
  assert.equal(alive(pid), true)
  rmSync(world.hold)
  const second = world.start()
  assert.deepEqual(await second.ended, { code: 0, signal: null })
  assert.match(await second.done, /CHECK: ended the part of a stopped run in this worktree/)
  assert.equal(alive(pid), false)
  assert.equal(existsSync(world.overlap), false)
  cleanup(world)
})

test('a real run gives the unit-test part its workers, and records the peak memory', async () => {
  const cgroup = mkdtempSync(join(tmpdir(), 'check-change-cgroup-'))
  writeFileSync(join(cgroup, 'memory.max'), String(64 * 1024 ** 3))
  writeFileSync(join(cgroup, 'memory.stat'), `anon ${2000 * 1024 ** 2}\nshmem ${1000 * 1024 ** 2}\n`)
  const world = makeRealWorld({
    extraEnv: { WISHEM_CGROUP_DIR: cgroup, VITEST_MAX_WORKERS: '2' },
    moreScripts: { test: 'x' },
  })
  let run
  let timer
  try {
    rmSync(world.hold)
    run = world.start()
    const late = new Promise((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error('the run did not end in 60 s')), 60_000)
    })
    assert.deepEqual(await Promise.race([run.ended, late]), { code: 0, signal: null }, await run.done)
    // The command of the part has no WISHEM_HEAVY_UNIT, and the workers of the part replace the value of the caller.
    assert.equal(readFileSync(join(world.dir, 'testenv'), 'utf8'), ',4\n')
    const row = readFileSync(join(world.dir, 'state', 'unit-parts.csv'), 'utf8')
      .trimEnd()
      .split('\n')[1]
      .split(',')
    assert.equal(row[6], '3000')
  } finally {
    clearTimeout(timer)
    if (run && run.child.exitCode === null && run.child.signalCode === null) {
      run.child.kill('SIGTERM')
      // run sends SIGKILL to its part after 15 s.
      const stuck = setTimeout(() => run.child.kill('SIGKILL'), 20_000)
      await run.ended
      clearTimeout(stuck)
    }
    rmSync(cgroup, { recursive: true, force: true })
    cleanup(world)
  }
})

test('a real run reads WISHEM_UNIT_DEFER and does not give it to its parts', async () => {
  const world = makeRealWorld({ extraEnv: { WISHEM_UNIT_DEFER: '1' }, moreScripts: { test: 'x' } })
  let run
  let timer
  try {
    rmSync(world.hold)
    run = world.start()
    const late = new Promise((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error('the run did not end in 60 s')), 60_000)
    })
    assert.deepEqual(await Promise.race([run.ended, late]), { code: 3, signal: null }, await run.done)
    assert.match(await run.done, /in its own Bash call/)
    assert.equal(existsSync(join(world.dir, 'testenv')), false)
    assert.equal(readFileSync(join(world.dir, 'deferenv'), 'utf8').includes('1'), false)
  } finally {
    clearTimeout(timer)
    if (run && run.child.exitCode === null && run.child.signalCode === null) {
      run.child.kill('SIGTERM')
      const stuck = setTimeout(() => run.child.kill('SIGKILL'), 20_000)
      await run.ended
      clearTimeout(stuck)
    }
    cleanup(world)
  }
})

const PIXI = '@thrashplay/wishem-pixi-page'
const GUIDE_SPEC = 'tests/style-guide.spec.ts'
const specNames = (count) =>
  Array.from({ length: count }, (_, at) => `tests/s${String(at + 1).padStart(2, '0')}.spec.ts`)
const touch = (world, dir, files) => {
  for (const file of files) {
    mkdirSync(dirname(join(world.root, dir, file)), { recursive: true })
    writeFileSync(join(world.root, dir, file), '')
  }
}
const uiLines = (world) => world.out.filter((line) => line.startsWith('CHECK ui:'))
const RECONNECT = 'nodejs/g/p/tests/reconnect.spec.ts'
const pixiWorld = (changed = [RECONNECT], options = {}) => {
  const world = makeWorld({ withPixiPage: true, changed, ...options })
  touch(world, 'nodejs/g/p', ['tests/reconnect.spec.ts'])
  return world
}

test('UI_SPECS_PER_PART is 7', () => {
  assert.equal(UI_SPECS_PER_PART, 7)
})

test('uiParts of all gives the full parts: shards for workbench-app, one part for another package', () => {
  const shards = uiParts(APP, 'all')
  assert.deepEqual(
    shards.map((part) => part.id),
    Array.from({ length: 16 }, (_, at) => `ui:g${at + 1}of16`),
  )
  assert.ok(shards.every((part) => part.kind === 'ui' && part.specs === undefined))
  assert.equal(shards[0].command.at(-1), '--shard=1/8')
  const [whole] = uiParts('@t/c', 'all')
  assert.deepEqual(whole, { id: 'ui', kind: 'ui', command: commandFor('ui', '@t/c') })
})

test('uiParts of all splits the designer driver into 4 parts, each with its own variable and no shard flag', () => {
  const parts = uiParts('@thrashplay/wishem-designer-driver', 'all')
  assert.deepEqual(
    parts.map((part) => part.id),
    ['ui:g1of4', 'ui:g2of4', 'ui:g3of4', 'ui:g4of4'],
  )
  parts.forEach((part, at) => {
    assert.deepEqual(part.command.slice(0, 2), ['env', `WISHEM_DRIVER_UI_PART=${at + 1}`])
    assert.ok(part.command.includes('--env-mode=loose'))
    assert.ok(!part.command.some((word) => word.startsWith('--shard') || word === '--'))
  })
  assert.deepEqual(uiParts('@thrashplay/wishem-designer-driver', ['tests/x.ui.test.ts']).length, 1)
})

test('uiParts of a list of 9 specs gives parts of 7 and 2 files after --', () => {
  const list = specNames(9)
  const parts = uiParts(APP, [...list].reverse())
  assert.deepEqual(
    parts.map((part) => part.id),
    ['ui-specs:g1of2', 'ui-specs:g2of2'],
  )
  assert.deepEqual(parts[0].specs, list.slice(0, 7))
  assert.deepEqual(parts[1].specs, list.slice(7))
  assert.deepEqual(parts[1].command, [...commandFor('ui', APP), '--', ...list.slice(7)])
})

test('uiParts of a list with the style guide spec adds the 8 style guide shards', () => {
  const parts = uiParts(APP, [GUIDE_SPEC, 'tests/a.spec.ts'])
  assert.equal(parts.length, 9)
  const guide = parts.filter((part) => part.id.startsWith('ui-guide'))
  assert.deepEqual(
    guide.map((part) => part.command.at(-1)),
    [1, 2, 3, 4, 5, 6, 7, 8].map((at) => `--shard=${at}/8`),
  )
  assert.ok(guide.every((part) => part.command.includes('--project=style-guide')))
  const rest = parts.filter((part) => !part.id.startsWith('ui-guide'))
  assert.deepEqual(
    rest.map((part) => part.specs),
    [['tests/a.spec.ts']],
  )
  assert.equal(uiParts(APP, [GUIDE_SPEC]).length, 8)
})

test('run --ui with the selection none makes no UI part and prints the CHECK ui lines', async () => {
  const world = pixiWorld(['nodejs/g/p/src/x.test.ts', 'nodejs/g/c/src/x.test.ts'])
  assert.equal(await main(['run', '--ui'], world.io), 0)
  assert.equal(world.execCalls.filter((call) => call.command.includes('test:ui')).length, 0)
  assert.deepEqual(uiLines(world).sort(), ['CHECK ui: @t/c none', `CHECK ui: ${PIXI} none`])
  const { json } = lastReceipt(world)
  assert.equal(
    json.parts.some((part) => part.kind === 'ui'),
    false,
  )
  assert.deepEqual(json.ui, {})
  cleanup(world)
})

test('run --ui runs only the selected spec, records it in the receipt, and verify accepts it', async () => {
  const world = pixiWorld()
  assert.equal(await main(['run', '--ui'], world.io), 0)
  assert.deepEqual(uiLines(world), [`CHECK ui: ${PIXI} 1 specs`])
  const calls = uiCalls(world)
  assert.equal(calls.length, 1)
  assert.ok(calls[0].endsWith('-- tests/reconnect.spec.ts'))
  const { path, json } = lastReceipt(world)
  assert.deepEqual(json.ui, { [PIXI]: ['tests/reconnect.spec.ts'] })
  assert.equal(json.format, 3)
  const part = json.parts.find((item) => item.kind === 'ui')
  assert.equal(part.id, 'ui-specs:g1of1')
  assert.deepEqual(part.specs, ['tests/reconnect.spec.ts'])
  const result = verify(world, path, '--need', 'build,typecheck,lint,test,ui')
  assert.equal(result.code, 0)
  assert.match(result.text, /RECEIPT valid/)
  cleanup(world)
})

test('--ui-all selects all specs of a changed package', async () => {
  const world = pixiWorld()
  assert.equal(await main(['run', '--ui', '--ui-all'], world.io), 0)
  assert.deepEqual(uiLines(world), [`CHECK ui: ${PIXI} all`])
  assert.equal(uiCalls(world).length, 1)
  assert.ok(uiCalls(world).every((line) => !line.includes(' -- ')))
  const { path, json } = lastReceipt(world)
  assert.deepEqual(json.ui, { [PIXI]: 'all' })
  assert.equal(verify(world, path, '--need', 'ui').code, 0)
  cleanup(world)
})

test('--ui-only plans the build group and the UI parts only', async () => {
  const world = pixiWorld()
  assert.equal(await main(['run', '--ui-only'], world.io), 0)
  const tasks = world.execCalls.map((call) => call.command.join(' '))
  assert.equal(tasks.length, 2)
  assert.match(tasks[0], /turbo run build/)
  assert.match(tasks[1], /test:ui.*-- tests\/reconnect\.spec\.ts$/)
  cleanup(world)
})

test('verify needs the UI part of the selection', async () => {
  const world = pixiWorld()
  await main(['run'], world.io)
  const { path } = lastReceipt(world)
  const result = verify(world, path, '--need', 'ui')
  assert.equal(result.code, 1)
  assert.match(result.text, new RegExp(`RECEIPT not valid.*${PIXI}: part ui missing or not passed`))
  cleanup(world)
})

test('verify needs no UI part for the selection none', async () => {
  const world = pixiWorld(['nodejs/g/p/src/x.test.ts'])
  await main(['run'], world.io)
  const { path } = lastReceipt(world)
  assert.equal(verify(world, path, '--need', 'build,test,ui').code, 0)
  cleanup(world)
})

test('verify accepts the full parts for a list', async () => {
  const world = pixiWorld()
  await main(['run', '--ui', '--ui-all'], world.io)
  const { path } = lastReceipt(world)
  assert.equal(verify(world, path, '--need', 'ui').code, 0)
  cleanup(world)
})

test('verify rejects list parts with a missing spec, an extra spec, or another command', async () => {
  const world = makeWorld({ withWorkbench: true })
  const list = specNames(9)
  touch(world, 'nodejs/g/w', list)
  world.changed = list.map((file) => `nodejs/g/w/${file}`)
  await main(['run', '--ui'], world.io)
  const { path, json } = lastReceipt(world)
  const check = (parts) => {
    writeFileSync(path, JSON.stringify({ ...json, parts }))
    return verify(world, path, '--need', 'ui')
  }
  assert.equal(check(json.parts).code, 0)
  assert.deepEqual(
    json.parts.filter((part) => part.kind === 'ui').map((part) => part.specs.length),
    [7, 2],
  )
  const missing = check(json.parts.filter((part) => part.id !== 'ui-specs:g2of2'))
  assert.equal(missing.code, 1)
  assert.match(missing.text, /part ui missing or not passed/)
  const extra = check(
    json.parts.map((part) =>
      part.id === 'ui-specs:g2of2' ? { ...part, specs: [...part.specs, 'tests/zz.spec.ts'] } : part,
    ),
  )
  assert.equal(extra.code, 1)
  assert.match(extra.text, /specs of part ui differ from the selection/)
  const short = check(
    json.parts.map((part) => (part.id === 'ui-specs:g1of2' ? { ...part, specs: part.specs.slice(1) } : part)),
  )
  assert.equal(short.code, 1)
  assert.match(short.text, /specs of part ui differ from the selection/)
  const other = check(
    json.parts.map((part) =>
      part.id === 'ui-specs:g2of2' ? { ...part, command: [...part.command.slice(0, -3), '--', 'x'] } : part,
    ),
  )
  assert.equal(other.code, 1)
  assert.match(other.text, /command of part ui differs/)
  cleanup(world)
})

test('verify needs the style guide shards when the selection holds the style guide spec', async () => {
  const world = makeWorld({ withWorkbench: true })
  touch(world, 'nodejs/g/w', [GUIDE_SPEC])
  world.changed = [`nodejs/g/w/${GUIDE_SPEC}`]
  await main(['run', '--ui', '--max-minutes', '60'], world.io)
  const { path, json } = lastReceipt(world)
  assert.equal(uiCalls(world).length, 8)
  assert.equal(verify(world, path, '--need', 'ui').code, 0)
  writeFileSync(path, JSON.stringify({ ...json, parts: json.parts.filter((part) => part.id !== 'ui-guide:g3of8') }))
  assert.equal(verify(world, path, '--need', 'ui').code, 1)
  cleanup(world)
})

test('verify rejects a receipt of format 2', async () => {
  const world = pixiWorld()
  await main(['run', '--ui'], world.io)
  const { path, json } = lastReceipt(world)
  writeFileSync(path, JSON.stringify({ ...json, format: 2 }))
  const result = verify(world, path, '--need', 'ui')
  assert.equal(result.code, 1)
  assert.match(result.text, /receipt format 3 is required/)
  cleanup(world)
})

test('--lint-test plans lint and test only, with the build of the test config', async () => {
  const world = makeWorld()
  assert.equal(await main(['run', '--lint-test'], world.io), 0)
  const kinds = world.execCalls.map((call) => call.command.join(' '))
  assert.ok(kinds.some((line) => /lint/.test(line)))
  assert.ok(kinds.some((line) => /test/.test(line)))
  assert.ok(kinds.every((line) => !/typecheck/.test(line)))
  assert.ok(kinds.every((line) => !/run build/.test(line) || /vitest-config/.test(line)))
  const { path, json } = lastReceipt(world)
  assert.ok(json.parts.every((part) => part.kind !== 'typecheck'))
  assert.equal(verify(world, path).code, 1)
  assert.equal(verify(world, path, '--need', 'lint,test').code, 0)
  cleanup(world)
})

test('--packages selects the changed specs only, not all', async () => {
  const world = pixiWorld()
  assert.equal(await main(['run', '--ui', '--packages', PIXI], world.io), 0)
  assert.deepEqual(uiLines(world), [`CHECK ui: ${PIXI} 1 specs`])
  const { path } = lastReceipt(world)
  assert.equal(verify(world, path, '--need', 'ui', '--packages', PIXI).code, 0)
  cleanup(world)
})

for (const command of ['diff', 'merge-base']) {
  test(`--packages with a failed git ${command} fails run and verify`, async () => {
    const world = pixiWorld()
    assert.equal(await main(['run', '--ui', '--packages', PIXI], world.io), 0)
    const { path } = lastReceipt(world)
    const git = world.io.git
    world.io.git = (args) =>
      args[0] === command && args[1] !== '--is-ancestor' ? { status: 128, stdout: '' } : git(args)
    world.execCalls.length = 0
    for (const flag of ['--ui', '--ui-only']) {
      world.out.length = 0
      assert.equal(await main(['run', flag, '--packages', PIXI], world.io), 2)
      assert.deepEqual(world.out, ['CHECK: git cannot find the changed files'])
    }
    assert.deepEqual(world.execCalls, [])
    const result = verify(world, path, '--need', 'ui', '--packages', PIXI)
    assert.equal(result.code, 1)
    assert.match(result.text, /git cannot find the changed files/)
    cleanup(world)
  })
}

test('uiParts of a list of a node --test package runs the files through ui-run.mjs', () => {
  const parts = uiParts('@t/c', ['tests/a.ui.test.ts'], true)
  assert.deepEqual(
    parts.map((part) => [part.id, part.specs, part.command.join(' ')]),
    [
      [
        'ui-specs:g1of1',
        ['tests/a.ui.test.ts'],
        'node nodejs/wishem/docs/flow-scripts/ui-run.mjs run @t/c tests/a.ui.test.ts',
      ],
    ],
  )
})

test('uiParts of the driver test of the designer driver keeps its 4 parts', () => {
  const name = '@thrashplay/wishem-designer-driver'
  const files = ['tests/driver.ui.test.ts']
  const parts = uiParts(name, files, true)
  assert.deepEqual(
    parts.map((part) => part.command.slice(0, 3).join(' ')),
    [1, 2, 3, 4].map((part) => `env WISHEM_DRIVER_UI_PART=${part} node`),
  )
  assert.equal(new Set(parts.map((part) => part.id)).size, 4)
  assert.equal(uiParts(name, ['tests/fill-controls.ui.test.ts'], true).length, 1)
})
