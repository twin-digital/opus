// Usage: node --test review-gate.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { commandFor } from './check-change.mjs'
import { fresh } from './control-fixture.mjs'
import { fileSize, gate, writeRecord } from './review-gate.mjs'

const HEAD = 'a'.repeat(40)
const OLD = 'b'.repeat(40)
const pkg = (name, dir, dependencies = []) => [name, { name, dir, scripts: {}, dependencies }]
const PACKAGES = new Map([
  pkg('@t/core', 'nodejs/wishem/core'),
  pkg('@t/update', 'nodejs/wishem/update', ['@t/core']),
  pkg('@t/app', 'nodejs/wishem/app', ['@t/update']),
  pkg('@t/other', 'nodejs/wishem/other'),
])
const DESIGN = [
  '# Design',
  '## The test guide',
  'Intro.',
  '1. Run the service.',
  '2. Open the page.',
  '3. Click.',
  '',
  'The automated test does steps 1 to 3.',
  '## Risks',
  '1. Not a step.',
].join('\n')
const PROOFS = Object.fromEntries([1, 2, 3].map((n) => [`.superpowers/guide-proof/step-${n}.log`, `output ${n}\n`]))
const proof = (n) => `proof: .superpowers/guide-proof/step-${n}.log`
const GUIDE = [
  `Commit: ${HEAD}`,
  `Step 1: pass | ${proof(1)}`,
  `Step 2: changed | ${proof(2)} | the command needs --port 0`,
  `Step 3: pass | ${proof(3)}`,
].join('\n')
const changeset = (...names) => `---\n${names.map((name) => `'${name}': patch`).join('\n')}\n---\n\nText.\n`

const make = (over = {}) => {
  const files = {
    'openspec/changes/9-x/proposal.md': '# x\n',
    'openspec/changes/9-x/tasks.md': '## Task 1: a\n- [x] 1.1 Do it\n- [x] 1.2 Check it\n',
    'openspec/changes/9-x/design.md': DESIGN,
    '.changeset/9-01-core.md': changeset('@t/core'),
    '.changeset/9-02-dependents.md': changeset('@t/update', '@t/app'),
    '.superpowers/guide-run.txt': GUIDE,
    ...PROOFS,
    ...over.files,
  }
  const io = {
    read: (path) => files[path],
    size: (path) => files[path]?.length,
    head: () => HEAD,
    status: () => '',
    changed: () => ['nodejs/wishem/core/src/a.ts', 'openspec/changes/9-x/design.md', ...Object.keys(files)],
    added: () => Object.keys(files).filter((path) => path.startsWith('.changeset/')),
    changedSince: () => [],
    isAncestor: () => true,
    packages: () => PACKAGES,
    verify: () => ({ code: 0, out: 'RECEIPT valid: 9 parts\nNARROWED by --need build,typecheck,lint,test,ui' }),
    now: () => '2026-12-09T10:00:00.000Z',
    worktree: () => '/w/9-x',
    record: (record) => records.push(record),
    changes: () => [
      ...new Set(
        Object.keys(files)
          .filter((path) => files[path] !== undefined && path.startsWith('openspec/changes/'))
          .map((path) => path.split('/')[2]),
      ),
    ],
    ...over.io,
  }
  const records = []
  return { ...gate(over.argv ?? ['9-x', '--receipt', '/r/abc.json', ...(over.args ?? [])], io), records }
}
const line = (result, name) => result.output.split('\n').find((entry) => entry.includes(` ${name}`))

test('passes when each check passes', () => {
  const result = make()
  assert.equal(result.code, 0)
  assert.deepEqual(result.output.split('\n'), [
    'PASS tasks',
    'PASS changesets',
    'PASS receipt',
    'PASS guide: 3 steps, 1 changed',
    'PASS git status',
    'GATE pass',
  ])
})

