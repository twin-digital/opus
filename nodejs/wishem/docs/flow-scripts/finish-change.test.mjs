// Usage: node --test finish-change.test.mjs
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, test } from 'node:test'
import { finishChange } from './finish-change.mjs'

const temps = []
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true })
})

const git = (cwd, ...args) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], {
    cwd,
    encoding: 'utf8',
  }).trim()
const put = (root, path, text) => {
  mkdirSync(dirname(join(root, path)), { recursive: true })
  writeFileSync(join(root, path), text)
}

const MAIN_SPEC = `# C Specification

## Purpose
A purpose that is long enough.

## Requirements

### Requirement: R1
Text one.

#### Scenario: S1
- **WHEN** a
- **THEN** b

#### Scenario: S2
- **WHEN** c
- **THEN** d

### Requirement: R2
Text two.

#### Scenario: S3
- **WHEN** e
- **THEN** f
`
const DELTA = `## ADDED Requirements

### Requirement: R3
Text three.

#### Scenario: S5
- **WHEN** g
- **THEN** h

## MODIFIED Requirements

### Requirement: R1
Text one, changed.

#### Scenario: S1
- **WHEN** a
- **THEN** b

#### Scenario: S2
- **WHEN** c
- **THEN** d
`
const CHANGE = '7-x'
const SPEC = 'openspec/specs/p/a/c/spec.md'
const DELTA_FILE = `openspec/changes/${CHANGE}/specs/p/a/c/spec.md`

// A bare origin, a clone `work` on the branch `feat` with one change, and a clone `other` to move main.
const makeWorld = ({ changeset = true } = {}) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'finish-change-test-')))
  temps.push(base)
  const origin = join(base, 'origin.git')
  git(base, 'init', '-q', '--bare', '-b', 'main', origin)
  const work = join(base, 'work')
  git(base, 'clone', '-q', origin, work)
  git(work, 'switch', '-q', '-c', 'main')
  put(work, '.gitignore', '.superpowers/\n')
  put(work, 'keep.txt', 'keep')
  put(work, SPEC, MAIN_SPEC)
  put(work, '.changeset/README.md', 'readme')
  git(work, 'add', '.')
  git(work, 'commit', '-q', '-m', 'init')
  git(work, 'push', '-q', 'origin', 'main')
  git(work, 'switch', '-q', '-c', 'feat')
  put(work, `openspec/changes/${CHANGE}/proposal.md`, '# p')
  put(work, DELTA_FILE, DELTA)
  put(work, 'src.txt', 'src')
  if (changeset) put(work, '.changeset/7-x.md', '---\n---\n\nText.\n')
  git(work, 'add', '.')
  git(work, 'commit', '-q', '-m', 'work')
  const other = join(base, 'other')
  git(base, 'clone', '-q', origin, other)
  const calls = []
  return { base, work, other, calls }
}
const moveMain = (world, path, text) => {
  put(world.other, path, text)
  git(world.other, 'add', '.')
  git(world.other, 'commit', '-q', '-m', `main ${path}`)
  git(world.other, 'push', '-q', 'origin', 'main')
}

