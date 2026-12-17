// Usage: node check-change.mjs run [--base <ref>] [--repeat <n>] [--ui] [--ui-all] [--ui-only] [--lint-test] [--packages a,b]
//          [--test-groups <n>] [--max-minutes <n>]
//        node check-change.mjs verify <receipt> [--commit <sha>] [--packages a,b] [--base <ref>]
//          [--need build,typecheck,lint,test,ui,repeat:<n>]
// `run` checks the changed packages and their dependents, each through heavy.mjs.
// Build and type check run as one group for all packages. Lint runs in parts of at most 2 packages.
// The tests run as unit-test parts, with no cache: one part for all packages but workbench-app (turbo --concurrency=4,
// 4 vitest workers), then one part for workbench-app (8 workers). Each repeat has the same two parts. heavy.mjs gives such a
// part 9 minutes, and runs one at a time on the machine. A unit-test part starts only in the first 30 seconds of the process, so
// that the call ends within 10 minutes; else the run stops with exit code 3. With WISHEM_UNIT_DEFER=1 (ship.mjs and
// finish-change.mjs), run does only the other parts, and exits 3 when a unit-test part remains. --test-groups above 1 runs each package alone
// in file groups, with the limits of each other part.
// Each unit-test part adds a line to <state>/unit-parts.csv: its time, peak anon memory of the container, and failed tests.
// Before each try of a UI part, the room check of ui-room.mjs can refuse: the run waits, and the try counts as no slot.
// --ui adds the UI parts of the selection of ui-select.mjs. --ui-all selects all specs. --ui-only plans the build group and the UI parts only.
// --lint-test plans the scripts part, lint, and the tests only (ship.mjs uses it), with the build of the test config.
// It writes a receipt and the logs to /workspace/.agent/wishem/receipts/. Exit codes of `run`:
// 0 passed or not needed, 1 a part failed, 2 usage error or dirty worktree, 3 stopped by --max-minutes or a unit-test part rule,
// 128 plus the signal number after SIGHUP, SIGINT, or SIGTERM (run again).
// `verify` accepts a receipt of an earlier commit when only `.changeset/*.md` files differ since that commit.
// `verify` exits 0 for a valid receipt, 1 for each other case, 2 for a usage error, 3 when no part is needed.
// A receipt is evidence of an honest run only.
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  appendFileSync,
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmdirSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isMain } from './main-guard.mjs'
import { failureLines } from './failure-lines.mjs'
import { STATE_DIR } from './state-dir.mjs'
import { isDirect, selectUi } from './ui-select.mjs'
import { browserContainer, checkRoom } from './ui-room.mjs'

const HEAVY = join(dirname(fileURLToPath(import.meta.url)), 'heavy.mjs')
const FORMAT = 3
/** The most spec files in one UI part of a list. */
export const UI_SPECS_PER_PART = 7
export const STYLE_GUIDE_SPEC = 'tests/style-guide.spec.ts'
const UI_RUN = 'nodejs/wishem/docs/flow-scripts/ui-run.mjs'
const MAX_TRIES = 40
const PART_BUDGET_MS = 140_000
// Same as heavy.mjs
const QUEUE_WAIT_MS = 100_000
// From the process start: the 600 s of one call, less the 540 s of a unit-test part and the time to end it.
const UNIT_START_MS = 30_000
const WORKBENCH_APP = '@thrashplay/wishem-workbench-app'
const UNIT_WORKERS = 4
const APP_WORKERS = 8
const UNIT_TURBO = ['--concurrency=4', '--log-prefix=task']
const UNIT_LOG_HEADER = 'time,commit,part,packages,exit,duration_ms,peak_anon_mb,tests,failed,failed_packages'
const CGROUP_DIR = process.env.WISHEM_CGROUP_DIR || '/sys/fs/cgroup'
const SAMPLE_MS = 2000
// One row of docker-host.csv.
const ROOM_WAIT_MS = 60_000
const MAX_LINES = 40
const SIGNALS = { SIGHUP: 1, SIGINT: 2, SIGTERM: 15 }
// Longer than the wait of heavy.mjs between SIGTERM and SIGKILL.
const STOP_GRACE_MS = 15_000
// Each process of a part has `<pid of the run>:<worktree>` in this variable.
const RUN_MARK = 'WISHEM_CHECK_RUN'
const KEEP_MS = 7 * 86_400_000
const DEFAULT_NEED = ['build', 'typecheck', 'lint', 'test']
const SCRIPT_OF = {
  build: 'build',
  typecheck: 'typecheck',
  lint: 'lint',
  test: 'test',
  repeat: 'test',
  ui: 'test:ui',
}
const GROUPED = ['build', 'typecheck', 'lint']
/** A lint part holds at most this many packages: a longer lint run is cut at 140 s by heavy.mjs. */
export const LINT_PACKAGES_PER_PART = 2
const GROUP = '(group)'
const SCRIPTS_PACKAGE = '(flow-scripts)'
const SCRIPTS_DIR = 'nodejs/wishem/docs/flow-scripts'
const VITEST_CONFIG = '@twin-digital/vitest-config'
const NO_CACHE = ['--only', '--cache=local:,remote:']
const LTS_MAJOR = { iron: 20, jod: 22, krypton: 24, lithium: 26 }
const SKIP_DIRS = new Set(['node_modules', 'dist', '.turbo', '.superpowers', '.git', 'coverage', 'fixtures'])
// Files that a test of another package reads. The packages run their tests when the file changes.
export const READERS = [
  [/^nodejs\/wishem\/docs\/architecture\//, ['@thrashplay/wishem-docs-check']],
  [/^nodejs\/wishem\/docs\/designer-guide\.md$/, ['@thrashplay/wishem']],
  [/^nodejs\/wishem\/workbench-app\/src\/styles\/tokens\.css$/, ['@thrashplay/wishem-docs-check']],
  [/^nodejs\/wishem\/[^/]+\/package\.json$/, ['@thrashplay/wishem-docs-check']],
  [/^nodejs\/wishem\/agent\/guide\/renderers\.md$/, ['@thrashplay/wishem-renderer-pixi']],
  [/^nodejs\/wishem\/sample-product\/(model|scripts|views)\//, ['@thrashplay/wishem-agent']],
  [/^nodejs\/wishem\/workbench-app\/src\//, ['@thrashplay/wishem-agent']],
  [/^nodejs\/wishem\/workbench\/(model|scripts)\//, ['@thrashplay/wishem-agent']],
  [/^nodejs\/wishem\/workbench-app\/tests\/fixtures\/refs\//, ['@thrashplay/wishem-command']],
  [
    /^nodejs\/wishem\/image-pipeline\/stages\//,
    ['@thrashplay/wishem-construct-manager', '@thrashplay/wishem-scripts', '@thrashplay/wishem-workbench'],
  ],
]
// A `test:ui` that is longer than one slot of heavy.mjs: selections (Playwright shards, or parts that a variable selects) that together hold each test.
const UI_SPLITS = {
  '@thrashplay/wishem-workbench-app': [
    // The tests of the style guide are independent and use no server of the computer.
    { shards: 8, args: ['--project=style-guide', '--fully-parallel'], env: ['WISHEM_E2E_SERVERS=none'] },
    // Each other file stays whole in one shard.
    { shards: 8, args: ['--grep-invert=style-guide\\.spec\\.ts'] },
  ],
  // The 8 tests of one file take 135 to 150 s, in 4 parts. `skipPart` of tests/support.ts reads the variable.
  // The longest part (the start limit test) takes about 45 s: the margin to the 140 s cut of heavy.mjs is 3x.
  '@thrashplay/wishem-designer-driver': [1, 2, 3, 4].map((part) => ({
    shards: 1,
    args: [],
    env: [`WISHEM_DRIVER_UI_PART=${String(part)}`],
  })),
}
/** Gives the split of the style guide spec of a package (shards, Playwright arguments, variables), or undefined. */
export const styleGuideSplit = (name) => UI_SPLITS[name]?.find(({ args }) => args.includes('--project=style-guide'))
// The spec that the env parts of a split divide.
const SPLIT_SPECS = { '@thrashplay/wishem-designer-driver': 'tests/driver.ui.test.ts' }
const DOC_FILE = /^(nodejs\/wishem\/docs\/|openspec\/|docs\/)|\.md$/
const RECEIPT_NAME = /^[0-9a-f]{8}-[0-9a-f]{12}\.json$/
const KEY_NAME = /^[0-9a-f]{8}-[0-9a-f]{12}$/
const LOG_NAME = /^[\w.@-]+__[\w.@:-]+\.log$/

const sha256 = (data) => createHash('sha256').update(data).digest('hex')
const safe = (text) => text.replaceAll(/[^\w.@-]/g, '_')
const lines = (text) => text.split('\n').filter((line) => line !== '')
const major = (text) => Number(/^v?(\d+)/.exec(String(text))?.[1])
const isTestKind = (kind) => kind === 'test' || kind === 'repeat'
const covers = (part, name) => part.package === name || (part.packages?.includes(name) ?? false)
const SCRIPT_KINDS = ['build', 'typecheck', 'lint', 'test']

const linkPackages = (raw) => {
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
      scripts: entry.json.scripts ?? {},
      dependencies: [...new Set(dependencies)].sort(),
    })
  }
  return packages
}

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
    if (typeof json.name === 'string') raw.set(json.name, { dir, json })
  }
  return linkPackages(raw)
}

