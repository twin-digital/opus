import { createHash } from 'node:crypto'
import { appendFileSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'

export interface FakeClaudeResult {
  readonly code: number
  readonly stdout: string
  readonly stderr: string
}

export interface FakeClaudeContext {
  readonly cwd: string
  readonly env: Readonly<Record<string, string | undefined>>
}

const valueOf = (args: readonly string[], flag: string): string => {
  const index = args.indexOf(flag)
  return index < 0 ? '' : (args[index + 1] ?? '')
}

// Removes the first line of the queue file and gives it. A missing or empty file gives undefined.
const takeFromQueue = (file: string | undefined): unknown => {
  if (file === undefined || file === '') {
    return undefined
  }
  let lines: string[]
  try {
    lines = readFileSync(file, 'utf8')
      .split('\n')
      .filter((line) => line.trim() !== '')
  } catch {
    return undefined
  }
  if (lines.length === 0) {
    return undefined
  }
  writeFileSync(
    file,
    lines
      .slice(1)
      .map((line) => `${line}\n`)
      .join(''),
  )
  return JSON.parse(lines[0] ?? '') as unknown
}

const isExitEntry = (entry: unknown): entry is { exit: number; stderr?: string } =>
  typeof entry === 'object' && entry !== null && typeof (entry as { exit?: unknown }).exit === 'number'

/**
 * Gives the exit code and the output of one run of the fake model command in the folder `cwd`.
 */
export const runFakeClaude = (args: readonly string[], { cwd, env }: FakeClaudeContext): FakeClaudeResult => {
  const system = valueOf(args, '--system-prompt')
  const count = readdirSync(cwd).filter((name) => name.endsWith('.png')).length

  const logFile = env.WISHEM_FAKE_CLAUDE_LOG
  if (logFile !== undefined && logFile !== '') {
    const line = {
      model: valueOf(args, '--model'),
      images: count,
      system: createHash('sha256').update(system).digest('hex'),
    }
    appendFileSync(logFile, `${JSON.stringify(line)}\n`)
  }

  const entry = takeFromQueue(env.WISHEM_FAKE_CLAUDE_QUEUE)
  if (isExitEntry(entry)) {
    return { code: entry.exit, stdout: '', stderr: `${entry.stderr ?? ''}\n` }
  }

  let text: string
  if (typeof entry === 'string') {
    text = entry
  } else if (system.includes('answer form: leak')) {
    text = '{"leak": false, "reason": ""}'
  } else {
    text = `{"score": ${Math.min(100, 40 + count * 10)}, "notes": ["fake note"]}`
  }

  const result = {
    type: 'result',
    is_error: false,
    result: text,
    usage: {
      input_tokens: 1000 * count + 100,
      output_tokens: 50,
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 0,
    },
  }
  return { code: 0, stdout: `${JSON.stringify(result)}\n`, stderr: '' }
}
