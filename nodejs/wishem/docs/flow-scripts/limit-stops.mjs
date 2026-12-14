#!/usr/bin/env node
// Lists the sessions of the lead project that the weekly limit stopped.
// Usage: node limit-stops.mjs --after <ISO time> [--project <folder>]
// Prints at most 10 lines: the main sessions and subagents with the limit message after the time, then the count.
// Writes each line to `reports/limit-stops-<run time>.txt` in the state folder.
// The default folder is `-workspace-opus` in `WISHEM_PROJECTS_DIR` (else `~/.claude/projects`).
// The worktree of an agent is its last `cwd` in `.claude/worktrees/` before the limit message. A subagent with no
// such `cwd` gets the last such path that a tool input names. The script changes no worktree.
// Exit code 1: no project folder. 2: wrong arguments.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import { isMain } from './main-guard.mjs'
import { STATE_DIR } from './state-dir.mjs'

const USAGE = 'usage: node limit-stops.mjs --after <ISO time> [--project <folder>]'
const MAX_NAMES = 5
const MAX_AGENT_LINES = 9
const LIMIT_TEXT = /^You['’]ve hit your weekly limit/
const WORKTREE = /^.*?\/\.claude\/worktrees\/[^/]+/
const WORKTREE_IN_TEXT = /\/[^\s"'`\\=:]*?\/\.claude\/worktrees\/[\w.-]*\w/g

const parse = (line) => {
  try {
    return JSON.parse(line)
  } catch {
    return undefined
  }
}

/** Returns `{ stopped, worktree }` of one transcript, read up to the first limit message after the time. */
const readTranscript = (file, after) => {
  let stopped = false
  let cwdWorktree
  let namedWorktree
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const entry = parse(line)
    if (!entry) continue
    cwdWorktree = WORKTREE.exec(entry.cwd ?? '')?.[0] ?? cwdWorktree
    const content = entry.message?.content
    if (entry.type !== 'assistant' || !Array.isArray(content)) continue
    for (const part of content) {
      if (part.type === 'tool_use') {
        namedWorktree =
          JSON.stringify(part.input ?? {})
            .match(WORKTREE_IN_TEXT)
            ?.at(-1) ?? namedWorktree
      }
      // Only Claude Code writes `<synthetic>`: an agent that quotes the message does not count.
      if (entry.message.model === '<synthetic>' && LIMIT_TEXT.test(part.text ?? '')) {
        stopped ||= Date.parse(entry.timestamp) > after
      }
    }
    if (stopped) break
  }
  return { stopped, cwdWorktree, namedWorktree }
}

const descriptionOf = (transcript) => {
  try {
    const meta = JSON.parse(readFileSync(transcript.replace(/\.jsonl$/, '.meta.json'), 'utf8'))
    return meta.description || '-'
  } catch {
    return '-'
  }
}

const jsonlFiles = (folder) =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? jsonlFiles(join(folder, entry.name))
    : entry.name.endsWith('.jsonl') ? [join(folder, entry.name)]
    : [],
  )

/** Each transcript of the project: `{ id, file, description }`. */
const transcripts = (project) =>
  readdirSync(project)
    .filter((name) => name.endsWith('.jsonl'))
    .sort()
    .flatMap((name) => {
      const session = name.slice(0, -'.jsonl'.length)
      const subagents = join(project, session, 'subagents')
      const main = { id: session, file: join(project, name), description: 'main session', isLead: true }
      const rest = (existsSync(subagents) ? jsonlFiles(subagents).sort() : []).map((file) => ({
        id: basename(file, '.jsonl').replace(/^agent-/, ''),
        file,
        description: descriptionOf(file),
      }))
      return [main, ...rest]
    })

const git = (worktree, ...args) =>
  execFileSync('git', ['--no-optional-locks', '-C', worktree, ...args], {
    encoding: 'utf8',
    timeout: 30_000,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
    .split('\n')
    .filter(Boolean)

const listed = (label, names) => {
  const more = names.length > MAX_NAMES ? ` (+${names.length - MAX_NAMES} more)` : ''
  return `${label} ${names.length}${names.length === 0 ? '' : `: ${names.slice(0, MAX_NAMES).join(', ')}${more}`}`
}

const worktreeFields = (worktree) => {
  if (worktree === undefined) return ['worktree -']
  if (!existsSync(worktree)) return [`worktree ${worktree} (gone)`]
  try {
    const [branch] = git(worktree, 'rev-parse', '--abbrev-ref', 'HEAD')
    const uncommitted = git(worktree, 'status', '--porcelain').map((line) => line.slice(3))
    const unpushed = git(worktree, 'log', '--format=%h %s', 'HEAD', '--not', '--remotes')
    return [
      `worktree ${worktree}`,
      `branch ${branch}`,
      listed('uncommitted', uncommitted),
      listed('unpushed', unpushed),
    ]
  } catch (error) {
    const reason = String(error.stderr || error.message).split('\n')[0]
    return [`worktree ${worktree}`, `git failed: ${reason}`]
  }
}

/** Returns the lines of the full report. */
export const limitStops = (project, after) => {
  const lines = transcripts(project).flatMap(({ id, file, description, isLead }) => {
    const { stopped, cwdWorktree, namedWorktree } = readTranscript(file, after)
    if (!stopped) return []
    // A main session names the worktrees of other agents.
    const worktree = cwdWorktree ?? (isLead ? undefined : namedWorktree)
    return [[id, description.replaceAll(/\s+/g, ' '), ...worktreeFields(worktree)].join(' | ')]
  })
  return [...lines, `${lines.length} agent(s) stopped at the weekly limit after ${new Date(after).toISOString()}`]
}

/** Writes the full report to a file, and returns at most 10 lines of it. */
const report = (lines) => {
  const folder = join(STATE_DIR, 'reports')
  const file = join(folder, `limit-stops-${new Date().toISOString().replaceAll(':', '-')}.txt`)
  mkdirSync(folder, { recursive: true })
  writeFileSync(file, `${lines.join('\n')}\n`)
  const agents = lines.slice(0, -1)
  if (agents.length <= MAX_AGENT_LINES) return lines
  const shown = MAX_AGENT_LINES - 1
  return [...agents.slice(0, shown), `(+${agents.length - shown} more in ${file})`, lines.at(-1)]
}

/** Returns `{ after, project }`, or `undefined` for wrong arguments. */
const readArgs = (argv) => {
  const options = {}
  for (let i = 0; i < argv.length; i += 2) {
    if (!['--after', '--project'].includes(argv[i]) || argv[i + 1] === undefined) return undefined
    options[argv[i].slice(2)] = argv[i + 1]
  }
  const after = Date.parse(options.after)
  if (Number.isNaN(after)) return undefined
  const projects = process.env.WISHEM_PROJECTS_DIR ?? join(homedir(), '.claude', 'projects')
  return { after, project: options.project ?? join(projects, '-workspace-opus') }
}

if (isMain(import.meta.url)) {
  const args = readArgs(process.argv.slice(2))
  if (!args) {
    console.error(USAGE)
    process.exit(2)
  }
  if (!existsSync(args.project)) {
    console.error(`limit-stops: no project folder ${args.project}`)
    process.exit(1)
  }
  console.log(report(limitStops(args.project, args.after)).join('\n'))
}
