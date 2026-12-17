// Usage: node --test ui-run.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { test } from 'node:test'
import { discoverPackages } from './check-change.mjs'
import { main } from './ui-run.mjs'
import { allSpecs } from './ui-select.mjs'

const ROOT = join(import.meta.dirname, '../../../..')
const APP = '@thrashplay/wishem-workbench-app'
const PIXI = '@thrashplay/wishem-pixi-page'

/** A world with the packages of this repository, the diff `files`, and no real process. */
const world = (files, { status = 0, mergeBase = 'm0' } = {}) => {
  const calls = []
  const lines = []
  const outputs = []
  const io = {
    root: ROOT,
    packages: discoverPackages(ROOT),
    git: (args) => {
      calls.push(['git', ...args].join(' '))
      if (args[0] === 'merge-base') return { status: mergeBase ? 0 : 1, stdout: `${mergeBase}\n` }
      return { status: 0, stdout: files.join('\n') }
    },
    exec: (command, cwd) => {
      calls.push(`${cwd.slice(ROOT.length + 1) || '.'}$ ${command.join(' ')}`)
      return status
    },
    out: (line) => lines.push(line),
    output: (line) => outputs.push(line),
  }
  return { io, calls, lines, outputs }
}

const partsOf = (outputs) => JSON.parse(outputs.find((line) => line.startsWith('parts=')).slice('parts='.length))

test('matrix gives no part for a change of a file outside src/ and tests/', () => {
  const made = world(['nodejs/wishem/workbench-app/README.md'])
  assert.equal(main(['matrix', '--base', 'abc'], made.io), 0)
  assert.deepEqual(partsOf(made.outputs), [])
  assert.ok(made.calls.includes('git diff --name-only --no-renames m0 HEAD'))
})

test('matrix gives the parts of each spec of the package for a change of product source', () => {
  const made = world(['nodejs/wishem/pixi-page/src/main.tsx'])
  assert.equal(main(['matrix', '--base', 'abc'], made.io), 0)
  const parts = partsOf(made.outputs)
  const specs = allSpecs(ROOT, 'nodejs/wishem/pixi-page')
  assert.ok(specs.length > 0)
  assert.deepEqual(
    parts
      .map((part) => part.files)
      .join(' ')
      .split(' ')
      .sort(),
    specs,
  )
  assert.ok(parts.every((part) => part.package === PIXI && part.files.split(' ').length <= 7))
  assert.ok(made.lines.includes(`UI-RUN ${PIXI}: all (${specs.length} specs)`))
})

test('matrix gives the changed specs of each package, in parts of at most 7 files', () => {
  const names = ['agent-packages', 'agent-ring', 'asset-list', 'asset-select', 'bytes', 'code', 'gamepad', 'images']
  const app = names.map((name) => `nodejs/wishem/workbench-app/tests/${name}.guide.spec.ts`)
  const made = world([...app, 'nodejs/wishem/pixi-page/tests/reconnect.spec.ts'])
  assert.equal(main(['matrix', '--base', 'abc'], made.io), 0)
  const parts = partsOf(made.outputs)
  assert.deepEqual(
    parts.map((part) => [part.id, part.package, part.files.split(' ').length]),
    [
      ['wishem-pixi-page-1', PIXI, 1],
      ['wishem-workbench-app-1', APP, 7],
      ['wishem-workbench-app-2', APP, 1],
    ],
  )
})

test('matrix fails when the base has no merge base: no full run takes its place', () => {
  const made = world([], { mergeBase: '' })
  assert.equal(main(['matrix', '--base', 'abc'], made.io), 1)
  assert.deepEqual(made.outputs, [])
})

test('run of a Playwright package gives the files to turbo', () => {
  const made = world([])
  assert.equal(main(['run', PIXI, 'tests/reconnect.spec.ts'], made.io), 0)
  assert.deepEqual(made.calls, [`.$ pnpm exec turbo run test:ui --filter=${PIXI} -- tests/reconnect.spec.ts`])
})

