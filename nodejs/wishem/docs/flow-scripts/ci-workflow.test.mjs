// Usage: node --test ci-workflow.test.mjs
// Checks the shape of `.github/workflows/ci.yaml`: the split jobs, their collector jobs, and the saves of the turbo cache.
// Checks that each Playwright project is in one part of the full run of `ui-sweep.yaml`.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const ROOT = join(import.meta.dirname, '../../../..')
const read = (path) => readFileSync(join(ROOT, path), 'utf8')
const CI = read('.github/workflows/ci.yaml')
const SWEEP = () => read('.github/workflows/ui-sweep.yaml')

/** The text of one job of the workflow, without the comment lines before the next job. */
const job = (id, CI = read('.github/workflows/ci.yaml')) => {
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

const APP_CONFIG = 'nodejs/wishem/workbench-app/playwright.config.ts'

/** The names of the projects of the text of a Playwright config. */
const projectNames = (config) =>
  config
    .slice(config.indexOf('projects: ['))
    .split('\n')
    .map((line) => /^ {6}name: '([^']+)',$/.exec(line)?.[1])
    .filter(Boolean)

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

test('the part lint runs this test, so a project with no entry in ci.yaml or in UI_MAP fails CI', () => {
  const text = job('check-part')
  const step = text.slice(
    text.lastIndexOf('- name', text.indexOf('ci-workflow.test.mjs')),
    text.indexOf('ci-workflow.test.mjs'),
  )
  assert.match(step, /if: \$\{\{ matrix\.part == 'lint' \}\}/)
  assert.match(text, /node --test [^\n]*nodejs\/wishem\/docs\/flow-scripts\/ci-workflow\.test\.mjs/)
})

const verdict = (select, result) => {
  const line = /^ {8}run: (.+)$/m.exec(job('ui-tests'))[1]
  return spawnSync('bash', ['-c', line], { env: { PATH: process.env.PATH, SELECT: select, RESULT: result } }).status
}

test('ui-tests passes for passed or skipped parts, and fails for a failed part or a failed selection', () => {
  const text = job('ui-tests')
  assert.match(text, /needs: \[ui-select, ui-part\]\n/)
  assert.match(text, /if: \$\{\{ always\(\) \}\}/)
  assert.match(text, /SELECT: \$\{\{ needs\.ui-select\.result \}\}/)
  assert.match(text, /RESULT: \$\{\{ needs\.ui-part\.result \}\}/)
  assert.equal(verdict('success', 'success'), 0)
  assert.equal(verdict('success', 'skipped'), 0)
  for (const result of ['failure', 'cancelled']) assert.notEqual(verdict('success', result), 0, result)
  for (const select of ['failure', 'cancelled', 'skipped']) assert.notEqual(verdict(select, 'skipped'), 0, select)
})

test('the UI jobs of ci.yaml run only the selection of ui-run.mjs', () => {
  assert.match(job('ui-select'), /ui-run\.mjs matrix --base "\$TURBO_SCM_BASE"/)
  const part = job('ui-part')
  assert.match(part, /if: \$\{\{ needs\.ui-select\.outputs\.parts != '\[\]' \}\}/)
  assert.match(part, /include: \$\{\{ fromJSON\(needs\.ui-select\.outputs\.parts\) \}\}/)
  assert.match(part, /ui-run\.mjs run "\$PACKAGE" \$FILES/)
  assert.doesNotMatch(CI, /turbo run test:ui/)
})

test('the scheduled workflow runs every 2 hours and on demand, with no permission at the top', () => {
  const text = SWEEP()
  assert.match(text, /cron: '\d+ \*\/2 \* \* \*'/)
  assert.match(text, /\n  workflow_dispatch:/)
  assert.match(text, /\npermissions: \{\}\n/)
  assert.doesNotMatch(text, /contents: write|id-token|secrets(\.|: inherit)/)
  assert.equal(text.match(/issues: write/g).length, 1)
  assert.match(job('report', text), /issues: write/)
})

test('the scheduled workflow skips a passed commit and files a bug for a failed run', () => {
  const text = SWEEP()
  assert.match(job('check', text), /ui-sweep\.mjs ci-check/)
  assert.match(job('ui-part', text), /if: \$\{\{ needs\.check\.outputs\.skip != 'true' \}\}/)
  assert.match(job('report', text), /needs: \[check, ui-part\]/)
  assert.match(job('report', text), /ui-sweep\.mjs ci-report/)
})

/** The text of one named step of a job of the scheduled workflow. */
const sweepStep = (id, name) => {
  const text = job(id, SWEEP())
  const start = text.indexOf(`- name: ${name}\n`)
  assert.ok(start !== -1, `the step ${name} exists`)
  return text.slice(start).split(/\n {6}- /)[0]
}

