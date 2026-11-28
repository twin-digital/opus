// The `wishem` command of an installed workbench. Runs when the module loads.
import { nodeVersionProblem } from './node-version.js'

const USAGE = [
  'usage: wishem new <folder>',
  '       wishem workbench [<folder>] [--port <number>] [--hub-port <number>]',
  '       wishem start <folder> [--product <folder>] [--product-code <module>] [--port <number>]',
  '       wishem build --product <folder> --out <folder> [--product-code <module>] [--product-views <folder>] [--godot-views <folder>] [--name <name>] [--step-ms <number>]',
].join('\n')

const problem = nodeVersionProblem(process.versions.node)
if (problem !== undefined) {
  console.error(problem)
  process.exit(1)
}

const subcommand = process.argv[2]
if (subcommand === 'start' || subcommand === 'build') {
  // The command reads process.argv itself.
  await import('@thrashplay/wishem-command/cli')
} else if (subcommand === 'new' || subcommand === 'workbench') {
  console.error(`wishem: ${subcommand} is not available yet`)
  process.exit(1)
} else {
  console.error(USAGE)
  process.exit(2)
}
