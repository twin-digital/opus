// Usage: node --test flow-copies.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { FLOW_SCRIPTS } from './copy-check.mjs'
import { findCopies, flowScriptsLine, listCopies } from './flow-copies.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const T = { timeout: 60000 }
const temps = []
const locked = []
after(() => {
  for (const dir of locked) chmodSync(dir, 0o755)
  for (const dir of temps) rmSync(dir, { recursive: true, force: true })
})

const tmp = (prefix) => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)))
  temps.push(dir)
  return dir
}
const at = (iso) => new Date(iso)
const put = (root, rel, iso) => {
  const file = join(root, rel)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, 'x\n')
  utimesSync(file, at(iso), at(iso))
}

let state
let mainB
let mainA
let old
before(() => {
  state = tmp('flow-copies-')
  mainB = join(state, 'flow-main-B', FLOW_SCRIPTS)
  mainA = join(state, 'flow-main-A', FLOW_SCRIPTS)
  old = join(state, 'main/tree/x/old')
  put(state, `flow-main-B/${FLOW_SCRIPTS}/land.mjs`, '2026-12-12T04:19:30Z')
  put(state, `flow-main-A/${FLOW_SCRIPTS}/land.mjs`, '2026-12-11T13:37:00Z')
  put(state, 'main/tree/x/old/after-merge.mjs', '2026-12-07T10:02:00Z')
  put(state, 'a/b/c/d/e/f/g/land.mjs', '2026-12-01T00:00:00Z') // depth 7: found
  put(state, 'a/b/c/d/e/f/g/h/land.mjs', '2026-12-01T00:00:00Z') // depth 8: not found
  put(state, 'scratch/node_modules/pkg/land.mjs', '2026-12-01T00:00:00Z')
  put(state, 'scratch/.git/land.mjs', '2026-12-01T00:00:00Z')
  symlinkSync('flow-main-B', join(state, 'flow-main'))
  symlinkSync(old, join(state, 'scratch/link'))
  if (process.getuid?.() !== 0) {
    put(state, 'locked/land.mjs', '2026-12-01T00:00:00Z')
    chmodSync(join(state, 'locked'), 0o000)
    locked.push(join(state, 'locked'))
  }
})

const g7 = () => join(state, 'a/b/c/d/e/f/g')
const fake = (states = {}) => {
  const calls = []
  const check = (dir, options) => {
    calls.push({ dir, options })
    const s = states[dir] ?? 'current'
    return {
      state: s,
      dir,
      changed: s === 'old' ? ['a.mjs'] : [],
      missing: [],
      error: s === 'unknown' ? 'boom' : undefined,
    }
  }
  return { check, calls }
}

test('findCopies gives the roles and finds only the right folders', T, () => {
  const copies = findCopies(state)
  const byPath = Object.fromEntries(copies.map((c) => [c.path, c.role]))
  assert.deepEqual(byPath, {
    [mainB]: 'flow-main',
    [mainA]: 'kept',
    [old]: 'other',
    [g7()]: 'other',
  })
  assert.equal(copies.find((c) => c.path === mainB).mtimeMs, at('2026-12-12T04:19:30Z').getTime())
  assert.equal(copies.find((c) => c.path === old).mtimeMs, at('2026-12-07T10:02:00Z').getTime())
})

test('findCopies adds a flow-main that points out of the state folder', T, () => {
  const out = tmp('flow-copies-out-')
  const real = join(out, FLOW_SCRIPTS)
  put(out, `${FLOW_SCRIPTS}/after-merge.mjs`, '2026-12-10T00:00:00Z')
  const s = tmp('flow-copies-link-')
  symlinkSync(out, join(s, 'flow-main'))
  assert.deepEqual(
    findCopies(s).map((c) => [c.path, c.role]),
    [[real, 'flow-main']],
  )
})

test('findCopies skips an unreadable folder', T, { skip: process.getuid?.() === 0 }, () => {
  assert.ok(!findCopies(state).some((c) => c.path.includes('locked')))
})

test('listCopies orders the lines and counts in the summary', T, () => {
  const { check } = fake({ [mainA]: 'old', [old]: 'old', [g7()]: 'current' })
  const lines = listCopies({ stateDir: state, check })
  assert.deepEqual(lines, [
    `flow-main current 2026-12-12T04:19Z ${mainB}`,
    `kept old 2026-12-11T13:37Z ${mainA}`,
    `other current 2026-12-01T00:00Z ${g7()}`,
    `other old 2026-12-07T10:02Z ${old}`,
    'flow-copies: 4 copies: flow-main current; 1 kept; 2 other (1 old)',
  ])
})

test('listCopies passes cwd to check and shows an unknown flow-main', T, () => {
  const { check, calls } = fake({ [mainB]: 'unknown' })
  const lines = listCopies({ stateDir: state, cwd: '/somewhere', check })
  assert.ok(calls.length > 0 && calls.every((c) => c.options.cwd === '/somewhere'))
  assert.match(lines[0], /^flow-main unknown /)
  assert.match(lines.at(-1), /flow-main unknown; 1 kept; 2 other \(0 old\)$/)
})

test('listCopies shows flow-main missing', T, () => {
  const s = tmp('flow-copies-nomain-')
  put(s, 'x/land.mjs', '2026-12-02T03:04:00Z')
  const lines = listCopies({ stateDir: s, check: fake().check })
  assert.deepEqual(lines, [
    `other current 2026-12-02T03:04Z ${join(s, 'x')}`,
    'flow-copies: 1 copies: flow-main missing; 0 kept; 1 other (0 old)',
  ])
})