test('matrix gives the style guide spec as 8 shard parts of its own, and no other part has it', () => {
  const made = world(['nodejs/wishem/workbench-app/src/App.tsx'])
  assert.equal(main(['matrix', '--base', 'abc'], made.io), 0)
  const parts = partsOf(made.outputs).filter((part) => part.package === APP)
  const guide = parts.filter((part) => part.files.includes('style-guide.spec.ts'))
  assert.deepEqual(
    guide.map((part) => [part.id, part.files]),
    Array.from({ length: 8 }, (_, at) => [
      `wishem-workbench-app-guide-${at + 1}`,
      `tests/style-guide.spec.ts --project=style-guide --fully-parallel --shard=${at + 1}/8`,
    ]),
  )
  const others = parts.filter((part) => !guide.includes(part)).flatMap((part) => part.files.split(' '))
  assert.deepEqual(
    others.sort(),
    allSpecs(ROOT, 'nodejs/wishem/workbench-app').filter((file) => file !== 'tests/style-guide.spec.ts'),
  )
  assert.ok(parts.every((part) => part.files.split(' ').filter((file) => file.endsWith('.ts')).length <= 7))
})

test('run of a style guide shard sets the variable that stops the e2e servers, in loose env mode', () => {
  const made = world([])
  const files = ['tests/style-guide.spec.ts', '--project=style-guide', '--fully-parallel', '--shard=2/8']
  assert.equal(main(['run', APP, ...files], made.io), 0)
  assert.deepEqual(made.calls, [
    `.$ env WISHEM_E2E_SERVERS=none pnpm exec turbo run test:ui --filter=${APP} --env-mode=loose -- ${files.join(' ')}`,
  ])
})

test('run of a node --test package builds, then runs the files in the package folder', () => {
  const made = world([])
  const name = '@thrashplay/wishem-product-build'
  assert.equal(main(['run', name, 'tests/godot.ui.test.ts'], made.io), 0)
  assert.deepEqual(made.calls, [
    `.$ pnpm exec turbo run build --filter=${name} --filter=@thrashplay/wishem-command`,
    'nodejs/wishem/product-build$ pnpm exec node --test --test-concurrency=1 tests/godot.ui.test.ts',
  ])
})

test('run stops at the first command that fails and gives its exit code', () => {
  const made = world([], { status: 3 })
  assert.equal(main(['run', '@thrashplay/wishem-bench', 'tests/frame-case.ui.test.ts'], made.io), 3)
  assert.equal(made.calls.length, 1)
})

test('run of a node --test package gives the exit code of a failed test step', () => {
  const made = world([])
  made.io.exec = (command) => (command.includes('build') ? 0 : 3)
  assert.equal(main(['run', '@thrashplay/wishem-bench', 'tests/frame-case.ui.test.ts'], made.io), 3)
})

test('run of a Playwright package gives the exit code of a failed test step', () => {
  assert.equal(main(['run', PIXI, 'tests/reconnect.spec.ts'], world([], { status: 3 }).io), 3)
})

test('matrix fails when git diff fails, and writes no part', () => {
  const made = world([])
  made.io.git = (args) => ({ status: args[0] === 'diff' ? 128 : 0, stdout: 'm0\n' })
  assert.equal(main(['matrix', '--base', 'abc'], made.io), 1)
  assert.deepEqual(made.outputs, [])
})

test('run of a package with no test:ui gives exit code 2 and runs nothing', () => {
  const made = world([])
  assert.equal(main(['run', '@thrashplay/wishem-command', 'tests/a.ui.test.ts'], made.io), 2)
  assert.deepEqual(made.calls, [])
})

/** Runs the script as a process, with a `pnpm` that is the shell text `body`. */
const cli = (t, body) => {
  const dir = mkdtempSync(join(tmpdir(), 'ui-run-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  writeFileSync(join(dir, 'pnpm'), `#!/bin/sh\n${body}\n`)
  chmodSync(join(dir, 'pnpm'), 0o755)
  const script = join(import.meta.dirname, 'ui-run.mjs')
  return spawnSync(process.execPath, [script, 'run', PIXI, 'tests/reconnect.spec.ts'], {
    env: { PATH: `${dir}${delimiter}${process.env.PATH}` },
    encoding: 'utf8',
    timeout: 20_000,
  }).status
}

test('the process exits with the code of a failed command', { timeout: 30_000 }, (t) => {
  assert.equal(cli(t, 'exit 3'), 3)
})

test('the process exits with 1 when a signal stops a command', { timeout: 30_000 }, (t) => {
  assert.equal(cli(t, 'kill -9 $$'), 1)
})

test('a usage error gives exit code 2', () => {
  assert.equal(main(['run', PIXI], world([]).io), 2)
  assert.equal(main(['matrix'], world([]).io), 2)
  assert.equal(main(['other'], world([]).io), 2)
})
