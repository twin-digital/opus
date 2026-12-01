// Usage: node check-change.mjs run [--base <ref>] [--node26] [--repeat <n>] [--ui] [--packages a,b]
//          [--test-groups <n>] [--max-minutes <n>]
//        node check-change.mjs verify <receipt> [--commit <sha>] [--packages a,b] [--base <ref>]
//          [--need build,typecheck,lint,test,node26,ui,repeat:<n>]
// `run` checks the changed packages and their dependents, one command for each part, each through heavy.mjs.
// It writes a receipt and the logs to /workspace/.agent/wishem/receipts/. Exit codes of `run`:
// 0 passed, 1 a part failed, 2 usage error or dirty worktree, 3 stopped by --max-minutes (run again to resume).
// `verify` exits 0 for a valid receipt and 1 for each other case. A receipt is evidence of an honest run only.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { failureLines } from './failure-lines.mjs'
import { STATE_DIR } from './state-dir.mjs'

const HEAVY = join(dirname(fileURLToPath(import.meta.url)), 'heavy.mjs')
const NODE26_BIN = process.env.WISHEM_NODE26_BIN ?? '/home/sean/.nvm/versions/node/v26.13.1/bin'
const FORMAT = 1
const MAX_TRIES = 40
const PART_BUDGET_MS = 140_000
const MAX_LINES = 40
const DEFAULT_NEED = ['build', 'typecheck', 'lint', 'test']
const SCRIPT_OF = {
  build: 'build',
  typecheck: 'typecheck',
  lint: 'lint',
  test: 'test',
  node26: 'test',
  repeat: 'test',
  ui: 'test:ui',
}
const SKIP_DIRS = new Set(['node_modules', 'dist', '.turbo', '.superpowers', '.git', 'coverage'])

const sha256 = (data) => createHash('sha256').update(data).digest('hex')
const safe = (text) => text.replaceAll(/[^\w.@-]/g, '_')
const lines = (text) => text.split('\n').filter((line) => line !== '')

/** Reads the workspace packages: name, dir, scripts, and the names of the workspace dependencies. */
export const discoverPackages = (root) => {
  const text = readFileSync(join(root, 'pnpm-workspace.yaml'), 'utf8')
  const section = /^packages:\s*\n((?:[ \t]+-.*\n?)*)/m.exec(text)?.[1] ?? ''
  const globs = lines(section).map((line) =>
    line
      .replace(/^\s+-\s+/, '')
      .replaceAll(/['"]/g, '')
      .trim(),
  )
  const dirs = []
  const expand = (base, parts) => {
    if (parts.length === 0) return dirs.push(base)
    const [head, ...rest] = parts
    if (head !== '*') return expand(join(base, head), rest)
    const folder = join(root, base)
    if (!existsSync(folder)) return
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      if (entry.isDirectory() && !SKIP_DIRS.has(entry.name)) expand(join(base, entry.name), rest)
    }
  }
  for (const glob of globs) expand('', glob.split('/'))
  const raw = new Map()
  for (const dir of dirs) {
    const file = join(root, dir, 'package.json')
    if (!existsSync(file)) continue
    const json = JSON.parse(readFileSync(file, 'utf8'))
    if (typeof json.name === 'string') raw.set(json.name, { name: json.name, dir, scripts: json.scripts ?? {}, json })
  }
  const packages = new Map()
  for (const [name, entry] of raw) {
    const specs = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'].flatMap((field) =>
      Object.entries(entry.json[field] ?? {}),
    )
    const dependencies = specs
      .filter(([dep, spec]) => raw.has(dep) && String(spec).startsWith('workspace:'))
      .map(([dep]) => dep)
    packages.set(name, {
      name,
      dir: entry.dir,
      scripts: entry.scripts,
      dependencies: [...new Set(dependencies)].sort(),
    })
  }
  return packages
}

/** Returns the sorted names of the packages that own a changed file (longest folder prefix). */
export const changedPackages = (packages, files) => {
  const found = new Set()
  for (const file of files) {
    let best
    for (const pkg of packages.values()) {
      if (file.startsWith(`${pkg.dir}/`) && (best === undefined || pkg.dir.length > best.dir.length)) best = pkg
    }
    if (best) found.add(best.name)
  }
  return [...found].sort()
}