const manyCopies = (count) => {
  const s = tmp('flow-copies-many-')
  put(s, `flow-main-B/${FLOW_SCRIPTS}/land.mjs`, '2026-12-12T04:19:30Z')
  symlinkSync('flow-main-B', join(s, 'flow-main'))
  for (let i = 0; i < count; i += 1) put(s, `scratch/c${String(i).padStart(3, '0')}/land.mjs`, '2026-12-01T00:00:00Z')
  return s
}

test('listCopies prints at most 10 lines: flow-main, the flagged copies, "... N more", the summary', T, () => {
  const s = manyCopies(30)
  const real = join(s, 'flow-main-B', FLOW_SCRIPTS)
  const states = Object.fromEntries(findCopies(s).map((c) => [c.path, c.path === real ? 'current' : 'old']))
  const lines = listCopies({ stateDir: s, check: fake(states).check })
  assert.ok(lines.length <= 10, `${lines.length} lines`)
  assert.match(lines[0], /^flow-main current /)
  assert.match(lines.at(-2), /^\.\.\. \d+ more: node .*flow-copies\.mjs --all$/)
  assert.equal(lines.at(-1), 'flow-copies: 31 copies: flow-main current; 0 kept; 30 other (30 old)')
  const more = Number(/^\.\.\. (\d+) more/.exec(lines.at(-2))[1])
  assert.equal(lines.length - 2 + more, 31)
})

test('listCopies puts the flagged copies before the current ones in the short list', T, () => {
  const s = manyCopies(30)
  const last = join(s, 'scratch', 'c029')
  const lines = listCopies({ stateDir: s, check: fake({ [last]: 'old' }).check })
  assert.ok(lines.some((l) => l.startsWith('other old ') && l.endsWith(last)))
})

test('listCopies with all gives one line for each copy', T, () => {
  const s = manyCopies(30)
  const lines = listCopies({ stateDir: s, check: fake().check, all: true })
  assert.equal(lines.length, 32)
})

test('flowScriptsLine for each state', T, () => {
  const tail = `; 2 other copies in the state folder: node ${mainB}/flow-copies.mjs`
  const head = `FLOW SCRIPTS: run each flow script from ${mainB} only (flow-main `
  const cur = fake()
  assert.equal(flowScriptsLine({ stateDir: state, cwd: '/c', check: cur.check }), `${head}current)${tail}`)
  assert.deepEqual(cur.calls, [{ dir: mainB, options: { cwd: '/c' } }])
  const oldLine = flowScriptsLine({ stateDir: state, check: fake({ [mainB]: 'old' }).check })
  assert.equal(
    oldLine,
    `${head}DIFFERS from origin/main: refresh it with node ${state}/flow-main/${FLOW_SCRIPTS}/refresh-flow-main.mjs)${tail}`,
  )
  const unk = flowScriptsLine({ stateDir: state, check: fake({ [mainB]: 'unknown' }).check })
  assert.equal(unk, `${head}unknown: boom)${tail}`)
})

test('flowScriptsLine throws with no flow-main', T, () => {
  const s = tmp('flow-copies-none-')
  assert.throws(() => flowScriptsLine({ stateDir: s, check: fake().check }), /flow-main/)
})

const cli = (args, env = {}) =>
  spawnSync(process.execPath, [join(here, 'flow-copies.mjs'), ...args], {
    cwd: tmpdir(),
    env: { ...process.env, ...env },
    encoding: 'utf8',
    timeout: 30000,
  })

test('CLI lists the copies, exit 0', T, () => {
  const run = cli([], { WISHEM_STATE_DIR: state })
  assert.equal(run.status, 0, run.stderr)
  const lines = run.stdout.trim().split('\n')
  assert.match(lines[0], new RegExp(`^flow-main \\S+ 2026-12-12T04:19Z ${mainB}$`))
  assert.match(lines.at(-1), /^flow-copies: 4 copies: flow-main \S+; 1 kept; 2 other \(\d+ old\)$/)
})

test('CLI --line prints the line, exit 0', T, () => {
  const run = cli(['--line'], { WISHEM_STATE_DIR: state })
  assert.equal(run.status, 0, run.stderr)
  assert.match(run.stdout, new RegExp(`^FLOW SCRIPTS: run each flow script from ${mainB} only \\(flow-main \\S`))
  assert.equal(run.stdout.trim().split('\n').length, 1)
})

test('CLI gives usage and exit 2 for a bad argument', T, () => {
  const run = cli(['--bad'], { WISHEM_STATE_DIR: state })
  assert.equal(run.status, 2)
  assert.match(run.stdout + run.stderr, /usage: node flow-copies\.mjs \[--line \| --all\]/)
})

test('CLI exits 1 with no state folder', T, () => {
  const run = cli([], { WISHEM_STATE_DIR: join(state, 'nope') })
  assert.equal(run.status, 1)
  assert.match(run.stderr, /flow-copies: the state folder .* does not exist/)
})

test('CLI with no option prints at most 10 lines and --all prints each copy', T, () => {
  const s = manyCopies(30)
  const short = cli([], { WISHEM_STATE_DIR: s })
  assert.equal(short.status, 0, short.stderr)
  assert.ok(short.stdout.trim().split('\n').length <= 10)
  const full = cli(['--all'], { WISHEM_STATE_DIR: s })
  assert.equal(full.status, 0, full.stderr)
  assert.equal(full.stdout.trim().split('\n').length, 32)
})
