#!/usr/bin/env node
// The snapshot of the work: the issues in work, their tasks, the flags. Usage: node work-state.mjs <command>
//   build                 build work/state.json now (GitHub from the cache when it is younger than 10 minutes)
//   lines [--max <n>]     the summary line and one line for each flagged issue (default: 6, so at most 10 lines with the lines "SLOTS", "Milestone order", and "N more flagged")
//   lines --all [--max <n>]  one line for each issue in work, the flagged first (default: 25)
//   watch [--every <seconds>]  build now and each 300 seconds (the same method as resource-log.mjs: start it in the background)
//   json                  print the snapshot
// The snapshot comes from the worktrees, and from GitHub: the milestones, the open and closed issues, the open
// pull requests, and the merged pull requests. GitHub: REST only.
import { buildSnapshot, readSnapshot, snapshotLines, watchBuild } from './work-lib.mjs'

const [command, ...rest] = process.argv.slice(2)
const at = rest.indexOf('--max')
const all = rest.includes('--all')
const max =
  at >= 0 ? Number(rest[at + 1])
  : all ? 25
  : 6
const every = rest.indexOf('--every')

if (command === 'build') {
  const snapshot = await buildSnapshot()
  if (!snapshot) {
    console.log('work-state.mjs: a different build runs; no build')
  } else {
    console.log(snapshotLines(snapshot, { max: 0 })[0])
    if (snapshot.githubError || snapshot.localError) process.exitCode = 1
  }
} else if (command === 'lines') {
  console.log(snapshotLines(readSnapshot(), { all, max: Number.isFinite(max) ? max : 6 }).join('\n'))
} else if (command === 'watch') {
  const seconds = every >= 0 ? Number(rest[every + 1]) : 300
  if (!(seconds > 0)) {
    console.error('work-state.mjs: --every needs a number of seconds above 0')
    process.exit(2)
  }
  const stop = new AbortController()
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => stop.abort())
  await watchBuild(() => buildSnapshot(), seconds * 1000, stop.signal)
} else if (command === 'json') {
  console.log(JSON.stringify(readSnapshot(), null, 2))
} else {
  console.error('usage: node work-state.mjs <build | lines [--all] [--max <n>] | watch [--every <seconds>] | json>')
  process.exit(2)
}
