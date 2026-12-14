// Designer guard: a PreToolUse hook (Read, Grep, Bash) that refuses a designer agent of a trial the requests file.
// It reads the hook input from stdin. A deny adds one line to `designer-guard.log` of the run folder.
// The file `control/hook-off` of the state folder turns it off. A crash permits the call.
// See flow/briefs-and-reviews.md, "The designer of a trial".
import {
  appendFileSync,
  existsSync,
  globSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
} from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { appendFault } from './hook-faults.mjs'
import { isMain } from './main-guard.mjs'
import { briefRole } from './role.mjs'

const REQUESTS_NAME = /^requests[\w.-]*\.json$/
const REQUESTS_TEXT = /(^|[\s/'"`=<>(])requests[\w.-]*\.json/
const DESIGNER_BRIEF = /\bYou are the designer of (run|the run|a trial|the trial)\b/i
const WORD_BREAK = /[\s'"`;|&<>()=,]+/
const SKIP_DIRS = new Set(['node_modules', '.git'])
const MAX_DEPTH = 6
const MAX_ENTRIES = 20_000
const REASON =
  'designer-guard: a designer of a trial must not read the requests file. The request script gives each request.'

/** Gives the line `<name>: <path>` of a dispatch, with or without a list mark and backticks. */
const value = (text, name) => new RegExp(`^[ \\t*-]*${name}:[ \\t]*\`?([^\\s\`]+)`, 'm').exec(text)?.[1]

/** Gives the first message of the subagent: the brief of its dispatch. */
const dispatchText = ({ transcript_path: transcript, agent_id: agent }) => {
  if (typeof transcript !== 'string') return ''
  const file = join(transcript.replace(/\.jsonl$/, ''), 'subagents', `agent-${agent}.jsonl`)
  const line = readFileSync(file, 'utf8')
    .split('\n')
    .find((text) => text.includes('"type":"user"'))
  const content = JSON.parse(line).message.content
  return typeof content === 'string' ? content : content.map((part) => part.text ?? '').join('\n')
}

const readText = (file) => {
  try {
    return readFileSync(file, 'utf8')
  } catch {
    return ''
  }
}

const isDesigner = (input, text) => {
  if (input.agent_type === 'fable-slot' || briefRole(text) === 'fable-slot' || DESIGNER_BRIEF.test(text)) return true
  const brief = value(text, 'Brief')
  return brief !== undefined && DESIGNER_BRIEF.test(readText(brief))
}

/** Tells whether the folder or a folder below it holds a requests file. */
const holdsRequests = (folder) => {
  const queue = [[folder, 0]]
  let seen = 0
  while (queue.length > 0 && seen < MAX_ENTRIES) {
    const [dir, depth] = queue.shift()
    let entries
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      continue
    }
    seen += entries.length
    for (const entry of entries) {
      if (REQUESTS_NAME.test(entry.name)) return true
      if (entry.isDirectory() && depth < MAX_DEPTH && !SKIP_DIRS.has(entry.name))
        queue.push([join(dir, entry.name), depth + 1])
    }
  }
  return false
}

/** Tells whether a path is the requests file (also through a link) or a folder that holds it. */
const reaches = (path) => {
  if (REQUESTS_NAME.test(basename(path))) return true
  try {
    const real = realpathSync(path)
    return statSync(real).isDirectory() ? holdsRequests(real) : REQUESTS_NAME.test(basename(real))
  } catch {
    return false
  }
}

const commandReaches = (command, cwd) =>
  REQUESTS_TEXT.test(command) ||
  command
    .split(WORD_BREAK)
    .filter((word) => word !== '' && !word.startsWith('-'))
    .some((word) => {
      if (!/[*?[]/.test(word)) return reaches(resolve(cwd, word))
      // A recursive glob can walk a very large tree.
      return globSync(word.replace(/\*{2,}/g, '*'), { cwd }).some((match) => reaches(resolve(cwd, match)))
    })

const accesses = (tool, args, cwd) => {
  if (tool === 'Read') return reaches(resolve(cwd, args.file_path))
  if (tool === 'Grep') return reaches(resolve(cwd, args.path ?? '.'))
  if (tool === 'Bash') return commandReaches(args.command ?? '', cwd)
  return false
}

const record = (state, run, input) => {
  const text = `refused ${input.tool_name} of the requests file by the agent ${input.agent_id}`
  appendFault(state, { hook: 'designer-guard', kind: 'usage', reason: text })
  if (run !== undefined && existsSync(run))
    appendFileSync(join(run, 'designer-guard.log'), `${new Date().toISOString()} designer-guard: ${text}\n`)
}

/** Returns the deny answer for a hook input, or `null` when the hook does nothing. */
export const hook = (input, { state }) => {
  if (!['Read', 'Grep', 'Bash'].includes(input?.tool_name)) return null
  if (typeof input.agent_id !== 'string' || input.agent_id === '') return null
  if (existsSync(join(state, 'control', 'hook-off'))) return null
  const text = dispatchText(input)
  if (!isDesigner(input, text)) return null
  if (!accesses(input.tool_name, input.tool_input ?? {}, input.cwd ?? process.cwd())) return null
  record(state, value(text, 'Run folder'), input)
  return {
    hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: REASON },
  }
}

const readStdin = async () => {
  const chunks = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  return Buffer.concat(chunks).toString('utf8')
}

if (isMain(import.meta.url)) {
  const state = process.env.WISHEM_STATE_DIR || '/workspace/.agent/wishem'
  try {
    const answer = hook(JSON.parse(await readStdin()), { state })
    if (answer !== null) console.log(JSON.stringify(answer))
  } catch (error) {
    try {
      const message = String(error?.message ?? error)
        .replace(/\s+/g, ' ')
        .trim()
      mkdirSync(join(state, 'control'), { recursive: true })
      appendFileSync(join(state, 'control/hook-errors.log'), `${new Date().toISOString()} designer-guard: ${message}\n`)
    } catch {}
  }
  process.exitCode = 0
}
