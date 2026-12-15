#!/usr/bin/env node

// This file is in the repository, so the package manager can link the command before the build.
const { runModelBin } = await import('../dist/model-command.js')
process.exitCode = await runModelBin(process.argv.slice(2))
