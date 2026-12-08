// Usage: import { execGh } from './rate-limit.mjs'
// Adds the limit and the time of the reset to the error of a `gh` call that a rate limit refused.
import { execFileSync } from 'node:child_process'

// `gh project` reports a refused call as `unknown owner type`.
const REFUSED = /API rate limit (?:already )?exceeded|secondary rate limit|unknown owner type/i
const QUERY = 'query={ rateLimit { limit remaining resetAt } }'

export const isRefused = (text) => REFUSED.test(text)

/**
 * Returns `{ limit, remaining, resetAt }` (`resetAt` in milliseconds), or undefined when no read passes.
 */
const readLimit = (resource, exec) => {
  const run = (args) =>
    JSON.parse(
      exec('gh', args, {
        env: { ...process.env, GH_ORG: 'twin-digital' },
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      }),
    )
  // For GraphQL, `rate_limit` can show points that are left while the limit is used up.
  if (resource === 'graphql') {
    try {
      const { limit, remaining, resetAt } = run(['api', 'graphql', '-f', QUERY]).data.rateLimit
      return { limit, remaining, resetAt: Date.parse(resetAt) }
    } catch {
      // The REST read follows.
    }
  }
  try {
    const { limit, remaining, reset } = run(['api', 'rate_limit', '--jq', `.resources.${resource}`])
    return Number.isFinite(reset) ? { limit, remaining, resetAt: reset * 1000 } : undefined
  } catch {
    return undefined
  }
}

/**
 * Returns `{ line, resetAt }` for the refused call `gh <args>` with the output `text`.
 */
export const describeRefusal = (args, text, exec = execFileSync) => {
  if (/secondary rate limit/i.test(text)) {
    return { line: 'GitHub secondary rate limit: it has no reset time', resetAt: undefined }
  }
  const graphql = args[0] === 'project' || args.includes('graphql') || /GraphQL:/.test(text)
  const name = `GitHub ${graphql ? 'GraphQL' : 'REST'} rate limit`
  const found = readLimit(graphql ? 'graphql' : 'core', exec)
  if (found === undefined) return { line: `${name}: the state is not readable`, resetAt: undefined }
  const reset = new Date(found.resetAt).toISOString()
  return { line: `${name}: ${found.remaining} of ${found.limit} left, reset at ${reset}`, resetAt: found.resetAt }
}

/**
 * Runs `gh`. The error of a refused call starts with the line of the limit, in `stderr` and in `message`.
 */
export const execGh = (args, options, exec = execFileSync) => {
  try {
    return exec('gh', args, options)
  } catch (error) {
    const text = `${error.stdout ?? ''}${error.stderr ?? ''}` || String(error.message)
    if (isRefused(text)) {
      const { line } = describeRefusal(args, text, exec)
      error.stderr = `${line}: ${String(error.stderr ?? '').trim()}`
      error.message = `${line}: ${error.message}`
    }
    throw error
  }
}
