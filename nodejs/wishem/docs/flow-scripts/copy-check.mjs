// Usage: node copy-check.mjs [<folder>]
// Compares <folder> (default: this folder) with nodejs/wishem/docs/flow-scripts/ of origin/main
// in the repository of the working directory. Prints one line. Exit 0 current, 1 old, 2 unknown.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isMain } from './main-guard.mjs'
import { STATE_DIR } from './state-dir.mjs'

export const FLOW_SCRIPTS = 'nodejs/wishem/docs/flow-scripts'

const blobSha = (bytes) => createHash('sha1').update(`blob ${bytes.byteLength}\0`).update(bytes).digest('hex')

const unknown = (dir, error) => ({ state: 'unknown', dir, changed: [], missing: [], error })

/** Compares the files of `dir` with the tree of `ref` in the repository of `options.cwd`. */
export const checkCopy = (dir, options = {}) => {
  const { cwd = process.cwd(), ref = 'origin/main' } = options
  const run = spawnSync('git', ['-C', cwd, 'ls-tree', '-r', '-z', '--full-tree', ref, '--', `${FLOW_SCRIPTS}/`], {
    encoding: 'buffer',
    maxBuffer: 64 * 1024 * 1024,
  })
  if (run.error !== undefined) return unknown(dir, run.error.message)
  if (run.status !== 0) {
    const line = run.stderr.toString('utf8').split('\n')[0].trim()
    return unknown(dir, line === '' ? `git ls-tree exit ${run.status}` : line)
  }
  const entries = run.stdout
    .toString('utf8')
    .split('\0')
    .filter((e) => e !== '')
    .map((e) => /^(\d+) (\S+) ([0-9a-f]+)\t(.*)$/s.exec(e))
    .filter((m) => m !== null && m[2] === 'blob' && m[1] !== '120000')
  if (entries.length === 0) return unknown(dir, `no files of ${FLOW_SCRIPTS}/ in ${ref}`)
  const changed = []
  const missing = []
  for (const [, , , sha, path] of entries) {
    const rel = path.slice(FLOW_SCRIPTS.length + 1)
    let bytes
    try {
      bytes = readFileSync(join(dir, rel))
    } catch (error) {
      if (error.code === 'ENOENT') {
        missing.push(rel)
        continue
      }
      return unknown(dir, `${error.code ?? 'error'}: cannot read ${rel}`)
    }
    if (blobSha(bytes) !== sha) changed.push(rel)
  }
  changed.sort()
  missing.sort()
  const state = changed.length === 0 && missing.length === 0 ? 'current' : 'old'
  return { state, dir, changed, missing }
}

const namesOf = (result) => {
  const all = [...result.changed, ...result.missing.map((name) => `${name} missing`)]
  return `${all.slice(0, 3).join(', ')}${all.length > 3 ? ', ...' : ''}`
}

/** Gives the text of the refusal for a copy that is not current. */
export const reasonOf = (result) => {
  if (result.state === 'unknown') {
    return `copy of the flow scripts at ${result.dir} not checked: ${result.error}; run the scripts from <repo> with ${STATE_DIR}/flow-main`
  }
  const count = result.changed.length + result.missing.length
  return (
    `copy of the flow scripts at ${result.dir} differs from origin/main: ${count} files differ (${namesOf(result)}); ` +
    `run node ${STATE_DIR}/flow-main/${FLOW_SCRIPTS}/refresh-flow-main.mjs and then run the scripts from ${STATE_DIR}/flow-main`
  )
}

if (isMain(import.meta.url)) {
  const dir = process.argv[2] ?? dirname(fileURLToPath(import.meta.url))
  const result = checkCopy(dir)
  if (result.state === 'current') {
    console.log(`copy-check: current ${dir}`)
  } else if (result.state === 'old') {
    console.log(`copy-check: DIFFERS ${dir}: ${namesOf(result)}`)
    process.exitCode = 1
  } else {
    console.log(`copy-check: unknown: ${result.error}`)
    process.exitCode = 2
  }
}