/** Returns the names and all packages that depend on them, directly or through other packages. */
export const withDependents = (packages, names) => {
  const result = new Set(names)
  for (let grew = true; grew;) {
    grew = false
    for (const pkg of packages.values()) {
      if (!result.has(pkg.name) && pkg.dependencies.some((dep) => result.has(dep))) {
        result.add(pkg.name)
        grew = true
      }
    }
  }
  return [...result].sort()
}

const testFiles = (root, dir) => {
  const found = []
  const walk = (folder) => {
    for (const entry of readdirSync(join(root, folder), { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) walk(join(folder, entry.name))
      } else if (/\.test\.[cm]?[jt]sx?$/.test(entry.name)) found.push(relative(dir, join(folder, entry.name)))
    }
  }
  walk(dir)
  return found.sort()
}

const groupsOf = (files, count) => {
  const size = Math.max(1, Math.min(count, files.length))
  return Array.from({ length: size }, (_, index) => files.filter((_file, at) => at % size === index))
}

const turbo = (task, name, extra = []) => ['pnpm', 'exec', 'turbo', 'run', task, '--filter', name, ...extra]

/** Returns the command (without heavy.mjs) of one part. */
export const commandFor = (kind, name, files) => {
  if (kind === 'ui') return turbo('test:ui', name)
  const rerun = kind === 'node26' || kind === 'repeat' ? ['--force', '--only'] : []
  const tail = files ? ['--', ...files] : []
  if (kind === 'test' || kind === 'node26' || kind === 'repeat') return turbo('test', name, [...rerun, ...tail])
  return turbo(kind, name)
}

const partId = (part) => {
  const base = part.kind === 'repeat' ? `repeat-${part.repeat}` : part.kind
  return part.group ? `${base}:g${part.group.index}of${part.group.count}` : base
}

/** Builds the list of parts for the packages, in run order. */
const planParts = (root, packages, names, options) => {
  const plan = []
  for (const name of names) {
    const pkg = packages.get(name)
    const has = (script) => script in pkg.scripts
    const add = (kind, repeat) => {
      const base = { package: name, kind, ...(repeat ? { repeat } : {}) }
      const isTest = kind === 'test' || kind === 'node26' || kind === 'repeat'
      const files = isTest && options.groups > 1 ? testFiles(root, pkg.dir) : []
      if (isTest && options.groups > 1 && files.length > 1) {
        const groups = groupsOf(files, options.groups)
        for (const [at, group] of groups.entries()) {
          const part = { ...base, group: { index: at + 1, count: groups.length }, files: group }
          plan.push({ ...part, id: partId(part), command: commandFor(kind, name, group) })
        }
        return
      }
      plan.push({ ...base, id: partId(base), command: commandFor(kind, name) })
    }
    for (const kind of ['build', 'typecheck', 'lint']) if (has(kind)) add(kind)
    if (has('test')) {
      add('test')
      if (options.node26) add('node26')
      for (let index = 1; index <= options.repeat; index += 1) add('repeat', index)
    }
    if (options.ui && has('test:ui')) add('ui')
  }
  return plan
}

const commandHash = (plan) =>
  sha256(JSON.stringify(plan.map((part) => [part.package, part.id, part.command]))).slice(0, 12)

const isClean = (io) => {
  const result = io.git(['status', '--porcelain', '--untracked-files=all'])
  return result.status === 0 && result.stdout.trim() === ''
}

const parseOptions = (args) => {
  const options = { positional: [], flags: new Set(), values: {} }
  const withValue = new Set([
    '--base',
    '--repeat',
    '--packages',
    '--test-groups',
    '--max-minutes',
    '--commit',
    '--need',
  ])
  for (let at = 0; at < args.length; at += 1) {
    const arg = args[at]
    if (withValue.has(arg)) options.values[arg] = args[(at += 1)]
    else if (arg.startsWith('--')) options.flags.add(arg)
    else options.positional.push(arg)
  }
  return options
}

