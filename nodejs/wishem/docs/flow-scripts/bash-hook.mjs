// Bash hook: a PreToolUse hook (matcher Bash) that refuses the commands of a subagent that the owner rules forbid.
// It reads the hook input from stdin. A deny adds one row to hook-faults.csv. A crash permits the command.
// The file `control/hook-off` of the state folder turns it off. See flow/briefs-and-reviews.md, "The Bash hook".
import { appendFileSync, existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { appendFault } from './hook-faults.mjs'
import { isMain } from './main-guard.mjs'
import { base, split, strip } from './shell-words.mjs'

const SHELLS = new Set(['sh', 'bash', 'zsh'])
const HEAVY_PROGRAMS = new Set(['vitest', 'tsc', 'eslint', 'tsdown', 'playwright'])
const INFO_ARGS = new Set(['--version', '-v', '--help', '-h'])
const NODE_WORD = /^node(@.*)?$/
const NODE_ARCHIVE = /nodejs\.org\/(dist|download)|\/node-v\d/
const NODE_VALUE_OPTIONS = new Set(['-r', '--require', '--import', '--loader', '--experimental-loader'])
const PNPM_VALUE_OPTIONS = new Set(['--filter', '-F', '-C', '--dir'])

const REASONS = {
  kill: (cmd) => `pkill and killall are forbidden: stop a process by its PID with kill <pid> (${cmd})`,
  'R-009': (cmd) =>
    `R-009: use the REST API (gh api repos/twin-digital/opus/...), not gh pr view, gh pr checks, or gh issue view (${cmd})`,
  'R-001': (cmd) => `R-001: use the default node (Node.js 26); do not download or select another Node.js (${cmd})`,
  'R-004': (cmd) =>
    `R-004: run it from the root of the worktree as node nodejs/wishem/docs/flow-scripts/heavy.mjs ${cmd}`,
}

const isHeavyName = (word) => /^(test|lint|typecheck|build)(:|$)/.test(word ?? '')

/** Returns the words that are not options; an option in `valueOptions` also takes the next word. */
const plain = (args, valueOptions = new Set()) => {
  const out = []
  for (let i = 0; i < args.length; i++) {
    if (valueOptions.has(args[i])) i++
    else if (!args[i].startsWith('-')) out.push(args[i])
  }
  return out
}

/** Returns the arguments from the nth plain word on, with the options of the program kept. */
const rawFrom = (args, n, valueOptions = new Set()) => {
  let count = 0
  for (let i = 0; i < args.length; i++) {
    if (valueOptions.has(args[i])) i++
    else if (!args[i].startsWith('-') && count++ === n) return args.slice(i)
  }
  return []
}

/** Tells whether a `turbo` command runs a heavy task. */
const heavyTurbo = (args) => {
  const words = plain(args)
  const task = words[0] === 'run' ? words[1] : words[0]
  return isHeavyName(task?.replace(/^.*#/, ''))
}

/** Tells whether the command (program and arguments) is a heavy program. */
const heavyProgram = (words) => {
  const [program, ...args] = words
  if (program === undefined) return false
  const name = base(program)
  if (name === 'turbo') return heavyTurbo(args)
  if (!HEAVY_PROGRAMS.has(name)) return false
  return !(args.length === 1 && INFO_ARGS.has(args[0]))
}

const nvmRefused = (args) => {
  const [verb, version] = args
  if (verb === 'install') return true
  if (!['use', 'exec', 'run'].includes(verb) || version === undefined) return false
  const major = /^v?(\d+)/.exec(version)
  return major === null || major[1] !== '26'
}

const refusesNode = (words) => {
  const [program, ...args] = words
  const name = base(program)
  const [first, second] = plain(args)
  const pathMajor = /\/node\/v(\d+)\./.exec(program)?.[1]
  if (pathMajor !== undefined && pathMajor !== '26') return true
  switch (name) {
    case 'nvm':
      return nvmRefused(args)
    case 'n':
      return args.length > 0
    case 'fnm':
      return first === 'install' || first === 'use'
    case 'volta':
      return ['install', 'fetch', 'pin'].includes(first) && args.some((w) => NODE_WORD.test(w))
    case 'asdf':
      return first === 'install' && second === 'nodejs'
    case 'npx':
    case 'pnpx':
      return args.some((w) => NODE_WORD.test(w))
    case 'pnpm': {
      const [a, b] = plain(args, PNPM_VALUE_OPTIONS)
      if (a === 'env') return b === 'use' || b === 'add'
      return a === 'dlx' && args.some((w) => NODE_WORD.test(w))
    }
    case 'npm': {
      if (first === 'exec') return args.some((w) => NODE_WORD.test(w))
      const global = args.includes('-g') || args.includes('--global')
      return ['install', 'i', 'add'].includes(first) && global && args.some((w) => NODE_WORD.test(w))
    }
    case 'curl':
    case 'wget':
      return args.some((w) => NODE_ARCHIVE.test(w))
    default:
      return false
  }
}

const refusesGh = (words) => {
  if (base(words[0]) !== 'gh') return false
  const args = words.slice(1)
  const rest = []
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '-R' || args[i] === '--repo') i++
    else if (!args[i].startsWith('-')) rest.push(args[i])
  }
  const [a, b] = rest
  return (a === 'pr' && (b === 'view' || b === 'checks')) || (a === 'issue' && b === 'view')
}

const refusesHeavy = (words) => {
  const [program, ...args] = words
  const name = base(program)
  if (name === 'node') {
    for (let i = 0; i < args.length; i++) {
      if (NODE_VALUE_OPTIONS.has(args[i])) i++
      else if (!args[i].startsWith('-')) break
      else if (args[i] === '--test') return true
    }
    return false
  }
  if (name === 'npx' || name === 'pnpx') return heavyProgram(rawFrom(args, 0))
  if (name === 'npm') {
    const [a, b] = plain(args)
    if (a === 'run') return isHeavyName(b)
    if (a === 'exec') return heavyProgram(rawFrom(args, 1))
    return isHeavyName(a)
  }
  if (name === 'pnpm' || name === 'yarn') {
    const valueOptions = name === 'pnpm' ? PNPM_VALUE_OPTIONS : new Set()
    const words = plain(args, valueOptions)
    const [a, b] = words
    if (a === 'run') return isHeavyName(b)
    if (a === 'exec' || a === 'dlx') return heavyProgram(rawFrom(args, 1, valueOptions))
    if (isHeavyName(a)) return true
    const index = args.indexOf(a)
    return a !== undefined && heavyProgram(args.slice(index))
  }
  return heavyProgram(words)
}

const RULES = [
  ['kill', (words) => ['pkill', 'killall'].includes(base(words[0]))],
  ['R-009', refusesGh],
  ['R-001', refusesNode],
  ['R-004', refusesHeavy],
]

const result = (rule, words) => ({
  rule,
  reason: REASONS[rule](words.join(' ').slice(0, 80)),
})

const walkWords = (command, heavy) => {
  const words = strip(command)
  if (words.length === 0) return null
  const [program, ...args] = words
  const name = base(program)
  if (SHELLS.has(name)) {
    const index = args.findIndex((w) => /^-[a-z]*c[a-z]*$/.test(w))
    if (index >= 0 && args[index + 1] !== undefined) {
      const inner = walkText(args[index + 1], heavy)
      if (inner) return inner
    }
  } else if (name === 'eval') {
    const inner = walkText(args.join(' '), heavy)
    if (inner) return inner
  } else if (name === 'node') {
    const script = args.findIndex((w) => !w.startsWith('-'))
    if (script >= 0 && base(args[script]) === 'heavy.mjs') return walkWords(args.slice(script + 1), true)
  }
  for (const [rule, applies] of RULES) {
    if (rule === 'R-004' && heavy) continue
    if (applies(words)) return result(rule, words)
  }
  return null
}

const walkText = (text, heavy) => {
  for (const command of split(text)) {
    const found = walkWords(command, heavy)
    if (found) return found
  }
  return null
}

/** Returns `{ rule, reason }` for the first forbidden command of a command line, else `null`. */
export const verdict = (text) => walkText(text, false)

const REASON_PREFIX = 'bash-hook: command refused: '

/** Returns the deny answer for a hook input, or `null` when the hook does nothing. */
export const hook = (input, { state }) => {
  if (input?.tool_name !== 'Bash') return null
  if (typeof input.agent_id !== 'string' || input.agent_id === '') return null
  if (existsSync(join(state, 'control', 'hook-off'))) return null
  const found = verdict(input.tool_input?.command ?? '')
  if (found === null) return null
  return {
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: `${REASON_PREFIX}${found.reason}`,
    },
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
    if (answer !== null) {
      console.log(JSON.stringify(answer))
      const reason = answer.hookSpecificOutput.permissionDecisionReason.slice(REASON_PREFIX.length)
      appendFault(state, { hook: 'bash-hook', kind: 'usage', reason })
    }
  } catch (error) {
    try {
      const message = String(error?.message ?? error)
        .replace(/\s+/g, ' ')
        .trim()
      mkdirSync(join(state, 'control'), { recursive: true })
      appendFileSync(join(state, 'control/hook-errors.log'), `${new Date().toISOString()} bash-hook: ${message}\n`)
    } catch {}
  }
  process.exitCode = 0
}
