#!/usr/bin/env node

// This file is in the repository, so the package manager can link the command before the build.
const { runCli } = await import('../dist/trial-cli.js')
process.exitCode = await runCli(process.argv.slice(2))
