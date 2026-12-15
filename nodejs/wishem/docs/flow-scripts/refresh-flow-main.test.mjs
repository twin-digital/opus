// Usage: node --test refresh-flow-main.test.mjs
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, beforeEach, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { refreshFlowMain } from './refresh-flow-main.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const script = join(here, 'refresh-flow-main.mjs')
const SCRIPTS = 'nodejs/wishem/docs/flow-scripts'
const AGENTS = 'nodejs/wishem/docs/flow/agents'
const T = { timeout: 60000 }
// The control change posts nothing.
process.env.WISHEM_NO_GITHUB = '1'
const temps = []
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true })
})

const tmp = (prefix) => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)))
  temps.push(dir)
  return dir
}
const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' }
const git = (cwd, ...args) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], {
    cwd,
    env,
    encoding: 'utf8',
    timeout: 30000,
  }).trim()
const put = (root, rel, text) => {
  mkdirSync(dirname(join(root, rel)), { recursive: true })
  writeFileSync(join(root, rel), text)
}
const commit = (clone, files, message) => {
  for (const [rel, text] of Object.entries(files)) put(clone, rel, text)
  git(clone, 'add', '-A')
  git(clone, 'commit', '-q', '-m', message)
  git(clone, 'push', '-q', 'origin', 'HEAD:main')
}

const OK_AGENTS = 'process.exit(0)\n'
const BAD_AGENTS = 'console.error("agents broken")\nprocess.exit(1)\n'
const OK_DISPATCH = `import { readFileSync } from 'node:fs'
export const loadRules = (f) => {
  const r = JSON.parse(readFileSync(f, 'utf8'))
  if (!Array.isArray(r)) throw new Error('hook rules: row 1: bad')
  return r
}
`

let clone
let state
beforeEach(() => {
  const root = tmp('refresh-flow-main-')
  const origin = join(root, 'origin.git')
  clone = join(root, 'clone')
  state = join(root, 'state')
  mkdirSync(state)
  const limits = { caps: { total: 9 }, stops: { anonPct: 87 }, pace: { weekEnd: '2026-12-13T00:00Z' } }
  put(state, 'control/limits.json', JSON.stringify(limits))
  git(root, 'init', '-q', '--bare', '-b', 'main', origin)
  git(root, 'clone', '-q', origin, clone)
  git(clone, 'checkout', '-q', '-b', 'main')
  const files = {
    [`${SCRIPTS}/agents.mjs`]: OK_AGENTS,
    [`${SCRIPTS}/hook-dispatch.mjs`]: OK_DISPATCH,
    [`${SCRIPTS}/hook-rules.json`]: '[]\n',
    [`${AGENTS}/lead.md`]: 'v1\n',
    'other.txt': 'x\n',
  }
  commit(clone, files, 'one')
})

const folders = () => readdirSync(state).filter((n) => n.startsWith('flow-main-'))
const target = () => readlinkSync(join(state, 'flow-main'))
const changes = () => {
  const log = join(state, 'control', 'changes.log')
  return existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : []
}
const head = () => git(clone, 'rev-parse', '--short=9', 'origin/main')

test('first run: the link, the files of the new folder, one output line', T, () => {
  const { output, code } = refreshFlowMain({ stateDir: state, cwd: clone })
  assert.equal(code, 0, output)
  const name = target()
  assert.match(name, /^flow-main-\d{8}T\d{6}\d{9}Z$/)
  assert.equal(output, `refresh-flow-main: flow-main -> ${name} (removed 0)`)
  assert.equal(readFileSync(join(state, 'flow-main', AGENTS, 'lead.md'), 'utf8'), 'v1\n')
  assert.ok(existsSync(join(state, 'flow-main', SCRIPTS, 'agents.mjs')))
  assert.equal(readFileSync(join(state, 'flow-main', SCRIPTS, 'commit.txt'), 'utf8'), `${head()}\n`)
  assert.equal(existsSync(join(state, 'flow-main', 'other.txt')), false)
  assert.deepEqual(readdirSync(state).sort(), ['control', 'flow-main', name, 'flow-repo.txt'])
})

test('second run after a new commit: the link moves and the previous target stays', T, () => {
  refreshFlowMain({ stateDir: state, cwd: clone })
  const first = target()
  commit(clone, { [`${AGENTS}/lead.md`]: 'v2\n' }, 'two')
  const { output, code } = refreshFlowMain({ stateDir: state, cwd: clone })
  assert.equal(code, 0, output)
  const second = target()
  assert.notEqual(second, first)
  assert.ok(second > first)
  assert.equal(readFileSync(join(state, 'flow-main', AGENTS, 'lead.md'), 'utf8'), 'v2\n')
  assert.equal(readFileSync(join(state, first, AGENTS, 'lead.md'), 'utf8'), 'v1\n')
  assert.deepEqual(folders().sort(), [first, second])
})