test('fails for a task box that is not checked', () => {
  const tasks = '- [x] 1.1 Do it\n- [ ] 1.2 Check it\n  - [ ] 1.3 More\n'
  const result = make({ files: { 'openspec/changes/9-x/tasks.md': tasks } })
  assert.equal(result.code, 1)
  assert.equal(line(result, 'tasks'), 'FAIL tasks: 2 boxes not checked, first: 1.2 Check it')
  assert.equal(result.output.split('\n').at(-1), 'GATE fail: 1 check')
})

test('fails when the change exists and tasks.md does not exist', () => {
  const result = make({ files: { 'openspec/changes/9-x/tasks.md': undefined } })
  assert.match(line(result, 'tasks'), /^FAIL tasks: no openspec\/changes\/9-x\/tasks\.md/)
})

test('fails when the folder of the change does not exist, though tasks.md has open boxes', () => {
  const result = make({
    argv: ['9-x', '--receipt', '/r/abc.json'],
    files: { 'openspec/changes/9-x/proposal.md': undefined, 'openspec/changes/9-x/tasks.md': '- [ ] 1.1 open\n' },
  })
  assert.match(line(result, 'tasks'), /^FAIL tasks/)
  assert.equal(result.output.split('\n').at(-1), 'GATE fail: 1 check')
})

test('skips the tasks check for <issue>-fix with no OpenSpec change', () => {
  const result = make({
    argv: ['9-fix', '--receipt', '/r/abc.json'],
    files: {
      'openspec/changes/9-x/proposal.md': undefined,
      'openspec/changes/9-x/tasks.md': undefined,
      'openspec/changes/9-x/design.md': undefined,
    },
  })
  assert.equal(line(result, 'tasks'), 'SKIP tasks: no OpenSpec change')
  assert.equal(result.output.split('\n').at(-1), 'GATE pass')
  assert.equal(result.records[0].change, '9-fix')
})

test('skips the tasks check when the branch changes no file of openspec/changes', () => {
  const result = make({
    argv: ['9', '--receipt', '/r/abc.json'],
    files: {
      'openspec/changes/9-x/proposal.md': undefined,
      'openspec/changes/9-x/tasks.md': undefined,
      'openspec/changes/9-x/design.md': undefined,
    },
    io: { changed: () => ['nodejs/wishem/core/src/a.ts', '.changeset/9-01-core.md'] },
  })
  assert.equal(line(result, 'tasks'), 'SKIP tasks: no OpenSpec change')
  assert.equal(result.output.split('\n').at(-1), 'GATE pass')
})

test('fails a direct-fix name when a change of the issue exists and the branch changes no openspec file', () => {
  for (const name of ['9-fix', '9', '9-typo']) {
    const result = make({
      argv: [name, '--receipt', '/r/abc.json'],
      io: { changed: () => ['nodejs/wishem/core/src/a.ts', '.changeset/9-01-core.md'] },
    })
    assert.ok(line(result, 'tasks').startsWith(`FAIL tasks: no folder openspec/changes/${name}`), name)
    if (name !== '9-typo') assert.ok(line(result, 'tasks').endsWith('; the change is 9-x'), name)
    assert.equal(result.code, 1, name)
  }
})

test('fails a change name with no folder when the branch changes a file of openspec/changes', () => {
  const result = make({
    argv: ['9', '--receipt', '/r/abc.json'],
    io: { changed: () => ['openspec/changes/9-x/tasks.md'] },
  })
  assert.match(line(result, 'tasks'), /^FAIL tasks: no folder openspec\/changes\/9/)
})

test('fails <issue>-fix when a change of the issue exists', () => {
  const result = make({ argv: ['9-fix', '--receipt', '/r/abc.json'] })
  assert.equal(line(result, 'tasks'), 'FAIL tasks: no folder openspec/changes/9-fix; the change is 9-x')
  assert.equal(result.code, 1)
})

test('fails a change name with a typo', () => {
  const result = make({ argv: ['9-y', '--receipt', '/r/abc.json'] })
  assert.equal(line(result, 'tasks'), 'FAIL tasks: no folder openspec/changes/9-y; the change is 9-x')
  assert.equal(result.code, 1)
})