const count = (text, fallback, min) => {
  if (text === undefined) return fallback
  const value = Number(text)
  return Number.isInteger(value) && value >= min ? value : Number.NaN
}

const gitText = (io, args) => {
  const result = io.git(args)
  return result.status === 0 ? result.stdout.trim() : undefined
}

/** Returns the changed files between the merge base with the base ref and the commit. */
const changedFiles = (io, base, commit) => {
  const mergeBase = gitText(io, ['merge-base', commit, base])
  if (mergeBase === undefined) return undefined
  const diff = gitText(io, ['diff', '--name-only', mergeBase, commit])
  return diff === undefined ? undefined : lines(diff)
}

const neededPackages = (io, packages, options, commit) => {
  const given = options.values['--packages']
  if (given !== undefined) return given.split(',').filter((name) => name !== '')
  const files = changedFiles(io, options.values['--base'] ?? 'origin/main', commit)
  if (files === undefined) return undefined
  return withDependents(packages, changedPackages(packages, files))
}

const acquireLock = (io, path) => {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const handle = openSync(path, 'wx')
      writeFileSync(handle, String(io.pid))
      closeSync(handle)
      return true
    } catch (error) {
      if (error.code !== 'EEXIST') throw error
      const pid = Number.parseInt(readFileSync(path, 'utf8'), 10)
      if (Number.isInteger(pid) && io.isAlive(pid)) return false
      unlinkSync(path)
    }
  }
  return false
}

const loadReceipt = (path) => {
  try {
    const json = JSON.parse(readFileSync(path, 'utf8'))
    return json !== null && typeof json === 'object' ? json : undefined
  } catch {
    return undefined
  }
}

const isPassed = (part) => part.result === 'passed' && part.cleanBefore === true && part.cleanAfter === true

const report = (io, state) => {
  const { plan, parts, receipt, stopped, names } = state
  const byKey = new Map(parts.map((part) => [`${part.package}|${part.id}`, part]))
  const failed = parts.filter((part) => part.result !== 'passed')
  const remain = plan.filter((part) => !byKey.has(`${part.package}|${part.id}`)).length
  const head =
    stopped ? `CHECK STOPPED: ${remain} parts remain. Run the same command again to resume.`
    : failed.length > 0 ? `CHECK FAILED: ${failed.length} of ${plan.length} parts failed`
    : `CHECK passed: ${plan.length} parts`
  const packageLines = names.map((name) => {
    const own = plan.filter((part) => part.package === name)
    const done = own.map((part) => byKey.get(`${part.package}|${part.id}`))
    const bad = done.filter((part) => part !== undefined && part.result !== 'passed')
    const text = `${name}: ${done.filter((part) => part?.result === 'passed').length}/${own.length} parts passed`
    const notRun = done.filter((part) => part === undefined).length
    const tags = bad.map(
      (part) =>
        `${part.id} (${
          part.result === 'cut' ? 'CUT'
          : part.result === 'noslot' ? 'NO SLOT'
          : part.result === 'dirty' ? 'DIRTY'
          : `exit ${part.exit}`
        })`,
    )
    return {
      name,
      ok: bad.length === 0 && notRun === 0,
      text: `${text}${notRun > 0 ? `, ${notRun} not run` : ''}${tags.length > 0 ? `; FAILED ${tags.join(', ')}` : ''}`,
    }
  })
  const okLines = packageLines.filter((entry) => entry.ok)
  const shown = [...packageLines.filter((entry) => !entry.ok), ...(okLines.length > 10 ? [] : okLines)].map(
    (entry) => entry.text,
  )
  if (okLines.length > 10) shown.push(`${okLines.length} packages passed each part`)
  const out = [head, ...shown.slice(0, 20)]
  const budget = Math.min(30, MAX_LINES - out.length - 1)
  const details = []
  for (const part of failed) {
    if (details.length >= budget) break
    details.push(`${part.package} ${part.id} log: ${part.log}`)
    for (const line of failureLines(readLog(part.log), 5)) {
      if (details.length < budget) details.push(`  ${line}`)
    }
  }
  for (const line of [...out, ...details.slice(0, budget), receipt]) io.out(line)
}

const readLog = (path) => {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    return ''
  }
}

