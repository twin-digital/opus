// Usage: node --test ci-workflow.test.mjs
// Checks the shape of `.github/workflows/ci.yaml`: the split jobs, their collector jobs, and the saves of the turbo cache.
// Checks that each Playwright project has its entry in `ci.yaml` and in `UI_MAP` of `ui-select.mjs`.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { SPEC_LEVEL, UI_MAP } from './ui-select.mjs'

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

/** The config of each spec-level package of `ui-select.mjs`. */
const CONFIGS = {
  '@thrashplay/wishem-workbench-app': 'nodejs/wishem/workbench-app/playwright.config.ts',
  '@thrashplay/wishem-pixi-page': 'nodejs/wishem/pixi-page/playwright.config.ts',
}

/** The names of the projects of the text of a Playwright config. */
const projectNames = (config) =>
  config
    .slice(config.indexOf('projects: ['))
    .split('\n')
    .map((line) => /^ {6}name: '([^']+)',$/.exec(line)?.[1])
    .filter(Boolean)

/** The projects of a config that no entry of the map names for the package. */
const unmapped = (config, name, map) =>
  projectNames(config).filter((project) => !map.some((entry) => entry.package === name && entry.name === project))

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
  const projects = projectNames(read(CONFIGS['@thrashplay/wishem-workbench-app']))
  const parts = matrix(job('ui-part'))
  const selected = ['style-guide', 'workbench-a', 'workbench-b'].flatMap((part) =>
    flags(parts.get(part).args, 'project'),
  )
  assert.ok(projects.length > 40, 'the config lists the projects')
  assert.deepEqual(selected.sort(), projects.sort())
})

test('a project with no UI_MAP entry for its package is found', () => {
  const config = "projects: [\n    {\n      name: 'mapped',\n    },\n    {\n      name: 'new-project',\n    },\n  ]"
  const map = [
    { package: 'a', name: 'mapped' },
    { package: 'b', name: 'new-project' },
  ]
  assert.deepEqual(unmapped(config, 'a', map), ['new-project'])
})

test('each Playwright project of each spec-level package has a UI_MAP entry', () => {
  assert.deepEqual(Object.keys(CONFIGS).sort(), [...SPEC_LEVEL].sort())
  for (const [name, path] of Object.entries(CONFIGS)) {
    const config = read(path)
    assert.ok(projectNames(config).length > 0, `${path} has no project`)
    const missing = unmapped(config, name, UI_MAP)
    assert.deepEqual(missing, [], `ui-select.mjs: no UI_MAP entry of ${name} for ${missing.join(', ')}`)
  }
})

test('the two parts of the workbench have a similar number of projects', () => {
  const parts = matrix(job('ui-part'))
  const a = flags(parts.get('workbench-a').args, 'project').length
  const b = flags(parts.get('workbench-b').args, 'project').length
  assert.ok(Math.abs(a - b) <= 10, `${String(a)} and ${String(b)} projects`)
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