test('fails when no changeset names a touched package or a dependent', () => {
  const result = make({ files: { '.changeset/9-02-dependents.md': changeset('@t/update') } })
  assert.equal(line(result, 'changesets'), 'FAIL changesets: no changeset names @t/app (dependent)')
  const none = make({ files: { '.changeset/9-01-core.md': changeset('@t/other') } })
  assert.equal(line(none, 'changesets'), 'FAIL changesets: no changeset names @t/core (touched)')
})

const MD_ONLY = ['nodejs/wishem/core/README.md', 'openspec/changes/9-x/tasks.md']

test('a package with only changed .md files needs one added changeset', () => {
  const none = make({
    files: { '.changeset/9-01-core.md': undefined, '.changeset/9-02-dependents.md': undefined },
    io: { changed: () => MD_ONLY, added: () => [] },
  })
  assert.equal(line(none, 'changesets'), 'FAIL changesets: no changeset for @t/core (.md only)')
})

test('one added changeset, even an empty one, covers a package with only changed .md files', () => {
  const some = make({
    files: { '.changeset/9-01-core.md': '---\n---\n\nDocs.\n', '.changeset/9-02-dependents.md': undefined },
    io: { changed: () => MD_ONLY, added: () => ['.changeset/9-01-core.md'] },
  })
  assert.equal(line(some, 'changesets'), 'PASS changesets')
})

test('fails when a changeset names a package that is not in the workspace', () => {
  const result = make({ files: { '.changeset/9-03-typo.md': changeset('@t/cor', '@t/cre', '@t/core') } })
  assert.equal(
    line(result, 'changesets'),
    'FAIL changesets: .changeset/9-03-typo.md names @t/cor, @t/cre, not in the workspace',
  )
  assert.equal(result.code, 1)
})

test('reports a name that is not in the workspace with a missing package', () => {
  const result = make({ files: { '.changeset/9-01-core.md': changeset('@t/cor') } })
  assert.equal(
    line(result, 'changesets'),
    'FAIL changesets: .changeset/9-01-core.md names @t/cor, not in the workspace; no changeset names @t/core (touched)',
  )
})

test('reads a changeset with double quotes and no quotes', () => {
  const text = '---\n"@t/core": minor\n@t/update: patch\n\'@t/app\': patch\n---\n'
  const result = make({ files: { '.changeset/9-01-core.md': text, '.changeset/9-02-dependents.md': undefined } })
  assert.equal(line(result, 'changesets'), 'PASS changesets')
})

test('fails without a receipt, and for a receipt that is not valid', () => {
  assert.match(gate(['9-x'], {}).output, /usage/)
  const result = make({ io: { verify: () => ({ code: 1, out: 'RECEIPT not valid: the part test of @t/app failed' }) } })
  assert.equal(line(result, 'receipt'), 'FAIL receipt: RECEIPT not valid: the part test of @t/app failed')
})

test('fails for a receipt that is narrowed by packages or by a base', () => {
  const out = 'RECEIPT valid: 2 parts\nNARROWED by --need build,typecheck,lint,test,ui --packages @t/core'
  assert.match(line(make({ io: { verify: () => ({ code: 0, out }) } }), 'receipt'), /^FAIL receipt: .*--packages/)
})

test('a receipt that is not needed passes', () => {
  const result = make({ io: { verify: () => ({ code: 3, out: 'RECEIPT not needed: only documents' }) } })
  assert.equal(line(result, 'receipt'), 'PASS receipt: not needed')
})

test('asks the receipt for build, typecheck, lint, test, and ui', () => {
  let seen
  make({
    io: {
      verify: (receipt, need) => {
        seen = [receipt, need]
        return { code: 0, out: 'RECEIPT valid' }
      },
    },
  })
  assert.deepEqual(seen, ['/r/abc.json', 'build,typecheck,lint,test,ui'])
})