const run = (options, io) => {
  const packages = discoverPackages(io.root)
  const commit = gitText(io, ['rev-parse', 'HEAD'])
  const tree = gitText(io, ['rev-parse', 'HEAD^{tree}'])
  if (commit === undefined || tree === undefined) return fail(io, 'git cannot read HEAD', 2)
  const names = neededPackages(io, packages, options, commit)
  if (names === undefined) return fail(io, 'git cannot find the changed files', 2)
  const unknown = names.filter((name) => !packages.has(name))
  if (unknown.length > 0) return fail(io, `unknown package: ${unknown.join(', ')}`, 2)
  if (names.length === 0) {
    io.out('CHECK: no changed package. Nothing to run.')
    return 0
  }
  const groups = count(options.values['--test-groups'], 1, 1)
  const repeat = count(options.values['--repeat'], 0, 0)
  const maxMinutes = count(options.values['--max-minutes'], 8, 1)
  if (Number.isNaN(groups) || Number.isNaN(repeat) || Number.isNaN(maxMinutes))
    return fail(io, 'a number option is not valid', 2)
  const plan = planParts(io.root, packages, names, {
    node26: options.flags.has('--node26'),
    repeat,
    ui: options.flags.has('--ui'),
    groups,
  })
  if (!isClean(io)) return fail(io, 'the worktree is not clean. Commit the changes first.', 2)
  const key = `${commit.slice(0, 8)}-${commandHash(plan)}`
  mkdirSync(io.receiptsDir, { recursive: true })
  const path = join(io.receiptsDir, `${key}.json`)
  if (!acquireLock(io, `${path}.lock`)) return fail(io, `another run writes ${path}`, 2)
  try {
    return runParts({ io, options, plan, names, commit, tree, key, path, maxMinutes })
  } finally {
    unlinkSync(`${path}.lock`)
  }
}

const fail = (io, text, code) => {
  io.out(`CHECK: ${text}`)
  return code
}

const runParts = ({ io, options, plan, names, commit, tree, key, path, maxMinutes }) => {
  const started = io.now()
  const old = loadReceipt(path)
  const kept = old?.format === FORMAT && old.commit === commit && Array.isArray(old.parts) ? old.parts : []
  const parts = kept.filter(
    (part) => isPassed(part) && plan.some((item) => item.package === part.package && item.id === part.id),
  )
  const logDir = join(io.receiptsDir, 'logs', key)
  const save = () => {
    const receipt = {
      format: FORMAT,
      commit,
      tree,
      base: options.values['--base'] ?? 'origin/main',
      packages: names,
      commands: plan.map((part) => ({ package: part.package, id: part.id, command: part.command })),
      createdAt: old?.createdAt ?? new Date(started).toISOString(),
      updatedAt: new Date(io.now()).toISOString(),
      parts,
    }
    const temp = `${path}.${io.pid}.tmp`
    writeFileSync(temp, JSON.stringify(receipt, null, 2))
    renameSync(temp, path)
  }
  const state = { plan, parts, receipt: path, stopped: false, names }
  const finish = (code) => {
    save()
    report(io, state)
    return code
  }
  mkdirSync(logDir, { recursive: true })
  for (const item of plan) {
    if (parts.some((part) => part.package === item.package && part.id === item.id)) continue
    if (io.now() - started + PART_BUDGET_MS > maxMinutes * 60_000) {
      state.stopped = true
      return finish(3)
    }
    if (!isClean(io)) return finish(2)
    const cleanBefore = true
    const begin = io.now()
    let result
    let tries = 0
    for (; tries < MAX_TRIES; tries += 1) {
      if (tries > 0 && io.now() - started + PART_BUDGET_MS > maxMinutes * 60_000) break
      result = io.exec({ command: item.command, node26: item.kind === 'node26', root: io.root })
      if (result.status !== 75) break
    }
    if (result === undefined || (result.status === 75 && tries < MAX_TRIES)) {
      state.stopped = true
      return finish(3)
    }
    const cleanAfter = isClean(io)
    const logPath = join(logDir, `${safe(item.package)}__${safe(item.id)}.log`)
    writeFileSync(logPath, result.output)
    const outcome =
      result.status === 75 ? 'noslot'
      : result.status === 124 ? 'cut'
      : result.status !== 0 ? 'failed'
      : cleanAfter ? 'passed'
      : 'dirty'
    parts.push({
      package: item.package,
      id: item.id,
      kind: item.kind,
      ...(item.repeat ? { repeat: item.repeat } : {}),
      ...(item.group ? { group: item.group, files: item.files } : {}),
      command: item.command,
      node: result.node,
      exit: result.status,
      start: new Date(begin).toISOString(),
      durationMs: io.now() - begin,
      log: logPath,
      logSha256: sha256(result.output),
      cleanBefore,
      cleanAfter,
      result: outcome,
    })
    save()
    if (!cleanAfter) return finish(2)
  }
  return finish(parts.some((part) => part.result !== 'passed') ? 1 : 0)
}