test('retention: the new, the previous, and the 3 newest older folders stay', T, () => {
  const names = [1, 2, 3, 4, 5, 6].map((n) => `flow-main-2026010${n}T000000000000000Z`)
  for (const name of names) put(state, `${name}/marker`, name)
  symlinkSync(names[0], join(state, 'flow-main'))
  const { output, code } = refreshFlowMain({ stateDir: state, cwd: clone })
  assert.equal(code, 0, output)
  const fresh = target()
  assert.match(output, /\(removed 2\)$/)
  assert.deepEqual(folders().sort(), [names[0], names[3], names[4], names[5], fresh].sort())
})

test('retention removes only folders with a stamp name that sort below the new one', T, () => {
  const old = ['flow-main-20260101T000000000000000Z', 'flow-main-20260102T000000000000000Z']
  const newer = [1, 2, 3, 4, 5].map((n) => `flow-main-299901${String(n).padStart(2, '0')}T000000000000000Z`)
  const other = ['flow-main-0backup', 'flow-main-backup', 'flow-main-20260103T000000000000000Z.bak']
  for (const name of [...old, ...newer, ...other]) put(state, `${name}/marker`, name)
  symlinkSync('flow-main-backup', join(state, 'flow-main-0symlink.bak'))
  put(state, 'flow-main-20260103T000000000000000Z.tar', 'file')
  symlinkSync(old[0], join(state, 'flow-main'))
  const { output, code } = refreshFlowMain({ stateDir: state, cwd: clone })
  assert.equal(code, 0, output)
  assert.match(output, /\(removed 0\)$/)
  const names = readdirSync(state)
  const expected = [...old, ...newer, ...other, 'flow-main-0symlink.bak', 'flow-main-20260103T000000000000000Z.tar']
  for (const name of expected) assert.ok(names.includes(name), `${name} is removed`)
})

test('retention does not remove the live target of flow-main when a newer folder is the target', T, () => {
  const live = 'flow-main-29990101T000000000000000Z'
  put(state, `${live}/marker`, live)
  symlinkSync(live, join(state, 'flow-main'))
  const { code } = refreshFlowMain({ stateDir: state, cwd: clone })
  assert.equal(code, 0)
  assert.ok(existsSync(join(state, live, 'marker')))
})

test('a failing agents.mjs: FAILED, exit 1, flow-main and the folders as before', T, () => {
  refreshFlowMain({ stateDir: state, cwd: clone })
  const before = target()
  commit(clone, { [`${SCRIPTS}/agents.mjs`]: BAD_AGENTS }, 'bad')
  const { output, code } = refreshFlowMain({ stateDir: state, cwd: clone })
  assert.equal(code, 1)
  assert.match(output, /^refresh-flow-main: FAILED: .+; flow-main is not changed$/)
  assert.equal(output.split('\n').length, 1)
  assert.equal(changes().length, 1)
  assert.equal(target(), before)
  assert.deepEqual(folders(), [before])
  assert.equal(existsSync(join(state, 'flow-main.tmp')), false)
  assert.equal(existsSync(join(state, 'flow-main.tar')), false)
})

test('a bad hook-rules.json: FAILED, exit 1, flow-main and the folders as before', T, () => {
  refreshFlowMain({ stateDir: state, cwd: clone })
  const before = target()
  commit(clone, { [`${SCRIPTS}/hook-rules.json`]: '{}\n' }, 'bad rules')
  const { output, code } = refreshFlowMain({ stateDir: state, cwd: clone })
  assert.equal(code, 1, output)
  assert.equal(output, 'refresh-flow-main: FAILED: hook rules: row 1: bad; flow-main is not changed')
  assert.equal(changes().length, 1)
  assert.equal(target(), before)
  assert.deepEqual(folders(), [before])
})

test('a failing fetch: FAILED, exit 1, no new folder', T, () => {
  git(clone, 'remote', 'set-url', 'origin', join(state, 'no-such-origin.git'))
  const { output, code } = refreshFlowMain({ stateDir: state, cwd: clone })
  assert.equal(code, 1)
  assert.match(output, /^refresh-flow-main: FAILED: .+; flow-main is not changed$/)
  assert.deepEqual(readdirSync(state), ['control'])
  assert.deepEqual(changes(), [])
})

