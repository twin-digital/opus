// Usage: node finish-change.mjs <change> [--specs-checked] [--no-push]
// Run from the root of the worktree of the change. Does the fixed steps of a finisher:
// clean tree, changeset, merge of origin/main, spec checks, archive, Prettier, spec validation,
// render check, commit, finish-check, check-change, push through ship.mjs.
// Records each done step with the head in .superpowers/finish-<change>.json. A second call continues
// after the last step with the current head. A new commit changes the head, so each step runs again.
// Exit codes: 0 done, 1 a step failed, 2 usage or refusal, 3 merge conflict or open merge,
// 4 spec comparison needed (--specs-checked continues), 5 no changeset, 6 unexpected dirty files,
// 7 check-change not finished (run again), 75 no free heavy slot (run again), 124 heavy timeout.
// Never force pushes, deletes a branch, or writes a file outside the change.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { isMain } from './main-guard.mjs'

const TAIL_LINES = 5
const USAGE = 'usage: node finish-change.mjs <change> [--specs-checked] [--no-push]'
const STEPS = [
  'clean',
  'changeset',
  'merge',
  'specs',
  'archive',
  'prettier',
  'validate',
  'render',
  'commit',
  'finishCheck',
  'checkChange',
  'push',
]
const HERE = import.meta.dirname
const HEAVY = join(HERE, 'heavy.mjs')
// The queue deadline of one call, from its start. The wait and one heavy run (at most 150 s) stay in 600 s.
const QUEUE_LIMIT_MS = 420_000

class Stop extends Error {
  constructor(code, lines) {
    super(lines[0])
    this.code = code
    this.lines = lines
  }
}

const MAX_LINE = 300
const lines = (text) => text.split('\n').filter((line) => line !== '')
const names = (text) => text.split('\0').filter((name) => name !== '')
const fit = (text) =>
  text
    .split('\n')
    .map((line) => (line.length > MAX_LINE ? `${line.slice(0, MAX_LINE - 3)}...` : line))
    .join('\n')

// Items of a `validate --json` output, or undefined. Reads stdout when it exists.
const parseValidate = (result) => {
  const text = result.stdout ?? result.out
  try {
    const items = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)).items
    return Array.isArray(items) ? items : undefined
  } catch {
    return undefined
  }
}
const tail = (text, count = TAIL_LINES) => lines(text).slice(-count)

/** Returns the tools of the steps. The optional `exec` and `now` replace `spawnSync` and `Date.now`. */
export const defaultTools = (root, exec = spawnSync, now = Date.now) => {
  const deadline = now() + QUEUE_LIMIT_MS
  const spawn = (command, args, cwd = root, env = process.env) => {
    const result = exec(command, args, { cwd, env, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })
    return {
      status: result.status ?? 1,
      out: `${result.stdout ?? ''}${result.stderr ?? ''}`,
      stdout: result.stdout ?? '',
    }
  }
  // One heavy.mjs call keeps its place in the queue. 1000 is the smallest wait that it accepts.
  const heavy = (args, cwd) => {
    const wait = String(Math.max(1000, deadline - now()))
    return spawn(process.execPath, [HEAVY, ...args], cwd, { ...process.env, WISHEM_HEAVY_WAIT_MS: wait })
  }
  const prettierArgs = ['pnpm', 'exec', 'prettier', '--write', '--ignore-unknown']
  return {
    archive: (change) => heavy(['pnpm', 'exec', 'openspec', 'archive', change, '--yes']),
    prettier: (files) => {
      let last = { status: 0, out: '' }
      for (let at = 0; at < files.length && last.status === 0; at += 200) {
        last = heavy([...prettierArgs, '--', ...files.slice(at, at + 200)])
      }
      return last
    },
    validate: (cwd, id) =>
      heavy(
        [
          join(root, 'node_modules', '.bin', 'openspec'),
          'validate',
          ...(id === undefined ? ['--specs'] : [id, '--type', 'spec']),
          '--strict',
          '--json',
        ],
        cwd,
      ),
    render: () => heavy(['node', 'nodejs/wishem/docs/architecture/render.mjs', '--check']),
    finishCheck: () => heavy(['node', join(HERE, 'finish-check.mjs')]),
    checkChange: () =>
      spawn(process.execPath, [join(HERE, 'check-change.mjs'), 'run'], root, {
        ...process.env,
        WISHEM_UNIT_DEFER: '1',
      }),
    ship: (message, noPush) =>
      spawn(process.execPath, [join(HERE, 'ship.mjs'), message, ...(noPush ? ['--no-push'] : [])]),
  }
}