const verifyReasons = (io, options) => {
  const [file] = options.positional
  if (file === undefined) return ['no receipt path']
  const receipt = loadReceipt(file)
  if (receipt === undefined) return ['receipt is missing or malformed']
  if (receipt.format !== FORMAT) return [`receipt format ${FORMAT} is required`]
  const shape = (part) =>
    part !== null &&
    typeof part === 'object' &&
    typeof part.package === 'string' &&
    typeof part.kind === 'string' &&
    Array.isArray(part.command) &&
    typeof part.log === 'string' &&
    typeof part.logSha256 === 'string' &&
    typeof part.result === 'string' &&
    typeof part.cleanBefore === 'boolean' &&
    typeof part.cleanAfter === 'boolean'
  if (
    typeof receipt.commit !== 'string' ||
    typeof receipt.tree !== 'string' ||
    !Array.isArray(receipt.parts) ||
    !receipt.parts.every(shape)
  ) {
    return ['receipt is malformed']
  }
  const reasons = []
  const wanted = options.values['--commit']
  const target = wanted === undefined ? gitText(io, ['rev-parse', 'HEAD']) : gitText(io, ['rev-parse', wanted])
  const targetTree =
    target === undefined ? undefined : gitText(io, ['rev-parse', `${wanted === undefined ? 'HEAD' : target}^{tree}`])
  if (target === undefined || targetTree === undefined) return ['git cannot read the commit']
  if (receipt.commit !== target)
    reasons.push(`receipt commit ${receipt.commit.slice(0, 8)} is not commit ${target.slice(0, 8)}`)
  if (receipt.tree !== targetTree) reasons.push('receipt tree differs from the tree of the commit')
  if (wanted === undefined && !isClean(io)) reasons.push('worktree is not clean now')
  const packages = discoverPackages(io.root)
  const names = neededPackages(io, packages, options, target)
  if (names === undefined) return [...reasons, 'git cannot find the changed files']
  const need = (options.values['--need'] ?? DEFAULT_NEED.join(',')).split(',').filter((item) => item !== '')
  for (const part of receipt.parts) {
    if (!isPassed(part))
      reasons.push(
        `part ${part.package} ${partId(part)} did not pass (${part.result}, clean ${part.cleanBefore}/${part.cleanAfter})`,
      )
    if (!existsSync(part.log)) reasons.push(`log of ${part.package} ${partId(part)} is missing`)
    else if (sha256(readFileSync(part.log)) !== part.logSha256)
      reasons.push(`log of ${part.package} ${partId(part)} changed (hash differs)`)
  }
  for (const name of names) {
    const pkg = packages.get(name)
    const own = receipt.parts.filter((part) => part.package === name)
    if (pkg === undefined) {
      reasons.push(`package ${name} is not in the workspace`)
      continue
    }
    if (own.length === 0) {
      reasons.push(`package ${name} has no part`)
      continue
    }
    const wantedParts = need.flatMap((item) => {
      const [kind, amount] = item.split(':')
      if (kind === 'repeat')
        return Array.from({ length: Number(amount) || 1 }, (_, at) => ({
          kind,
          repeat: at + 1,
          label: `repeat:${at + 1}`,
        }))
      return [{ kind, label: kind }]
    })
    for (const item of wantedParts) {
      if (!(item.kind in SCRIPT_OF)) {
        reasons.push(`need ${item.kind} is not known`)
        continue
      }
      if (!(SCRIPT_OF[item.kind] in pkg.scripts)) continue
      const matching = own.filter(
        (part) => part.kind === item.kind && (item.repeat === undefined || part.repeat === item.repeat),
      )
      const problem = checkKind(io, pkg, item, matching)
      if (problem !== undefined) reasons.push(`${name}: ${problem}`)
    }
  }
  return reasons
}

