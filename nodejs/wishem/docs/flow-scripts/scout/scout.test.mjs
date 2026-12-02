// Usage: node --test scout.test.mjs
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { checkQuote, cluster, formatPlaces, mergeRun, prepareRun, searchRun } from './scout.mjs'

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
const COMMIT = 'abcd1234ffff0000'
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
    { id: 'Q1', question: 'Where?', clusters: [{ file: 'src/a.ts', from: 4, lines: ['export const gamma = 3'] }] },
    { id: 'Q2', question: 'What?', clusters: [], notFound: 'rg -n zeta' },
  ])
  assert.equal(
    text,
    '## Q1 Where?\nsrc/a.ts:4\n  export const gamma = 3\n\n## Q2 What?\nnot found. last command: rg -n zeta\n',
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
    '## Q1 Where is gamma set?\ndocs/b.md:2\n  The gamma value is three.\nsrc/a.ts:4\n  export const gamma = 3\n  export const delta = 4\n',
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
