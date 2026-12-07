// Usage: node --test ci-log.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { test } from 'node:test'

mkdirSync('.superpowers', { recursive: true })
const bin = resolve(mkdtempSync(join('.superpowers', 'ci-log-test-')))

// A fake `gh` that refuses each GraphQL command.
writeFileSync(
  join(bin, 'gh'),
  `#!/usr/bin/env node
const args = process.argv.slice(2).join(' ')
if (args === 'api repos/twin-digital/opus/pulls/7 --jq .head.sha') console.log('abc123')
else if (args.startsWith('run list --commit abc123 '))
  console.log('[{"databaseId":5,"createdAt":"2026-01-01T00:00:00Z"}]')
else if (args.startsWith('run view 5 ')) console.log('{"status":"completed","conclusion":"success","jobs":[]}')
else {
  process.stderr.write('GraphQL: API rate limit already exceeded\\n')
  process.exit(1)
}
`,
)
chmodSync(join(bin, 'gh'), 0o755)

test('--pr reads the head of the pull request through REST', () => {
  const result = spawnSync(process.execPath, [join(import.meta.dirname, 'ci-log.mjs'), '--pr', '7'], {
    encoding: 'utf8',
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
  })
  assert.equal(result.stderr, '')
  assert.equal(result.stdout, 'run 5 completed success\n')
  assert.equal(result.status, 0)
})