test('fails for a guide step with no result line, and for a failed step', () => {
  const missing = make({
    files: { '.superpowers/guide-run.txt': `Commit: ${HEAD}\nStep 1: pass | ${proof(1)}\nStep 3: pass | ${proof(3)}` },
  })
  assert.equal(line(missing, 'guide'), 'FAIL guide: no result line for step 2')
  const failed = GUIDE.replace(/^Step 3: .*$/m, 'Step 3: fail | the page stays empty')
  const result = make({ files: { '.superpowers/guide-run.txt': failed } })
  assert.equal(line(result, 'guide'), 'FAIL guide: step 3 failed | the page stays empty')
  const none = make({ files: { '.superpowers/guide-run.txt': undefined } })
  assert.equal(line(none, 'guide'), 'FAIL guide: no .superpowers/guide-run.txt')
})

test('--guide sets another result file', () => {
  const result = make({
    files: { '.superpowers/guide-run.txt': undefined, '/x/g.txt': GUIDE },
    args: ['--guide', '/x/g.txt'],
  })
  assert.match(line(result, 'guide'), /^PASS guide/)
})

test('a guide run of an older commit counts only when the later commits change no code', () => {
  const files = { '.superpowers/guide-run.txt': GUIDE.replace(HEAD, OLD) }
  const docs = make({
    files,
    io: { changedSince: () => ['openspec/changes/9-x/design.md', '.changeset/9-01-core.md'] },
  })
  assert.match(line(docs, 'guide'), /^PASS guide/)
  const code = make({ files, io: { changedSince: () => ['nodejs/wishem/core/src/a.ts'] } })
  assert.equal(
    line(code, 'guide'),
    `FAIL guide: the run is of ${OLD.slice(0, 8)}, and nodejs/wishem/core/src/a.ts changed after it`,
  )
  const other = make({ files, io: { isAncestor: () => false } })
  assert.equal(line(other, 'guide'), `FAIL guide: the run is of ${OLD.slice(0, 8)}, which is not an ancestor of HEAD`)
  const bad = make({ files: { '.superpowers/guide-run.txt': 'Step 1: pass\nStep 2: pass\nStep 3: pass' } })
  assert.equal(line(bad, 'guide'), 'FAIL guide: no line "Commit: <sha>"')
})

test('a design with no test guide skips the guide check', () => {
  const result = make({
    files: {
      'openspec/changes/9-x/design.md': '# Design\n## Risks\n1. One.\n',
      '.superpowers/guide-run.txt': undefined,
    },
  })
  assert.equal(line(result, 'guide'), 'SKIP guide: design.md has no numbered step in "The test guide"')
  assert.equal(result.code, 0)
})

test('fails for a worktree that is not clean, and counts the failed checks', () => {
  const result = make({
    files: { 'openspec/changes/9-x/tasks.md': '- [ ] 1.1 x\n' },
    io: { status: () => ' M a.ts\n?? b.ts\n' },
  })
  assert.equal(line(result, 'git status'), 'FAIL git status: 2 files not committed')
  assert.equal(result.output.split('\n').at(-1), 'GATE fail: 2 checks')
})

