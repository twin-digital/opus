#!/usr/bin/env node

// This file is in the repository, so the tests can run the launcher after a build.
// The version check runs before the launcher modules load, because they fail on an old Node.js.
const { nodeVersionProblem } = await import('../dist/launcher/node-version.js')
const problem = nodeVersionProblem(process.versions.node)
if (problem !== undefined) {
  console.error(problem)
  process.exit(1)
}

await import('../dist/launcher/cli.js')