const parseArgs = (argv) => {
  const flags = new Set()
  const positional = []
  for (const arg of argv) {
    if (arg === '--specs-checked' || arg === '--no-push') flags.add(arg)
    else if (arg.startsWith('--')) return { error: `unknown flag ${arg}` }
    else positional.push(arg)
  }
  if (positional.length !== 1 || !/^\w[\w.-]*$/.test(positional[0])) return { error: USAGE }
  return { change: positional[0], specsChecked: flags.has('--specs-checked'), noPush: flags.has('--no-push') }
}

// Requirement blocks of a spec: name to text.
const requirementBlocks = (text) => {
  const blocks = new Map()
  const parts = text.split(/^(?=### Requirement:)/m).slice(1)
  for (const part of parts) {
    const name = /^### Requirement:\s*(.+)$/m.exec(part)[1].trim()
    blocks.set(name, part.replace(/^## [\s\S]*$/m, '').trim())
  }
  return blocks
}
const scenarioNames = (block) => [...block.matchAll(/^#### Scenario:\s*(.+)$/gm)].map((match) => match[1].trim())

// Sections of a delta spec: added, modified, removed, renamed (old names).
const parseDelta = (text) => {
  const sections = { added: new Map(), modified: new Map(), removed: [], renamed: [] }
  for (const part of text.split(/^(?=## )/m)) {
    const title = /^## (ADDED|MODIFIED|REMOVED|RENAMED) Requirements/.exec(part)?.[1]
    if (title === 'ADDED') sections.added = requirementBlocks(part)
    else if (title === 'MODIFIED') sections.modified = requirementBlocks(part)
    else if (title === 'REMOVED')
      sections.removed = [...part.matchAll(/^### Requirement:\s*(.+)$/gm)].map((m) => m[1].trim())
    else if (title === 'RENAMED') {
      sections.renamed = [...part.matchAll(/FROM:\s*`?### Requirement:\s*(.+?)`?\s*$/gm)].map((m) => m[1].trim())
    }
  }
  return sections
}
const deltaNames = (delta) => [...delta.added.keys(), ...delta.modified.keys(), ...delta.removed, ...delta.renamed]

const walkSpecs = (folder) => {
  if (!existsSync(folder)) return []
  return readdirSync(folder, { recursive: true })
    .filter((file) => file.endsWith('spec.md'))
    .map((file) => file.slice(0, -'/spec.md'.length) || '.')
    .toSorted()
}

/** Returns `{ output, code }`. The overrides replace the root and the tools. */
export const finishChange = (argv, overrides = {}) => {
  const result = runFinish(argv, overrides)
  return { ...result, output: fit(result.output) }
}

const runFinish = (argv, overrides) => {
  const parsed = parseArgs(argv)
  if (parsed.error) return { output: `finish-change: ${parsed.error}`, code: 2 }
  const { change, specsChecked, noPush } = parsed
  const root = overrides.root ?? process.cwd()
  const tools = overrides.tools ?? defaultTools(root)
  const out = []

  const git = (...args) => {
    const result = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })
    return { status: result.status ?? 1, out: (result.stdout ?? '').trimEnd(), err: (result.stderr ?? '').trim() }
  }
  const head = () => git('rev-parse', 'HEAD').out
  const stateFile = join(root, '.superpowers', `finish-${change}.json`)
  const readState = () => {
    if (!existsSync(stateFile)) return {}
    try {
      const parsed = JSON.parse(readFileSync(stateFile, 'utf8'))
      if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed
    } catch {
      // The line below names the file.
    }
    return undefined
  }
  const state = readState()
  if (state === undefined) {
    const file = `.superpowers/finish-${change}.json`
    return { output: `finish-change: ${file} is not valid JSON; delete the file and run again`, code: 2 }
  }
  state.steps ??= {}
  const save = () => {
    mkdirSync(join(root, '.superpowers'), { recursive: true })
    writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`)
  }
  const log = (name, text) => {
    mkdirSync(join(root, '.superpowers'), { recursive: true })
    writeFileSync(join(root, '.superpowers', `finish-${change}-${name}.log`), text)
  }
  const call = (name, fn) => {
    const result = fn()
    log(name, result.out)
    if (result.status === 75) throw new Stop(75, [`${name}: no free heavy slot; run the same command again`])
    if (result.status === 124) throw new Stop(124, [`${name}: timeout of the heavy slot; stop and report`])
    return result
  }
  const failed = (name, result) =>
    new Stop(1, [`${name} failed (exit ${result.status}), log finish-${change}-${name}.log`, ...tail(result.out)])

  const changeDir = join(root, 'openspec', 'changes', change)
  const archiveDir = join(root, 'openspec', 'changes', 'archive')
  const archivedDir = () => {
    if (!existsSync(archiveDir)) return undefined
    const found = readdirSync(archiveDir).filter((name) => name.replace(/^\d{4}-\d{2}-\d{2}-/, '') === change)
    return found.length === 0 ? undefined : join(archiveDir, found.toSorted().at(-1))
  }
  const archived = () => archivedDir() !== undefined

  const branchFiles = () =>
    names(git('diff', '-z', '--name-only', '--diff-filter=d', 'origin/main...HEAD').out).filter((file) =>
      existsSync(join(root, file)),
    )
  // Entries of `status -z` are `XY path`; a rename or copy adds the old path as the next entry.
  const dirtyPaths = () => {
    const entries = names(git('status', '--porcelain', '-z', '-uall').out)
    const paths = []
    for (let at = 0; at < entries.length; at += 1) {
      paths.push(entries[at].slice(3))
      if (/[RC]/.test(entries[at].slice(0, 2))) at += 1
    }
    return paths
  }
  const changedSpecIds = () => {
    const files = new Set([...names(git('diff', '-z', '--name-only', 'origin/main...HEAD').out), ...dirtyPaths()])
    return [...files]
      .map((file) => /^openspec\/specs\/(.+)\/spec\.md$/.exec(file)?.[1])
      .filter((id) => id !== undefined && existsSync(join(root, 'openspec', 'specs', id, 'spec.md')))
  }

  const stepFns = {
    clean: () => {
      if (state.steps.archive !== undefined) return 'skipped, archive done'
      const dirty = dirtyPaths()
      if (dirty.length > 0)
        throw new Stop(6, [
          `the tree has ${dirty.length} uncommitted file(s); commit or remove them, then run again`,
          ...dirty.slice(0, 10),
        ])
      return 'ok'
    },
    changeset: () => {
      const added = names(
        git('diff', '-z', '--name-only', '--diff-filter=A', 'origin/main...HEAD', '--', '.changeset').out,
      ).filter((file) => file.endsWith('.md') && !file.endsWith('README.md'))
      if (added.length === 0) {
        throw new Stop(5, ['the branch adds no changeset; write one in .changeset/, commit it, then run again'])
      }
      return `ok, ${added.length} file(s)`
    },
    merge: () => {
      const fetched = git('fetch', 'origin', 'main')
      if (fetched.status !== 0) throw new Stop(1, ['fetch failed', ...tail(fetched.err)])
      if (state.base === undefined) {
        const base = git('merge-base', 'HEAD', 'origin/main')
        state.base = base.status === 0 ? base.out : null
        save()
      }
      const merged = git('merge', '--no-edit', 'origin/main')
      if (merged.status !== 0) {
        if (mergeOpen()) throw conflict()
        throw new Stop(1, ['merge failed', ...tail(`${merged.out}\n${merged.err}`)])
      }
      return /Already up to date/.test(merged.out) ? 'ok, up to date' : 'ok, merged'
    },
    specs: () => {
      if (!existsSync(changeDir)) return 'skipped, no open change'
      const mainSha = git('rev-parse', 'origin/main').out
      if (specsChecked) {
        state.specsChecked = mainSha
        save()
      }
      const checkedAt = state.specsChecked
      const found = []
      // Items that name a requirement that main changed after the commit of main that the agent compared.
      const again = []
      for (const id of walkSpecs(join(changeDir, 'specs'))) {
        const delta = parseDelta(readFileSync(join(changeDir, 'specs', id, 'spec.md'), 'utf8'))
        const mainPath = `openspec/specs/${id}/spec.md`
        const atMain = git('show', `origin/main:${mainPath}`)
        const mainBlocks = atMain.status === 0 ? requirementBlocks(atMain.out) : new Map()
        const sinceCheck =
          checkedAt === undefined || checkedAt === mainSha || atMain.status !== 0 ?
            new Set()
          : changedSince(checkedAt, mainPath, mainBlocks)
        const add = (name, text) => {
          found.push(text)
          if (sinceCheck.has(name)) again.push(text)
        }
        const base = oldestBase(id)
        if (base !== undefined && atMain.status === 0) {
          const changed = changedSince(base, mainPath, mainBlocks)
          for (const name of deltaNames(delta))
            if (changed.has(name)) add(name, `main changed after the branch point: ${id}: ${name}`)
        }
        for (const [name, block] of delta.modified) {
          const mainBlock = mainBlocks.get(name)
          if (mainBlock === undefined) continue
          const kept = new Set(scenarioNames(block))
          for (const scenario of scenarioNames(mainBlock)) {
            if (!kept.has(scenario)) add(name, `MODIFIED lacks a scenario of main: ${id}: ${name}: ${scenario}`)
          }
        }
      }
      if (found.length === 0) return 'ok, no overlap'
      if (checkedAt !== undefined) {
        if (again.length === 0) return `ok, ${found.length} item(s) checked by the agent`
        throw new Stop(4, [
          `${again.length} spec item(s) changed on main after your check. The archive replaces the whole requirement of main.`,
          ...again.slice(0, 15),
          'Compare them with main. Fix the delta, commit, and run again; or run again with --specs-checked.',
        ])
      }
      throw new Stop(4, [
        `${found.length} spec item(s) need a decision. The archive replaces the whole requirement of main.`,
        ...found.slice(0, 15),
        'Compare them with main. Fix the delta, commit, and run again; or run again with --specs-checked.',
      ])
    },
    archive: () => {
      const open = existsSync(changeDir)
      const source = open ? changeDir : archivedDir()
      if (source === undefined) throw new Stop(2, [`change ${change} is not open and not archived`])
      const deltas = walkSpecs(join(source, 'specs')).map((id) => ({
        id,
        delta: parseDelta(readFileSync(join(source, 'specs', id, 'spec.md'), 'utf8')),
      }))
      if (open) {
        const result = call('archive', () => tools.archive(change))
        if (result.status !== 0) throw failed('archive', result)
        if (existsSync(changeDir) || !archived())
          throw new Stop(1, ['archive failed: the change is still open or has no archive folder'])
      }
      for (const { id, delta } of deltas) {
        const path = join(root, 'openspec', 'specs', id, 'spec.md')
        const text = existsSync(path) ? readFileSync(path, 'utf8') : ''
        const blocks = requirementBlocks(text)
        if (/^## (ADDED|MODIFIED|REMOVED|RENAMED) Requirements/m.test(text))
          throw new Stop(1, [`archive failed: ${id} keeps a delta header`])
        for (const name of [...delta.added.keys(), ...delta.modified.keys()]) {
          if (!blocks.has(name))
            throw new Stop(1, [`archive failed: requirement "${name}" is not in the main spec ${id}`])
        }
        for (const name of delta.removed) {
          if (blocks.has(name))
            throw new Stop(1, [`archive failed: removed requirement "${name}" is still in the main spec ${id}`])
        }
      }
      return open ? 'ok' : 'ok, already archived'
    },
    prettier: () => {
      const files = [...new Set([...branchFiles(), ...dirtyPaths().filter((file) => existsSync(join(root, file)))])]
      if (files.length === 0) return 'ok, no file'
      const result = call('prettier', () => tools.prettier(files))
      if (result.status !== 0) throw failed('prettier', result)
      return `ok, ${files.length} file(s)`
    },
    validate: () => {
      const ids = changedSpecIds()
      if (ids.length === 0) return 'ok, no changed spec'
      const result = call('validate', () => tools.validate(root))
      const items = parseValidate(result)
      if (items === undefined) throw failed('validate', result)
      const key = (entry) => `${entry.level}|${entry.message}`
      const fresh = []
      for (const item of items.filter((entry) => ids.includes(entry.id) && entry.issues.length > 0)) {
        const mainIssues = mainIssuesOf(item.id)
        for (const entry of item.issues)
          if (!mainIssues.has(key(entry))) fresh.push(`${item.id}: ${entry.level} ${entry.message}`)
      }
      if (fresh.length > 0)
        throw new Stop(1, [`validate: ${fresh.length} new issue(s) in changed specs`, ...fresh.slice(0, 10)])
      return `ok, ${ids.length} spec(s)`
    },
    render: () => {
      const result = call('render', () => tools.render())
      if (result.status !== 0) throw failed('render', result)
      return 'ok'
    },
    commit: () => {
      const dirty = dirtyPaths()
      if (dirty.length === 0) return 'ok, nothing to commit'
      const allowed = new Set(branchFiles())
      const stray = dirty.filter((file) => !file.startsWith('openspec/') && !allowed.has(file))
      if (stray.length > 0)
        throw new Stop(6, [
          `${stray.length} uncommitted file(s) outside the change and the branch files`,
          ...stray.slice(0, 10),
        ])
      const added = git('add', '-A', '--', ...dirty)
      if (added.status !== 0) throw new Stop(1, ['git add failed', ...tail(added.err)])
      const committed = git('commit', '--no-verify', '-m', commitMessage)
      if (committed.status !== 0) throw new Stop(1, ['commit failed', ...tail(`${committed.out}\n${committed.err}`)])
      return 'ok, committed'
    },
    finishCheck: () => {
      const result = call('finishCheck', () => tools.finishCheck())
      if (result.status !== 0) {
        const fails = lines(result.out).filter((line) => line.startsWith('FAIL'))
        throw new Stop(1, [
          `finish-check failed, log finish-${change}-finishCheck.log`,
          ...(fails.length > 0 ? fails.slice(0, 10) : tail(result.out)),
        ])
      }
      return 'ok'
    },
    checkChange: () => {
      const result = call('checkChange', () => tools.checkChange())
      if (result.status === 3)
        throw new Stop(7, [
          'check-change did not finish, log finish-' + change + '-checkChange.log',
          ...tail(result.out),
          ...(result.out.includes('in its own Bash call') ? [] : ['Run the same command again.']),
        ])
      if (result.status !== 0) throw failed('checkChange', result)
      return 'ok'
    },
    push: () => {
      const upstream = git('rev-list', '--count', '@{upstream}..HEAD')
      const counted = upstream.status === 0 ? upstream : git('rev-list', '--count', 'origin/main..HEAD')
      if (Number.parseInt(counted.out, 10) === 0) return 'ok, nothing to push'
      const result = call('push', () => tools.ship(commitMessage, noPush))
      if (result.status !== 0) throw failed('push', result)
      return noPush ? 'skipped, --no-push' : 'ok, pushed'
    },
  }

  const commitMessage = `chore(openspec): archive ${change} and sync its specs`
  const conflict = () => {
    const files = names(git('diff', '-z', '--name-only', '--diff-filter=U').out)
    return new Stop(3, [
      `merge of origin/main is open with ${files.length} conflicting file(s); git merge --abort restores the branch`,
      ...files.slice(0, 15),
      'Resolve each file, git add it, git commit --no-verify, then run again.',
    ])
  }
  const mergeOpen = () => {
    const path = git('rev-parse', '--git-path', 'MERGE_HEAD')
    return path.status === 0 && existsSync(resolve(root, path.out))
  }
  const baseFromDelta = (id) => {
    const file = `openspec/changes/${change}/specs/${id}/spec.md`
    const first = lines(git('log', '--diff-filter=A', '--reverse', '--format=%H', '--', file).out)[0]
    return first === undefined ? undefined : `${first}^`
  }
  // The older of the base of the first call and the parent of the commit that added the delta.
  const oldestBase = (id) => {
    const fromDelta = baseFromDelta(id)
    if (fromDelta === undefined || !state.base) return fromDelta ?? state.base ?? undefined
    const older = git('merge-base', fromDelta, state.base)
    return older.status === 0 && older.out !== '' ? older.out : fromDelta
  }
  // Names of the requirements of a spec that differ between a commit and the blocks of main.
  const changedSince = (ref, mainPath, mainBlocks) => {
    const atRef = git('show', `${ref}:${mainPath}`)
    const refBlocks = atRef.status === 0 ? requirementBlocks(atRef.out) : new Map()
    return new Set(
      [...new Set([...refBlocks.keys(), ...mainBlocks.keys()])].filter(
        (name) => refBlocks.get(name) !== mainBlocks.get(name),
      ),
    )
  }
  const mainIssuesOf = (id) => {
    const shown = git('show', `origin/main:openspec/specs/${id}/spec.md`)
    if (shown.status !== 0) return new Set()
    const temp = mkdtempSync(join(tmpdir(), 'finish-change-main-'))
    try {
      mkdirSync(join(temp, 'openspec', 'specs', id), { recursive: true })
      writeFileSync(join(temp, 'openspec', 'specs', id, 'spec.md'), `${shown.out}\n`)
      const result = call('validateMain', () => tools.validate(temp, id))
      const items = parseValidate(result)
      if (items === undefined) {
        throw new Stop(1, [
          `validate of main failed for ${id} (exit ${result.status}), log finish-${change}-validateMain.log`,
          ...tail(result.out),
        ])
      }
      const item = items.find((entry) => entry.id === id)
      if (item === undefined) throw new Stop(1, [`validate of main has no result for ${id}`])
      return new Set(item.issues.map((entry) => `${entry.level}|${entry.message}`))
    } finally {
      rmSync(temp, { recursive: true, force: true })
    }
  }

  // Each list is capped, so the output has at most 30 lines.
  const finish = (code) => ({ output: out.join('\n'), code })

  const branch = git('rev-parse', '--abbrev-ref', 'HEAD').out
  if (branch === 'HEAD' || branch === '') return { output: 'finish-change: HEAD is detached', code: 2 }
  if (branch === 'main') return { output: 'finish-change: the branch is main', code: 2 }
  if (!existsSync(changeDir) && !existsSync(archiveDir))
    return { output: `finish-change: no change ${change}`, code: 2 }
  if (!existsSync(changeDir) && !archived()) return { output: `finish-change: no change ${change}`, code: 2 }

  if (mergeOpen()) {
    const stop = conflict()
    return { output: stop.lines.join('\n'), code: stop.code }
  }

  const current = head()
  const lastValid = STEPS.findLastIndex((name) => state.steps[name] === current)
  const skipped = STEPS.slice(0, lastValid + 1)
  if (skipped.length > 0) out.push(`done before: ${skipped.join(', ')}`)
  try {
    for (const name of STEPS.slice(lastValid + 1)) {
      const note = stepFns[name]()
      out.push(`${name}: ${note}`)
      if (!(name === 'push' && noPush)) state.steps[name] = head()
      save()
    }
  } catch (error) {
    if (!(error instanceof Stop)) throw error
    out.push(...error.lines)
    save()
    return finish(error.code)
  }
  out.push(`finished ${change} at ${head().slice(0, 8)}${noPush ? ' (not pushed)' : ''}`)
  return finish(0)
}

if (isMain(import.meta.url)) {
  const top = spawnSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' })
  const root = top.status === 0 ? top.stdout.trim() : process.cwd()
  const { output, code } = finishChange(process.argv.slice(2), { root })
  console.log(output)
  process.exit(code)
}
