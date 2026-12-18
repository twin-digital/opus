// The `wishem` command of an installed workbench. Runs when the module loads. `bin/wishem.js` checks the Node.js version first.
import { parseArgs } from 'node:util'
import { runActions } from './actions.js'
import { runId } from './new-id.js'
import { newProject, quote } from './new-project.js'
import { ProjectError, projectPaths } from './project-paths.js'
import { USAGE } from './usage.js'
import { runWorkbenchCommand } from './workbench.js'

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

const runTest = (args: readonly string[]) => {
  try {
    const { positionals } = parseArgs({ args: [...args], allowPositionals: true, options: {} })
    if (positionals.length > 1) {
      throw new Error('wishem test takes one folder')
    }
    const project = projectPaths(positionals[0] ?? '.')
    process.argv = [
      process.argv[0] ?? 'node',
      process.argv[1] ?? 'wishem',
      'test',
      '--product',
      project.productModel,
      ...(project.productScripts === undefined ? [] : ['--product-scripts', project.productScripts]),
      '--tests',
      project.productTests,
    ]
  } catch (error) {
    console.error(`wishem: ${error instanceof Error ? error.message : String(error)}`)
    if (!(error instanceof ProjectError)) {
      console.error(USAGE)
    }
    process.exit(error instanceof ProjectError ? 1 : 2)
  }
}

const subcommand = process.argv[2]
if (subcommand === 'start' || subcommand === 'build' || subcommand === 'export') {
  // The command reads process.argv itself.
  await import('@thrashplay/wishem-command/cli')
} else if (subcommand === 'test') {
  runTest(process.argv.slice(3))
  await import('@thrashplay/wishem-command/cli')
} else if (subcommand === 'new') {
  await runNew(process.argv.slice(3))
} else if (subcommand === 'workbench') {
  await runWorkbenchCommand(process.argv.slice(3))
} else if (subcommand === 'actions') {
  process.exitCode = runActions(process.argv.slice(3))
} else if (subcommand === 'id') {
  process.exitCode = runId(process.argv.slice(3))
} else {
  console.error(USAGE)
  process.exit(2)
}
