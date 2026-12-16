// Usage: node <state>/flow-main/nodejs/wishem/docs/flow-scripts/refresh-flow-main.mjs
// Fetches origin/main, extracts `nodejs/wishem/docs` (the flow scripts and the documents) into <state>/flow-main-<UTC time>,
// writes the commit to `commit.txt` of the script folder, checks them with agents.mjs and the rule table, and switches the link <state>/flow-main to the new folder (one rename).
// The repository is that of the current folder, else WISHEM_REPO_DIR, else the main checkout of the repository of
// the last refresh that succeeded (<state>/flow-repo.txt).
// After the switch it records the control change with control.mjs.
// It does not remove a folder that a live process holds (main-guard.mjs).
// It does not run the copy check. On a fault it removes the new folder and leaves flow-main as it was.
import { execFileSync } from 'node:child_process'
import {
  mkdirSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { HELD, STAMP_NAME, isMain } from './main-guard.mjs'
import { STATE_DIR, requireStateDir } from './state-dir.mjs'

const SCRIPTS = 'nodejs/wishem/docs/flow-scripts'
// The scripts and the flow read documents from each part of the docs folder.
const PATHS = ['nodejs/wishem/docs']
const KEEP_OLDER = 3
const REPO_FILE = 'flow-repo.txt'

const run = (cmd, args, cwd) =>
  execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000 })

/** Name of a folder: flow-main-YYYYMMDDTHHMMSS + 9 digits of nanoseconds + Z (UTC). */
const folderName = () => {
  const now = new Date()
  const stamp = now.toISOString().slice(0, 19).replace(/[-:]/g, '')
  const nanos = String(now.getUTCMilliseconds() * 1_000_000 + Number(process.hrtime.bigint() % 1_000_000n)).padStart(
    9,
    '0',
  )
  return `flow-main-${stamp}${nanos}Z`
}

const firstLine = (error) => {
  const text = String(error.stderr || error.message || error).trim()
  return text.split('\n')[0] || 'unknown fault'
}

/** Module code that checks hook-rules.json of `dir` with the loadRules of `dir`. */
const rulesCheck = (dir) => {
  const url = pathToFileURL(join(dir, SCRIPTS, 'hook-dispatch.mjs')).href
  const table = join(dir, SCRIPTS, 'hook-rules.json')
  return `import { loadRules } from ${JSON.stringify(url)}
try {
  loadRules(${JSON.stringify(table)})
} catch (error) {
  console.error(error.message)
  process.exit(1)
}`
}

const repositoryOf = (cwd, stateDir) => {
  const top = (dir) => run('git', ['rev-parse', '--show-toplevel'], dir).trim()
  try {
    return top(cwd)
  } catch {
    // The current folder is in no repository.
  }
  if (process.env.WISHEM_REPO_DIR) return top(process.env.WISHEM_REPO_DIR)
  let saved
  try {
    saved = readFileSync(join(stateDir, REPO_FILE), 'utf8').trim()
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  if (!saved) throw new Error('no repository: run it from the repository or set WISHEM_REPO_DIR')
  return top(saved)
}

/** Returns true when a live process holds the folder of a copy. */
const isHeld = (dir) => {
  let pids
  try {
    pids = readdirSync(join(dir, HELD))
  } catch {
    return false
  }
  return pids.some((pid) => {
    try {
      process.kill(Number(pid), 0)
      return true
    } catch (error) {
      return error.code === 'EPERM'
    }
  })
}

/** Records the control change. Returns the text to add to the output line: empty, or the fault. */
const recordChange = (stateDir, what) => {
  const control = join(import.meta.dirname, 'control.mjs')
  try {
    execFileSync(process.execPath, [control, 'commit', '--by', 'lead', what], {
      env: { ...process.env, WISHEM_STATE_DIR: stateDir },
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 120000,
    })
    return ''
  } catch (error) {
    return `; control change NOT written: ${firstLine(error)}`
  }
}

/**
 * Refreshes `<stateDir>/flow-main` from `origin/main` of the repository of `cwd`, else of `WISHEM_REPO_DIR`, else the
 * main checkout of the repository of the last refresh that succeeded (`<stateDir>/flow-repo.txt`). A refresh that
 * succeeded writes that file and records the control change of `stateDir`.
 * Returns `{ output, code }`: one line, and 0 or 1.
 */
export const refreshFlowMain = ({ stateDir = STATE_DIR, cwd = process.cwd() } = {}) => {
  const name = folderName()
  const dir = join(stateDir, name)
  const tmpLink = join(stateDir, `${name}.tmp`)
  const tar = join(stateDir, `${name}.tar`)
  let previous
  let commit
  let repo
  try {
    previous = readlinkSync(join(stateDir, 'flow-main'))
  } catch {
    previous = undefined
  }
  try {
    repo = repositoryOf(cwd, stateDir)
    mkdirSync(dir)
    run('git', ['fetch', '-q', 'origin', 'main'], repo)
    commit = run('git', ['rev-parse', '--short=9', 'origin/main'], repo).trim()
    run('git', ['archive', '-o', tar, commit, ...PATHS], repo)
    run('tar', ['-x', '-f', tar, '-C', dir], repo)
    writeFileSync(join(dir, SCRIPTS, 'commit.txt'), `${commit}\n`)
    run('node', [join(dir, SCRIPTS, 'agents.mjs')], repo)
    run('node', ['--input-type=module', '-e', rulesCheck(dir)], repo)
    rmSync(tmpLink, { force: true })
    symlinkSync(name, tmpLink)
    renameSync(tmpLink, join(stateDir, 'flow-main'))
  } catch (error) {
    rmSync(dir, { recursive: true, force: true })
    rmSync(tmpLink, { force: true })
    rmSync(tar, { force: true })
    return { output: `refresh-flow-main: FAILED: ${firstLine(error)}; flow-main is not changed`, code: 1 }
  }
  // Only a real folder with a stamp name below the new name is a candidate. Keep the previous target and the 3 newest.
  const candidates = readdirSync(stateDir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && STAMP_NAME.test(e.name) && e.name < name)
    .map((e) => e.name)
    .sort()
  const keep = new Set([previous === undefined ? undefined : basename(previous), ...candidates.slice(-KEEP_OLDER)])
  let removed = 0
  for (const n of candidates) {
    if (keep.has(n) || isHeld(join(stateDir, n))) continue
    rmSync(join(stateDir, n), { recursive: true, force: true })
    removed += 1
  }
  rmSync(tar, { force: true })
  let note = ''
  try {
    const main = dirname(run('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], repo).trim())
    writeFileSync(join(stateDir, REPO_FILE), `${main}\n`)
  } catch (error) {
    note = `; flow-repo.txt NOT written: ${firstLine(error)}`
  }
  const fault = recordChange(stateDir, `flow-main refreshed to origin/main ${commit} (${name})`)
  return { output: `refresh-flow-main: flow-main -> ${name} (removed ${removed})${note}${fault}`, code: 0 }
}

if (isMain(import.meta.url)) {
  requireStateDir('refresh-flow-main')
  const { output, code } = refreshFlowMain()
  console.log(output)
  process.exitCode = code
}
