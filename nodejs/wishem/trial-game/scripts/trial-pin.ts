// Usage: node scripts/trial-pin.ts pin <trial> --out <folder> [--commit <ref>] | check <folder>.
import { execFile } from 'node:child_process'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs, promisify } from 'node:util'
import { checkPin, pinTrial, TrialPinError } from '../src/trial-pin.ts'

const USAGE = 'usage: trial-pin pin <trial> --out <folder> [--commit <ref>]\n       trial-pin check <folder>'
const SIGNAL_CODES: Record<string, number> = { SIGINT: 130, SIGTERM: 143 }

const fail = (message: string, code: number): never => {
  console.error(message)
  process.exit(code)
}

const repoRoot = async (): Promise<string> => {
  const fromEnv = process.env.WISHEM_TRIAL_PIN_REPO
  if (fromEnv !== undefined && fromEnv !== '') {
    return fromEnv
  }
  const { stdout } = await promisify(execFile)('git', ['rev-parse', '--show-toplevel'], {
    cwd: dirname(fileURLToPath(import.meta.url)),
  })
  return stdout.trim()
}

const parsed = (() => {
  try {
    return parseArgs({
      args: process.argv.slice(2),
      allowPositionals: true,
      options: { out: { type: 'string' }, commit: { type: 'string' } },
    })
  } catch {
    return fail(USAGE, 2)
  }
})()
const positional = (index: number): string | undefined => parsed.positionals[index]
const command = positional(0)
const first = positional(1)
const rest = parsed.positionals.slice(2)
const { out, commit } = parsed.values

if (command === 'pin' && first !== undefined && rest.length === 0 && out !== undefined) {
  const controller = new AbortController()
  const received: { code?: number } = {}
  for (const name of Object.keys(SIGNAL_CODES)) {
    process.on(name, () => {
      received.code ??= SIGNAL_CODES[name]
      controller.abort()
    })
  }
  const keepAlive = setInterval(() => undefined, 1_000_000)
  try {
    await pinTrial({
      trial: first,
      out,
      repo: await repoRoot(),
      commit,
      signal: controller.signal,
      hold: process.env.WISHEM_TRIAL_PIN_HOLD,
      log: console.log,
    })
  } catch (error) {
    if (received.code !== undefined) {
      fail('trial-pin: aborted', received.code)
    }
    if (error instanceof TrialPinError && error.reason === 'usage') {
      fail(`${error.message}\n${USAGE}`, 2)
    }
    fail(error instanceof TrialPinError ? error.message : `trial-pin: ${String(error)}`, 1)
  } finally {
    clearInterval(keepAlive)
  }
  process.exit(received.code ?? 0)
} else if (
  command === 'check' &&
  first !== undefined &&
  rest.length === 0 &&
  out === undefined &&
  commit === undefined
) {
  const result = await checkPin(first, { repo: await repoRoot() })
  if (result.ok) {
    console.log(`trial-pin: ok ${result.pin.trial} ${result.pin.commit} ${result.pinSha256}`)
  } else {
    fail(result.faults.join('\n'), 1)
  }
} else {
  fail(USAGE, 2)
}