test('it records the result for the head commit: pass', () => {
  assert.deepEqual(make().records, [
    { change: '9-x', commit: HEAD, result: 'pass', failed: 0, at: '2026-12-09T10:00:00.000Z', worktree: '/w/9-x' },
  ])
})
test('it records the result for the head commit: fail, with the number of failed checks', () => {
  const result = make({
    files: { 'openspec/changes/9-x/tasks.md': '- [ ] 1.1 Do it\n' },
    io: { status: () => ' M a\n' },
  })
  assert.equal(result.code, 1)
  assert.deepEqual(result.records, [
    { change: '9-x', commit: HEAD, result: 'fail', failed: 2, at: '2026-12-09T10:00:00.000Z', worktree: '/w/9-x' },
  ])
})
test('a usage fault records nothing', () => {
  const result = make({ argv: ['9-x'] })
  assert.equal(result.code, 2)
  assert.deepEqual(result.records, [])
})
test('a record that cannot be written gives a line before the result line, and the result stays', () => {
  const result = make({
    io: {
      record: () => {
        throw new Error('EACCES: no\naccess')
      },
    },
  })
  assert.equal(result.code, 0)
  assert.deepEqual(result.output.split('\n').slice(-2), [
    'NOTE gate record not written: EACCES: no access',
    'GATE pass',
  ])
})
test('writeRecord writes the newest record as gate.json and replaces the older record', () => {
  const file = join(fresh(), 'reports/9/gate.json')
  const record = { change: '9-x', commit: HEAD, result: 'fail', failed: 1, at: 'a', worktree: '/w' }
  writeRecord(record, file)
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), record)
  writeRecord({ ...record, result: 'pass', failed: 0 }, file)
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).result, 'pass')
})

const CHECK = join(import.meta.dirname, 'check-change.mjs')
const PIXI = '@thrashplay/wishem-pixi-page'
const SCRIPTS = { build: 'x', typecheck: 'x', lint: 'x', test: 'x', 'test:ui': 'x' }

/** Makes a git repository with one UI package and one changed spec. Returns its folder and the verify call of the gate. */
const makeRepo = () => {
  const dir = mkdtempSync(join(tmpdir(), 'rg-'))
  const repo = join(dir, 'repo')
  mkdirSync(join(repo, 'p', 'pixi', 'tests'), { recursive: true })
  writeFileSync(join(repo, 'pnpm-workspace.yaml'), 'packages:\n  - p/*\n')
  writeFileSync(join(repo, 'p', 'pixi', 'package.json'), JSON.stringify({ name: PIXI, scripts: SCRIPTS }))
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')))
  const git = (...args) => {
    const result = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], {
      cwd: repo,
      env,
      encoding: 'utf8',
    })
    assert.equal(result.status, 0, result.stderr)
    return result.stdout.trim()
  }
  git('init', '-q')
  git('add', '.')
  git('commit', '-qm', 'base', '--no-verify')
  git('update-ref', 'refs/remotes/origin/main', 'HEAD')
  writeFileSync(join(repo, 'p', 'pixi', 'tests', 'reconnect.spec.ts'), '')
  git('add', '.')
  git('commit', '-qm', 'spec', '--no-verify')
  const commit = git('rev-parse', 'HEAD')
  const tree = git('rev-parse', 'HEAD^{tree}')
  const part = (kind, command, extra = {}) => {
    const log = join(dir, `${kind}-${extra.id ?? kind}.log`)
    writeFileSync(log, kind)
    return {
      package: kind === 'build' || kind === 'typecheck' || kind === 'lint' ? '(group)' : PIXI,
      ...(kind === 'build' || kind === 'typecheck' || kind === 'lint' ? { packages: [PIXI] } : {}),
      id: kind,
      kind,
      command,
      log,
      logSha256: createHash('sha256').update(kind).digest('hex'),
      result: 'passed',
      cleanBefore: true,
      cleanAfter: true,
      ...extra,
    }
  }
  const base = ['build', 'typecheck', 'lint'].map((kind) => part(kind, commandFor(kind, [PIXI])))
  base.push(part('test', commandFor('test', PIXI)))
  const listPart = part('ui', [...commandFor('ui', PIXI), '--', 'tests/reconnect.spec.ts'], {
    id: 'ui-specs:g1of1',
    specs: ['tests/reconnect.spec.ts'],
  })
  const receipt = (parts) => {
    const path = join(dir, 'receipt.json')
    writeFileSync(path, JSON.stringify({ format: 3, commit, tree, packages: [PIXI], ui: {}, parts }))
    return path
  }
  const verify = (path, need) => {
    const result = spawnSync(process.execPath, [CHECK, 'verify', path, '--need', need], {
      cwd: repo,
      env: { ...env, WISHEM_STATE_DIR: join(dir, 'state') },
      encoding: 'utf8',
    })
    return { code: result.status ?? 1, out: `${result.stdout}${result.stderr}`.trim() }
  }
  return { dir, env, base, listPart, receipt, verify, commit }
}