test('the CLI from a subfolder of the repository', T, () => {
  mkdirSync(join(clone, 'nodejs', 'wishem'), { recursive: true })
  const result = spawnSync('node', [script], {
    cwd: join(clone, 'nodejs', 'wishem'),
    env: { ...env, WISHEM_STATE_DIR: state },
    encoding: 'utf8',
    timeout: 30000,
  })
  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.stdout.trim(), `refresh-flow-main: flow-main -> ${target()} (removed 0)`)
})

test('no state folder: exit 1', T, () => {
  const result = spawnSync('node', [script], {
    cwd: clone,
    env: { ...env, WISHEM_STATE_DIR: join(state, 'missing') },
    encoding: 'utf8',
    timeout: 30000,
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /^refresh-flow-main: the state folder .* does not exist/)
})

test('a refresh uses its own tmp and tar names and keeps those of another refresh', T, () => {
  put(state, 'flow-main.tmp', 'other')
  put(state, 'flow-main.tar', 'other')
  const { code } = refreshFlowMain({ stateDir: state, cwd: clone })
  assert.equal(code, 0)
  assert.equal(readFileSync(join(state, 'flow-main.tmp'), 'utf8'), 'other')
  assert.equal(readFileSync(join(state, 'flow-main.tar'), 'utf8'), 'other')
  assert.deepEqual(
    readdirSync(state).filter((n) => /^flow-main-\d.*\.(tmp|tar)$/.test(n)),
    [],
  )
})

test('the CLI from the state folder uses the repository of WISHEM_REPO_DIR', T, () => {
  const result = spawnSync('node', [script], {
    cwd: state,
    env: { ...env, WISHEM_STATE_DIR: state, WISHEM_REPO_DIR: clone },
    encoding: 'utf8',
    timeout: 30000,
  })
  assert.equal(result.status, 0, result.stdout + result.stderr)
  assert.equal(result.stdout.trim(), `refresh-flow-main: flow-main -> ${target()} (removed 0)`)
})

test('a refresh that succeeded writes one control change with the folder and the commit', T, () => {
  const { code, output } = refreshFlowMain({ stateDir: state, cwd: clone })
  assert.equal(code, 0, output)
  assert.equal(changes().length, 1)
  const what = `flow-main refreshed to origin/main ${head()} (${target()})`
  assert.ok(changes()[0].endsWith(` lead: ${what}`), changes()[0])
  const [pending] = readdirSync(join(state, 'control', 'pending-notes'))
  assert.ok(readFileSync(join(state, 'control', 'pending-notes', pending), 'utf8').endsWith(`(lead): ${what}`))
})

test('a control change that fails: the refresh stays, exit 0, and the line says so', T, () => {
  put(state, 'control/limits.json', 'not JSON')
  const { code, output } = refreshFlowMain({ stateDir: state, cwd: clone })
  assert.equal(code, 0, output)
  assert.ok(
    output.startsWith(`refresh-flow-main: flow-main -> ${target()} (removed 0); control change NOT written: `),
    output,
  )
  assert.equal(output.split('\n').length, 1)
  assert.deepEqual(changes(), [])
})

const fromState = () => {
  const bare = { ...env, WISHEM_STATE_DIR: state }
  delete bare.WISHEM_REPO_DIR
  return spawnSync('node', [script], { cwd: state, env: bare, encoding: 'utf8', timeout: 30000 })
}

test('the CLI from the state folder uses the repository of the last refresh that succeeded', T, () => {
  refreshFlowMain({ stateDir: state, cwd: clone })
  assert.equal(readFileSync(join(state, 'flow-repo.txt'), 'utf8').trim(), clone)
  const result = fromState()
  assert.equal(result.status, 0, result.stdout + result.stderr)
  assert.equal(result.stdout.trim(), `refresh-flow-main: flow-main -> ${target()} (removed 0)`)
  assert.equal(changes().length, 2)
})

test('the CLI from the state folder with no repository source: FAILED, exit 1, no control change', T, () => {
  const result = fromState()
  assert.equal(result.status, 1, result.stdout + result.stderr)
  assert.equal(
    result.stdout.trim(),
    'refresh-flow-main: FAILED: no repository: run it from the repository or set WISHEM_REPO_DIR; flow-main is not changed',
  )
  assert.deepEqual(changes(), [])
  assert.deepEqual(readdirSync(state), ['control'])
})

test('a refresh from a worktree saves the main checkout, which stays after the worktree is removed', T, () => {
  const worktree = join(dirname(clone), 'wt')
  git(clone, 'worktree', 'add', '-q', '--detach', worktree)
  const first = refreshFlowMain({ stateDir: state, cwd: worktree })
  assert.equal(first.code, 0, first.output)
  assert.equal(readFileSync(join(state, 'flow-repo.txt'), 'utf8').trim(), clone)
  git(clone, 'worktree', 'remove', worktree)
  const result = fromState()
  assert.equal(result.status, 0, result.stdout + result.stderr)
})

test(
  'a failed write of flow-repo.txt: the refresh stays, the control change is written, and the line says so',
  T,
  () => {
    mkdirSync(join(state, 'flow-repo.txt'))
    const { code, output } = refreshFlowMain({ stateDir: state, cwd: clone })
    assert.equal(code, 0, output)
    assert.ok(
      output.startsWith(`refresh-flow-main: flow-main -> ${target()} (removed 0); flow-repo.txt NOT written: `),
      output,
    )
    assert.equal(output.split('\n').length, 1)
    assert.equal(changes().length, 1)
  },
)

const STAMPS = [1, 2, 3, 4, 5].map((n) => `flow-main-2026010${n}T000000000000000Z`)

test('retention keeps a folder that a live process holds, and removes one of a process that ended', T, () => {
  for (const name of STAMPS) put(state, `${name}/marker`, name)
  const ended = spawnSync('node', ['-e', ''], { timeout: 30000 }).pid
  put(state, `${STAMPS[0]}/.held/${process.pid}`, '')
  put(state, `${STAMPS[1]}/.held/${ended}`, '')
  const { output, code } = refreshFlowMain({ stateDir: state, cwd: clone })
  assert.equal(code, 0, output)
  assert.match(output, /\(removed 1\)$/)
  assert.deepEqual(folders().sort(), [STAMPS[0], ...STAMPS.slice(2), target()].sort())
})

test('a script that runs from a stamped folder holds the folder until it ends', T, () => {
  const folder = join(state, STAMPS[0])
  put(folder, `${SCRIPTS}/main-guard.mjs`, readFileSync(join(here, 'main-guard.mjs'), 'utf8'))
  put(
    folder,
    `${SCRIPTS}/probe.mjs`,
    `import { readdirSync } from 'node:fs'
import { isMain } from './main-guard.mjs'
if (isMain(import.meta.url)) console.log(process.pid, readdirSync(${JSON.stringify(join(folder, '.held'))}).join())
`,
  )
  symlinkSync(STAMPS[0], join(state, 'flow-main'))
  const result = spawnSync('node', [join(state, 'flow-main', SCRIPTS, 'probe.mjs')], {
    encoding: 'utf8',
    timeout: 30000,
  })
  assert.equal(result.status, 0, result.stderr)
  const [pid, held] = result.stdout.trim().split(' ')
  assert.equal(held, pid)
  assert.deepEqual(readdirSync(join(folder, '.held')), [])
})

const DOCS = join(here, '..')

/**
 * Returns the documents of `nodejs/wishem/docs` that a flow script or a flow document names. A script can name a
 * document by its file name only, so the folders `flow` and `flow-scripts` are searched too.
 */
const namedDocuments = () => {
  const sources = [
    ...readdirSync(here)
      .filter((n) => n.endsWith('.mjs') && !n.endsWith('.test.mjs'))
      .map((n) => join(here, n)),
    ...readdirSync(join(DOCS, 'flow'))
      .filter((n) => n.endsWith('.md'))
      .map((n) => join(DOCS, 'flow', n)),
    join(DOCS, 'autonomous-flow.md'),
  ]
  const found = new Set()
  for (const file of sources) {
    for (const [token] of readFileSync(file, 'utf8').matchAll(/[\w./-]+\.md\b/g)) {
      const name = token.replace(/^(\.\/)?(nodejs\/wishem\/)?(docs\/)?/, '')
      for (const rel of [name, `flow/${name}`, `flow-scripts/${name}`]) {
        if (!rel.startsWith('.') && !rel.startsWith('/') && existsSync(join(DOCS, rel))) found.add(join(rel))
      }
    }
  }
  return [...found].sort()
}

test('the copy has each document that a flow script or a flow document names', T, () => {
  cpSync(DOCS, join(clone, 'nodejs/wishem/docs'), {
    recursive: true,
    // The fixture keeps its own stub scripts.
    filter: (source) => source === here || !source.startsWith(`${here}/`) || source.endsWith('.md'),
  })
  commit(clone, {}, 'real documents')
  const { output, code } = refreshFlowMain({ stateDir: state, cwd: clone })
  assert.equal(code, 0, output)
  const named = namedDocuments()
  for (const rel of ['autonomous-flow.md', 'flow/ci-flakes.md', 'flow/retrospective.md', 'briefs/facts-retro.md']) {
    assert.ok(named.includes(rel), `the search does not find ${rel}`)
  }
  const missing = named.filter((rel) => !existsSync(join(state, 'flow-main', 'nodejs/wishem/docs', rel)))
  assert.deepEqual(missing, [])
})
