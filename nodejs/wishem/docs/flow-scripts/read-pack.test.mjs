// Usage: node --test read-pack.test.mjs
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { readPack } from './read-pack.mjs'

const temps = []
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true })
})

const DESIGN = `# Design

## Context

Context text.

## Decisions

### D1. First decision

D1 text.

\`\`\`
## not a heading
\`\`\`

#### D1 detail

D1 detail text.

### D2. Second decision

D2 text.

### D10. Tenth decision

D10 text.

## Interfaces

Interfaces text.

### Sub interface

Sub text.

## The test guide

Guide text.

## Limits, risks

Limits text.

## Internal interfaces of \`host\`

Not in design.
`

const SPEC = `## ADDED Requirements

### Requirement: The alpha rule

The system SHALL alpha.

#### Scenario: Alpha one

- **WHEN** a
- **THEN** b

### Requirement: The beta rule

The system SHALL beta.

#### Scenario: Beta one

- **WHEN** c

## MODIFIED Requirements

### Requirement: The gamma rule

The system SHALL gamma.
`

const MAIN_SPEC = `## Requirements

### Requirement: Main only rule

Main text.

### Requirement: The alpha rule

OLD alpha text.
`

const tasks = (readLines) => `# Tasks

Rules.

## Task 1: First

Read: ${readLines[0]}

Files: a.

- [ ] 1.1 Do.

## Task 2a: Second

Read: ${readLines[1] ?? 'design.md D2'}

- [ ] 2.1 Do.

## Task 10: Tenth

Read: design.md D2

## Task 3: No read line

- [ ] 3.1 Do.

## Internal interfaces of \`host\`

Tasks-file section.

## Workflow follow-up

End.
`

