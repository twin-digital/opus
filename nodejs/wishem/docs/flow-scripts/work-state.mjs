#!/usr/bin/env node
// The snapshot of the work: the issues in work, their tasks, the flags. Usage: node work-state.mjs <command>
//   build                 build work/state.json now (GitHub from the cache when it is younger than 10 minutes)
//   lines [--max <n>]     the summary line and one line for each flagged issue (default: 7, so at most 10 lines with the line "Milestone order")
//   json                  print the snapshot
// The snapshot comes from the worktrees, and from GitHub: the milestones, the open and closed issues, the open
// pull requests, and the label autonomous:ready. GitHub: REST only.
import { buildSnapshot, readSnapshot, snapshotLines } from './work-lib.mjs'

const [command, ...rest] = process.argv.slice(2)
const at = rest.indexOf('--max')
const max = at >= 0 ? Number(rest[at + 1]) : 7

if (command === 'build') {
  const snapshot = await buildSnapshot()
  if (!snapshot) {
    console.log('work-state.mjs: a different build runs; no build')
  } else {
    console.log(snapshotLines(snapshot, { max: 0 })[0])
    if (snapshot.githubError || snapshot.localError) process.exitCode = 1
  }
} else if (command === 'lines') {
  console.log(snapshotLines(readSnapshot(), { max: Number.isFinite(max) ? max : 7 }).join('\n'))
} else if (command === 'json') {
  console.log(JSON.stringify(readSnapshot(), null, 2))
} else {
  console.error('usage: node work-state.mjs <build | lines [--max <n>] | json>')
  process.exit(2)
}
