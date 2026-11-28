// The `wishem` command of an installed workbench. Runs when the module loads.
import { newProject } from './new-project.js'
import { nodeVersionProblem } from './node-version.js'
import { ProjectError } from './project-paths.js'
import { USAGE } from './usage.js'
import { runWorkbenchCommand } from './workbench.js'

const problem = nodeVersionProblem(process.versions.node)
if (problem !== undefined) {
  console.error(problem)
  process.exit(1)
}

const quote = (path: string) => (/^[\w./@%+=:,-]+$/.test(path) ? path : `'${path.replaceAll("'", "'\\''")}'`)

const runNew = async (args: readonly string[]) => {
  const folder = args.length === 1 ? args[0] : undefined
  if (folder === undefined) {
    console.error(USAGE)
    process.exit(2)
  }
  try {
    const project = await newProject(folder)
    console.log(`wishem: project at ${project.root}`)
    console.log(`wishem: start the workbench with: cd ${quote(folder)} && wishem workbench`)
  } catch (error) {
    if (!(error instanceof ProjectError)) {
      throw error
    }
    console.error(`wishem: ${error.message}`)
    process.exit(1)
  }
}

const subcommand = process.argv[2]
if (subcommand === 'start' || subcommand === 'build') {
  // The command reads process.argv itself.
  await import('@thrashplay/wishem-command/cli')
} else if (subcommand === 'new') {
  await runNew(process.argv.slice(3))
} else if (subcommand === 'workbench') {
  await runWorkbenchCommand(process.argv.slice(3))
} else {
  console.error(USAGE)
  process.exit(2)
}
