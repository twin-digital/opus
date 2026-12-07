// Usage: node --test scout.test.mjs
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { checkQuote, cluster, formatPlaces, mergeRun, prepareRun, runnerLine, searchRun } from './scout.mjs'

const temps = []
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true })
})
const temp = () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'scout-test-')))
  temps.push(dir)
  return dir
}
const put = (root, name, text) => {
  mkdirSync(join(root, name, '..'), { recursive: true })
  writeFileSync(join(root, name), text)
}
const COMMIT = 'abcd1234ffff0000abcd1234ffff0000abcd1234'
const SRC = [
  'export const alpha = 1',
  'export const beta = 2',
  '',
  'export const gamma = 3',
  'export const delta = 4',
].join('\n')

// A fixture: snapshot of a commit and a run folder with one question.
const fixture = () => {
  const root = temp()
  const snapRoot = join(root, 'snap')
  put(snapRoot, `${COMMIT.slice(0, 8)}/src/a.ts`, SRC + '\n')
  put(snapRoot, `${COMMIT.slice(0, 8)}/docs/b.md`, '# Notes\nThe gamma value is three.\n')
  const run = join(root, 'run')
  put(
    run,
    'questions.json',
    JSON.stringify([
      { id: 'Q1', question: 'Where is gamma set?', hints: { identifiers: ['gamma'], kinds: ['source'] } },
    ]),
  )
  return { root, snapRoot, run }
}

test('checkQuote accepts an exact quote and ignores edge spaces', () => {
  const lines = SRC.split('\n')
  assert.equal(checkQuote(lines, { line: 2, quote: 'export const beta = 2' }), true)
  assert.equal(checkQuote(lines, { line: 4, quote: '  export const gamma = 3  \nexport const delta = 4' }), true)
})

test('checkQuote rejects a changed character, a wrong line, an ellipsis, and a long quote', () => {
  const lines = SRC.split('\n')
  assert.equal(checkQuote(lines, { line: 2, quote: 'export const beta = 3' }), false)
  assert.equal(checkQuote(lines, { line: 3, quote: 'export const beta = 2' }), false)
  assert.equal(checkQuote(lines, { line: 1, quote: 'export const alpha = 1\n...' }), false)
  assert.equal(checkQuote(lines, { line: 1, quote: 'export const alpha = 1\n…\nexport const gamma = 3' }), false)
  assert.equal(checkQuote(lines, { line: 1, quote: 'a\nb\nc\nd' }), false)
  assert.equal(checkQuote(lines, { line: 0, quote: 'export const alpha = 1' }), false)
  assert.equal(checkQuote(lines, { line: 1, quote: '' }), false)
})

test('cluster joins places of one file within 3 lines and keeps the others apart', () => {
  const out = cluster([
    { file: 'a.ts', from: 10, to: 11 },
    { file: 'a.ts', from: 14, to: 14 },
    { file: 'a.ts', from: 18, to: 18 },
    { file: 'b.ts', from: 11, to: 11 },
  ])
  assert.deepEqual(
    out.map((c) => [c.file, c.from, c.to]),
    [
      ['a.ts', 10, 14],
      ['a.ts', 18, 18],
      ['b.ts', 11, 11],
    ],
  )
})

test('formatPlaces writes groups, places with quotes, and not found questions', () => {
  const text = formatPlaces([
    {
      id: 'Q1',
      question: 'Where?',
      clusters: [{ file: 'src/a.ts', from: 4, to: 4, lines: ['export const gamma = 3'] }],
    },
    { id: 'Q2', question: 'What?', clusters: [], notFound: 'rg -n zeta' },
  ])
  assert.equal(
    text,
    '## Q1 Where?\nsrc/a.ts:4-4\n  export const gamma = 3\n\n## Q2 What?\nnot found. last command: rg -n zeta\n',
  )
})