test('the gate passes a receipt of the selected specs through the real verify', () => {
  const repo = makeRepo()
  try {
    const path = repo.receipt([...repo.base, repo.listPart])
    const result = make({ argv: ['9-x', '--receipt', path], io: { verify: repo.verify, head: () => repo.commit } })
    assert.equal(line(result, 'receipt'), 'PASS receipt')
  } finally {
    rmSync(repo.dir, { recursive: true, force: true })
  }
})

test('the gate fails a receipt that misses the UI part of the selection through the real verify', () => {
  const repo = makeRepo()
  try {
    const path = repo.receipt(repo.base)
    const result = make({ argv: ['9-x', '--receipt', path], io: { verify: repo.verify, head: () => repo.commit } })
    assert.match(
      line(result, 'receipt'),
      new RegExp(`^FAIL receipt: RECEIPT not valid: .*${PIXI}: part ui missing or not passed`),
    )
  } finally {
    rmSync(repo.dir, { recursive: true, force: true })
  }
})

const guideOf = (...stepLines) => ({ '.superpowers/guide-run.txt': [`Commit: ${HEAD}`, ...stepLines].join('\n') })
const guideLine = (result) => line(result, 'guide')
const withSteps = (first, ...more) =>
  guideOf(first, `Step 2: pass | ${proof(2)}`, `Step 3: pass | ${proof(3)}`, ...more)

test('a pass line or a changed line with no proof fails', () => {
  const pass = make({ files: withSteps('Step 1: pass') })
  assert.equal(guideLine(pass), 'FAIL guide: step 1 has no proof')
  const note = make({ files: withSteps('Step 1: pass | all fine') })
  assert.equal(guideLine(note), 'FAIL guide: step 1 has no proof')
  const changed = make({
    files: guideOf(`Step 1: pass | ${proof(1)}`, 'Step 2: changed | a new port', `Step 3: pass | ${proof(3)}`),
  })
  assert.equal(guideLine(changed), 'FAIL guide: step 2 has no proof')
})

test('a proof field with an empty path counts as no proof', () => {
  const result = make({ files: withSteps('Step 1: pass | proof:   | note') })
  assert.equal(guideLine(result), 'FAIL guide: step 1 has no proof')
})

test('a proof path that does not exist fails', () => {
  const result = make({ files: withSteps('Step 1: pass | proof: .superpowers/guide-proof/missing.log') })
  assert.equal(guideLine(result), 'FAIL guide: step 1 proof .superpowers/guide-proof/missing.log does not exist')
})

test('a proof file of 0 bytes fails', () => {
  const result = make({ files: { ...withSteps('Step 1: pass | proof: /e/empty.log'), '/e/empty.log': '' } })
  assert.equal(guideLine(result), 'FAIL guide: step 1 proof /e/empty.log is empty')
})

test('a fail line needs no proof and fails as a failed step', () => {
  const result = make({ files: withSteps('Step 1: fail | not run: no binary') })
  assert.equal(guideLine(result), 'FAIL guide: step 1 failed | not run: no binary')
  const withProof = make({ files: withSteps(`Step 1: fail | ${proof(1)} | exit code 1`) })
  assert.equal(guideLine(withProof), `FAIL guide: step 1 failed | ${proof(1)} | exit code 1`)
})

test('the proof field can follow the note, and the proof path can be absolute', () => {
  const after = make({ files: withSteps(`Step 1: changed | a new port | ${proof(1)}`) })
  assert.equal(guideLine(after), 'PASS guide: 3 steps, 1 changed')
  const absolute = make({ files: { ...withSteps('Step 1: pass | proof: /abs/p.png'), '/abs/p.png': 'png' } })
  assert.equal(guideLine(absolute), 'PASS guide: 3 steps, 0 changed')
})

