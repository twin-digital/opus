// Usage: node ui-run.mjs matrix --base <ref>   write `parts=<json>` of the UI selection of `<ref>...HEAD` (for CI)
//        node ui-run.mjs run <package> <spec file>...   run only these spec files of the package
// Exit code: that of the first command that fails, 1 when `<ref>` has no merge base, 2 for a usage error.
import { spawnSync } from 'node:child_process'
import { appendFileSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { discoverPackages, STYLE_GUIDE_SPEC, styleGuideSplit, UI_SPECS_PER_PART } from './check-change.mjs'
import { isMain } from './main-guard.mjs'
import { allSpecs, directSteps, isDirect, selectUi } from './ui-select.mjs'

const matrix = (base, io) => {
  const found = io.git(['merge-base', base, 'HEAD'])
  const diff = found.status === 0 ? io.git(['diff', '--name-only', '--no-renames', found.stdout.trim(), 'HEAD']) : found
  if (diff.status !== 0) {
    io.out(`UI-RUN no diff from ${base}`)
    return 1
  }
  const selection = selectUi(io.packages, diff.stdout.split('\n').filter(Boolean), io.root)
  const parts = [...selection]
    .filter(([, specs]) => specs !== 'none')
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([name, selected]) => {
      const all = selected === 'all' ? allSpecs(io.root, io.packages.get(name).dir) : selected
      const guide = styleGuideSplit(name)
      const sharded = guide !== undefined && all.includes(STYLE_GUIDE_SPEC)
      const specs = sharded ? all.filter((file) => file !== STYLE_GUIDE_SPEC) : all
      io.out(
        `UI-RUN ${name}: ${selected === 'all' ? 'all (' : ''}${specs.length} specs${selected === 'all' ? ')' : ''}`,
      )
      const base = name.split('/').pop()
      const lists = Array.from({ length: Math.ceil(specs.length / UI_SPECS_PER_PART) }, (_, at) => ({
        id: `${base}-${at + 1}`,
        package: name,
        files: specs.slice(at * UI_SPECS_PER_PART, (at + 1) * UI_SPECS_PER_PART).join(' '),
      }))
      if (!sharded) return lists
      // Each shard of the style guide spec is a part of its own.
      const shards = Array.from({ length: guide.shards }, (_, at) => ({
        id: `${base}-guide-${at + 1}`,
        package: name,
        files: [STYLE_GUIDE_SPEC, ...guide.args, `--shard=${at + 1}/${guide.shards}`].join(' '),
      }))
      return [...lists, ...shards]
    })
  io.output(`parts=${JSON.stringify(parts)}`)
  return 0
}

/** Gives the packages that the turbo task `<name>#test:ui` builds and that `package.json` of the package can miss. */
const extraBuilds = (root, name) => {
  const { tasks } = JSON.parse(readFileSync(join(root, 'turbo.json'), 'utf8'))
  return (tasks[`${name}#test:ui`]?.dependsOn ?? []).flatMap((task) => /^(.+)#build$/.exec(task)?.[1] ?? [])
}

const run = (name, files, io) => {
  const pkg = io.packages.get(name)
  const script = pkg?.scripts['test:ui']
  if (script === undefined) {
    io.out(`UI-RUN ${name} has no test:ui`)
    return 2
  }
  if (!isDirect(script)) {
    const guide = styleGuideSplit(name)
    const env = guide !== undefined && files.some((file) => guide.args.includes(file)) ? guide.env : undefined
    const turbo = ['pnpm', 'exec', 'turbo', 'run', 'test:ui', `--filter=${name}`]
    // turbo passes a variable that turbo.json does not name only in the loose mode.
    return io.exec(
      [...(env ? ['env', ...env] : []), ...turbo, ...(env ? ['--env-mode=loose'] : []), '--', ...files],
      io.root,
    )
  }
  const built = io.exec(
    [
      'pnpm',
      'exec',
      'turbo',
      'run',
      'build',
      ...[name, ...extraBuilds(io.root, name)].map((each) => `--filter=${each}`),
    ],
    io.root,
  )
  if (built !== 0) return built
  const cwd = join(io.root, pkg.dir)
  for (const step of directSteps(script, files)) {
    const status = io.exec(['pnpm', 'exec', ...step], cwd)
    if (status !== 0) return status
  }
  return 0
}

/** Runs one command. `io` holds root, packages, git, exec, out, and output. Returns the exit code. */
export const main = (argv, io) => {
  const [command, first, ...rest] = argv
  if (command === 'matrix' && first === '--base' && rest.length === 1) return matrix(rest[0], io)
  if (command === 'run' && first !== undefined && rest.length > 0) return run(first, rest, io)
  io.out('usage: node ui-run.mjs matrix --base <ref> | run <package> <spec file>...')
  return 2
}

if (isMain(import.meta.url)) {
  const root = join(import.meta.dirname, '../../../..')
  process.exit(
    main(process.argv.slice(2), {
      root,
      packages: discoverPackages(root),
      git: (args) => spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }),
      exec: (command, cwd) => {
        console.log(`UI-RUN ${relative(root, cwd) || '.'}$ ${command.join(' ')}`)
        return spawnSync(command[0], command.slice(1), { cwd, stdio: 'inherit' }).status ?? 1
      },
      out: (line) => console.log(line),
      output: (line) => {
        console.log(line)
        if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${line}\n`)
      },
    }),
  )
}
