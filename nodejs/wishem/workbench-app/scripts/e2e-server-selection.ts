// Selects the e2e servers that a run of the browser tests starts. `playwright.config.ts` calls `serverNames`.
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'

/**
 * A Playwright project and the names of the servers that its tests use.
 */
export interface ProjectServers {
  name: string
  servers: readonly string[]
}

/**
 * The values of each `--project` option of a Playwright command.
 *
 * @example
 * projectFilters(['test', '--project=run', '--project', 'refs*', 'code', '-g', 'x'])
 * // ['run', 'refs*', 'code']
 */
export const projectFilters = (argv: readonly string[]): string[] => {
  const filters: string[] = []
  for (let at = 0; at < argv.length; at++) {
    const arg = argv[at] ?? ''
    if (arg.startsWith('--project=')) {
      filters.push(arg.slice('--project='.length))
    } else if (arg === '--project') {
      // The option takes each value up to the next option.
      const end = argv.findIndex((next, index) => index > at && next.startsWith('-'))
      filters.push(...argv.slice(at + 1, end === -1 ? argv.length : end))
    }
  }
  return filters
}

/**
 * Tells if a project name agrees with a `--project` value: `*` is each text, and the case does not count.
 */
const agrees = (filter: string, name: string) =>
  new RegExp(
    `^${filter
      .split('*')
      .map((part) => part.replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('.*')}$`,
    'i',
  ).test(name)

/**
 * The project names in the output of `playwright test --list`.
 *
 * @example
 * listedProjects('Listing tests:\n  [run] › run.guide.spec.ts:1:1 › x\n') // ['run']
 */
export const listedProjects = (output: string): string[] => [
  ...new Set([...output.matchAll(/^\s+\[([^\]]+)\] › /gm)].map((match) => match[1])),
]

/**
 * The output of a Node.js process that lists tests, or `undefined` when the process fails. Throws, and kills the process,
 * when it does not end in `timeoutMs`.
 *
 * @example
 * listOutput(['cli.js', 'test', '--list'], process.env, 30_000)
 */
export const listOutput = (args: readonly string[], env: NodeJS.ProcessEnv, timeoutMs: number): string | undefined => {
  try {
    return execFileSync(process.execPath, args, {
      encoding: 'utf8',
      env,
      killSignal: 'SIGKILL',
      maxBuffer: 16 * 1024 * 1024,
      timeout: timeoutMs,
    })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ETIMEDOUT') {
      throw new Error(`the list of the tests did not end in ${String(timeoutMs)} ms`, { cause: error })
    }
    return undefined
  }
}

/**
 * The arguments without the first `--`. Playwright ignores the file filters after a `--`.
 *
 * @example
 * withoutSeparator(['test', '--', 'a.spec.ts']) // ['test', 'a.spec.ts']
 */
export const withoutSeparator = (argv: readonly string[]): string[] => {
  const at = argv.indexOf('--')
  return at === -1 ? [...argv] : [...argv.slice(0, at), ...argv.slice(at + 1)]
}

/**
 * Tells if a command has the `--list` option. A `--list` after `--` is a file filter, not an option.
 */
export const hasListOption = (argv: readonly string[]): boolean => {
  const end = argv.indexOf('--')
  return (end === -1 ? argv : argv.slice(0, end)).includes('--list')
}

/**
 * The arguments of a command with the options that list the tests. The options go before the first `--`.
 *
 * @example
 * listArgs(['cli.js', 'test', '--', 'a.spec.ts']) // ['cli.js', 'test', '--list', '--reporter=list', '--', 'a.spec.ts']
 */
export const listArgs = (argv: readonly string[]): string[] => {
  const end = argv.indexOf('--')
  const at = end === -1 ? argv.length : end
  return [...argv.slice(0, at), '--list', '--reporter=list', ...argv.slice(at)]
}

/**
 * Tells if a command selects tests with a shard, a file, a title, or an earlier result. A command in UI mode does not,
 * because it cannot list.
 */
const selectsTests = (argv: readonly string[]) => {
  const at = argv.indexOf('test')
  const args = at === -1 ? [] : argv.slice(at + 1)
  return (
    !args.some((arg) => arg.startsWith('--ui')) &&
    args.some((arg) => !arg.startsWith('--') || /^--(shard|grep|last-failed|only-changed)(=|$)/.test(arg))
  )
}