test('the test step of the full run keeps the exit code of the tests through tee', () => {
  const step = sweepStep('ui-part', 'Test')
  assert.match(step, /\| tee /)
  assert.match(step, /\n {8}shell: bash\n/)
})

test('a failed log download does not stop the bug of the full run', () => {
  assert.match(sweepStep('report', 'Download the logs of the failed parts'), /\n {8}continue-on-error: true\n/)
})

test('the report job of the scheduled workflow runs after a failed or cancelled part', () => {
  const condition = /^ {4}if: (.*)$/m.exec(job('report', SWEEP()))?.[1]
  assert.equal(
    condition,
    "${{ always() && !cancelled() && (contains(needs.*.result, 'failure') || contains(needs.*.result, 'cancelled')) }}",
  )
})

test('the full run has the parts style-guide, workbench-a, workbench-b, workbench-c, and other, with no affected filter', () => {
  const text = job('ui-part', SWEEP())
  assert.deepEqual([...matrix(text).keys()], ['style-guide', 'workbench-a', 'workbench-b', 'workbench-c', 'other'])
  assert.match(text, /turbo run test:ui --continue --log-order=stream \$PART_ARGS/)
  assert.doesNotMatch(text, /--affected/)
})

test('each project of workbench-app runs in exactly one part of the full run', () => {
  const projects = projectNames(read(APP_CONFIG))
  const parts = matrix(job('ui-part', SWEEP()))
  const selected = ['style-guide', 'workbench-a', 'workbench-b', 'workbench-c'].flatMap((part) =>
    flags(parts.get(part).args, 'project'),
  )
  assert.ok(projects.length > 40, 'the config lists the projects')
  assert.deepEqual(selected.sort(), projects.sort())
})

test('the parts workbench-b and workbench-c have a similar number of projects', () => {
  const parts = matrix(job('ui-part', SWEEP()))
  const b = flags(parts.get('workbench-b').args, 'project').length
  const c = flags(parts.get('workbench-c').args, 'project').length
  assert.ok(Math.abs(b - c) <= 2, `${String(b)} and ${String(c)} projects`)
})

test('only the part lint saves the turbo cache, with the key that publish and deploy restore', () => {
  for (const id of ['check-part', 'ui-part']) {
    const text = job(id)
    assert.doesNotMatch(text, /actions\/cache@/, `${id} has no combined cache step`)
    assert.match(text, /id: turbo-cache\n\s+uses: actions\/cache\/restore@/)
    assert.match(
      text,
      /key: turbo-\$\{\{ runner\.os \}\}-\$\{\{ github\.sha \}\}\n\s+restore-keys: turbo-\$\{\{ runner\.os \}\}-/,
    )
  }
  assert.equal((job('ui-part').match(/actions\/cache\/save@/g) ?? []).length, 0, 'ui-part saves no cache')
  const text = job('check-part')
  assert.equal(text.match(/actions\/cache\/save@/g).length, 1)
  const save = text.slice(text.lastIndexOf('- name', text.indexOf('actions/cache/save@')))
  assert.match(
    save,
    /if: \$\{\{ matrix\.part == 'lint' && always\(\) && steps\.turbo-cache\.outcome == 'success' && steps\.turbo-cache\.outputs\.cache-hit != 'true' \}\}/,
  )
  assert.match(save, /key: turbo-\$\{\{ runner\.os \}\}-\$\{\{ github\.sha \}\}/)
  for (const workflow of ['publish', 'deploy']) {
    assert.match(read(`.github/workflows/${workflow}.yaml`), /turbo-\$\{\{ runner\.os \}\}-\$\{\{ github\.sha \}\}/)
  }
})

test('the save of the cache is after the tasks of check-part', () => {
  const text = job('check-part')
  assert.ok(text.indexOf('actions/cache/save@') > text.indexOf('turbo run test --affected'))
})

test('each UI part job raises the limit of file watchers before the tests', () => {
  for (const [name, text] of [
    ['ci.yaml', CI],
    ['ui-sweep.yaml', SWEEP()],
  ]) {
    const part = job('ui-part', text)
    const step = part.indexOf('- name: Raise the limit of file watchers\n')
    assert.ok(step !== -1, `${name} has the step`)
    assert.match(
      part.slice(step),
      /sudo sysctl -w fs\.inotify\.max_user_watches=524288 fs\.inotify\.max_user_instances=1024/,
    )
    assert.ok(step < part.indexOf('Pull the Playwright image'), `${name}: the step is before the pull`)
  }
})
