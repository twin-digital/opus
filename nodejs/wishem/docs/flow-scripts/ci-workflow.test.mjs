// Usage: node --test ci-workflow.test.mjs
// Checks the shape of `.github/workflows/ci.yaml`: the split jobs, their collector jobs, and the saves of the turbo cache.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const ROOT = join(import.meta.dirname, '../../../..')
const read = (path) => readFileSync(join(ROOT, path), 'utf8')
const CI = read('.github/workflows/ci.yaml')

/** The text of one job of the workflow, without the comment lines before the next job. */
const job = (id) => {
  const start = CI.indexOf(`\n  ${id}:\n`)
  assert.ok(start !== -1, `the job ${id} exists`)
  const rest = CI.slice(start + 1)
  const next = rest.slice(1).search(/\n {2}[a-z][\w-]*:\n/)
  return next === -1 ? rest : rest.slice(0, next + 1)
}

/** The entries of the matrix of a job: `part` to the value of each other key. Folded values become one line. */
const matrix = (text) => {
  const block = text.slice(text.indexOf('include:'), text.indexOf('\n    steps:'))
  const entries = new Map()
  for (const chunk of block.split(/\n\s+- (?=part:)/).slice(1)) {
    const lines = chunk.split('\n').filter((line) => !/^\s*#/.test(line))
    const entry = {}
    let key
    for (const line of lines) {
      const pair = /^\s*(?:- )?([\w-]+): ?(.*)$/.exec(line)
      if (pair && !line.startsWith('              ')) {
        key = pair[1]
        entry[key] = pair[2] === '>-' ? '' : pair[2]
      } else if (key) {
        entry[key] = `${entry[key]} ${line.trim()}`.trim()
      }
    }
    entries.set(entry.part, entry)
  }
  return entries
}

const flags = (text, name) => [...text.matchAll(new RegExp(`--${name}=(\\S+)`, 'g'))].map((match) => match[1])

const SLOW_PACKAGES = [
  '@thrashplay/wishem',
  '@thrashplay/wishem-art-judge',
  '@thrashplay/wishem-command',
  '@thrashplay/wishem-workbench-app',
]

test('lint-build-test collects the result of the parts of check-part, also when a part is skipped or cancelled', () => {
  const text = job('lint-build-test')
  assert.match(text, /needs: check-part\n/)
  assert.match(text, /if: \$\{\{ always\(\) \}\}/)
  assert.match(text, /run: test "\$RESULT" = success/)
  assert.match(text, /RESULT: \$\{\{ needs\.check-part\.result \}\}/)
  assert.doesNotMatch(text, /turbo run/)
})

test('check-part has the parts lint, test-slow, and test-other, and no part stops the others', () => {
  const text = job('check-part')
  assert.match(text, /fail-fast: false/)
  assert.deepEqual([...matrix(text).keys()], ['lint', 'test-slow', 'test-other'])
})

test('test-slow runs the 4 slow packages, and test-other runs each other package', () => {
  const parts = matrix(job('check-part'))
  assert.deepEqual(flags(parts.get('test-slow').args, 'filter').sort(), SLOW_PACKAGES)
  assert.deepEqual(
    flags(parts.get('test-other').args, 'filter')
      .map((name) => name.replace(/^!/, ''))
      .sort(),
    SLOW_PACKAGES,
  )
  assert.ok(flags(parts.get('test-other').args, 'filter').every((name) => name.startsWith('!')))
})

test('each part builds first with its filters, only the part lint lints, and each other part tests with 2 tasks at a time', () => {
  const text = job('check-part')
  const lint = text.indexOf('turbo run lint --affected')
  const test_ = text.indexOf('turbo run test --affected')
  const build = text.indexOf('turbo run build --affected $PART_ARGS')
  assert.ok(build !== -1 && build < lint && build < test_)
  assert.doesNotMatch(text.slice(text.lastIndexOf('- name', build), build), /if:/)
  assert.equal(text.match(/turbo run lint/g).length, 1)
  assert.equal(text.match(/turbo run build/g).length, 1)
  assert.equal(text.match(/turbo run test /g).length, 1)
  assert.match(text.slice(text.lastIndexOf('- name', lint)), /if: \$\{\{ matrix\.part == 'lint' \}\}/)
  assert.match(text.slice(text.lastIndexOf('- name', test_), test_), /if: \$\{\{ matrix\.part != 'lint' \}\}/)
  assert.match(text.slice(test_), /TURBO_CONCURRENCY: 2/)
})

test('the part lint saves the key that the publish workflow restores', () => {
  const text = job('check-part')
  assert.equal(matrix(text).get('lint').cache, 'turbo')
  assert.match(text, /key: \$\{\{ matrix\.cache \}\}-\$\{\{ runner\.os \}\}-\$\{\{ github\.sha \}\}/)
})

test('ui-tests collects the result of the parts of ui-part', () => {
  const text = job('ui-tests')
  assert.match(text, /needs: ui-part\n/)
  assert.match(text, /if: \$\{\{ always\(\) \}\}/)
  assert.match(text, /RESULT: \$\{\{ needs\.ui-part\.result \}\}/)
})

test('ui-part has the parts style-guide, workbench-a, workbench-b, and other', () => {
  assert.deepEqual([...matrix(job('ui-part')).keys()], ['style-guide', 'workbench-a', 'workbench-b', 'other'])
})

test('each project of workbench-app runs in exactly one part', () => {
  const config = read('nodejs/wishem/workbench-app/playwright.config.ts')
  const projects = config
    .slice(config.indexOf('projects: ['))
    .split('\n')
    .map((line) => /^ {6}name: '([^']+)',$/.exec(line)?.[1])
    .filter(Boolean)
  const parts = matrix(job('ui-part'))
  const selected = ['style-guide', 'workbench-a', 'workbench-b'].flatMap((part) =>
    flags(parts.get(part).args, 'project'),
  )
  assert.ok(projects.length > 40, 'the config lists the projects')
  assert.deepEqual(selected.sort(), projects.sort())
})

test('the two parts of the workbench have a similar number of projects', () => {
  const parts = matrix(job('ui-part'))
  const a = flags(parts.get('workbench-a').args, 'project').length
  const b = flags(parts.get('workbench-b').args, 'project').length
  assert.ok(Math.abs(a - b) <= 10, `${String(a)} and ${String(b)} projects`)
})

test('each turbo cache of the check parts and the UI parts saves also after a failure or a cancel', () => {
  for (const id of ['check-part', 'ui-part']) {
    const text = job(id)
    assert.doesNotMatch(text, /actions\/cache@/, `${id} has no combined cache step`)
    assert.match(text, /id: turbo-cache\n\s+uses: actions\/cache\/restore@/)
    const save = text.slice(text.indexOf('actions/cache/save@'))
    assert.ok(save.startsWith('actions/cache/save@'), `${id} saves the cache`)
    const condition = text.slice(
      text.lastIndexOf('- name', text.indexOf('actions/cache/save@')),
      text.indexOf('actions/cache/save@'),
    )
    assert.match(
      condition,
      /if: \$\{\{ always\(\) && steps\.turbo-cache\.outcome == 'success' && steps\.turbo-cache\.outputs\.cache-hit != 'true' \}\}/,
    )
  }
})

test('the save of the cache is the last step of check-part and of ui-part, after the tests', () => {
  for (const [id, last] of [
    ['check-part', 'turbo run test --affected'],
    ['ui-part', 'turbo run test:ui'],
  ]) {
    const text = job(id)
    assert.ok(text.indexOf('actions/cache/save@') > text.indexOf(last), `${id} saves after its tasks`)
  }
})
