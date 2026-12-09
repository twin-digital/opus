// Filter for the failure lines of a build, test, or CI log. Imported by ci-log.mjs, watch-run.mjs, and quiet.mjs.
const ANSI = /\u001B\[[0-9;?]*[A-Za-z]/g
const FAILURE = [/\bFAIL\b/, /×/, /AssertionError/, /Test timed out/, /✖/, /##\[error\]/, /exited \(\d+\)/, /\bERROR\b/]

export const stripAnsi = (text) => text.replaceAll(ANSI, '')

// Returns the failure lines: no ANSI codes, no pino JSON lines, no duplicates, cut to 200 characters.
export const failureLines = (text, max = 30) => {
  const seen = new Set()
  const result = []
  for (const raw of stripAnsi(text).split('\n')) {
    const line = raw
      .replace(/^[^\t]*\t[^\t]*\t/, '')
      .replace(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z\s?/, '')
      .trim()
      .slice(0, 200)
    if (line === '' || line.includes('"level":') || !FAILURE.some((pattern) => pattern.test(line))) continue
    if (seen.has(line)) continue
    seen.add(line)
    result.push(line)
    if (result.length >= max) break
  }
  return result
}

const SUMMARY = /^(Tasks:|Tests\b|Test Files\b|# pass\b|# fail\b|ℹ pass\b|ℹ fail\b)/
const TURBO_PREFIX = /^[^\s:]+:[\w:-]+: /

// Returns the summary lines (turbo, vitest, node:test) without ANSI codes and without the turbo prefix.
export const summaryLines = (text) =>
  stripAnsi(text)
    .split('\n')
    .map((line) => line.trim().replace(TURBO_PREFIX, '').trim())
    .filter((line) => SUMMARY.test(line))

// True for a CI job that ended and did not pass, skip, or stay neutral.
export const isFailedJob = (job) =>
  job.status === 'completed' && !['success', 'skipped', 'neutral'].includes(job.conclusion)
