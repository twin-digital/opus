// Usage: node --test self-refresh.test.mjs
import assert from 'node:assert/strict'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const SCRIPTS = 'nodejs/wishem/docs/flow-scripts'
const AGENTS = 'nodejs/wishem/docs/flow/agents'
const STALE = 'flow-main-20260101T000000000000000Z'
const T = { timeout: 60000 }
const temps = []
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true })
})

// The script of the new copy in origin/main. With `--wait` it prints `ready` and waits for a signal.
const NEW = (name) => `const args = process.argv.slice(2)
console.log('new ${name} ' + args.join(' '))
// The new copy must not refresh again.
if (process.env.WISHEM_REFRESHED !== '1') process.exit(7)
if(args.includes('--wait')) {
  process.on('SIGTERM', () => {
    console.log('new copy got SIGTERM')
    process.exit(5)
  })
  console.log('ready')
  setTimeout(() => process.exit(9), 30000)
} else process.exit(3)
`

// A state folder with a stale flow-main, and a repository with a newer copy on origin/main.
const fixture = ({ origin = true } = {}) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'self-refresh-')))
  temps.push(root)
  const clone = join(root, 'clone')
  const state = join(root, 'state')
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' }
  Object.assign(env, { WISHEM_STATE_DIR: state, WISHEM_NO_GITHUB: '1', HOME: root })
  delete env.WISHEM_REPO_DIR
  delete env.WISHEM_REFRESHED
  delete env.GH_TOKEN
  delete env.GITHUB_TOKEN
  const git = (cwd, ...args) =>
    execFileSync(
      'git',
      ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args],
      {
        cwd,
        env,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 10000,
      },
    )
  const put = (base, rel, text) => {
    mkdirSync(dirname(join(base, rel)), { recursive: true })
    writeFileSync(join(base, rel), text)
  }
  git(root, 'init', '-q', '--bare', '-b', 'main', 'origin.git')
  git(root, 'clone', '-q', 'origin.git', clone)
  git(clone, 'checkout', '-q', '-b', 'main')
  put(clone, `${SCRIPTS}/agents.mjs`, 'process.exit(0)\n')
  put(clone, `${SCRIPTS}/hook-dispatch.mjs`, 'export const loadRules = () => []\n')
  put(clone, `${SCRIPTS}/hook-rules.json`, '[]\n')
  put(clone, `${SCRIPTS}/land.mjs`, NEW('land'))
  put(clone, `${SCRIPTS}/after-merge.mjs`, NEW('after-merge'))
  put(clone, `${AGENTS}/lead.md`, 'v2\n')
  git(clone, 'add', '-A')
  git(clone, 'commit', '-q', '-m', 'new')
  git(clone, 'push', '-q', 'origin', 'HEAD:main')
  git(clone, 'fetch', '-q', 'origin')
  if (!origin) git(clone, 'remote', 'set-url', 'origin', join(root, 'no-such.git'))
  cpSync(here, join(state, STALE, SCRIPTS), { recursive: true })
  appendFileSync(join(state, STALE, SCRIPTS, 'land.mjs'), '\n// stale\n')
  put(state, 'control/limits.json', JSON.stringify({ caps: {}, stops: {}, pace: {} }))
  symlinkSync(STALE, join(state, 'flow-main'))
  const script = (name) => join(state, 'flow-main', SCRIPTS, name)
  const run = (name, args, extra = {}) =>
    spawnSync(process.execPath, [script(name), ...args], {
      cwd: clone,
      env: { ...env, ...extra },
      encoding: 'utf8',
      timeout: 30000,
    })
  return { clone, state, env, script, run }
}

const CASES = [
  ['land.mjs', 'land', ['7', '--issue', '12', '--release']],
  ['after-merge.mjs', 'after-merge', ['5', '--issue', '11']],
]
for (const [file, name, args] of CASES) {
  test(`${file} with a stale copy refreshes flow-main and continues with the new copy`, T, () => {
    const { state, run } = fixture()
    const result = run(file, args)
    assert.equal(result.stdout, `new ${name} ${args.join(' ')}\n`, result.stderr)
    assert.equal(result.status, 3)
    assert.notEqual(readlinkSync(join(state, 'flow-main')), STALE)
    assert.equal(readFileSync(join(state, 'flow-main', AGENTS, 'lead.md'), 'utf8'), 'v2\n')
  })

  test(`${file} refuses when the refresh fails, and runs no new copy`, T, () => {
    const { state, run } = fixture({ origin: false })
    const result = run(file, args)
    assert.equal(result.status, 1, result.stderr)
    assert.match(result.stdout, /NOT run: copy of the flow scripts .* differs from origin\/main/)
    assert.match(result.stdout, /; refresh-flow-main: FAILED: .+; flow-main is not changed\n$/)
    assert.doesNotMatch(result.stdout, /^new /m)
    assert.equal(readlinkSync(join(state, 'flow-main')), STALE)
  })
}

test('a copy that is still stale after a refresh refuses and does not refresh again', T, () => {
  const { state, run } = fixture()
  const result = run('land.mjs', ['7', '--issue', '12'], { WISHEM_REFRESHED: '1' })
  assert.equal(result.status, 1, result.stderr)
  assert.match(result.stdout, /^LAND 7 NOT run: copy of the flow scripts .* differs/)
  assert.equal(readlinkSync(join(state, 'flow-main')), STALE)
  assert.equal(existsSync(join(state, 'land')), false)
})

test('a SIGTERM to the stale run reaches the new copy', T, async () => {
  const { clone, env, script } = fixture()
  const child = spawn(process.execPath, [script('land.mjs'), '7', '--issue', '12', '--row', '--wait'], {
    cwd: clone,
    env,
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let out = ''
  const until = (pattern) =>
    new Promise((done, fail) => {
      const limit = setTimeout(() => fail(new Error(`no ${pattern} in: ${out}`)), 20000)
      const look = () => {
        if (!pattern.test(out)) return
        clearTimeout(limit)
        done()
      }
      child.stdout.on('data', look)
      look()
    })
  child.stdout.on('data', (chunk) => (out += chunk))
  try {
    const exit = new Promise((done) => child.on('close', (code, signal) => done({ code, signal })))
    await until(/^ready$/m)
    child.kill('SIGTERM')
    await until(/new copy got SIGTERM/)
    assert.deepEqual(await exit, { code: 5, signal: null })
  } finally {
    try {
      process.kill(-child.pid, 'SIGKILL')
    } catch {
      // The group has no process.
    }
  }
})