const isTestKind = (kind) => kind === 'test' || kind === 'node26' || kind === 'repeat'

/** Returns a reason when the matching parts do not cover the kind, or undefined. */
const checkKind = (io, pkg, item, matching) => {
  const passed = matching.filter(isPassed)
  const whole = passed.find((part) => part.group === undefined)
  let used
  if (whole) used = [whole]
  else {
    const counts = new Set(passed.filter((part) => part.group).map((part) => part.group.count))
    for (const total of counts) {
      const set = Array.from({ length: total }, (_, at) =>
        passed.find((part) => part.group?.count === total && part.group.index === at + 1),
      )
      if (set.every((part) => part !== undefined)) used = set
    }
  }
  if (used === undefined) return `part ${item.label} missing or not passed`
  for (const part of used) {
    if (item.kind === 'node26' && !String(part.node).startsWith('v26.'))
      return `part ${item.label} ran on Node ${part.node}, not Node 26`
    const base = part.command.includes('--') ? part.command.slice(0, part.command.indexOf('--')) : part.command
    if (base.join(' ') !== commandFor(item.kind, pkg.name).join(' '))
      return `command of part ${item.label} differs from the expected command`
  }
  if (isTestKind(item.kind) && !whole) {
    const files = used.flatMap((part) => part.files ?? []).sort()
    if (files.join('\n') !== testFiles(io.root, pkg.dir).join('\n'))
      return `test files of part ${item.label} differ from the files now`
  }
  return undefined
}

const verify = (options, io) => {
  const reasons = [...new Set(verifyReasons(io, options))]
  if (reasons.length === 0) {
    const receipt = loadReceipt(options.positional[0])
    io.out(`RECEIPT valid: ${receipt.parts.length} parts`)
    return 0
  }
  const more = reasons.length > 8 ? `; and ${reasons.length - 8} more` : ''
  io.out(`RECEIPT not valid: ${reasons.slice(0, 8).join('; ')}${more}`)
  return 1
}

/** Runs one command of the script. Returns the exit code. */
export const main = (argv, io) => {
  const [command, ...rest] = argv
  const options = parseOptions(rest)
  if (command === 'run') return run(options, io)
  if (command === 'verify') return verify(options, io)
  io.out('usage: node check-change.mjs run [options] | verify <receipt> [options]')
  return 2
}

const realGit = (root) => (args) => {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  return { status: result.status ?? 1, stdout: result.stdout ?? '' }
}

const realExec = ({ command, node26, root }) => {
  const env = { ...process.env }
  if (node26) env.PATH = `${NODE26_BIN}:${env.PATH}`
  const node = (spawnSync('node', ['--version'], { env, encoding: 'utf8' }).stdout ?? '').trim()
  if (node26 && !node.startsWith('v26.')) return { status: 1, output: `FAIL node 26 not found (got ${node})`, node }
  const result = spawnSync(process.execPath, [HEAVY, ...command], {
    cwd: root,
    env,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
  })
  return { status: result.status ?? 1, output: `${result.stdout ?? ''}${result.stderr ?? ''}`, node }
}

const isAlive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === 'EPERM'
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const top = spawnSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' })
  const root = top.status === 0 ? top.stdout.trim() : process.cwd()
  const io = {
    root,
    receiptsDir: process.env.WISHEM_RECEIPTS_DIR ?? join(STATE_DIR, 'receipts'),
    git: realGit(root),
    exec: realExec,
    now: () => Date.now(),
    isAlive,
    pid: process.pid,
    out: (line) => console.log(line),
  }
  process.exit(main(process.argv.slice(2), io))
}