/**
 * The names of the servers of a run, or `undefined` for each server.
 *
 * - `WISHEM_E2E_SERVERS` (names separated by commas) gives the exact list.
 * - A command that selects tests gets the servers of the projects that `list` gives: the projects of those tests.
 * - A command with `--project` gets the servers of the projects that the option selects.
 * - An empty list counts as no list, unless the command has `--list`.
 * - Each other command gets each server.
 */
export const serverNames = (
  argv: readonly string[],
  env: Readonly<Record<string, string | undefined>>,
  projects: readonly ProjectServers[],
  list?: () => readonly string[] | undefined,
): readonly string[] | undefined => {
  const named = (env.WISHEM_E2E_SERVERS ?? '')
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name !== '')
  if (named.length > 0) {
    return named
  }
  const found = selectsTests(argv) ? list?.() : undefined
  const listed = found?.length === 0 && !hasListOption(argv) ? undefined : found
  const filters = projectFilters(argv)
  if (listed === undefined && filters.length === 0) {
    return undefined
  }
  const selected = projects.filter((project) =>
    listed ? listed.includes(project.name) : filters.some((filter) => agrees(filter, project.name)),
  )
  return [...new Set(selected.flatMap((project) => project.servers))]
}

const VALUE_OPTIONS = new Set([
  '-c',
  '--config',
  '-g',
  '--grep',
  '-gv',
  '--grep-invert',
  '-j',
  '--workers',
  '--reporter',
  '--retries',
  '--timeout',
  '--shard',
  '--max-failures',
  '--repeat-each',
  '--output',
  '--trace',
  '--tag',
  '--global-timeout',
])

const FLAG_OPTIONS = new Set(['--list', '--last-failed', '--forbid-only', '--fully-parallel', '-x'])

// Playwright matches a file filter against the absolute path of a spec.
const STYLE_GUIDE_SPEC = resolve(import.meta.dirname, '..', 'tests', 'style-guide.spec.ts')

/**
 * Tells if a file filter of Playwright selects the spec of the style guide. As Playwright does, `/re/flags` is a
 * regular expression literal, and each other text is a pattern with the flags `gi`. A line suffix does not count.
 */
const selectsStyleGuideSpec = (filter: string) => {
  const text = /^(.*?):(\d+):?(\d+)?$/.exec(filter)?.[1] ?? filter
  const literal = /^\/(.*)\/([gi]*)$/.exec(text)
  const pattern = literal ? (literal[1] ?? '') : text
  try {
    return new RegExp(pattern, literal ? literal[2] : 'gi').test(STYLE_GUIDE_SPEC)
  } catch {
    return STYLE_GUIDE_SPEC.toLowerCase().includes(pattern.toLowerCase())
  }
}

/**
 * Tells if a run can include `style-guide.spec.ts`. It is `false` only when a `--project` option or a file filter
 * excludes the spec, and each other option is known. Each other command is `true`.
 *
 * @example
 * usesStyleGuide(['playwright', 'test', 'tests/product.spec.ts']) // false
 * usesStyleGuide(['playwright', 'test', '-g', 'x']) // true
 */
export const usesStyleGuide = (argv: readonly string[]): boolean => {
  const at = argv.indexOf('test')
  if (at === -1) {
    return true
  }
  const args = argv.slice(at + 1)
  const filters: string[] = []
  for (let index = 0; index < args.length; index++) {
    const arg = args[index] ?? ''
    const name = arg.split('=')[0] ?? ''
    if (name === '--project') {
      while (!args[index + 1]?.startsWith('-') && index + 1 < args.length) {
        index++
      }
    } else if (VALUE_OPTIONS.has(name)) {
      index += arg.includes('=') ? 0 : 1
    } else if (arg.startsWith('-') && !FLAG_OPTIONS.has(arg)) {
      return true
    } else if (!arg.startsWith('-')) {
      filters.push(arg)
    }
  }
  const projects = projectFilters(args)
  if (projects.length > 0) {
    return projects.some((project) => agrees(project, 'style-guide'))
  }
  return filters.length === 0 || filters.some(selectsStyleGuideSpec)
}