test('search writes hits, index, map lines, and map hits for a fixture', () => {
  const { snapRoot, run } = fixture()
  writeFileSync(join(run, 'terms.json'), JSON.stringify({ Q1: ['gamma', 'no such term', 're:delta\\s*='] }))
  writeFileSync(join(run, 'run.json'), JSON.stringify({ commit: COMMIT }))
  searchRun(run, { snapRoot })
  const hits = readFileSync(join(run, 'hits-Q1.txt'), 'utf8')
  assert.match(hits, /^## Q1 abcd1234/m)
  assert.match(hits, /^src\/a\.ts:4: export const gamma = 3$/m)
  assert.match(hits, /^src\/a\.ts:5: export const delta = 4$/m)
  assert.match(hits, /^docs\/b\.md:2: The gamma value is three\.$/m)
  assert.match(hits, /^# term "no such term": 0 hits$/m)
  const index = readFileSync(join(run, 'index-Q1.txt'), 'utf8')
  assert.match(index, /^src\/a\.ts \| terms 2: gamma, re:delta\\s\*= \| hits 2 \| lines 4,5$/m)
  assert.ok(existsSync(join(run, 'map-lines.txt')))
  const mapHits = readFileSync(join(run, 'hits-map.txt'), 'utf8')
  assert.match(mapHits, /^## Q1 abcd1234/m)
  assert.match(mapHits, /^src\/a\.ts:4:.*gamma/m)
})

test('merge drops bad quotes, clusters places, and writes places.txt', () => {
  const { snapRoot, run } = fixture()
  writeFileSync(join(run, 'run.json'), JSON.stringify({ commit: COMMIT }))
  writeFileSync(
    join(run, 'answers-4-Q1.json'),
    JSON.stringify([
      {
        id: 'Q1',
        places: [
          { file: 'src/a.ts', line: 4, quote: 'export const gamma = 3' },
          { file: 'src/a.ts', line: 1, quote: 'export const alpha = 9' },
          { file: 'docs/b.md', line: 2, quote: 'The gamma value is three.' },
        ],
      },
    ]),
  )
  writeFileSync(
    join(run, 'answers-map.json'),
    JSON.stringify([{ id: 'Q1', places: [{ file: './src/a.ts', line: 5, quote: 'export const delta = 4' }] }]),
  )
  const counts = mergeRun(run, { snapRoot })
  assert.deepEqual(counts, { places: 2, dropped: 1, notFound: 0 })
  assert.equal(
    readFileSync(join(run, 'places.txt'), 'utf8'),
    '## Q1 Where is gamma set?\ndocs/b.md:2-2\n  The gamma value is three.\nsrc/a.ts:4-5\n  export const gamma = 3\n  export const delta = 4\n',
  )
})

test('merge reports a not found question with its command', () => {
  const { snapRoot, run } = fixture()
  writeFileSync(join(run, 'run.json'), JSON.stringify({ commit: COMMIT }))
  writeFileSync(
    join(run, 'answers-4-Q1.json'),
    JSON.stringify([{ id: 'Q1', notFound: { command: 'grep -rn zeta .' } }]),
  )
  const counts = mergeRun(run, { snapRoot })
  assert.deepEqual(counts, { places: 0, dropped: 0, notFound: 1 })
  assert.match(readFileSync(join(run, 'places.txt'), 'utf8'), /not found\. last command: grep -rn zeta \./)
})

test('prepare archives a commit, reuses a snapshot, and writes the batch files', () => {
  const { root, snapRoot, run } = fixture()
  const repo = join(root, 'repo')
  put(repo, 'x.txt', 'hello\n')
  const git = (...a) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...a], {
      cwd: repo,
      encoding: 'utf8',
    })
  git('init', '-q', '-b', 'main')
  git('add', 'x.txt')
  git('commit', '-q', '-m', 'one')
  const sha = git('rev-parse', 'HEAD').trim()
  prepareRun(run, { commit: sha, snapRoot, repo })
  const snap = join(snapRoot, sha.slice(0, 8))
  assert.equal(readFileSync(join(snap, 'x.txt'), 'utf8'), 'hello\n')
  writeFileSync(join(snap, 'marker.txt'), 'kept')
  prepareRun(run, { commit: sha, snapRoot, repo })
  assert.equal(readFileSync(join(snap, 'marker.txt'), 'utf8'), 'kept')
  const terms = JSON.parse(readFileSync(join(run, 'batch-terms.json'), 'utf8'))
  assert.equal(terms.files.terms, join(run, 'terms.json'))
  assert.equal(terms.questions[0].commit, sha)
  const judge = JSON.parse(readFileSync(join(run, 'batch-judge-Q1.json'), 'utf8'))
  assert.equal(judge.files.hits, join(run, 'hits-Q1.txt'))
  assert.equal(judge.files.index, join(run, 'index-Q1.txt'))
  assert.equal(judge.files.answers, join(run, 'answers-4-Q1.json'))
  assert.equal(judge.questions[0].snapshot, snap)
  const mapJudge = JSON.parse(readFileSync(join(run, 'batch-judge-map.json'), 'utf8'))
  assert.equal(mapJudge.files.answers, join(run, 'answers-map.json'))
  assert.equal(mapJudge.questions.length, 1)
  assert.throws(() => prepareRun(join(root, 'none'), { commit: sha, snapRoot, repo }), /questions\.json/)
})

const TEN = Array.from({ length: 10 }, (_, i) => `line ${i + 1}`).join('\n') + '\n'

test('checkQuote accepts 3 lines and rejects 4 lines that match the file', () => {
  const lines = TEN.split('\n')
  assert.equal(checkQuote(lines, { line: 1, quote: 'line 1\nline 2\nline 3' }), true)
  assert.equal(checkQuote(lines, { line: 1, quote: 'line 1\nline 2\nline 3\nline 4' }), false)
})

test('cluster sorts unsorted places and files', () => {
  const out = cluster([
    { file: 'b.ts', from: 5, to: 5 },
    { file: 'a.ts', from: 20, to: 20 },
    { file: 'a.ts', from: 10, to: 10 },
  ])
  assert.deepEqual(
    out.map((c) => [c.file, c.from]),
    [
      ['a.ts', 10],
      ['a.ts', 20],
      ['b.ts', 5],
    ],
  )
  const joined = cluster([
    { file: 'a.ts', from: 14, to: 14 },
    { file: 'a.ts', from: 10, to: 11 },
  ])
  assert.deepEqual(
    joined.map((c) => [c.from, c.to]),
    [[10, 14]],
  )
})

test('merge uses the end line of a multi-line quote, drops a path outside the snapshot, and marks cut text', () => {
  const { snapRoot, run } = fixture()
  put(snapRoot, `${COMMIT.slice(0, 8)}/src/ten.txt`, TEN)
  put(snapRoot, 'outside.txt', 'secret\n')
  writeFileSync(join(run, 'run.json'), JSON.stringify({ commit: COMMIT }))
  writeFileSync(
    join(run, 'answers-4-Q1.json'),
    JSON.stringify([
      {
        id: 'Q1',
        places: [
          { file: 'src/ten.txt', line: 1, quote: 'line 1\nline 2' },
          { file: 'src/ten.txt', line: 5, quote: 'line 5' },
          { file: '../outside.txt', line: 1, quote: 'secret' },
        ],
      },
    ]),
  )
  const counts = mergeRun(run, { snapRoot })
  assert.deepEqual(counts, { places: 1, dropped: 1, notFound: 0 })
  assert.equal(
    readFileSync(join(run, 'places.txt'), 'utf8'),
    '## Q1 Where is gamma set?\nsrc/ten.txt:1-5\n  line 1\n  line 2\n  line 3\n  line 4\n  line 5\n',
  )
  writeFileSync(
    join(run, 'answers-4-Q1.json'),
    JSON.stringify([
      {
        id: 'Q1',
        places: Array.from({ length: 10 }, (_, i) => ({ file: 'src/ten.txt', line: i + 1, quote: `line ${i + 1}` })),
      },
    ]),
  )
  mergeRun(run, { snapRoot })
  const text = readFileSync(join(run, 'places.txt'), 'utf8')
  assert.match(text, /^src\/ten\.txt:1-10$/m)
  assert.match(text, /^ {2}line 8\n {2}\.\.\.\n$/m)
  assert.doesNotMatch(text, /line 9/)
})

test('search and merge use the commit of run.json and throw when its snapshot is missing', () => {
  const { snapRoot, run } = fixture()
  writeFileSync(join(run, 'terms.json'), JSON.stringify({ Q1: ['gamma'] }))
  writeFileSync(join(run, 'run.json'), JSON.stringify({ commit: COMMIT }))
  writeFileSync(
    join(run, 'questions.json'),
    JSON.stringify([{ id: 'Q1', question: 'Where?', commit: 'deadbeef00000000' }]),
  )
  searchRun(run, { snapRoot })
  assert.match(readFileSync(join(run, 'hits-Q1.txt'), 'utf8'), /^## Q1 abcd1234$/m)
  mergeRun(run, { snapRoot })
  writeFileSync(join(run, 'run.json'), JSON.stringify({ commit: 'feedface' + COMMIT.slice(8) }))
  assert.throws(() => searchRun(run, { snapRoot }), /missing snapshot/)
  assert.throws(() => mergeRun(run, { snapRoot }), /missing snapshot/)
})

test('search rejects a term list that is not a list of strings', () => {
  const { snapRoot, run } = fixture()
  writeFileSync(join(run, 'run.json'), JSON.stringify({ commit: COMMIT }))
  writeFileSync(join(run, 'terms.json'), JSON.stringify({ Q1: 'gamma' }))
  assert.throws(() => searchRun(run, { snapRoot }), /list of strings/)
  writeFileSync(join(run, 'terms.json'), JSON.stringify({ Q1: [1] }))
  assert.throws(() => searchRun(run, { snapRoot }), /list of strings/)
})

test('index ranks a file with an archive path last', () => {
  const { snapRoot, run } = fixture()
  put(snapRoot, `${COMMIT.slice(0, 8)}/openspec/changes/archive/old/gamma.md`, 'gamma delta\ngamma delta\n')
  writeFileSync(join(run, 'terms.json'), JSON.stringify({ Q1: ['gamma', 'delta'] }))
  writeFileSync(join(run, 'run.json'), JSON.stringify({ commit: COMMIT }))
  searchRun(run, { snapRoot })
  const rows = readFileSync(join(run, 'index-Q1.txt'), 'utf8').trim().split('\n').slice(1)
  assert.match(rows[0], /^src\/a\.ts \|/)
  assert.match(rows.at(-1), /^openspec\/changes\/archive\/old\/gamma\.md \|/)
})

test('runner gives one sonnet prompt with the run, the commit, and the subject', () => {
  const line = runnerLine('/state/scout/1015-plan', { commit: COMMIT, subject: '1015' })
  assert.equal(line.split('\n').length, 1)
  assert.match(line, /^\[sonnet\] #1015 scout runner: Follow .*briefs\/runner\.txt\. /)
  assert.match(line, new RegExp(`Run folder: /state/scout/1015-plan\\. Commit: ${COMMIT}\\. Subject: 1015\\.`))
  assert.throws(() => runnerLine('/state/scout/x', { commit: COMMIT }), /needs --commit and --subject/)
  assert.throws(() => runnerLine('/state/scout/x', { subject: '1015' }), /needs --commit and --subject/)
})

test('the runner brief names each step of the scout and the model of each child', () => {
  const brief = readFileSync(join(import.meta.dirname, 'briefs', 'runner.txt'), 'utf8')
  for (const step of ['questions.txt', 'scout.mjs prepare', 'scout.mjs search', 'scout.mjs briefs', 'scout.mjs merge'])
    assert.ok(brief.includes(step), step)
  assert.match(brief, /model haiku/)
  assert.match(brief, /places=<n>/)
})

test('prepare resolves a ref to a 40-character sha and rejects a bad commit', () => {
  const { root, snapRoot, run } = fixture()
  const repo = join(root, 'repo')
  put(repo, 'x.txt', 'hello\n')
  const git = (...a) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...a], {
      cwd: repo,
      encoding: 'utf8',
    })
  git('init', '-q', '-b', 'main')
  git('add', 'x.txt')
  git('commit', '-q', '-m', 'one')
  const sha = git('rev-parse', 'HEAD').trim()
  prepareRun(run, { commit: 'main', snapRoot, repo })
  assert.equal(JSON.parse(readFileSync(join(run, 'run.json'), 'utf8')).commit, sha)
  assert.ok(existsSync(join(snapRoot, sha.slice(0, 8), 'x.txt')))
  assert.throws(() => prepareRun(run, { commit: '--output=x', snapRoot, repo }), /bad --commit/)
  assert.throws(() => prepareRun(run, { commit: 'nope', snapRoot, repo }), /is no commit/)
})