test('fileSize gives the byte count of a file, and undefined for a folder or a missing path', () => {
  const dir = mkdtempSync(join(tmpdir(), 'review-gate-test-'))
  try {
    writeFileSync(join(dir, 'a.log'), 'abcd')
    mkdirSync(join(dir, 'sub'))
    assert.equal(fileSize(join(dir, 'a.log')), 4)
    assert.equal(fileSize(join(dir, 'sub')), undefined)
    assert.equal(fileSize(join(dir, 'none')), undefined)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

const FAST = ['9-x', '--fast']
const noReceipt = () => {
  throw new Error('verify ran')
}

test('--fast runs the four checks with no receipt, and records nothing', () => {
  const result = make({ argv: FAST, io: { verify: noReceipt } })
  assert.equal(result.code, 0)
  assert.deepEqual(result.output.split('\n'), [
    'PASS tasks',
    'PASS changesets',
    'PASS guide: 3 steps, 1 changed',
    'PASS git status',
    'FAST pass',
  ])
  assert.deepEqual(result.records, [])
})

test('--fast fails for each of its checks', () => {
  const cases = [
    ['tasks', { files: { 'openspec/changes/9-x/tasks.md': '- [ ] 1.1 x\n' } }],
    ['changesets', { files: { '.changeset/9-01-core.md': changeset('@t/other') } }],
    ['guide', { files: { '.superpowers/guide-run.txt': undefined } }],
    ['git status', { io: { status: () => ' M a\n' } }],
  ]
  for (const [name, over] of cases) {
    const result = make({ ...over, argv: FAST, io: { verify: noReceipt, ...over.io } })
    assert.equal(result.code, 1, name)
    assert.match(line(result, name), /^FAIL /)
    assert.equal(result.output.split('\n').at(-1), 'FAST fail: 1 check')
    assert.deepEqual(result.records, [])
  }
})

test('--fast takes --guide, and refuses --receipt and a second --fast', () => {
  const files = { '.superpowers/guide-run.txt': undefined, '/x/g.txt': GUIDE }
  assert.equal(make({ files, argv: [...FAST, '--guide', '/x/g.txt'] }).code, 0)
  assert.equal(make({ argv: [...FAST, '--receipt', '/r/abc.json'] }).code, 2)
  assert.equal(make({ argv: [...FAST, '--fast'] }).code, 2)
})

test('the command line with --fast stops with exit code 1 before a receipt exists', () => {
  const repo = makeRepo()
  try {
    mkdirSync(join(repo.dir, 'repo', 'openspec', 'changes', '9-x'), { recursive: true })
    writeFileSync(join(repo.dir, 'repo', 'openspec', 'changes', '9-x', 'proposal.md'), '# x\n')
    const result = spawnSync(process.execPath, [join(import.meta.dirname, 'review-gate.mjs'), '9-x', '--fast'], {
      cwd: join(repo.dir, 'repo'),
      env: { ...repo.env, WISHEM_STATE_DIR: join(repo.dir, 'state') },
      encoding: 'utf8',
      timeout: 30_000,
    })
    assert.equal(result.status, 1, result.stderr)
    assert.match(result.stdout, /^FAIL tasks: no openspec\/changes\/9-x\/tasks\.md$/m)
    assert.match(result.stdout, /\nFAST fail: \d+ checks\n$/)
    assert.equal(existsSync(join(repo.dir, 'state', 'reports')), false)
  } finally {
    rmSync(repo.dir, { recursive: true, force: true })
  }
})

test('the gate-runner role runs the fast checks before the test parts', () => {
  const role = readFileSync(join(import.meta.dirname, '..', 'flow', 'agents', 'gate-runner.md'), 'utf8')
  const fast = role.indexOf('review-gate.mjs <change> --fast')
  const run = role.indexOf('check-change.mjs run --ui')
  assert.ok(fast !== -1 && fast < run, `fast at ${fast}, run at ${run}`)
})
