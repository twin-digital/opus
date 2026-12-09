// Starts the workbench of a project like `wishem workbench`, with a views folder that the agent can write.
// Usage: node launch.mjs <project folder> [--port <number>] [--hub-port <number>]
// The views folder is `nodejs/wishem/workbench-app/src/views` of the checkout. The panels of the agent go there.
// Needs a build of the Wishem packages. See #1850.
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'

const wishem = resolve(import.meta.dirname, '..', '..', '..')
const launcher = join(wishem, 'workbench-archive', 'dist', 'launcher')
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { port: { type: 'string', default: '5173' }, 'hub-port': { type: 'string', default: '4747' } },
})
const workbench = await import(join(launcher, 'workbench.js'))
const { projectPaths } = await import(join(launcher, 'project-paths.js'))
const project = projectPaths(positionals[0] ?? '.')
const npmrc = join(project.root, '.npmrc')
const npmrcText = existsSync(npmrc) ? readFileSync(npmrc, 'utf8') : undefined
let links
let first = { ok: true }
await workbench.prepareProject(
  project.root,
  (line) => {
    console.log(line)
  },
  npmrcText,
  (found) => {
    links = found
  },
  (result) => {
    first = result
  },
)
const { runWorkbench } = await import(join(wishem, 'workbench-app', 'scripts', 'start.ts'))
await runWorkbench({
  ...workbench.workbenchOptions(
    project,
    { port: Number(values.port), hubPort: Number(values['hub-port']) },
    join(wishem, 'workbench-archive'),
  ),
  views: join(wishem, 'workbench-app', 'src', 'views'),
  writeViews: true,
  ...(links === undefined ? {} : { links }),
  packages: workbench.projectPackages(project.root, first, npmrcText),
})
