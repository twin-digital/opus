#!/usr/bin/env node

// This file is in the repository, so the tests can run the launcher after a build.
// The version check runs first: the launcher modules need a newer Node.js than the one that it refuses.
const { nodeVersionProblem } = await import('../dist/launcher/node-version.js')
const problem = nodeVersionProblem(process.versions.node)
if (problem !== undefined) {
  console.error(problem)
  process.exit(1)
}

await import('../dist/launcher/cli.js')