/** Reads the packages of the merge base commit from git. */
const basePackages = (io, mergeBase) => {
  const raw = new Map()
  const listed = mergeBase === undefined ? undefined : io.git(['ls-tree', '-r', '--name-only', mergeBase])
  for (const file of lines(listed?.stdout ?? '')) {
    if (!/(^|\/)package\.json$/.test(file) || file.includes('node_modules')) continue
    const shown = io.git(['show', `${mergeBase}:${file}`])
    try {
      const json = JSON.parse(shown.stdout)
      if (typeof json.name === 'string') raw.set(json.name, { dir: dirname(file), json })
    } catch {
      // A file that is not valid JSON is not a package.
    }
  }
  return linkPackages(raw)
}

const ownerOf = (packages, file) => {
  let best
  for (const pkg of packages.values()) {
    if (file.startsWith(`${pkg.dir}/`) && (best === undefined || pkg.dir.length > best.dir.length)) best = pkg
  }
  return best
}

/** Returns the sorted names of the packages that own a changed file (longest folder prefix). */
export const changedPackages = (packages, files) => {
  const found = new Set()
  for (const file of files) {
    const owner = ownerOf(packages, file)
    if (owner) found.add(owner.name)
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

const scriptTests = (root) => {
  const folder = join(root, SCRIPTS_DIR)
  if (!existsSync(folder)) return []
  return readdirSync(folder)
    .filter((name) => name.endsWith('.test.mjs'))
    .sort()
    .map((name) => `${SCRIPTS_DIR}/${name}`)
}

const hasTrackedTests = (io, dir) =>
  lines(io.git(['ls-files', '--', dir]).stdout).some((file) => /\.test\.[cm]?[jt]sx?$/.test(file))

const groupsOf = (files, count) => {
  const size = Math.max(1, Math.min(count, files.length))
  return Array.from({ length: size }, (_, index) => files.filter((_file, at) => at % size === index))
}

/**
 * Returns the command (without heavy.mjs) of one part. `names` is a name or a list of names.
 * A list makes the command of the unit-test part of more than one package.
 */
export const commandFor = (kind, names, files) => {
  const filters = [names].flat().flatMap((name) => ['--filter', name])
  const turbo = (task, extra = []) => ['pnpm', 'exec', 'turbo', 'run', task, ...filters, ...extra]
  if (kind === 'ui') return turbo('test:ui', NO_CACHE)
  if (isTestKind(kind)) {
    const unit = Array.isArray(names) ? UNIT_TURBO : []
    return turbo('test', [...NO_CACHE, ...unit, ...(files ? ['--', ...files] : [])])
  }
  // CI makes lint.js skip the ESLint cache: a cache from a run with no `dist` holds a stale fault.
  if (kind === 'lint') return ['env', 'CI=true', ...turbo(kind)]
  return turbo(kind)
}

/** Returns the commands of the parts of a split `test:ui`, or undefined when the package has no split. */
const uiCommands = (name) =>
  UI_SPLITS[name]?.flatMap(({ shards, args, env }) =>
    Array.from({ length: shards }, (_, at) => [
      // turbo passes a variable that turbo.json does not name only in the loose mode.
      ...(env ? ['env', ...env] : []),
      ...commandFor('ui', name),
      ...(env ? ['--env-mode=loose'] : []),
      ...(args.length > 0 || shards > 1 ? ['--'] : []),
      ...args,
      ...(shards > 1 ? [`--shard=${at + 1}/${shards}`] : []),
    ]),
  )

/**
 * Gives the UI parts of a selection: `all` is the full `test:ui`, a list is parts of at most UI_SPECS_PER_PART specs.
 * `direct` is for a `node --test` package: its list parts run through `ui-run.mjs`.
 * A list with the style guide spec also gets the style guide shards of UI_SPLITS.
 * @returns {{ id: string, kind: 'ui', command: string[], specs?: string[], group?: { index: number, count: number } }[]}
 */
export const uiParts = (name, selection, direct = false) => {
  if (selection === 'none') return []
  if (selection === 'all') {
    const split = uiCommands(name)
    if (split === undefined) return [{ id: 'ui', kind: 'ui', command: commandFor('ui', name) }]
    return split.map((command, at) => {
      const group = { index: at + 1, count: split.length }
      return { id: partId({ kind: 'ui', group }), kind: 'ui', group, command }
    })
  }
  const guide = UI_SPLITS[name]?.find(({ args }) => args.includes('--project=style-guide'))
  const shards = guide && selection.includes(STYLE_GUIDE_SPEC) ? uiCommands(name).slice(0, guide.shards) : []
  const specs = selection.filter((file) => shards.length === 0 || file !== STYLE_GUIDE_SPEC).sort()
  const parts = shards.map((command, at) => ({
    id: `ui-guide:g${at + 1}of${shards.length}`,
    kind: 'ui',
    group: { index: at + 1, count: shards.length },
    specs: [STYLE_GUIDE_SPEC],
    command,
  }))
  const count = Math.ceil(specs.length / UI_SPECS_PER_PART)
  const split = specs.includes(SPLIT_SPECS[name]) ? UI_SPLITS[name] : undefined
  for (let at = 0; at < count; at += 1) {
    const files = specs.slice(at * UI_SPECS_PER_PART, (at + 1) * UI_SPECS_PER_PART)
    const id = `ui-specs:g${at + 1}of${count}`
    const command = direct ? ['node', UI_RUN, 'run', name, ...files] : [...commandFor('ui', name), '--', ...files]
    if (split === undefined) parts.push({ id, kind: 'ui', specs: files, command })
    else
      for (const [index, { env }] of split.entries())
        parts.push({ id: `${id}-env${index + 1}`, kind: 'ui', specs: files, command: ['env', ...env, ...command] })
  }
  return parts
}

const partId = (part) => {
  const base = part.kind === 'repeat' ? `repeat-${part.repeat}` : part.kind
  return part.group ? `${base}:g${part.group.index}of${part.group.count}` : base
}

const groupPart = (kind, packages, whole, repeat) => {
  const base = repeat ? `repeat-${repeat}` : kind
  return {
    package: GROUP,
    kind,
    ...(repeat ? { repeat } : {}),
    ...(isTestKind(kind) ? { unit: UNIT_WORKERS } : {}),
    packages,
    id: whole ? base : `${base}:${sha256(packages.join(',')).slice(0, 6)}`,
    command: commandFor(kind, packages),
  }
}

/** Returns the packages of the scope with `test:ui`, and each package outside it that the selection names. */
const uiNames = (packages, names, selection) => [
  ...new Set([
    ...names.filter((name) => 'test:ui' in (packages.get(name)?.scripts ?? {})),
    ...[...selection].filter(([, value]) => value !== 'none').map(([name]) => name),
  ]),
]

/** Gives the UI selection of a run or of a verify: `all` with `--ui-all`, else the changed specs of the diff. */
const uiSelection = (io, packages, options, found) => {
  const given = options.values['--packages'] !== undefined
  const chosen = new Map()
  const diff = selectUi(packages, found.files ?? [], io.root)
  for (const name of uiNames(packages, found.names, given ? new Map() : diff)) {
    chosen.set(name, options.flags.has('--ui-all') ? 'all' : (diff.get(name) ?? 'none'))
  }
  return chosen
}

/** Builds the list of parts for the packages, in run order. */
const planParts = (root, packages, names, options) => {
  const plan = []
  const active = names.filter((name) => SCRIPT_KINDS.some((script) => script in packages.get(name).scripts))
  const needsTest = active.some((name) => 'test' in packages.get(name).scripts)
  const uiOnly = options.uiOnly === true
  if (options.scripts && !uiOnly) {
    plan.push({
      package: SCRIPTS_PACKAGE,
      kind: 'scripts',
      id: 'scripts',
      command: ['node', '--test', ...options.scripts],
    })
  }
  const lintTest = options.lintTest === true && !uiOnly
  for (const kind of uiOnly ? ['build']
  : lintTest ? ['build', 'lint']
  : GROUPED) {
    let group = active.filter((name) => kind in packages.get(name).scripts)
    const config = packages.get(VITEST_CONFIG)
    if (
      kind === 'build' &&
      needsTest &&
      !uiOnly &&
      config &&
      'build' in config.scripts &&
      !group.includes(VITEST_CONFIG)
    )
      group = [...group, VITEST_CONFIG]
    if (lintTest && kind === 'build') group = group.filter((name) => name === VITEST_CONFIG)
    if (kind === 'lint') {
      for (let at = 0; at < group.length; at += LINT_PACKAGES_PER_PART)
        plan.push(groupPart(kind, group.slice(at, at + LINT_PACKAGES_PER_PART), false))
    } else if (group.length > 0) plan.push(groupPart(kind, group, true))
  }
  const whole = options.groups === 1
  if (whole && !uiOnly) {
    const tested = active.filter((name) => 'test' in packages.get(name).scripts)
    const shared = tested.filter((name) => name !== WORKBENCH_APP)
    for (let index = 0; index <= options.repeat; index += 1) {
      const kind = index === 0 ? 'test' : 'repeat'
      if (shared.length > 0) plan.push(groupPart(kind, shared, true, index))
      if (tested.includes(WORKBENCH_APP)) {
        const base = { package: WORKBENCH_APP, kind, ...(index ? { repeat: index } : {}) }
        plan.push({ ...base, id: partId(base), unit: APP_WORKERS, command: commandFor(kind, WORKBENCH_APP) })
      }
    }
  }
  const uiExtra = uiNames(packages, names, options.selection ?? new Map()).filter((name) => !active.includes(name))
  for (const name of [...active, ...uiExtra]) {
    const pkg = packages.get(name)
    const add = (kind, repeat) => {
      const base = { package: name, kind, ...(repeat ? { repeat } : {}) }
      const files = testFiles(root, pkg.dir)
      if (files.length > 1) {
        const groups = groupsOf(files, options.groups)
        for (const [at, group] of groups.entries()) {
          const part = { ...base, group: { index: at + 1, count: groups.length }, files: group }
          plan.push({ ...part, id: partId(part), command: commandFor(kind, name, group) })
        }
        return
      }
      plan.push({ ...base, id: partId(base), command: commandFor(kind, name) })
    }
    if ('test' in pkg.scripts && !uiOnly && !whole) {
      add('test')
      for (let index = 1; index <= options.repeat; index += 1) add('repeat', index)
    }
    if (!options.ui || !('test:ui' in pkg.scripts)) continue
    for (const part of uiParts(
      name,
      options.selection?.get(name) ?? 'none',
      isDirect(packages.get(name).scripts['test:ui']),
    ))
      plan.push({ package: name, ...part })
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
  const options = { positional: [], flags: new Set(), values: {}, errors: [] }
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
    const word = args[at]
    const equals = word.startsWith('--') ? word.indexOf('=') : -1
    const arg = equals === -1 ? word : word.slice(0, equals)
    const inline = equals === -1 ? undefined : word.slice(equals + 1)
    if (withValue.has(arg)) {
      const value = inline ?? args[(at += 1)]
      if (value === undefined || value === '') options.errors.push(`${arg} needs a value`)
      else options.values[arg] = value
    } else if (arg === '--ui' || arg === '--ui-all' || arg === '--ui-only' || arg === '--lint-test') {
      if (inline === undefined) options.flags.add(arg)
      else options.errors.push(`${arg} takes no value`)
    } else if (arg.startsWith('--')) options.errors.push(`unknown flag ${arg}`)
    else if (arg.startsWith('-')) options.errors.push(`unknown argument ${arg}`)
    else options.positional.push(arg)
  }
  return options
}

const listOf = (text) => text.split(',').filter((item) => item !== '')

/** Returns the first usage error of the options, or undefined. */
const usageError = (io, options) => {
  if (options.errors.length > 0) return options.errors[0]
  for (const name of ['--packages', '--need']) {
    const value = options.values[name]
    if (value !== undefined && listOf(value).length === 0) return `${name} needs a list`
  }
  const base = options.values['--base']
  if (base !== undefined && io.git(['merge-base', '--is-ancestor', base, 'origin/main']).status !== 0)
    return `--base ${base} is not a commit that is an ancestor of origin/main`
  return undefined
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

const LOCK_FILE = 'pnpm-lock.yaml'
const ENTRY_SECTIONS = new Set(['importers', 'packages', 'snapshots'])

/** Splits a lock file into sections, and the entry sections into entries. Blank lines are dropped. */
const parseLock = (text) => {
  const sections = new Map()
  let section
  let entry
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue
    if (!/^[ #]/.test(line)) {
      const key = line.slice(0, line.indexOf(':'))
      section = { lines: [], entries: new Map() }
      entry = undefined
      sections.set(key, section)
      if (!ENTRY_SECTIONS.has(key)) section.lines.push(line)
    } else if (section) {
      if (
        /^ {2}\S/.test(line) &&
        /:( \{\})?$/.test(line.trimEnd()) &&
        ENTRY_SECTIONS.has([...sections.keys()].at(-1))
      ) {
        const key = line
          .trim()
          .replace(/:( \{\})?$/, '')
          .replaceAll(/^['"]|['"]$/g, '')
        entry = []
        section.entries.set(key, entry)
      }
      if (entry) entry.push(line)
      else section.lines.push(line)
    }
  }
  return sections
}

/** Returns the scope of a change of pnpm-lock.yaml between the merge base and the commit. */
export const lockScope = (io, packages, mergeBase, commit) => {
  const everything = (reason) => ({ all: true, reason: `${LOCK_FILE}: ${reason}, so all packages are needed` })
  const read = (ref) => {
    const shown = ref === undefined ? undefined : io.git(['show', `${ref}:${LOCK_FILE}`])
    return shown?.status === 0 ? parseLock(shown.stdout) : undefined
  }
  const before = read(mergeBase)
  const after = read(commit)
  if (!before?.has('importers') || !after?.has('importers')) return everything('cannot compare the lock file')
  const same = (left, right) => left.join('\n') === right.join('\n')
  for (const key of new Set([...before.keys(), ...after.keys()])) {
    if (ENTRY_SECTIONS.has(key)) continue
    if (!before.has(key) || !after.has(key) || !same(before.get(key).lines, after.get(key).lines))
      return everything(`section ${key} changed`)
  }
  for (const key of ['packages', 'snapshots']) {
    const left = before.get(key)?.entries ?? new Map()
    const right = after.get(key)?.entries ?? new Map()
    for (const [name, lines] of left) {
      if (right.has(name) && !same(lines, right.get(name))) return everything(`entry ${name} of ${key} changed`)
    }
  }
  const oldImporters = before.get('importers').entries
  const newImporters = after.get('importers').entries
  const changed = [...new Set([...oldImporters.keys(), ...newImporters.keys()])].filter(
    (key) => !oldImporters.has(key) || !newImporters.has(key) || !same(oldImporters.get(key), newImporters.get(key)),
  )
  const names = new Set()
  let previous
  for (const folder of changed) {
    if (folder === '.') return everything('root importer changed')
    const current = [...packages.values()].find((pkg) => pkg.dir === folder)
    if (current) {
      names.add(current.name)
      continue
    }
    previous ??= basePackages(io, mergeBase)
    const gone = [...previous.values()].find((pkg) => pkg.dir === folder)
    if (!gone) return everything(`importer ${folder} is not a package`)
    for (const name of withDependents(previous, [gone.name])) names.add(name)
  }
  const list = [...names].sort()
  const reason =
    list.length > 0 ? `${LOCK_FILE}: importers of ${list.join(', ')} changed` : `${LOCK_FILE}: no importer changed`
  return { names: list, reason }
}

/** Sorts each changed file: its package, the packages that read it, the flow scripts, or all packages. */
const classify = (io, packages, files, mergeBase, commit) => {
  const direct = new Set()
  const reasons = []
  const first = []
  let all = false
  let scripts = false
  let previous
  for (const file of files) {
    const readers = READERS.filter(([pattern]) => pattern.test(file)).flatMap(([, names]) => names)
    for (const name of readers) direct.add(name)
    const owner = ownerOf(packages, file)
    if (file === LOCK_FILE) {
      const found = lockScope(io, packages, mergeBase, commit)
      if (found.all) all = true
      for (const name of found.names ?? []) direct.add(name)
      first.push(found.reason)
    } else if (owner) {
      direct.add(owner.name)
    } else if (file.startsWith('.changeset/')) {
      continue
    } else if (readers.length > 0) {
      reasons.push(`${file}: read by tests of ${readers.join(', ')}`)
    } else if (file.startsWith(`${SCRIPTS_DIR}/`)) {
      scripts = true
      reasons.push(`${file}: flow script, node --test of its folder`)
    } else if (DOC_FILE.test(file)) {
      reasons.push(`${file}: documentation that no test reads`)
    } else {
      previous ??= basePackages(io, mergeBase)
      const gone = ownerOf(previous, file)
      if (gone) {
        for (const name of withDependents(previous, [gone.name])) direct.add(name)
        reasons.push(`${file}: package ${gone.name} is deleted, so its dependents are needed`)
      } else {
        all = true
        reasons.push(`${file}: no package owns it, so all packages are needed`)
      }
    }
  }
  const seeds = all ? [...packages.keys()] : [...direct].filter((name) => packages.has(name))
  return {
    names: withDependents(packages, seeds),
    scripts: scripts ? scriptTests(io.root) : undefined,
    reasons: [...new Set([...first, ...reasons])],
  }
}

/** Returns the checks that a change needs. `run` and `verify` both use it. */
const needFor = (io, packages, options, commit) => {
  const given = options.values['--packages']
  const base = options.values['--base'] ?? 'origin/main'
  const mergeBase = gitText(io, ['merge-base', commit, base])
  const diff =
    mergeBase === undefined ? undefined : gitText(io, ['diff', '--name-only', '--no-renames', mergeBase, commit])
  if (diff === undefined) return undefined
  if (given !== undefined) return { names: listOf(given), reasons: [], explicit: true, files: lines(diff) }
  const found = classify(io, packages, lines(diff), mergeBase, commit)
  const empty = found.names.length === 0 && found.scripts === undefined
  const reason = found.reasons.length > 0 ? found.reasons.join('; ') : 'no changed file needs a check'
  return { ...found, files: lines(diff), mergeBase, empty, reason }
}

const scopeLine = (found) => {
  const shown = found.reasons.slice(0, 3).join('; ')
  const more = found.reasons.length > 3 ? `; and ${found.reasons.length - 3} more` : ''
  return `CHECK scope: ${shown}${more}`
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

const isPassed = (part) =>
  (part.result === 'passed' || part.result === 'notests') && part.cleanBefore === true && part.cleanAfter === true

const readLog = (path) => {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    return ''
  }
}

const TAGS = { cut: 'CUT', noslot: 'NO SLOT', dirty: 'DIRTY', wrongnode: 'WRONG NODE' }
const tagOf = (part) =>
  part.result === 'zero' ?
    `0 TESTS RAN, ${part.skipped ?? 0} skipped or todo`
  : (TAGS[part.result] ?? `exit ${part.exit}`)

const report = (io, state) => {
  const { parts, pending, receipt, stopped, names, noScripts } = state
  const unknown = parts.filter((part) => part.result === 'unknown')
  const failed = parts.filter((part) => !isPassed(part) && part.result !== 'unknown')
  const total = parts.length + pending.length
  const head =
    state.signal ?
      `CHECK STOPPED by ${state.signal}: the part ${pending[0].id} was not run. ${pending.length} parts remain. Run the same command again to resume.`
    : state.deferred ? `CHECK DEFERRED: ${pending.length} unit-test part(s) left for their own call`
    : stopped ? `CHECK STOPPED: ${pending.length} parts remain. Run the same command again to resume.`
    : failed.length > 0 ?
      `CHECK FAILED: ${failed.length} of ${total} parts failed${unknown.length > 0 ? `, ${unknown.length} not known` : ''}`
    : `CHECK passed: ${total} parts`
  const packageLines = names.map((name) => {
    if (noScripts.includes(name)) return { name, ok: true, text: `${name}: no scripts` }
    const done = parts.filter((part) => covers(part, name))
    const later = pending.filter((part) => covers(part, name)).length
    const bad = done.filter((part) => !isPassed(part))
    const tags = bad.filter((part) => part.result !== 'unknown').map((part) => `${part.id} (${tagOf(part)})`)
    const unclear = bad.filter((part) => part.result === 'unknown').map((part) => part.id)
    const text = `${name}: ${done.length - bad.length}/${done.length + later} parts passed`
    return {
      name,
      ok: bad.length === 0 && later === 0,
      text: `${text}${later > 0 ? `, ${later} not run` : ''}${tags.length > 0 ? `; FAILED ${tags.join(', ')}` : ''}${unclear.length > 0 ? `; NOT KNOWN ${unclear.join(', ')}` : ''}`,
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

/** Reads the Node major that the repo needs from `engines`, or from `.nvmrc`. */
const requiredMajor = (root) => {
  try {
    const engines = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).engines?.node
    const found = /\d+/.exec(String(engines ?? ''))
    if (found) return Number(found[0])
  } catch {
    // No package.json or no engines.
  }
  try {
    const text = readFileSync(join(root, '.nvmrc'), 'utf8').trim()
    return /^v?\d/.test(text) ? major(text) : LTS_MAJOR[text.replace('lts/', '')]
  } catch {
    return undefined
  }
}

/** Returns one line when the Node of PATH is not the required major, or undefined. */
const nodeProblem = (io, needed) => {
  const found = io.nodeVersion()
  if (needed === undefined || major(found) === needed) return undefined
  const folder = io.nodeFolder(needed)
  const fix =
    folder ? `Start the command with PATH=${folder}:$PATH` : `No Node ${needed} is under ~/.nvm/versions/node/`
  return `required Node ${needed}, found ${found === '' ? 'none' : found}. ${fix}`
}

const prune = (io, key) => {
  const limit = io.now() - KEEP_MS
  const stale = (file) => {
    try {
      return statSync(file).mtimeMs < limit
    } catch {
      return false
    }
  }
  const logsDir = join(io.receiptsDir, 'logs')
  for (const name of readdirSync(io.receiptsDir)) {
    if (RECEIPT_NAME.test(name) && !name.startsWith(key) && stale(join(io.receiptsDir, name)))
      unlinkSync(join(io.receiptsDir, name))
  }
  if (!existsSync(logsDir)) return
  for (const folder of readdirSync(logsDir)) {
    if (!KEY_NAME.test(folder) || folder === key) continue
    // A run holds the lock of its key while it works.
    const pid = Number.parseInt(readLog(join(io.receiptsDir, `${folder}.json.lock`)), 10)
    if (Number.isInteger(pid) && io.isAlive(pid)) continue
    for (const name of readdirSync(join(logsDir, folder))) {
      if (LOG_NAME.test(name) && stale(join(logsDir, folder, name))) unlinkSync(join(logsDir, folder, name))
    }
    try {
      rmdirSync(join(logsDir, folder))
    } catch {
      // The folder still holds a file of another name.
    }
  }
}

const uiLabel = (selection = 'none') => (Array.isArray(selection) ? `${selection.length} specs` : selection)

const fail = (io, text, code) => {
  io.out(`CHECK: ${text}`)
  return code
}

const run = async (options, io, processStart) => {
  const usage = usageError(io, options)
  if (usage !== undefined) return fail(io, usage, 2)
  const packages = discoverPackages(io.root)
  const commit = gitText(io, ['rev-parse', 'HEAD'])
  const tree = gitText(io, ['rev-parse', 'HEAD^{tree}'])
  if (commit === undefined || tree === undefined) return fail(io, 'git cannot read HEAD', 2)
  const found = needFor(io, packages, options, commit)
  if (found === undefined) return fail(io, 'git cannot find the changed files', 2)
  const { names } = found
  const unknown = names.filter((name) => !packages.has(name))
  if (unknown.length > 0) return fail(io, `unknown package: ${unknown.join(', ')}`, 2)
  if (found.empty) {
    io.out(`CHECK not needed: ${found.reason}`)
    return 0
  }
  const groups = count(options.values['--test-groups'], 1, 1)
  const repeat = count(options.values['--repeat'], 0, 0)
  const maxMinutes = count(options.values['--max-minutes'], 8, 3)
  if (Number.isNaN(groups) || Number.isNaN(repeat) || Number.isNaN(maxMinutes))
    return fail(io, 'a number option is not valid (--max-minutes is at least 3)', 2)
  const uiOn = options.flags.has('--ui') || options.flags.has('--ui-only')
  const selection = uiOn ? uiSelection(io, packages, options, found) : new Map()
  const plan = planParts(io.root, packages, names, {
    repeat,
    ui: uiOn,
    uiOnly: options.flags.has('--ui-only'),
    lintTest: options.flags.has('--lint-test'),
    selection,
    groups,
    scripts: found.scripts,
  })
  if (await io.endOrphans?.()) io.out('CHECK: ended the part of a stopped run in this worktree')
  if (!isClean(io)) return fail(io, 'the worktree is not clean. Commit the changes first.', 2)
  const wrong = nodeProblem(io, requiredMajor(io.root))
  if (wrong !== undefined) return fail(io, wrong, 2)
  if (found.reasons.length > 0) io.out(scopeLine(found))
  if (uiOn)
    for (const name of uiNames(packages, names, selection)) io.out(`CHECK ui: ${name} ${uiLabel(selection.get(name))}`)
  const key = `${commit.slice(0, 8)}-${commandHash(plan)}`
  mkdirSync(io.receiptsDir, { recursive: true })
  prune(io, key)
  const path = join(io.receiptsDir, `${key}.json`)
  if (!acquireLock(io, `${path}.lock`)) return fail(io, `another run writes ${path}`, 2)
  try {
    const context = { io, options, plan, found, packages, commit, tree, key, path, maxMinutes, selection, processStart }
    return await runParts(context)
  } finally {
    unlinkSync(`${path}.lock`)
  }
}

/** Returns the queue of the plan. A resume cuts the passed packages out of a group and runs the failed ones alone. */
const queueOf = (plan, parts, earlier) =>
  plan.flatMap((item) => {
    if (!item.packages) return [item]
    const done = new Set(
      parts
        .filter(
          (part) =>
            part.kind === item.kind &&
            part.repeat === item.repeat &&
            part.packages?.every((name) => item.packages.includes(name)),
        )
        .flatMap((part) => part.packages),
    )
    const rest = item.packages.filter((name) => !done.has(name))
    const failed = new Set(
      earlier
        .filter((part) => part.kind === item.kind && part.repeat === item.repeat && part.result === 'failed')
        .flatMap((part) => part.packages ?? []),
    )
    const lists = [rest.filter((name) => !failed.has(name)), rest.filter((name) => failed.has(name))]
    const queued = lists.filter((list) => list.length > 0)
    if (queued.length === 1 && queued[0].length === item.packages.length) return [item]
    return queued.map((list) => groupPart(item.kind, list, false, item.repeat))
  })

const plain = (raw) => raw.replaceAll(new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g'), '')

/** Counts the tests that passed or failed, and the tests that did not run, from vitest or `node --test`. */
const summarize = (raw) => {
  const output = plain(raw)
  const total = (counts, word) => counts.reduce((sum, item) => sum + (item[word] ?? 0), 0)
  const vitest = [...output.matchAll(/\bTests\s+((?:\d+ \w+ \| )*\d+ \w+) \(\d+\)/g)].map(([, list]) =>
    Object.fromEntries([...list.matchAll(/(\d+) (\w+)/g)].map(([, amount, word]) => [word, Number(amount)])),
  )
  const node = Object.fromEntries(
    ['pass', 'fail', 'skipped', 'todo'].map((word) => [
      word,
      [...output.matchAll(new RegExp(`^(?:# |ℹ )${word} (\\d+)`, 'gm'))].reduce(
        (sum, found) => sum + Number(found[1]),
        0,
      ),
    ]),
  )
  const counts =
    vitest.length > 0 ? vitest : [{ passed: node.pass, failed: node.fail, skipped: node.skipped, todo: node.todo }]
  const cached = /Cached:\s+(\d+) cached, (\d+) total/.exec(output)
  return {
    tests: total(counts, 'passed') + total(counts, 'failed'),
    failed: total(counts, 'failed'),
    skipped: total(counts, 'skipped') + total(counts, 'todo'),
    cached: cached ? { hit: Number(cached[1]), total: Number(cached[2]) } : null,
  }
}

/** Counts the tests of each package from the lines that turbo prefixes with `<package>:test:`. */
const perPackage = (raw, names) => {
  const all = plain(raw).split('\n')
  return new Map(
    names.map((name) => {
      const prefix = `${name}:test:`
      const own = all.filter((line) => line.startsWith(prefix)).map((line) => line.slice(prefix.length + 1))
      const { tests, skipped, failed } = summarize(own.join('\n'))
      return [name, { tests, skipped, failed }]
    }),
  )
}

const addUnitLog = (io, row) => {
  if (!io.unitLog) return
  try {
    mkdirSync(dirname(io.unitLog), { recursive: true })
    if (!existsSync(io.unitLog)) appendFileSync(io.unitLog, `${UNIT_LOG_HEADER}\n`)
    appendFileSync(io.unitLog, `${row.join(',')}\n`)
  } catch {
    // The log must never stop a check.
  }
}

/** Counts the tests that passed or failed from the summary of Playwright or of node --test. */
const countUiTests = (raw) => {
  const text = plain(raw)
  const playwright = [...text.matchAll(/^(?:\S+:test:ui:)?\s+(\d+) (?:passed|failed|flaky)\b/gm)].reduce(
    (sum, found) => sum + Number(found[1]),
    0,
  )
  const node = [...text.matchAll(/^(?:\S+:test:ui:)?\s*ℹ (?:pass|fail) (\d+)\s*$/gm)].reduce(
    (sum, found) => sum + Number(found[1]),
    0,
  )
  return playwright + node
}

/** Returns the packages of the names that have a turbo ERROR line. */
const erroredPackages = (raw, names) => {
  const named = new Set([...plain(raw).matchAll(/^(\S+)#[^\s:]+:\s+ERROR\s/gm)].map((found) => found[1]))
  return names.filter((name) => named.has(name))
}

const runParts = async (context) => {
  const { io, options, plan, found, packages, commit, tree, key, path, maxMinutes, selection, processStart } = context
  const { names } = found
  const started = io.now()
  const needed = requiredMajor(io.root)
  const old = loadReceipt(path)
  const kept = old?.format === FORMAT && old.commit === commit && Array.isArray(old.parts) ? old.parts : []
  const fits = (part) =>
    plan.some((item) =>
      item.packages ?
        item.kind === part.kind &&
        item.repeat === part.repeat &&
        part.packages?.every((name) => item.packages.includes(name))
      : item.package === part.package && item.id === part.id,
    )
  const parts = kept.filter((part) => isPassed(part) && part.worktree === io.root && fits(part))
  const queue = queueOf(plan, parts, kept).filter(
    (item) => item.packages || !parts.some((part) => part.package === item.package && part.id === item.id),
  )
  const deferred = io.deferUnits ? queue.filter((item) => item.unit) : []
  for (const item of deferred) queue.splice(queue.indexOf(item), 1)
  const noScripts = names.filter((name) => !SCRIPT_KINDS.some((script) => script in packages.get(name).scripts))
  const logDir = join(io.receiptsDir, 'logs', key)
  const save = () => {
    const receipt = {
      format: FORMAT,
      commit,
      tree,
      base: options.values['--base'] ?? 'origin/main',
      mergeBase: found.mergeBase ?? null,
      packages: names,
      noScripts,
      scripts: found.scripts ?? null,
      ui: Object.fromEntries([...selection].filter(([, value]) => value !== 'none')),
      commands: plan.map((part) => ({ package: part.package, id: part.id, command: part.command })),
      createdAt: old?.createdAt ?? new Date(started).toISOString(),
      updatedAt: new Date(io.now()).toISOString(),
      parts,
    }
    const temp = `${path}.${io.pid}.tmp`
    writeFileSync(temp, JSON.stringify(receipt, null, 2))
    renameSync(temp, path)
  }
  const state = { parts, pending: queue, receipt: path, stopped: false, names, noScripts }
  const keptCount = parts.length
  const finish = (code) => {
    save()
    report(io, state)
    return code
  }
  const stop = (output) => {
    if (parts.some((part) => !isPassed(part))) return finish(1)
    state.stopped = true
    const code = finish(3)
    const held = output?.includes('wishem-unit.lock is held')
    if (held) io.out('WAIT unit lock wishem-unit.lock is held; run the same command again')
    else if (parts.length === keptCount) io.out('WAIT no part ended in this call; run the same command again')
    return code
  }
  mkdirSync(logDir, { recursive: true })
  const queueWait = () =>
    Math.min(
      QUEUE_WAIT_MS,
      queue[0].unit ?
        UNIT_START_MS - (io.now() - processStart)
      : maxMinutes * 60_000 - (io.now() - started) - PART_BUDGET_MS,
    )
  while (queue.length > 0) {
    const item = queue[0]
    if (queueWait() < 1000) return stop()
    if (!isClean(io)) return finish(2)
    const begin = io.now()
    let result
    let tries = 0
    for (; tries < MAX_TRIES; tries += 1) {
      const wait = queueWait()
      if (wait < 1000) break
      if (item.kind === 'ui' && io.uiRoom) {
        const room = io.uiRoom({ own: [browserContainer(join(io.root, packages.get(item.package).dir))] })
        if (!room.ok) {
          io.out(`CHECK ui-room: ${room.reasons.join('; ')}`)
          await io.sleep(Math.min(ROOM_WAIT_MS, wait))
          result = { status: 75, output: `${room.line}\n`, node: io.nodeVersion?.() }
          if (io.stopSignal?.()) break
          continue
        }
      }
      const env = item.unit ? { WISHEM_HEAVY_UNIT: '1', VITEST_MAX_WORKERS: String(item.unit) } : undefined
      result = await io.exec({ command: item.command, root: io.root, wait, env })
      if (result.status !== 75 || io.stopSignal?.()) break
    }
    const signal = io.stopSignal?.()
    // turbo ends a stopped task without the cleanup of browser-server.
    if (item.kind === 'ui' && (signal || result?.status === 124))
      io.removeBrowser?.(join(io.root, packages.get(item.package).dir))
    if (signal) {
      state.stopped = true
      state.signal = signal
      return finish(128 + SIGNALS[signal])
    }
    if (result === undefined || (result.status === 75 && tries < MAX_TRIES)) {
      return stop(item.unit ? result?.output : undefined)
    }
    // A resume plans a unit-test part again, so a cut one is not split.
    if (result.status === 124 && item.packages?.length > 1 && !item.unit) {
      const half = Math.ceil(item.packages.length / 2)
      queue.splice(
        0,
        1,
        groupPart(item.kind, item.packages.slice(0, half), false),
        groupPart(item.kind, item.packages.slice(half), false),
      )
      continue
    }
    const cleanAfter = isClean(io)
    const logPath = join(
      logDir,
      `${safe(item.package === GROUP ? `${item.kind}-${item.packages.length}` : item.package)}__${safe(item.id)}.log`,
    )
    const badNode = needed !== undefined && major(result.node) !== needed
    const output =
      badNode ? `${result.output}\nFAIL Node ${result.node}, the repo needs Node ${needed}\n` : result.output
    writeFileSync(logPath, output)
    const summary = summarize(result.output)
    const { skipped, cached } = summary
    const shard = item.kind === 'ui' && (item.group !== undefined || item.specs !== undefined)
    const counts = item.packages && item.unit ? perPackage(result.output, item.packages) : undefined
    const tests = shard ? countUiTests(result.output) : summary.tests
    const counted = isTestKind(item.kind) || item.kind === 'scripts' || shard
    let outcome =
      result.status === 75 ? 'noslot'
      : result.status === 124 ? 'cut'
      : result.status !== 0 ? 'failed'
      : cleanAfter ? 'passed'
      : 'dirty'
    if (outcome === 'passed' && badNode) outcome = 'wrongnode'
    const empty = (name) => (hasTrackedTests(io, packages.get(name).dir) ? 'zero' : 'notests')
    if (outcome === 'passed' && counted && !counts && tests === 0)
      outcome = shard || item.kind === 'scripts' ? 'zero' : empty(item.package)
    const results = new Map(
      [...(counts ?? [])].map(([name, count]) => [
        name,
        outcome === 'passed' && count.tests === 0 ? empty(name) : outcome,
      ]),
    )
    const zero = [...results].filter(([, verdict]) => verdict === 'zero').map(([name]) => name)
    if (results.size > 0 && [...results.values()].every((verdict) => verdict === 'notests')) outcome = 'notests'
    const named = outcome === 'failed' && item.packages ? erroredPackages(result.output, item.packages) : []
    const [apart, apartVerdict, rest] = named.length > 0 ? [named, 'failed', 'unknown'] : [zero, 'zero', 'passed']
    const split =
      apart.length > 0 && apart.length < item.packages?.length ?
        [
          [groupPart(item.kind, apart, false, item.repeat), apartVerdict],
          [
            groupPart(
              item.kind,
              item.packages.filter((name) => !apart.includes(name)),
              false,
              item.repeat,
            ),
            rest,
          ],
        ]
      : [[item, zero.length > 0 && outcome === 'passed' ? 'zero' : outcome]]
    const sum = (source, field) => counts && source.packages.reduce((total, name) => total + counts.get(name)[field], 0)
    for (const [source, verdict] of split)
      parts.push({
        package: source.package,
        ...(source.packages ? { packages: source.packages } : {}),
        id: source.id,
        kind: source.kind,
        ...(source.repeat ? { repeat: source.repeat } : {}),
        ...(source.group ? { group: source.group, ...(source.files ? { files: source.files } : {}) } : {}),
        ...(source.specs ? { specs: source.specs } : {}),
        command: source.command,
        worktree: io.root,
        node: result.node,
        exit: result.status,
        start: new Date(begin).toISOString(),
        durationMs: io.now() - begin,
        ...(counted ? { tests: sum(source, 'tests') ?? tests, skipped: sum(source, 'skipped') ?? skipped } : {}),
        ...(counts ?
          {
            packageTests: Object.fromEntries(
              source.packages.map((name) => [
                name,
                {
                  ...counts.get(name),
                  result: verdict === 'passed' || verdict === 'zero' ? results.get(name) : verdict,
                },
              ]),
            ),
          }
        : {}),
        cached,
        log: logPath,
        logSha256: sha256(output),
        cleanBefore: true,
        cleanAfter,
        result: verdict,
      })
    if (item.unit) {
      const all = counts ? [...counts.values()] : [summary]
      const total = (field) => all.reduce((count, entry) => count + entry[field], 0)
      const bad =
        outcome === 'passed' || outcome === 'notests' ? zero
        : named.length > 0 ? named
        : (item.packages ?? [item.package])
      addUnitLog(io, [
        new Date(io.now()).toISOString(),
        commit.slice(0, 8),
        item.id,
        item.packages?.length ?? 1,
        result.status,
        io.now() - begin,
        result.peakBytes === undefined ? '' : Math.round(result.peakBytes / 1024 ** 2),
        total('tests'),
        total('failed'),
        bad.join(' '),
      ])
    }
    queue.shift()
    save()
    if (!cleanAfter) return finish(2)
  }
  const failed = parts.some((part) => !isPassed(part))
  if (failed || deferred.length === 0) return finish(failed ? 1 : 0)
  queue.push(...deferred)
  state.stopped = true
  state.deferred = true
  const code = finish(3)
  const [again, caller] =
    options.flags.has('--lint-test') ? ['run --lint-test', 'ship.mjs'] : ['run', 'finish-change.mjs']
  io.out(`run check-change.mjs ${again} in its own Bash call (timeout 600000 ms), then run ${caller} again`)
  return code
}

/** True when `commit` is an ancestor of `target` and only `.changeset/*.md` files differ between them. */
const onlyChangesetsSince = (io, commit, target) => {
  if (gitText(io, ['merge-base', '--is-ancestor', commit, target]) === undefined) return false
  const diff = gitText(io, ['diff', '--name-only', '--no-renames', commit, target])
  return diff !== undefined && lines(diff).every((file) => /^\.changeset\/[^/]+\.md$/.test(file))
}

const verifyReasons = (io, options) => {
  const [file] = options.positional
  const wanted = options.values['--commit']
  const head = gitText(io, ['rev-parse', 'HEAD'])
  const target = wanted === undefined ? head : gitText(io, ['rev-parse', wanted])
  const targetTree =
    target === undefined ? undefined : gitText(io, ['rev-parse', `${wanted === undefined ? 'HEAD' : target}^{tree}`])
  if (target === undefined || targetTree === undefined) return { reasons: ['git cannot read the commit'] }
  const packages = discoverPackages(io.root)
  const found = needFor(io, packages, options, target)
  if (found === undefined) return { reasons: ['git cannot find the changed files'] }
  if (found.empty) return { empty: found.reason, reasons: [] }
  if (file === undefined) return { reasons: ['no receipt path'] }
  const receipt = loadReceipt(file)
  if (receipt === undefined) return { reasons: ['receipt is missing or malformed'] }
  if (receipt.format !== FORMAT) return { reasons: [`receipt format ${FORMAT} is required`] }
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
    return { reasons: ['receipt is malformed'] }
  }
  const reasons = []
  const earlier = receipt.commit !== target && onlyChangesetsSince(io, receipt.commit, target)
  if (receipt.commit !== target && !earlier)
    reasons.push(`receipt commit ${receipt.commit.slice(0, 8)} is not commit ${target.slice(0, 8)}`)
  const receiptTree = earlier ? gitText(io, ['rev-parse', `${receipt.commit}^{tree}`]) : targetTree
  if (receipt.tree !== receiptTree) reasons.push('receipt tree differs from the tree of the commit')
  if (wanted === undefined && !isClean(io)) reasons.push('worktree is not clean now')
  if (wanted !== undefined && target !== head && gitText(io, ['rev-parse', 'HEAD^{tree}']) !== targetTree)
    reasons.push('commit is not HEAD and the tree of HEAD differs')
  const need = listOf(options.values['--need'] ?? DEFAULT_NEED.join(','))
  const needed = requiredMajor(io.root)
  for (const part of receipt.parts) {
    const label = `${part.package} ${part.id ?? partId(part)}`
    if (!isPassed(part))
      reasons.push(`part ${label} did not pass (${part.result}, clean ${part.cleanBefore}/${part.cleanAfter})`)
    if (!existsSync(part.log)) reasons.push(`log of ${label} is missing`)
    else if (sha256(readFileSync(part.log)) !== part.logSha256) reasons.push(`log of ${label} changed (hash differs)`)
  }
  if (found.scripts !== undefined) {
    const expected = ['node', '--test', ...found.scripts].join(' ')
    const own = receipt.parts.find((part) => part.kind === 'scripts' && isPassed(part))
    if (own === undefined) reasons.push('part of the flow script tests is missing or not passed')
    else if (own.command.join(' ') !== expected)
      reasons.push('command of the flow script tests differs from the files now')
    else if (needed !== undefined && major(own.node) !== needed)
      reasons.push(`flow script tests ran on Node ${own.node}, the repo needs Node ${needed}`)
  }
  const selection = uiSelection(io, packages, options, found)
  for (const name of [
    ...found.names,
    ...uiNames(packages, [], selection).filter((item) => !found.names.includes(item)),
  ]) {
    const pkg = packages.get(name)
    if (pkg === undefined) {
      reasons.push(`package ${name} is not in the workspace`)
      continue
    }
    const uiSelected = selection.get(name) ?? 'none'
    const hasScripts = SCRIPT_KINDS.some((script) => script in pkg.scripts)
    if (!hasScripts && uiSelected === 'none') continue
    const own = receipt.parts.filter((part) => covers(part, name))
    if (own.length === 0 && hasScripts) {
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
      if (item.kind === 'ui' && uiSelected === 'none') continue
      const matching = own.filter(
        (part) => part.kind === item.kind && (item.repeat === undefined || part.repeat === item.repeat),
      )
      const problem = checkKind(io, pkg, item, matching, needed, uiSelected)
      if (problem !== undefined) reasons.push(`${name}: ${problem}`)
    }
  }
  return { reasons, found, receipt, target }
}

/** Returns a reason when the matching parts do not cover the kind, or undefined. */
const checkKind = (io, pkg, item, matching, needed, selection) => {
  const passed = matching.filter(isPassed)
  if (item.kind === 'ui' && Array.isArray(selection) && passed.some((part) => part.specs !== undefined))
    return checkUiList(pkg, item, passed, needed, selection)
  return checkFull(io, pkg, item, passed, needed)
}

/** Returns a reason when the passed list parts are not the parts of the list selection, or undefined. */
const checkUiList = (pkg, item, passed, needed, selection) => {
  const expected = uiParts(pkg.name, selection, isDirect(pkg.scripts['test:ui']))
  const listed = passed.filter((part) => part.specs !== undefined)
  for (const part of expected) {
    const found = listed.find((own) => own.id === part.id)
    if (found === undefined) return `part ${item.label} missing or not passed`
    if (needed !== undefined && major(found.node) !== needed)
      return `part ${item.label} ran on Node ${found.node}, the repo needs Node ${needed}`
    if (found.command.join(' ') !== part.command.join(' ') || (found.group && !part.group))
      return `command of part ${item.label} differs from the expected command`
  }
  const same = (left, right) => [...left].sort().join('\n') === [...right].sort().join('\n')
  const held = listed.filter((part) => !part.group).flatMap((part) => part.specs)
  const wanted = expected.filter((part) => !part.group).flatMap((part) => part.specs)
  if (listed.length !== expected.length || !same(held, wanted))
    return `specs of part ${item.label} differ from the selection`
  return undefined
}

const checkFull = (io, pkg, item, passed, needed) => {
  passed = passed.filter((part) => part.specs === undefined)
  const split = item.kind === 'ui' ? uiCommands(pkg.name) : undefined
  const files = isTestKind(item.kind) ? testFiles(io.root, pkg.dir) : []
  // A package with a split has no whole `ui` part.
  const whole = split ? undefined : passed.find((part) => part.group === undefined)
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
    if (needed !== undefined && major(part.node) !== needed)
      return `part ${item.label} ran on Node ${part.node}, the repo needs Node ${needed}`
    const shard = item.kind === 'ui' && part.group !== undefined
    const base =
      !shard && part.command.includes('--') ? part.command.slice(0, part.command.indexOf('--')) : part.command
    const grouped = GROUPED.includes(item.kind) || (isTestKind(item.kind) && part.packages !== undefined)
    const expected =
      !shard ? commandFor(item.kind, grouped ? (part.packages ?? [pkg.name]) : pkg.name)
      : split?.length === part.group.count ? split[part.group.index - 1]
      : []
    if (
      base.join(' ') !== expected.join(' ') ||
      (part.packages && !part.packages.includes(pkg.name)) ||
      (grouped && isTestKind(item.kind) && part.packages.includes(WORKBENCH_APP))
    )
      return `command of part ${item.label} differs from the expected command`
    if (isTestKind(item.kind) && part.packages) {
      const own = part.packageTests?.[pkg.name]
      const ran = own?.result === 'passed' && own.tests > 0
      const none = own?.result === 'notests' && !hasTrackedTests(io, pkg.dir)
      if (!ran && !none) return `part ${item.label} has no passed result with a test count for the package`
    }
    if (item.kind === 'lint' && (part.packages?.length ?? 1) > LINT_PACKAGES_PER_PART)
      return `part ${item.label} holds more than ${LINT_PACKAGES_PER_PART} packages`
  }
  if (isTestKind(item.kind) && !whole) {
    const held = used.flatMap((part) => part.files ?? []).sort()
    if (held.join('\n') !== files.join('\n')) return `test files of part ${item.label} differ from the files now`
  }
  return undefined
}

const verify = (options, io) => {
  const usage = usageError(io, options)
  if (usage !== undefined) {
    io.out(`RECEIPT usage error: ${usage}`)
    return 2
  }
  const outcome = verifyReasons(io, options)
  if (outcome.empty !== undefined) {
    io.out(`RECEIPT not needed: ${outcome.empty}`)
    return 3
  }
  const reasons = [...new Set(outcome.reasons)]
  if (reasons.length > 0) {
    const more = reasons.length > 8 ? `; and ${reasons.length - 8} more` : ''
    io.out(`RECEIPT not valid: ${reasons.slice(0, 8).join('; ')}${more}`)
    return 1
  }
  const { receipt, found, target } = outcome
  const kinds = [...new Set(receipt.parts.map((part) => part.kind))].sort()
  const replayed = receipt.parts.filter((part) => GROUPED.includes(part.kind) && (part.cached?.hit ?? 0) > 0).length
  const mergeBase = gitText(io, ['merge-base', target, options.values['--base'] ?? 'origin/main'])
  io.out(
    `RECEIPT valid: ${receipt.parts.length} parts, ${found.names.length} packages, kinds ${kinds.join(',')}, base ${mergeBase?.slice(0, 8) ?? '-'}, replayed ${replayed}`,
  )
  const narrowed = ['--packages', '--need', '--base'].filter((name) => options.values[name] !== undefined)
  if (narrowed.length > 0) io.out(`NARROWED by ${narrowed.map((name) => `${name} ${options.values[name]}`).join(', ')}`)
  return 0
}

/** Runs one command of the script. Returns the exit code, or for `run` a promise of it. */
export const main = (argv, io) => {
  const processStart = io.now?.()
  const [command, ...rest] = argv
  const options = parseOptions(rest)
  const stray = options.positional.slice(command === 'verify' ? 1 : 0)
  if ((command === 'run' || command === 'verify') && stray.length > 0)
    options.errors.push(`unexpected argument ${stray[0]}`)
  if (command === 'run') return run(options, io, processStart)
  if (command === 'verify') return verify(options, io)
  io.out('usage: node check-change.mjs run [options] | verify <receipt> [options]')
  return 2
}

const realGit = (root) => (args) => {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  return { status: result.status ?? 1, stdout: result.stdout ?? '' }
}

const nodeVersion = () => (spawnSync('node', ['--version'], { encoding: 'utf8' }).stdout ?? '').trim()

/** Returns the `bin` folder of the newest Node of the major under `~/.nvm/versions/node/`, or undefined. */
const nodeFolder = (wanted) => {
  const base = join(homedir(), '.nvm', 'versions', 'node')
  try {
    const names = readdirSync(base).filter((name) => major(name) === wanted)
    names.sort((left, right) => left.localeCompare(right, undefined, { numeric: true }))
    return names.length > 0 ? join(base, names.at(-1), 'bin') : undefined
  } catch {
    return undefined
  }
}

/** Returns the IDs of the processes whose run mark passes the check. */
const markedProcesses = (check) =>
  readdirSync('/proc')
    .map(Number)
    .filter((pid) => {
      if (!Number.isInteger(pid) || pid === process.pid) return false
      try {
        const environ = readFileSync(`/proc/${pid}/environ`, 'latin1').split('\0')
        const mark = environ.find((entry) => entry.startsWith(`${RUN_MARK}=`))
        return mark !== undefined && check(mark.slice(RUN_MARK.length + 1))
      } catch {
        return false
      }
    })

const signalProcesses = (pids, signal) => {
  for (const pid of pids) {
    try {
      process.kill(pid, signal)
    } catch {
      // The process ended.
    }
  }
}

/** Ends the parts of a dead run of the worktree. Returns true when it found one. */
const endOrphans = async (root) => {
  const orphans = () =>
    markedProcesses((mark) => {
      const at = mark.indexOf(':')
      return mark.slice(at + 1) === root && !isAlive(Number(mark.slice(0, at)))
    })
  let found = orphans()
  if (found.length === 0) return false
  signalProcesses(found, 'SIGTERM')
  const end = Date.now() + STOP_GRACE_MS
  for (; found.length > 0; found = orphans()) {
    if (Date.now() >= end) signalProcesses(found, 'SIGKILL')
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  return true
}

/** Removes the browser container of the package folder. */
const removeBrowser = (packageDir) => {
  const name = browserContainer(packageDir)
  const result = spawnSync('docker', ['rm', '-f', name], { encoding: 'utf8', timeout: 30_000 })
  // A computer with no docker command has no container.
  if (result.status === 0 || result.error?.code === 'ENOENT' || /No such container/.test(result.stderr)) return
  console.log(`CHECK: could not remove the browser container ${name}. Run: docker rm -f ${name}`)
}

/** The anon and shmem memory of the container, or undefined when the cgroup files do not exist. */
const anonBytes = () => {
  try {
    const stat = Object.fromEntries(
      readFileSync(join(CGROUP_DIR, 'memory.stat'), 'utf8')
        .split('\n')
        .map((line) => line.split(' ')),
    )
    return Number(stat.anon) + Number(stat.shmem ?? 0)
  } catch {
    return undefined
  }
}

/** Makes `exec` and `stopSignal`: a signal to this process sends SIGTERM to the heavy.mjs of the running part. */
const realRunner = (root) => {
  const mark = `${process.pid}:${root}`
  let child
  let received
  let killTimer
  for (const signal of Object.keys(SIGNALS)) {
    process.on(signal, () => {
      received ??= signal
      child?.kill('SIGTERM')
      killTimer ??= setTimeout(
        () =>
          signalProcesses(
            markedProcesses((found) => found === mark),
            'SIGKILL',
          ),
        STOP_GRACE_MS,
      )
    })
  }
  const exec = ({ command, wait, env }) =>
    new Promise((resolve) => {
      const node = nodeVersion()
      if (received) return resolve({ status: 1, output: '', node })
      const out = []
      const err = []
      // A group of its own: the signals reach heavy.mjs only from this process.
      child = spawn(process.execPath, [HEAVY, ...command], {
        cwd: root,
        env: { ...process.env, ...env, [RUN_MARK]: mark, WISHEM_UI_GATE: '1', WISHEM_HEAVY_WAIT_MS: String(wait) },
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: true,
      })
      let peakBytes
      const sample = () => {
        const bytes = anonBytes()
        if (bytes !== undefined) peakBytes = Math.max(peakBytes ?? 0, bytes)
      }
      // Only a unit-test part records its peak.
      const sampler = env ? setInterval(sample, SAMPLE_MS) : undefined
      if (env) sample()
      child.stdout.on('data', (data) => out.push(data))
      child.stderr.on('data', (data) => err.push(data))
      child.on('close', (code) => {
        child = undefined
        clearTimeout(killTimer)
        clearInterval(sampler)
        if (env) sample()
        resolve({ status: code ?? 1, output: Buffer.concat([...out, ...err]).toString('utf8'), node, peakBytes })
      })
    })
  return { exec, stopSignal: () => received }
}

const isAlive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === 'EPERM'
  }
}

if (isMain(import.meta.url)) {
  // The parts that run do not get the variable.
  const deferUnits = process.env.WISHEM_UNIT_DEFER === '1'
  delete process.env.WISHEM_UNIT_DEFER
  const top = spawnSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' })
  const root = top.status === 0 ? top.stdout.trim() : process.cwd()
  const io = {
    root,
    receiptsDir: process.env.WISHEM_RECEIPTS_DIR ?? join(STATE_DIR, 'receipts'),
    git: realGit(root),
    ...realRunner(root),
    endOrphans: () => endOrphans(root),
    removeBrowser,
    unitLog: join(STATE_DIR, 'unit-parts.csv'),
    deferUnits,
    uiRoom: checkRoom,
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    nodeVersion,
    nodeFolder,
    now: () => Date.now(),
    isAlive,
    pid: process.pid,
    out: (line) => console.log(line),
  }
  process.exit(await main(process.argv.slice(2), io))
}
