// A fixture state folder for the tests and the test guide of `ui-run-metrics.mjs`.
// Usage: node ui-run-metrics-fixture.mjs <dir>
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { isMain } from './main-guard.mjs'
import { HEADER } from './ui-sweep.mjs'

const DAY_MS = 86_400_000
const SHA = 'abc1234def5678abc1234def5678abc1234def56'

/** Writes the fixture state in `dir`. `now` is in ms. Day 2 is the UTC day before `now`, day 1 the day before day 2. */
export const makeState = (dir, now = Date.now()) => {
  const midnight = Math.floor(now / DAY_MS) * DAY_MS
  const at = (back, hour, minute = 0) =>
    new Date(midnight - back * DAY_MS + (hour * 60 + minute) * 60_000).toISOString()
  const day2 = at(1, 0).slice(0, 10)
  mkdirSync(join(dir, 'receipts/logs'), { recursive: true })
  mkdirSync(join(dir, 'work'), { recursive: true })
  const row = (back, hour, result, bug, specs) => `${at(back, hour)},${SHA},${result},${bug},${specs},,5,`
  writeFileSync(
    join(dir, 'ui-sweep.csv'),
    `${[
      HEADER,
      row(2, 8, 'pass', '', ''),
      row(1, 10, 'fail', '2200', 'tests/a.spec.ts;tests/b.spec.ts'),
      row(1, 12, 'fail', '2201', 'tests/c.spec.ts'),
      row(1, 14, 'error', '', ''),
    ].join('\n')}\n`,
  )
  writeFileSync(join(dir, 'receipts/logs/r1.log'), 'pkg:test:ui:   1) [x] › tests/a.spec.ts:3:1 › a title\n')
  const part = (id, worktree, log) => ({
    id,
    kind: 'ui',
    result: 'failed',
    worktree,
    start: at(1, 11),
    durationMs: 360_000,
    log,
  })
  writeFileSync(
    join(dir, 'receipts/r1.json'),
    JSON.stringify({
      parts: [
        part('ui', '/x/.claude/worktrees/2150-x', join(dir, 'receipts/logs/r1.log')),
        part('ui', '/x/.claude/worktrees/2200-fix', join(dir, 'receipts/logs/r1.log')),
        part('ui-sweep', '/x/.claude/worktrees/ui-sweep', join(dir, 'receipts/logs/r1.log')),
      ],
    }),
  )
  const agentRow = (key, weighted, first, last) => ({ key, weighted, first, last })
  writeFileSync(
    join(dir, 'token-log-stub.mjs'),
    `const by = process.argv[process.argv.indexOf('--by') + 1]
const change = [{ key: '2200', weighted: 4.12 }, { key: '2201', weighted: 1.5 }]
const agent = ${JSON.stringify([
      agentRow('s1 a1 #2150 gate restart', 3, at(1, 11), at(1, 11, 20)),
      agentRow('s1 a2 #2150 fixer: findings', 2, at(1, 11, 30), at(1, 11, 40)),
      agentRow('s1 a3 #2150 re-review of the fix', 9, at(1, 11, 45), at(1, 11, 50)),
      agentRow('s1 a4 #2150 T1 implementer', 7, at(1, 11, 5), at(1, 11, 6)),
    ])}
console.log(JSON.stringify({ rows: by === 'change' ? change : agent }))
`,
  )
  const event = (agent, role, minute) =>
    JSON.stringify({ t: at(1, 11, minute), by: 'test', ev: 'dispatched', issue: 2150, agent, role })
  writeFileSync(
    join(dir, `work/events-${day2}.jsonl`),
    `${[event('a1', 'gate-runner', 0), event('a2', 'fixer', 29), event('a3', 'reviewer', 44)].join('\n')}\n`,
  )
}

if (isMain(import.meta.url)) {
  const dir = process.argv[2]
  if (dir === undefined) {
    console.error('usage: node ui-run-metrics-fixture.mjs <dir>')
    process.exit(2)
  }
  makeState(dir)
}