const git = (repo, ...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' })

const makeRepo = ({ readLines = ['design.md D1'], files = {} } = {}) => {
  const repo = realpathSync(mkdtempSync(join(tmpdir(), 'read-pack-test-')))
  temps.push(repo)
  git(repo, 'init', '-q', '-b', 'main')
  git(repo, 'config', 'user.email', 't@example.com')
  git(repo, 'config', 'user.name', 't')
  git(repo, 'config', 'commit.gpgsign', 'false')
  const base = {
    'base.txt': 'base\n',
    'openspec/specs/wishem/a/alpha/spec.md': MAIN_SPEC,
    'openspec/specs/wishem/a/main-only/spec.md': MAIN_SPEC,
  }
  const change = {
    'openspec/changes/7-demo/proposal.md': '# Proposal\n\nWhy.\n',
    'openspec/changes/7-demo/design.md': DESIGN,
    'openspec/changes/7-demo/tasks.md': tasks(readLines),
    'openspec/changes/7-demo/specs/wishem/a/alpha/spec.md': SPEC,
    ...files,
  }
  const put = (set) => {
    for (const [name, text] of Object.entries(set)) {
      mkdirSync(join(repo, name, '..'), { recursive: true })
      writeFileSync(join(repo, name), text)
    }
  }
  put(base)
  git(repo, 'add', '-A')
  git(repo, 'commit', '-q', '-m', 'base')
  git(repo, 'update-ref', 'refs/remotes/origin/main', 'HEAD')
  put(change)
  git(repo, 'add', '-A')
  git(repo, 'commit', '-q', '-m', 'change')
  return repo
}
const run = (repo, argv) => readPack(argv, { cwd: repo })

test('prints the task section, with line numbers, to the next section', () => {
  const repo = makeRepo()
  const { output, code } = run(repo, ['7-demo', '--task', '1'])
  assert.equal(code, 0)
  assert.match(output, /==> openspec\/changes\/7-demo\/tasks\.md:5-11 \(Task 1\) <==/)
  assert.match(output, /## Task 1: First/)
  assert.match(output, /Files: a\./)
  assert.doesNotMatch(output, /Task 2a/)
})
test('task 1 does not print task 10', () => {
  const repo = makeRepo()
  const { output } = run(repo, ['7-demo', '--task', '1'])
  assert.doesNotMatch(output, /Task 10/)
  assert.match(run(repo, ['7-demo', '--task', '10']).output, /## Task 10: Tenth/)
})
test('a task name with a letter works', () => {
  const repo = makeRepo()
  const { output } = run(repo, ['7-demo', '--task', '2a'])
  assert.match(output, /## Task 2a: Second/)
})
test('a missing task is NOT FOUND, exit 1, and the diff stat still prints', () => {
  const repo = makeRepo()
  const { output, code } = run(repo, ['7-demo', '--task', '9'])
  assert.equal(code, 1)
  assert.match(output, /^NOT FOUND: task 9 in openspec\/changes\/7-demo\/tasks\.md$/m)
  assert.match(output, /diff stat/)
})
test('a task with no Read line prints a note and exits 1', () => {
  const repo = makeRepo()
  const { output, code } = run(repo, ['7-demo', '--task', '3'])
  assert.equal(code, 1)
  assert.match(output, /^NOTE: Task 3 has no Read: line$/m)
})
test('prints a D section with its sub sections, and ignores a heading in a code fence', () => {
  const repo = makeRepo({ readLines: ['design.md D1'] })
  const { output } = run(repo, ['7-demo', '--task', '1'])
  assert.match(output, /### D1\. First decision/)
  assert.match(output, /## not a heading/)
  assert.match(output, /D1 detail text\./)
  assert.doesNotMatch(output, /D2 text/)
  assert.doesNotMatch(output, /D10 text/)
})
test('prints a quoted section with its sub sections', () => {
  const repo = makeRepo({ readLines: ['design.md "Interfaces" (`x`: y), D2'] })
  const { output, code } = run(repo, ['7-demo', '--task', '1'])
  assert.equal(code, 0)
  assert.match(output, /Interfaces text\./)
  assert.match(output, /Sub text\./)
  assert.match(output, /D2 text\./)
  assert.doesNotMatch(output, /Guide text/)
})
test('a name inside a parenthesis does not become a section of its own', () => {
  const repo = makeRepo({ readLines: ['design.md D1 ("Not there" and "Context")'] })
  const { output, code } = run(repo, ['7-demo', '--task', '1'])
  assert.equal(code, 0)
  assert.doesNotMatch(output, /Context text/)
})
test('the words test guide name the section The test guide', () => {
  const repo = makeRepo({ readLines: ['design.md D1; test guide steps 5 to 8 (with 5a)'] })
  const { output } = run(repo, ['7-demo', '--task', '1'])
  assert.match(output, /Guide text\./)
})
test('a design section that does not exist is NOT FOUND and the rest prints', () => {
  const repo = makeRepo({ readLines: ['design.md D1, D9, "Nothing here", D2'] })
  const { output, code } = run(repo, ['7-demo', '--task', '1'])
  assert.equal(code, 1)
  assert.match(output, /^NOT FOUND: design\.md D9$/m)
  assert.match(output, /^NOT FOUND: design\.md "Nothing here"$/m)
  assert.match(output, /D1 text/)
  assert.match(output, /D2 text/)
})
test('names of this file print sections of tasks.md', () => {
  const repo = makeRepo({ readLines: ['design.md D1; "Internal interfaces of `host`" of this file'] })
  const { output, code } = run(repo, ['7-demo', '--task', '1'])
  assert.equal(code, 0)
  assert.match(output, /Tasks-file section\./)
  assert.doesNotMatch(output, /Not in design/)
})
test('a requirement name prints the requirement with its scenarios, from the delta spec first', () => {
  const repo = makeRepo({ readLines: ['spec `wishem/a/alpha` "The alpha rule"'] })
  const { output, code } = run(repo, ['7-demo', '--task', '1'])
  assert.equal(code, 0)
  assert.match(output, /The system SHALL alpha\./)
  assert.match(output, /Scenario: Alpha one/)
  assert.doesNotMatch(output, /OLD alpha/)
  assert.doesNotMatch(output, /beta/)
})
test('a requirement that only the main spec has is read from openspec/specs/', () => {
  const repo = makeRepo({ readLines: ['spec `wishem/a/alpha` "Main only rule"'] })
  const { output, code } = run(repo, ['7-demo', '--task', '1'])
  assert.equal(code, 0)
  assert.match(output, /openspec\/specs\/wishem\/a\/alpha\/spec\.md/)
  assert.match(output, /Main text\./)
})
test('a capability with no delta is read from openspec/specs/ (all)', () => {
  const repo = makeRepo({ readLines: ['spec `wishem/a/main-only` (all)'] })
  const { output, code } = run(repo, ['7-demo', '--task', '1'])
  assert.equal(code, 0)
  assert.match(output, /Main text\./)
  assert.match(output, /OLD alpha text\./)
})
test('a capability with a delta and no names prints the delta', () => {
  const repo = makeRepo({ readLines: ['specs `wishem/a/alpha` (all of the delta)'] })
  const { output } = run(repo, ['7-demo', '--task', '1'])
  assert.match(output, /The system SHALL beta\./)
  assert.match(output, /The system SHALL gamma\./)
  assert.doesNotMatch(output, /OLD alpha/)
})
test('quoted names after a capability, in a list, and in a parenthesis all select requirements', () => {
  const repo = makeRepo({
    readLines: [
      'spec `wishem/a/alpha` "The alpha rule", "The gamma rule"; spec `wishem/a/alpha` (scenarios "Beta one")',
    ],
  })
  const { output, code } = run(repo, ['7-demo', '--task', '1'])
  assert.equal(code, 0)
  assert.match(output, /SHALL alpha/)
  assert.match(output, /SHALL gamma/)
  assert.match(output, /SHALL beta/)
})
test('a name that is a scenario prints its requirement', () => {
  const repo = makeRepo({ readLines: ['spec `wishem/a/alpha` (scenario "Beta one")'] })
  const { output } = run(repo, ['7-demo', '--task', '1'])
  assert.match(output, /### Requirement: The beta rule/)
  assert.doesNotMatch(output, /SHALL alpha/)
})
test('a requirement or capability that does not exist is NOT FOUND, exit 1, and the rest prints', () => {
  const repo = makeRepo({
    readLines: ['spec `wishem/a/alpha` "No such rule", "The beta rule"; spec `wishem/zz/none` (all); design.md D2'],
  })
  const { output, code } = run(repo, ['7-demo', '--task', '1'])
  assert.equal(code, 1)
  assert.match(output, /^NOT FOUND: spec wishem\/a\/alpha "No such rule"$/m)
  assert.match(output, /^NOT FOUND: spec wishem\/zz\/none$/m)
  assert.match(output, /SHALL beta/)
  assert.match(output, /D2 text/)
})
test('a piece that the parser cannot place is NOT FOUND', () => {
  const repo = makeRepo({ readLines: ['design.md D1; something odd here'] })
  const { output, code } = run(repo, ['7-demo', '--task', '1'])
  assert.equal(code, 1)
  assert.match(output, /^NOT FOUND: .*something odd here/m)
})
test('design-record.md is listed as not read, not dropped', () => {
  const repo = makeRepo({ readLines: ['design.md D1; design-record.md "Bugs" only for a question'] })
  const { output, code } = run(repo, ['7-demo', '--task', '1'])
  assert.equal(code, 0)
  assert.match(output, /^SKIPPED: design-record\.md /m)
})
test('prints the diff stat against the merge base', () => {
  const repo = makeRepo()
  const { output } = run(repo, ['7-demo', '--task', '1'])
  assert.match(output, /diff stat against/)
  assert.match(output, /openspec\/changes\/7-demo\/design\.md/)
  assert.doesNotMatch(output, /base\.txt/)
})
test('the diff stat starts at the merge base, not at the tip of the base', () => {
  const repo = makeRepo()
  git(repo, 'switch', '-q', '-c', 'side', 'origin/main')
  writeFileSync(join(repo, 'later.txt'), 'later\n')
  git(repo, 'add', '-A')
  git(repo, 'commit', '-q', '-m', 'later')
  git(repo, 'switch', '-q', 'main')
  const { output } = run(repo, ['7-demo', '--task', '1', '--base', 'side'])
  assert.doesNotMatch(output, /later\.txt/)
  assert.match(output, /design\.md\s+\|/)
})
test('--base selects the base ref', () => {
  const repo = makeRepo()
  git(repo, 'branch', 'other', 'HEAD')
  const { output } = run(repo, ['7-demo', '--task', '1', '--base', 'other'])
  assert.doesNotMatch(output, /openspec\/changes\/7-demo\/design\.md\s+\|/)
  assert.match(output, /0 files changed|no changes/)
})
test('an unknown base ref is NOT FOUND with exit 1', () => {
  const repo = makeRepo()
  const { output, code } = run(repo, ['7-demo', '--task', '1', '--base', 'no-such-ref'])
  assert.equal(code, 1)
  assert.match(output, /^NOT FOUND: base ref no-such-ref$/m)
  assert.match(output, /SHALL|D1 text/)
})
test('without --task prints the proposal, the headings with line numbers, the requirement names, and the diff stat', () => {
  const repo = makeRepo()
  const { output, code } = run(repo, ['7-demo'])
  assert.equal(code, 0)
  assert.match(output, /# Proposal/)
  assert.match(output, /design\.md headings/)
  assert.match(output, /^ *3  ## Context$/m)
  assert.match(output, /^ *9  ### D1\. First decision$/m)
  assert.doesNotMatch(output, /not a heading$/m)
  assert.match(output, /tasks\.md headings/)
  assert.match(output, /Task 2a: Second/)
  assert.match(output, /wishem\/a\/alpha: The alpha rule; The beta rule; The gamma rule/)
  assert.match(output, /diff stat/)
  assert.doesNotMatch(output, /D1 text/)
})
test('a change in the archive is found by its name', () => {
  const repo = makeRepo()
  git(repo, 'mv', 'openspec/changes/7-demo', 'openspec/changes/2026-01-02-7-demo-archived')
  mkdirSync(join(repo, 'openspec/changes/archive'), { recursive: true })
  git(repo, 'mv', 'openspec/changes/2026-01-02-7-demo-archived', 'openspec/changes/archive/2026-01-02-7-demo')
  const { output, code } = run(repo, ['7-demo', '--task', '1'])
  assert.equal(code, 0)
  assert.match(output, /openspec\/changes\/archive\/2026-01-02-7-demo\/tasks\.md/)
  const full = run(repo, ['2026-01-02-7-demo', '--task', '1'])
  assert.equal(full.code, 0)
})
test('a change that does not exist is NOT FOUND with exit 1', () => {
  const repo = makeRepo()
  const { output, code } = run(repo, ['99-nope'])
  assert.equal(code, 1)
  assert.match(output, /^NOT FOUND: change 99-nope/m)
})
test('a change in the archive does not hide a change of the same name outside it', () => {
  const repo = makeRepo()
  mkdirSync(join(repo, 'openspec/changes/archive/2026-01-02-7-demo'), { recursive: true })
  writeFileSync(join(repo, 'openspec/changes/archive/2026-01-02-7-demo/tasks.md'), '# Tasks\n\n## Task 1: OLD\n')
  const { output } = run(repo, ['7-demo', '--task', '1'])
  assert.doesNotMatch(output, /OLD/)
})
test('an output over 40 KB is cut at a whole line, listed with arguments, and exits 3; later parts that fit print', () => {
  const big = `${Array.from({ length: 800 }, (_, i) => `filler line number ${i} ${'w'.repeat(60)}`).join('\n')}\n`
  const repo = makeRepo({
    readLines: ['design.md D1, "Big", "Big2", D2'],
    files: {
      'openspec/changes/7-demo/design.md': `${DESIGN}\n## Big\n\n${big}\n## Big2\n\n${big}\n## After\n\nAfter text.\n`,
    },
  })
  const { output, code } = run(repo, ['7-demo', '--task', '1'])
  assert.equal(code, 3)
  assert.ok(Buffer.byteLength(output) <= 40 * 1024)
  const cut =
    /^CUT: (openspec\/changes\/7-demo\/design\.md):\d+-\d+ \(Big\) after line (\d+); rest: \1:(\d+)-\d+$/m.exec(output)
  assert.ok(cut)
  assert.equal(Number(cut[3]), Number(cut[2]) + 1)
  assert.match(output, /^NOT PRINTED: .*\(Big2\); read: openspec\/changes\/7-demo\/design\.md:\d+-\d+$/m)
  assert.match(output, /^READ THE REST: node \S*read-many\.mjs \S+ \S+$/m)
  assert.match(output, /D2 text\./)
  assert.match(output, /==> diff stat against .* <==\n.*\|/)
  assert.match(output.trimEnd().split('\n').at(-1), /changed/)
})
test('NOT FOUND with a cut exits 1', () => {
  const big = `${Array.from({ length: 800 }, (_, i) => `filler line number ${i} ${'w'.repeat(60)}`).join('\n')}\n`
  const repo = makeRepo({
    readLines: ['design.md "Big", D9'],
    files: { 'openspec/changes/7-demo/design.md': `${DESIGN}\n## Big\n\n${big}` },
  })
  const { output, code } = run(repo, ['7-demo', '--task', '1'])
  assert.equal(code, 1)
  assert.match(output, /^CUT: /m)
  assert.match(output, /^NOT FOUND: design\.md D9$/m)
})
test('a bad argument prints the usage and exits 2', () => {
  const repo = makeRepo()
  for (const argv of [[], ['7-demo', '--task'], ['7-demo', '--wrong'], ['7-demo', 'extra']]) {
    const { output, code } = run(repo, argv)
    assert.equal(code, 2, argv.join(' '))
    assert.match(output, /^usage: /)
  }
})
test('the command line works', () => {
  const repo = makeRepo()
  const script = new URL('./read-pack.mjs', import.meta.url).pathname
  const out = execFileSync('node', [script, '7-demo', '--task', '1'], { cwd: repo, encoding: 'utf8' })
  assert.match(out, /## Task 1: First/)
})
test('commas in a parenthesis or in a quoted name do not split a reference', () => {
  const repo = makeRepo({ readLines: ['design.md "Interfaces" (a, b; c), "Limits, risks"'] })
  const { output, code } = run(repo, ['7-demo', '--task', '1'])
  assert.equal(code, 0)
  assert.match(output, /Interfaces text\./)
  assert.match(output, /Limits text\./)
})
test('a section that the line names twice prints once', () => {
  const repo = makeRepo({ readLines: ['design.md D2, D2, "Interfaces", "Interfaces"'] })
  const { output } = run(repo, ['7-demo', '--task', '1'])
  assert.equal(output.split('D2 text.').length, 2)
  assert.equal(output.split('Interfaces text.').length, 2)
})
test('names match without case when no name matches exactly', () => {
  const repo = makeRepo({ readLines: ['design.md "interfaces"; spec `wishem/a/alpha` "the ALPHA rule"'] })
  const { output, code } = run(repo, ['7-demo', '--task', '1'])
  assert.equal(code, 0)
  assert.match(output, /Interfaces text\./)
  assert.match(output, /SHALL alpha/)
})
test('task 1 is not task 10 when task 10 comes first', () => {
  const repo = makeRepo({
    files: { 'openspec/changes/7-demo/tasks.md': '# Tasks\n\n## Task 10: Tenth\n\nTEN\n\n## Task 1: First\n\nONE\n' },
  })
  const { output } = run(repo, ['7-demo', '--task', '1'])
  assert.match(output, /ONE/)
  assert.doesNotMatch(output, /TEN/)
})
test('the newest archive folder of the same change name wins', () => {
  const repo = makeRepo()
  for (const [date, text] of [
    ['2026-01-01', 'OLDER'],
    ['2026-02-01', 'NEWER'],
  ]) {
    mkdirSync(join(repo, `openspec/changes/archive/${date}-8-twice`), { recursive: true })
    writeFileSync(join(repo, `openspec/changes/archive/${date}-8-twice/tasks.md`), `# Tasks\n\n## Task 1: ${text}\n`)
  }
  const { output } = run(repo, ['8-twice', '--task', '1'])
  assert.match(output, /NEWER/)
  assert.doesNotMatch(output, /OLDER/)
})

const withDesign = (design, readLines) =>
  makeRepo({ readLines: [readLines], files: { 'openspec/changes/7-demo/design.md': design } })
const task1 = (repo) => run(repo, ['7-demo', '--task', '1'])
const withTasks = (task) =>
  makeRepo({
    files: {
      'openspec/changes/7-demo/tasks.md': `# Tasks\n\n## Task 1: First\n\n${task}\n\n## Task 2: Next\n\nNEXT\n`,
    },
  })

test('the continuation lines of a Read line are part of it, up to a blank line, a list item, or a heading', () => {
  const repo = withTasks('Read: design.md D1,\n  D2, "Interfaces"\n- [ ] 1.1 D10\n\nD10 again')
  const { output } = task1(repo)
  assert.match(output, /D1 text/)
  assert.match(output, /D2 text/)
  assert.match(output, /Interfaces text/)
  assert.doesNotMatch(output, /D10 text/)
})
test('each Read line of a task is read, with a bold, list, or lowercase form', () => {
  const repo = withTasks('**Read:** design.md D1\n\n- Read: design.md D2\n\nread: design.md "Interfaces"')
  const { output, code } = task1(repo)
  assert.equal(code, 0)
  assert.match(output, /D1 text/)
  assert.match(output, /D2 text/)
  assert.match(output, /Interfaces text/)
})
test('an empty Read line is a note and exits 1', () => {
  const { output, code } = task1(withTasks('Read:\n\ntext'))
  assert.equal(code, 1)
  assert.match(output, /^NOTE: Task 1 has an empty Read: line$/m)
})
const FENCED = (open, body, close) =>
  `# Design\n\n## Real\n\n${open}\n${body}\n${close}\n\nReal tail.\n\n## After\n\nAfter text.\n`
test('a ~~~ fence hides a heading and a ``` line inside it does not close it', () => {
  const repo = withDesign(FENCED('~~~', '```\n## fake one\n```\n## fake two', '~~~'), 'design.md "Real"')
  const { output } = task1(repo)
  assert.match(output, /## fake two/)
  assert.match(output, /Real tail\./)
  assert.doesNotMatch(output, /After text/)
})
test('a fence closes only with the same character, at least the same length, and no info text', () => {
  const repo = withDesign(FENCED('````', '```\n## fake one\n````js\n## fake two\n~~~~', '````'), 'design.md "Real"')
  const { output } = task1(repo)
  assert.match(output, /## fake two/)
  assert.match(output, /Real tail\./)
  assert.doesNotMatch(output, /After text/)
})
test('a heading inside an HTML comment is no heading', () => {
  const repo = withDesign(
    '# Design\n\n## Real\n\n<!--\n## hidden\n-->\n\nTail.\n\n## After\n\nAfter text.\n',
    'design.md "Real"',
  )
  const { output } = task1(repo)
  assert.match(output, /## hidden/)
  assert.match(output, /Tail\./)
  assert.doesNotMatch(output, /After text/)
})
test('the diff stat is last, has at most 60 file lines and the summary, and stays when the output is cut', () => {
  const files = Object.fromEntries(Array.from({ length: 80 }, (_, i) => [`many/f${i}.txt`, `${i}\n`]))
  const repo = makeRepo({ files })
  const { output } = task1(repo)
  const stat = output.slice(output.indexOf('==> diff stat'))
  const lines = stat.trimEnd().split('\n').slice(1)
  assert.ok(lines.length <= 63, String(lines.length))
  assert.match(stat, /\.\.\. and \d+ more files/)
  assert.match(lines.at(-1), /files? changed/)
  const big = `${Array.from({ length: 900 }, (_, i) => `row ${i} ${'w'.repeat(70)}`).join('\n')}\n`
  const cut = makeRepo({
    readLines: ['design.md "Big"'],
    files: { ...files, 'openspec/changes/7-demo/design.md': `${DESIGN}\n## Big\n\n${big}` },
  })
  const result = task1(cut)
  assert.equal(result.code, 3)
  assert.match(result.output.trimEnd().split('\n').at(-1), /files? changed/)
  assert.ok(Buffer.byteLength(result.output) <= 40 * 1024)
})
test('overlapping and equal ranges of one file print once and name all labels', () => {
  const repo = makeRepo({ readLines: ['design.md "Decisions", D1, D2, "Decisions"'] })
  const { output } = task1(repo)
  assert.equal(output.split('D1 text.').length, 2)
  assert.equal(output.split('D2 text.').length, 2)
  assert.match(output, /design\.md:\d+-\d+ \(Decisions; D1; D2\)/)
})
test('a section that overlaps the task section merges with it', () => {
  const repo = makeRepo({ readLines: ['"Task 1: First" of this file'] })
  const { output } = task1(repo)
  assert.equal(output.split('Files: a.').length, 2)
  assert.match(output, /tasks\.md:\d+-\d+ \(Task 1; Task 1: First\)/)
})
test('spec from "Name" prints from that requirement to the end of the spec', () => {
  const { output, code } = task1(makeRepo({ readLines: ['spec `wishem/a/alpha` (from "The beta rule")'] }))
  assert.equal(code, 0)
  assert.match(output, /SHALL beta/)
  assert.match(output, /SHALL gamma/)
  assert.doesNotMatch(output, /SHALL alpha/)
})
test('spec first <number> requirements and the last requirement print exactly these', () => {
  const first = task1(makeRepo({ readLines: ['spec `wishem/a/alpha` (the first two requirements)'] }))
  assert.match(first.output, /SHALL alpha/)
  assert.match(first.output, /SHALL beta/)
  assert.doesNotMatch(first.output, /SHALL gamma/)
  const one = task1(makeRepo({ readLines: ['spec `wishem/a/alpha` (the first 1 requirement)'] }))
  assert.doesNotMatch(one.output, /SHALL beta/)
  const last = task1(makeRepo({ readLines: ['spec `wishem/a/alpha` (the last requirement)'] }))
  assert.match(last.output, /SHALL gamma/)
  assert.doesNotMatch(last.output, /SHALL beta/)
  const many = task1(makeRepo({ readLines: ['spec `wishem/a/alpha` (the first ten requirements)'] }))
  assert.equal(many.code, 1)
  assert.match(many.output, /^NOT FOUND: spec wishem\/a\/alpha has 3 requirements, not 10$/m)
})
test('an unknown qualifier prints the whole section or spec and a WHOLE line', () => {
  const spec = task1(makeRepo({ readLines: ['spec `wishem/a/alpha` (the odd ones)'] }))
  assert.equal(spec.code, 0)
  assert.match(spec.output, /SHALL alpha/)
  assert.match(spec.output, /SHALL gamma/)
  assert.match(spec.output, /^WHOLE: spec wishem\/a\/alpha \(the qualifier "the odd ones" is not applied\)$/m)
  const design = task1(makeRepo({ readLines: ['design.md "Interfaces" (the first table), D2 (probes)'] }))
  assert.match(design.output, /Sub text\./)
  assert.match(design.output, /^WHOLE: design\.md "Interfaces" \(the qualifier "the first table" is not applied\)$/m)
  assert.match(design.output, /^WHOLE: design\.md D2 \(the qualifier "probes" is not applied\)$/m)
  const guide = task1(makeRepo({ readLines: ['design.md test guide steps 5 to 8 (with 5a)'] }))
  assert.match(
    guide.output,
    /^WHOLE: design\.md "The test guide" \(the qualifier "steps 5 to 8; with 5a" is not applied\)$/m,
  )
})
test('a known qualifier (all) prints no WHOLE line', () => {
  const { output } = task1(makeRepo({ readLines: ['design.md "The test guide" (all), D2'] }))
  assert.doesNotMatch(output, /^WHOLE:/m)
})
test('an exact name wins over a name that differs in case', () => {
  const repo = withDesign('# Design\n\n## Alpha\n\nUPPER\n\n## alpha\n\nlower\n', 'design.md "alpha"')
  const { output } = task1(repo)
  assert.match(output, /lower/)
  assert.doesNotMatch(output, /UPPER/)
})
test('the words test guide match in any case', () => {
  const { output } = task1(makeRepo({ readLines: ['design.md Test Guide steps 1 to 2'] }))
  assert.match(output, /Guide text\./)
})
test('the name archive is no change, even with an archive folder', () => {
  const repo = makeRepo()
  mkdirSync(join(repo, 'openspec/changes/archive/2026-01-01-1-x'), { recursive: true })
  writeFileSync(join(repo, 'openspec/changes/archive/2026-01-01-1-x/tasks.md'), '# T\n')
  const { output, code } = run(repo, ['archive'])
  assert.equal(code, 1)
  assert.match(output, /^NOT FOUND: change archive/m)
})
test('a section ends at a heading of its own depth or a smaller one, and keeps deeper headings', () => {
  const { output } = task1(makeRepo({ readLines: ['design.md D10, "Decisions"'] }))
  assert.match(output, /D1 detail text\./)
  const d10 = task1(makeRepo({ readLines: ['design.md D10'] })).output
  assert.match(d10, /D10 text/)
  assert.doesNotMatch(d10, /Interfaces text/)
})
test('a spec name with no capability before it is NOT FOUND, and the rest prints', () => {
  const { output, code } = task1(makeRepo({ readLines: ['design.md D1; spec "The alpha rule"'] }))
  assert.equal(code, 1)
  assert.match(output, /^NOT FOUND: the Read: line has a part that the script cannot place: /m)
  assert.match(output, /D1 text/)
})
test('an exact requirement name of the main spec wins over a name of the delta that differs in case', () => {
  const repo = makeRepo({
    readLines: ['spec `wishem/a/alpha` "The alpha rule"'],
    files: {
      'openspec/changes/7-demo/specs/wishem/a/alpha/spec.md':
        '## ADDED Requirements\n\n### Requirement: THE ALPHA RULE\n\nDELTA loose.\n',
    },
  })
  const { output } = task1(repo)
  assert.match(output, /OLD alpha text\./)
  assert.doesNotMatch(output, /DELTA loose/)
})
test('the close of a multi-line comment ends it, and a heading after it counts', () => {
  const repo = withDesign('# Design\n\n<!--\n## hidden\n-->\n## Visible\n\nVisible text.\n', 'design.md "Visible"')
  const { output, code } = task1(repo)
  assert.equal(code, 0)
  assert.match(output, /Visible text\./)
})
test('two identical one-line ranges print once', () => {
  const repo = withDesign('# Design\n\n## One\n## Two\n\nTwo text.\n', 'design.md "One", "One"')
  const { output } = task1(repo)
  assert.equal(output.match(/^ *3 {2}## One$/gm)?.length, 1)
  assert.match(output, /design\.md:3-3 \(One\)/)
})
test('adjacent Read lines are two reads, not one continued line', () => {
  const repo = withTasks('Read: design.md D1\nRead: spec `wishem/a/alpha` "The beta rule"')
  const { output, code } = task1(repo)
  assert.equal(code, 0)
  assert.match(output, /D1 text\./)
  assert.match(output, /SHALL beta/)
})
test('the diff stat keeps 61 lines whole and cuts 62 lines to 60 files, a count, and the summary', () => {
  const stat = (count) => {
    const files = Object.fromEntries(Array.from({ length: count - 4 }, (_, i) => [`many/f${i}.txt`, `${i}\n`]))
    const { output } = task1(makeRepo({ files }))
    return output.slice(output.indexOf('==> diff stat')).trimEnd().split('\n').slice(1)
  }
  const sixty = stat(60)
  assert.equal(sixty.length, 61)
  assert.doesNotMatch(sixty.join('\n'), /more files/)
  const sixtyOne = stat(61)
  assert.equal(sixtyOne.length, 62)
  assert.equal(sixtyOne[60], '... and 1 more files')
  assert.match(sixtyOne.at(-1), /61 files changed/)
})
test('names with from, first, or last print the union', () => {
  const read = (line) => task1(makeRepo({ readLines: [line] }))
  const named = read('spec `wishem/a/alpha` "The alpha rule" (from "The gamma rule")')
  assert.equal(named.code, 0)
  assert.match(named.output, /SHALL alpha/)
  assert.match(named.output, /SHALL gamma/)
  assert.doesNotMatch(named.output, /SHALL beta/)
  const last = read('spec `wishem/a/alpha` "The alpha rule" (the last requirement)')
  assert.match(last.output, /SHALL alpha/)
  assert.match(last.output, /SHALL gamma/)
  const first = read('spec `wishem/a/alpha` "The gamma rule" (the first 1 requirement)')
  assert.match(first.output, /SHALL alpha/)
  assert.match(first.output, /SHALL gamma/)
  assert.doesNotMatch(first.output, /SHALL beta/)
  const both = read('spec `wishem/a/alpha` (from "The gamma rule") (the first 1 requirement)')
  assert.match(both.output, /SHALL alpha/)
  assert.match(both.output, /SHALL gamma/)
  assert.doesNotMatch(both.output, /SHALL beta/)
})
test('text of a spec reference that no rule uses is a NOT APPLIED line and exit 1', () => {
  const { output, code } = task1(makeRepo({ readLines: ['spec `wishem/a/alpha` from "The beta rule" to the end'] }))
  assert.equal(code, 1)
  assert.match(output, /^NOT APPLIED: from to the end$/m)
  assert.match(output, /SHALL beta/)
  const known = task1(
    makeRepo({ readLines: ['spec `wishem/a/alpha` requirements "The beta rule" and scenario "Alpha one"'] }),
  )
  assert.equal(known.code, 0)
  assert.doesNotMatch(known.output, /NOT APPLIED/)
})