const ok = { status: 0, out: '' }
const fakeArchive = (world) => (change) => {
  const from = join(world.work, 'openspec', 'changes', change)
  for (const file of existsSync(join(from, 'specs')) ? readdirSync(join(from, 'specs'), { recursive: true }) : []) {
    if (!file.endsWith('spec.md')) continue
    const delta = readFileSync(join(from, 'specs', file), 'utf8')
    const target = join(world.work, 'openspec', 'specs', file)
    const old = existsSync(target) ? readFileSync(target, 'utf8') : '# N Specification\n\n## Requirements\n'
    const blocks = delta.replaceAll(/^## (ADDED|MODIFIED|REMOVED) Requirements\n/gm, '')
    put(world.work, join('openspec', 'specs', file), `${old}\n${blocks}`)
  }
  mkdirSync(join(world.work, 'openspec/changes/archive'), { recursive: true })
  renameSync(from, join(world.work, 'openspec/changes/archive', `2026-12-01-${change}`))
  return ok
}
const makeTools = (world, over = {}) => {
  const log = (name, ...rest) => world.calls.push([name, ...rest])
  const tool =
    (name, fallback) =>
    (...args) => {
      log(name, ...args)
      return (over[name] ?? fallback)(...args)
    }
  return {
    archive: tool('archive', fakeArchive(world)),
    prettier: tool('prettier', () => ok),
    validate: tool('validate', () => ({ status: 0, out: JSON.stringify({ items: [] }) })),
    render: tool('render', () => ok),
    finishCheck: tool('finishCheck', () => ok),
    checkChange: tool('checkChange', () => ok),
    ship: tool('ship', () => ok),
  }
}
const run = (world, args = [CHANGE], over = {}) =>
  finishChange(args, { root: world.work, tools: makeTools(world, over) })
const names = (world) => world.calls.map((call) => call[0])
const count = (world, name) => names(world).filter((entry) => entry === name).length

test('needs a change name and refuses an unknown flag', () => {
  const world = makeWorld()
  assert.equal(run(world, []).code, 2)
  const unknown = run(world, [CHANGE, '--nope'])
  assert.equal(unknown.code, 2)
  assert.match(unknown.output, /--nope/)
  assert.equal(run(world, ['9-none']).code, 2)
  assert.deepEqual(world.calls, [])
})

test('refuses main and a detached HEAD', () => {
  const world = makeWorld()
  git(world.work, 'switch', '-q', 'main')
  const onMain = run(world)
  assert.equal(onMain.code, 2)
  assert.match(onMain.output, /main/)
  git(world.work, 'switch', '-q', '--detach', 'feat')
  const detached = run(world)
  assert.equal(detached.code, 2)
  assert.match(detached.output, /detached/)
  assert.deepEqual(world.calls, [])
})

test('stops with exit code 6 on a dirty tree and names the file', () => {
  const world = makeWorld()
  put(world.work, 'stray.txt', 'x')
  const result = run(world)
  assert.equal(result.code, 6)
  assert.match(result.output, /stray\.txt/)
  assert.deepEqual(world.calls, [])
})

test('stops with exit code 5 when the branch adds no changeset', () => {
  const world = makeWorld({ changeset: false })
  const result = run(world)
  assert.equal(result.code, 5)
  assert.match(result.output, /changeset/)
  assert.equal(count(world, 'archive'), 0)
})

test('runs each step in order, commits, and ships', () => {
  const world = makeWorld()
  const result = run(world)
  assert.equal(result.code, 0, result.output)
  assert.deepEqual(names(world), ['archive', 'prettier', 'validate', 'render', 'finishCheck', 'checkChange', 'ship'])
  assert.equal(git(world.work, 'status', '--porcelain'), '')
  assert.match(git(world.work, 'log', '-1', '--format=%s'), /archive 7-x/)
  assert.equal(existsSync(join(world.work, 'openspec/changes', CHANGE)), false)
  assert.ok(result.output.split('\n').length <= 30)
})

test('the commit happens before finish-check and the check command', () => {
  const world = makeWorld()
  const heads = {}
  run(world, [CHANGE], {
    finishCheck: () => {
      heads.finish = git(world.work, 'status', '--porcelain')
      return ok
    },
  })
  assert.equal(heads.finish, '')
})

test('merges origin/main into the branch', () => {
  const world = makeWorld()
  moveMain(world, 'new-on-main.txt', 'n')
  const result = run(world)
  assert.equal(result.code, 0, result.output)
  assert.ok(existsSync(join(world.work, 'new-on-main.txt')))
})

test('a merge conflict stops with exit code 3, the file list, and the way back', () => {
  const world = makeWorld()
  moveMain(world, 'src.txt', 'main version')
  const result = run(world)
  assert.equal(result.code, 3)
  assert.match(result.output, /git merge --abort/)
  assert.match(result.output, /src\.txt/)
  assert.equal(count(world, 'archive'), 0)
  assert.ok(existsSync(join(world.work, '.git', 'MERGE_HEAD')))
})

test('an open merge stops again with exit code 3', () => {
  const world = makeWorld()
  moveMain(world, 'src.txt', 'main version')
  run(world)
  assert.equal(run(world).code, 3)
  assert.equal(count(world, 'archive'), 0)
})

test('an open merge with no state stops with exit code 3, not 6', () => {
  const world = makeWorld()
  moveMain(world, 'src.txt', 'main version')
  git(world.work, 'fetch', '-q', 'origin', 'main')
  assert.throws(() => git(world.work, 'merge', '--no-edit', 'origin/main'))
  const result = run(world)
  assert.equal(result.code, 3)
  assert.match(result.output, /git merge --abort/)
  assert.deepEqual(world.calls, [])
})

test('a resolved merge continues at the next run', () => {
  const world = makeWorld()
  moveMain(world, 'src.txt', 'main version')
  run(world)
  put(world.work, 'src.txt', 'resolved')
  git(world.work, 'add', 'src.txt')
  git(world.work, 'commit', '-q', '--no-verify', '-m', 'merge')
  const result = run(world)
  assert.equal(result.code, 0, result.output)
  assert.equal(count(world, 'archive'), 1)
})

test('a requirement that main changed after the branch point stops with exit code 4', () => {
  const world = makeWorld()
  moveMain(world, SPEC, MAIN_SPEC.replace('Text one.', 'Text one, by main.'))
  const result = run(world)
  assert.equal(result.code, 4)
  assert.match(result.output, /--specs-checked/)
  assert.match(result.output, /R1/)
  assert.equal(count(world, 'archive'), 0)
  assert.ok(existsSync(join(world.work, 'openspec/changes', CHANGE)))
})

test('--specs-checked continues after that stop', () => {
  const world = makeWorld()
  moveMain(world, SPEC, MAIN_SPEC.replace('Text one.', 'Text one, by main.'))
  run(world)
  const result = run(world, [CHANGE, '--specs-checked'])
  assert.equal(result.code, 0, result.output)
  assert.equal(count(world, 'archive'), 1)
})

test('a change of main to another requirement of the spec does not stop', () => {
  const world = makeWorld()
  moveMain(world, SPEC, MAIN_SPEC.replace('Text two.', 'Text two, by main.'))
  assert.equal(run(world).code, 0)
})

test('a MODIFIED requirement without a scenario of main stops with exit code 4', () => {
  const world = makeWorld()
  put(world.work, DELTA_FILE, DELTA.replace(/#### Scenario: S2[\s\S]*$/, ''))
  git(world.work, 'commit', '-q', '-a', '-m', 'drop s2')
  const result = run(world)
  assert.equal(result.code, 4)
  assert.match(result.output, /R1/)
  assert.match(result.output, /S2/)
  assert.equal(count(world, 'archive'), 0)
  assert.equal(run(world, [CHANGE, '--specs-checked']).code, 0)
})

test('a failed archive stops with exit code 1 and the last lines', () => {
  const world = makeWorld()
  const result = run(world, [CHANGE], { archive: () => ({ status: 1, out: 'a\nb\nboom' }) })
  assert.equal(result.code, 1)
  assert.match(result.output, /boom/)
  assert.equal(count(world, 'prettier'), 0)
})

test('an archive that leaves the change in place is a failure', () => {
  const world = makeWorld()
  const result = run(world, [CHANGE], { archive: () => ok })
  assert.equal(result.code, 1)
  assert.match(result.output, /still open/)
  assert.equal(count(world, 'prettier'), 0)
})

test('an archive that leaves an ADDED requirement out of the main spec is a failure', () => {
  const world = makeWorld()
  const result = run(world, [CHANGE], {
    archive: (change) => {
      fakeArchive(world)(change)
      put(world.work, SPEC, MAIN_SPEC)
      return ok
    },
  })
  assert.equal(result.code, 1)
  assert.match(result.output, /R3/)
})

test('Prettier gets the files that the branch changed and no other file', () => {
  const world = makeWorld()
  run(world)
  const files = world.calls.find((call) => call[0] === 'prettier')[1]
  assert.ok(files.includes('src.txt'))
  assert.equal(files.includes('keep.txt'), false)
})

test('a failed Prettier run stops with exit code 1', () => {
  const world = makeWorld()
  const result = run(world, [CHANGE], { prettier: () => ({ status: 2, out: 'bad' }) })
  assert.equal(result.code, 1)
  assert.equal(count(world, 'validate'), 0)
})

const issue = (message) => ({ level: 'WARNING', path: 'x', message })
const validation = (id, issues) => ({
  status: issues.length > 0 ? 1 : 0,
  out: JSON.stringify({ items: [{ id, type: 'spec', valid: issues.length === 0, issues }] }),
})

test('a new issue in a changed spec stops with exit code 1', () => {
  const world = makeWorld()
  const result = run(world, [CHANGE], {
    validate: (root) => (root === world.work ? validation('p/a/c', [issue('new problem')]) : validation('p/a/c', [])),
  })
  assert.equal(result.code, 1)
  assert.match(result.output, /new problem/)
  assert.equal(count(world, 'render'), 0)
})

test('an issue that main has too does not stop', () => {
  const world = makeWorld()
  const result = run(world, [CHANGE], { validate: () => validation('p/a/c', [issue('old problem')]) })
  assert.equal(result.code, 0, result.output)
})

test('an issue in a spec that the branch does not change does not stop', () => {
  const world = makeWorld()
  const result = run(world, [CHANGE], { validate: () => validation('p/z/other', [issue('elsewhere')]) })
  assert.equal(result.code, 0, result.output)
})

test('a failed render check stops with exit code 1', () => {
  const world = makeWorld()
  const result = run(world, [CHANGE], { render: () => ({ status: 1, out: 'stale svg' }) })
  assert.equal(result.code, 1)
  assert.match(result.output, /render/)
  assert.equal(count(world, 'finishCheck'), 0)
})

test('a failed finish-check stops with its FAIL lines', () => {
  const world = makeWorld()
  const result = run(world, [CHANGE], { finishCheck: () => ({ status: 1, out: 'PASS a\nFAIL lint: broken' }) })
  assert.equal(result.code, 1)
  assert.match(result.output, /FAIL lint: broken/)
  assert.equal(count(world, 'checkChange'), 0)
})

test('check-change that ends with 3 gives exit code 7 and continues there', () => {
  const world = makeWorld()
  const first = run(world, [CHANGE], { checkChange: () => ({ status: 3, out: 'stopped\nrun again' }) })
  assert.equal(first.code, 7)
  assert.match(first.output, /run again/)
  const archives = count(world, 'archive')
  const second = run(world)
  assert.equal(second.code, 0, second.output)
  assert.equal(count(world, 'archive'), archives)
  assert.equal(count(world, 'finishCheck'), 1)
  assert.equal(count(world, 'checkChange'), 2)
})

test('a failed check command stops with the last lines only', () => {
  const world = makeWorld()
  const out = Array.from({ length: 50 }, (_, i) => `line ${i}`).join('\n')
  const result = run(world, [CHANGE], { checkChange: () => ({ status: 1, out }) })
  assert.equal(result.code, 1)
  assert.match(result.output, /line 49/)
  assert.doesNotMatch(result.output, /line 10\b/)
  assert.equal(count(world, 'ship'), 0)
})

test('a second call continues at the first step that is not done', () => {
  const world = makeWorld()
  run(world, [CHANGE], { render: () => ({ status: 1, out: 'stale' }) })
  const result = run(world)
  assert.equal(result.code, 0, result.output)
  assert.equal(count(world, 'archive'), 1)
  assert.equal(count(world, 'prettier'), 1)
  assert.equal(count(world, 'render'), 2)
})

test('a new commit makes the steps invalid, and they run again', () => {
  const world = makeWorld()
  run(world, [CHANGE], { render: () => ({ status: 1, out: 'stale' }) })
  put(world.work, 'extra.txt', 'e')
  git(world.work, 'add', 'extra.txt')
  git(world.work, 'commit', '-q', '-m', 'extra')
  const result = run(world)
  assert.equal(result.code, 0, result.output)
  assert.equal(count(world, 'archive'), 1)
  assert.equal(count(world, 'prettier'), 2)
})

test('the state file records the steps with the head', () => {
  const world = makeWorld()
  run(world)
  const state = JSON.parse(readFileSync(join(world.work, '.superpowers', `finish-${CHANGE}.json`), 'utf8'))
  assert.equal(state.steps.checkChange, git(world.work, 'rev-parse', 'HEAD'))
})

test('--no-push passes the flag to ship and leaves the push step open', () => {
  const world = makeWorld()
  const result = run(world, [CHANGE, '--no-push'])
  assert.equal(result.code, 0, result.output)
  const ship = world.calls.find((call) => call[0] === 'ship')
  assert.equal(ship[2], true)
  const state = JSON.parse(readFileSync(join(world.work, '.superpowers', `finish-${CHANGE}.json`), 'utf8'))
  assert.equal(state.steps.push, undefined)
})

test('a push goes through ship without --no-push', () => {
  const world = makeWorld()
  run(world)
  const ship = world.calls.find((call) => call[0] === 'ship')
  assert.equal(ship[2], false)
})

test('a file outside the change and the branch files stops the commit with exit code 6', () => {
  const world = makeWorld()
  const result = run(world, [CHANGE], { prettier: () => (put(world.work, 'stray.txt', 'x'), ok) })
  assert.equal(result.code, 6)
  assert.match(result.output, /stray\.txt/)
  assert.equal(count(world, 'finishCheck'), 0)
})

test('the output has at most 30 lines for a large conflict', () => {
  const world = makeWorld()
  for (let i = 0; i < 60; i += 1) put(world.work, `f${i}.txt`, 'a')
  git(world.work, 'add', '.')
  git(world.work, 'commit', '-q', '-m', 'many')
  for (let i = 0; i < 60; i += 1) put(world.other, `f${i}.txt`, 'b')
  git(world.other, 'add', '.')
  git(world.other, 'commit', '-q', '-m', 'many main')
  git(world.other, 'push', '-q', 'origin', 'main')
  const result = run(world)
  assert.equal(result.code, 3)
  assert.ok(result.output.split('\n').length <= 30)
})

test('each tool writes its output to a log in .superpowers', () => {
  const world = makeWorld()
  run(world, [CHANGE], { render: () => ({ status: 1, out: 'full output of render' }) })
  const logs = readdirSync(join(world.work, '.superpowers')).filter((name) => name.startsWith(`finish-${CHANGE}-`))
  assert.ok(logs.length > 0)
  assert.match(
    readFileSync(
      join(
        world.work,
        '.superpowers',
        logs.find((name) => name.includes('render')),
      ),
      'utf8',
    ),
    /full output of render/,
  )
})

test('a busy heavy slot gives exit code 75 and a timeout gives exit code 124', () => {
  const world = makeWorld()
  assert.equal(run(world, [CHANGE], { render: () => ({ status: 75, out: '' }) }).code, 75)
  assert.equal(run(world, [CHANGE], { render: () => ({ status: 124, out: '' }) }).code, 124)
})

test('an archived change on a rerun does not archive again', () => {
  const world = makeWorld()
  run(world, [CHANGE], { prettier: () => ({ status: 1, out: 'bad' }) })
  put(world.work, 'extra.txt', 'e')
  git(world.work, 'add', 'extra.txt')
  git(world.work, 'commit', '-q', '-m', 'extra')
  assert.equal(run(world).code, 0)
  assert.equal(count(world, 'archive'), 1)
})
