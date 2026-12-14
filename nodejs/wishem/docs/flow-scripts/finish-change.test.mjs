// Usage: node --test finish-change.test.mjs
import assert from 'node:assert/strict'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import {
  chmodSync,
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
import { defaultTools, finishChange } from './finish-change.mjs'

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
const makeWorld = ({ changeset = true, deltaLate = false } = {}) => {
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
  if (!deltaLate) put(work, DELTA_FILE, DELTA)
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

test('an issue in a spec that the branch changes in a commit stops with exit code 1', () => {
  const world = makeWorld()
  put(world.work, 'openspec/specs/p/z/other/spec.md', MAIN_SPEC)
  git(world.work, 'add', '.')
  git(world.work, 'commit', '-q', '-m', 'other spec')
  const result = run(world, [CHANGE], { validate: () => validation('p/z/other', [issue('elsewhere')]) })
  assert.equal(result.code, 1)
  assert.match(result.output, /elsewhere/)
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

test('check-change that leaves the unit-test parts gives its step, not a plain repeat', () => {
  const world = makeWorld()
  const step = 'run check-change.mjs run in its own Bash call (timeout 600000 ms), then run finish-change.mjs again'
  const out = [
    'CHECK DEFERRED: 1 unit-test part(s) left for their own call',
    '@t/a: 3/4 parts passed, 1 not run',
    '/state/receipts/abc.json',
    step,
  ].join('\n')
  const result = run(world, [CHANGE], { checkChange: () => ({ status: 3, out }) })
  assert.equal(result.code, 7)
  assert.ok(result.output.includes(step), result.output)
  assert.doesNotMatch(result.output, /Run the same command again/)
})

test('check-change gets WISHEM_UNIT_DEFER from finish-change', () => {
  const calls = []
  const tools = defaultTools('/repo', (_command, args, options) => {
    calls.push([args.at(-1), options.env.WISHEM_UNIT_DEFER])
    return { status: 0, stdout: '', stderr: '' }
  })
  tools.checkChange()
  assert.deepEqual(calls, [['run', '1']])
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

const R1_BY_MAIN = MAIN_SPEC.replace('Text one.', 'Text one, by main.')
const mergeMain = (world) => {
  git(world.work, 'fetch', '-q', 'origin', 'main')
  git(world.work, 'merge', '-q', '--no-edit', 'origin/main')
}
const stateOf = (world) => join(world.work, '.superpowers', `finish-${CHANGE}.json`)

test('a change of main that the agent merged earlier stops with exit code 4 after a second move of main', () => {
  const world = makeWorld()
  moveMain(world, SPEC, R1_BY_MAIN)
  mergeMain(world)
  moveMain(world, 'other.txt', 'o')
  const result = run(world)
  assert.equal(result.code, 4)
  assert.match(result.output, /R1/)
  assert.equal(count(world, 'archive'), 0)
})

test('a REMOVED or RENAMED requirement that main changed after the branch point stops with exit code 4', () => {
  const sections = [
    '## REMOVED Requirements\n\n### Requirement: R2\n**Reason**: gone\n',
    '## RENAMED Requirements\n\n- FROM: `### Requirement: R2`\n- TO: `### Requirement: R2b`\n',
  ]
  for (const section of sections) {
    const world = makeWorld()
    put(world.work, DELTA_FILE, section)
    git(world.work, 'commit', '-q', '-a', '-m', 'delta')
    moveMain(world, SPEC, MAIN_SPEC.replace('Text two.', 'Text two, by main.'))
    const result = run(world)
    assert.equal(result.code, 4, section)
    assert.match(result.output, /R2/)
    assert.equal(count(world, 'archive'), 0)
  }
})

test('a change of main that the agent merged earlier stops with exit code 4 when main moved no more', () => {
  const world = makeWorld()
  moveMain(world, SPEC, R1_BY_MAIN)
  mergeMain(world)
  assert.equal(run(world).code, 4)
})

test('a delta written after the merge of the change of main is not stale', () => {
  const world = makeWorld({ deltaLate: true })
  moveMain(world, SPEC, R1_BY_MAIN)
  mergeMain(world)
  put(world.work, DELTA_FILE, DELTA)
  git(world.work, 'add', '.')
  git(world.work, 'commit', '-q', '-m', 'delta')
  moveMain(world, 'other.txt', 'o')
  const result = run(world)
  assert.equal(result.code, 0, result.output)
})

const failArchive = { archive: () => ({ status: 1, out: 'archive broke' }) }
const commitFix = (world) => {
  put(world.work, 'fix.txt', 'f')
  git(world.work, 'add', 'fix.txt')
  git(world.work, 'commit', '-q', '-m', 'fix')
}

test('--specs-checked stays valid when main moves later in a requirement that the delta does not name', () => {
  const world = makeWorld()
  moveMain(world, SPEC, R1_BY_MAIN)
  assert.equal(run(world, [CHANGE, '--specs-checked'], failArchive).code, 1)
  commitFix(world)
  moveMain(world, SPEC, R1_BY_MAIN.replace('Text two.', 'Text two, by main.'))
  const result = run(world)
  assert.equal(result.code, 0, result.output)
})

test('--specs-checked is not valid when main changed a named requirement after the check', () => {
  const world = makeWorld()
  moveMain(world, SPEC, R1_BY_MAIN)
  assert.equal(run(world, [CHANGE, '--specs-checked'], failArchive).code, 1)
  commitFix(world)
  moveMain(world, SPEC, MAIN_SPEC.replace('Text one.', 'Text one, by main again.'))
  const result = run(world)
  assert.equal(result.code, 4)
  assert.match(result.output, /R1/)
  assert.equal(JSON.parse(readFileSync(stateOf(world), 'utf8')).specsChecked.length, 40)
})

test('the validate of main runs with the binary of the repository in the temporary folder', () => {
  const calls = []
  const exec = (command, args, options) => {
    calls.push({ args, cwd: options.cwd })
    return { status: 0, stdout: 'S', stderr: 'E' }
  }
  const tools = defaultTools('/repo', exec)
  const result = tools.validate('/tmp/x', 'p/a')
  assert.equal(calls[0].cwd, '/tmp/x')
  assert.equal(calls[0].args.includes('pnpm'), false)
  assert.deepEqual(calls[0].args.slice(-7), [
    '/repo/node_modules/.bin/openspec',
    'validate',
    'p/a',
    '--type',
    'spec',
    '--strict',
    '--json',
  ])
  assert.deepEqual([result.stdout, result.out], ['S', 'SE'])
})

test('Prettier runs in chunks of 200 files with -- before the files', () => {
  const calls = []
  const tools = defaultTools('/repo', (command, args) => (calls.push(args), { status: 0, stdout: '', stderr: '' }))
  tools.prettier(Array.from({ length: 450 }, (_, i) => (i === 0 ? '-dash.md' : `f${i}.md`)))
  assert.deepEqual(
    calls.map((args) => args.length - args.indexOf('--') - 1),
    [200, 200, 50],
  )
  assert.equal(calls[0][calls[0].indexOf('--') + 1], '-dash.md')
})

test('the heavy steps of a run share one queue limit of 420 seconds', () => {
  const waits = []
  let time = 5000
  const tools = defaultTools(
    '/repo',
    (_command, _args, options) => (waits.push(options.env.WISHEM_HEAVY_WAIT_MS), { status: 0, stdout: '', stderr: '' }),
    () => time,
  )
  tools.archive('c')
  time += 100_000
  tools.render()
  time += 400_000
  tools.finishCheck()
  // 1000 is the smallest wait that heavy.mjs accepts.
  assert.deepEqual(waits, ['420000', '320000', '1000'])
})

// Holds the lock until a request waits in the queue, then 3 seconds more. Ends after 30 seconds in each case.
const HOLDER = `
const fs = require('node:fs')
const [dir] = process.argv.slice(1)
const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
const end = Date.now() + 30_000
fs.writeFileSync(dir + '/held', '')
while (Date.now() < end && !fs.readdirSync(dir).some((name) => name.startsWith('wishem-queue-heavy-'))) pause(50)
pause(3000)
fs.writeFileSync(dir + '/released', '')
`

test('a heavy step that waits in the queue gets the slot when the holder ends', { timeout: 90_000 }, async (t) => {
  const base = mkdtempSync(join(tmpdir(), 'finish-change-queue-'))
  temps.push(base)
  const locks = join(base, 'locks')
  put(base, 'state/control/limits.json', '{"heavySlots":1}')
  put(base, 'locks/.keep', '')
  put(base, 'node_modules/.bin/openspec', `#!/bin/sh\ntest -e '${locks}/released' && echo after-release\n`)
  chmodSync(join(base, 'node_modules/.bin/openspec'), 0o755)
  // The cgroup folder has no memory files, so the memory stop of the machine does not apply.
  const env = { WISHEM_LOCK_DIR: locks, WISHEM_STATE_DIR: join(base, 'state'), WISHEM_CGROUP_DIR: base }
  const saved = Object.keys(env).map((key) => [key, process.env[key]])
  Object.assign(process.env, env)
  const holder = spawn('flock', [join(locks, 'wishem-heavy.lock'), process.execPath, '-e', HOLDER, locks], {
    stdio: 'ignore',
    detached: true,
  })
  t.after(() => {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
    try {
      process.kill(-holder.pid, 'SIGKILL')
    } catch {
      // The holder ended.
    }
  })
  const end = Date.now() + 15_000
  while (!existsSync(join(locks, 'held'))) {
    assert.ok(Date.now() < end, 'the holder has the lock')
    await new Promise((done) => setTimeout(done, 50))
  }
  const tools = defaultTools(base, (command, args, options) =>
    spawnSync(command, args, { ...options, timeout: 45_000 }),
  )
  const result = tools.validate(base)
  assert.equal(result.status, 0, result.out)
  assert.match(result.out, /^after-release$/m)
})

const mainValidate = (world, onMain) => (root) =>
  root === world.work ? validation('p/a/c', [issue('old problem')]) : onMain
test('a failed validate of main stops with its own line and is not read as no issues', () => {
  const world = makeWorld()
  const result = run(world, [CHANGE], { validate: mainValidate(world, { status: 1, out: 'boom of openspec' }) })
  assert.equal(result.code, 1)
  assert.match(result.output, /validate of main/)
  assert.match(result.output, /boom of openspec/)
  assert.doesNotMatch(result.output, /new issue/)
  assert.equal(count(world, 'render'), 0)
})

test('a validate of main with no item for the spec stops with exit code 1', () => {
  for (const out of ['{"items":[]}', '{"items":"x"}']) {
    const world = makeWorld()
    const result = run(world, [CHANGE], { validate: mainValidate(world, { status: 0, out }) })
    assert.equal(result.code, 1, out)
    assert.match(result.output, /validate of main/)
  }
})

test('a busy heavy slot or a timeout in the validate of main passes through', () => {
  const world = makeWorld()
  assert.equal(run(world, [CHANGE], { validate: mainValidate(world, { status: 75, out: '' }) }).code, 75)
  assert.equal(run(world, [CHANGE], { validate: mainValidate(world, { status: 124, out: '' }) }).code, 124)
})

test('the validate output is read from stdout, also with other text around it', () => {
  const world = makeWorld()
  const json = validation('p/a/c', [issue('new problem')]).out
  const noisy = (at, out, stdout) => ({
    validate: (root) => (root === at.work ? { status: 1, out, stdout } : validation('p/a/c', [])),
  })
  for (const [out, stdout] of [
    [`${json}\nWARN engine {wanted: 26}`, json],
    [`note\n${json}`, `pnpm note\n${json}\ntrailer`],
  ]) {
    const fresh = makeWorld()
    const result = run(fresh, [CHANGE], noisy(fresh, out, stdout))
    assert.equal(result.code, 1)
    assert.match(result.output, /validate: 1 new issue/)
  }
  assert.match(
    run(world, [CHANGE], { validate: () => ({ status: 1, out: 'garbage', stdout: 'garbage' }) }).output,
    /validate failed/,
  )
})

test('a state file that is not valid JSON stops with one line and no stack', () => {
  const world = makeWorld()
  put(world.work, `.superpowers/finish-${CHANGE}.json`, '{"steps": {"clean": "abc')
  const result = run(world)
  assert.equal(result.code, 2)
  assert.equal(result.output.split('\n').length, 1)
  assert.match(result.output, /not valid JSON/)
  assert.match(result.output, /delete/)
  assert.deepEqual(world.calls, [])
  put(world.work, `.superpowers/finish-${CHANGE}.json`, '[]')
  assert.equal(run(world).code, 2)
})

test('each output line has at most 300 characters', () => {
  const world = makeWorld()
  const result = run(world, [CHANGE], { checkChange: () => ({ status: 1, out: `a\n${'x'.repeat(5000)}` }) })
  assert.equal(result.code, 1)
  assert.ok(Math.max(...result.output.split('\n').map((line) => line.length)) <= 300)
  assert.ok(run(world, [CHANGE, `--${'y'.repeat(2000)}`]).output.length <= 300)
})

test('names with non-ASCII characters, spaces, or a leading dash reach Prettier and the dirty list', () => {
  const world = makeWorld()
  for (const name of ['café.md', 'a b.md', '-dash.md']) put(world.work, name, 'x')
  git(world.work, 'add', '--', '.')
  git(world.work, 'commit', '-q', '-m', 'names')
  put(world.work, 'ü stray.txt', 'x')
  const dirty = run(world)
  assert.equal(dirty.code, 6)
  assert.match(dirty.output, /ü stray\.txt/)
  rmSync(join(world.work, 'ü stray.txt'))
  assert.equal(run(world).code, 0)
  const files = world.calls.find((call) => call[0] === 'prettier')[1]
  for (const name of ['café.md', 'a b.md', '-dash.md']) assert.ok(files.includes(name), name)
})

test('Prettier gets only files that exist after the archive, with the new path of a rename', () => {
  const world = makeWorld()
  const archiveAndStage = (change) => {
    fakeArchive(world)(change)
    git(world.work, 'add', '-A')
    return ok
  }
  const result = run(world, [CHANGE], { archive: archiveAndStage })
  assert.equal(result.code, 0, result.output)
  const files = world.calls.find((call) => call[0] === 'prettier')[1]
  assert.deepEqual(
    files.filter((file) => !existsSync(join(world.work, file))),
    [],
  )
  assert.ok(files.includes('openspec/changes/archive/2026-12-01-7-x/proposal.md'))
})

test('a changeset with a non-ASCII name counts', () => {
  const world = makeWorld({ changeset: false })
  put(world.work, '.changeset/ü-x.md', '---\n---\n\nText.\n')
  git(world.work, 'add', '.')
  git(world.work, 'commit', '-q', '-m', 'changeset')
  assert.equal(run(world).code, 0)
})

test('a branch with only a README in .changeset has no changeset', () => {
  const world = makeWorld({ changeset: false })
  put(world.work, '.changeset/sub/README.md', 'readme')
  git(world.work, 'add', '.')
  git(world.work, 'commit', '-q', '-m', 'readme')
  assert.equal(run(world).code, 5)
})

test('the push step does nothing when the branch has no commit to push', () => {
  const world = makeWorld()
  git(world.work, 'push', '-q', '-u', 'origin', 'feat')
  assert.equal(run(world, [CHANGE], { ship: () => ({ status: 1, out: 'no network' }) }).code, 1)
  git(world.work, 'push', '-q', 'origin', 'feat')
  const result = run(world)
  assert.equal(result.code, 0, result.output)
  assert.match(result.output, /nothing to push/)
  assert.equal(count(world, 'ship'), 1)
})

test('a name that is `.`, `..`, has a slash, or starts with a dash is refused with the usage line', () => {
  const world = makeWorld()
  for (const name of ['.', '..', 'a/b', '../x', '-x', '.hidden']) {
    const result = run(world, [name])
    assert.equal(result.code, 2, name)
    assert.match(result.output, /^finish-change: usage/, name)
  }
  assert.deepEqual(world.calls, [])
})

test('an open merge in a linked worktree stops with exit code 3 before any step', () => {
  const world = makeWorld()
  moveMain(world, 'src.txt', 'main version')
  const linked = join(world.base, 'linked')
  git(world.work, 'worktree', 'add', '-q', '-b', 'feat2', linked, 'feat')
  git(linked, 'fetch', '-q', 'origin', 'main')
  assert.throws(() => git(linked, 'merge', '--no-edit', 'origin/main'))
  const result = finishChange([CHANGE], { root: linked, tools: makeTools(world) })
  assert.equal(result.code, 3)
  assert.match(result.output, /git merge --abort/)
  assert.deepEqual(world.calls, [])
})

test('a rerun after a kill between the archive and the save checks the result of the archive', () => {
  const world = makeWorld()
  const killed = {
    archive: (change) => {
      fakeArchive(world)(change)
      throw new Error('killed')
    },
  }
  assert.throws(() => run(world, [CHANGE], killed), /killed/)
  put(world.work, SPEC, MAIN_SPEC)
  const result = run(world)
  assert.equal(result.code, 1)
  assert.match(result.output, /R3/)
  assert.equal(count(world, 'archive'), 1)
})
