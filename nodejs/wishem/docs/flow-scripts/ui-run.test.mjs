// Usage: node --test ui-run.test.mjs
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { test } from 'node:test'
import { discoverPackages } from './check-change.mjs'
import { main } from './ui-run.mjs'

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

test('matrix gives no part for a change of product source', () => {
  const made = world(['nodejs/wishem/workbench-app/src/main.tsx'])
  assert.equal(main(['matrix', '--base', 'abc'], made.io), 0)
  assert.deepEqual(partsOf(made.outputs), [])
  assert.ok(made.calls.includes('git diff --name-only --no-renames m0 HEAD'))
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

test('a usage error gives exit code 2', () => {
  assert.equal(main(['run', PIXI], world([]).io), 2)
  assert.equal(main(['matrix'], world([]).io), 2)
  assert.equal(main(['other'], world([]).io), 2)
})
