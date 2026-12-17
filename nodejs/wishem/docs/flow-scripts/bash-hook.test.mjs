import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { verdict } from './bash-hook.mjs'
import { ENV, fresh } from './control-fixture.mjs'

const refused = [
  // kill
  ['pkill -f "vitest run"', 'kill'],
  ['pkill -P 12', 'kill'],
  ['xargs killall', 'kill'],
  ['killall node', 'kill'],
  ['sudo -u x pkill y', 'kill'],
  ['/usr/bin/pkill x', 'kill'],
  ['sudo pkill -f "sleep 55"', 'kill'],
  ['cat <<EOF\nx\nEOF\npkill y', 'kill'],
  // R-001
  ['curl -fsSLO https://nodejs.org/dist/v24.11.0/node-v24.11.0-linux-x64.tar.xz', 'R-001'],
  ['nvm install 24', 'R-001'],
  ['nvm use 24', 'R-001'],
  ['nvm use lts/*', 'R-001'],
  ['n 24', 'R-001'],
  ['fnm install 24', 'R-001'],
  ['volta install node@24', 'R-001'],
  ['pnpm env use --global 24', 'R-001'],
  ['npx node@24 -v', 'R-001'],
  ['npm i -g node@24', 'R-001'],
  ['wget https://nodejs.org/download/release/v24.0.0/', 'R-001'],
  ['/usr/local/share/nvm/versions/node/v24.1.0/bin/node x.mjs', 'R-001'],
  // R-004
  ['pnpm --filter @thrashplay/wishem-hub test', 'R-004'],
  ['pnpm exec playwright test style-guide.spec.ts', 'R-004'],
  ['cd /tmp && timeout 60 bash -c "pnpm lint"', 'R-004'],
  ['pnpm test', 'R-004'],
  ['pnpm run lint', 'R-004'],
  ['pnpm -C nodejs/wishem/hub typecheck', 'R-004'],
  ['pnpm build:docs', 'R-004'],
  ['pnpm test:ui', 'R-004'],
  ['npm test', 'R-004'],
  ['npx vitest run x.test.ts', 'R-004'],
  ['pnpm exec tsc --noEmit', 'R-004'],
  ['turbo run build --filter x', 'R-004'],
  ['turbo lint', 'R-004'],
  ['./node_modules/.bin/eslint .', 'R-004'],
  ['node --test a.test.mjs', 'R-004'],
  ['echo heavy.mjs; pnpm test', 'R-004'],
  ['x=$(pnpm test)', 'R-004'],
  ['eval "pnpm test"', 'R-004'],
  ['bash -lc "pnpm test"', 'R-004'],
  ['sh -ec "pnpm lint"', 'R-004'],
  ['timeout -s KILL 60 pnpm test', 'R-004'],
  ['pnpm playwright test x.spec.ts', 'R-004'],
  ['pnpm vitest run', 'R-004'],
  ['pnpm tsc --noEmit', 'R-004'],
  ['pnpm eslint .', 'R-004'],
  ['pnpm turbo run build', 'R-004'],
  ['yarn vitest', 'R-004'],
  ['node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm test; pnpm lint', 'R-004'],
  ['node nodejs/wishem/docs/flow-scripts/heavy.mjs sh -c "nvm install 24"', 'R-001'],
  ['node nodejs/wishem/docs/flow-scripts/heavy.mjs pkill x', 'kill'],
  ['node --import x --test a.mjs', 'R-004'],
  ['node -r x --test a.mjs', 'R-004'],
  ['pnpm exec tsc --noEmit --version x', 'R-004'],
  ['npx vitest --help run', 'R-004'],
]

const permitted = [
  'GH_ORG=twin-digital gh api repos/twin-digital/opus/pulls/12',
  'gh api repos/twin-digital/opus/pulls/12',
  'gh pr create --title x',
  'gh issue list',
  'GH_ORG=twin-digital gh pr view 12 --json state',
  'gh -R twin-digital/opus issue view 3 --json title',
  'gh --repo twin-digital/opus pr checks 5',
  'GH_ORG=twin-digital gh pr checks 5',
  'gh issue view 5',
  '/usr/bin/gh pr view 1',
  'gh --repo=twin-digital/opus pr view 1',
  'gh -Rtwin-digital/opus issue view 1',
  'git status',
  'pnpm install',
  'pnpm sync',
  'pnpm exec prettier --write a.ts',
  'pnpm exec openspec validate x --strict',
  'tsc --version',
  'nvm use 26',
  'nvm use v26.13.1',
  '/usr/local/share/nvm/versions/node/v26.13.1/bin/node --version',
  'kill 1234',
  'node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm test',
  'node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-hub test',
  'node nodejs/wishem/docs/flow-scripts/heavy.mjs sh -c "pnpm exec playwright test a.spec.ts --grep x"',
  'node nodejs/wishem/docs/flow-scripts/check-change.mjs run',
  'node nodejs/wishem/docs/flow-scripts/ship.mjs "m" --all',
  'turbo prune x',
  'echo "pnpm test"',
  'git commit --no-verify -m "refuse gh pr view and pkill"',
  'pnpm --version',
  'pnpm exec tsc --version',
  'pnpm exec tsc -v',
  'npx vitest --help',
  'npx -y vitest --version',
  'gh --repo=twin-digital/opus pr list',
  'node --import x script.mjs',
  'git commit -m "$(cat <<\'EOF\'\nfix(wishem): x\n\ntsc reports no errors now\nEOF\n)"',
  "cat > r.txt <<'EOF'\npkill x\ngh pr view 1\nEOF",
  '',
]

describe('verdict', () => {
  for (const [command, rule] of refused) {
    it(`refuses ${JSON.stringify(command)} with ${rule}`, () => {
      assert.equal(verdict(command)?.rule, rule)
    })
  }
  for (const command of permitted) {
    it(`permits ${JSON.stringify(command)}`, () => {
      assert.equal(verdict(command), null)
    })
  }
  it('gives the reason of each rule', () => {
    assert.equal(
      verdict('sudo pkill -f "sleep 55"').reason,
      'pkill and killall are forbidden: stop a process by its PID with kill <pid> (pkill -f sleep 55)',
    )
    assert.equal(
      verdict('nvm install 24').reason,
      'R-001: use the default node (Node.js 26); do not download or select another Node.js (nvm install 24)',
    )
    assert.equal(
      verdict('cd x && pnpm --filter @thrashplay/wishem-hub test').reason,
      'R-004: run it from the root of the worktree as node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-hub test',
    )
  })
  it('cuts the command in a reason to 80 characters', () => {
    const reason = verdict(`pkill ${'a'.repeat(200)}`).reason
    assert.ok(reason.endsWith(`(pkill ${'a'.repeat(74)})`))
  })
})

describe('the hook process', () => {
  const input = (command, extra = {}) =>
    JSON.stringify({ tool_name: 'Bash', agent_id: 'a1', tool_input: { command }, ...extra })
  const call = (dir, text) => {
    const env = { ...process.env, ...ENV, WISHEM_STATE_DIR: dir, WISHEM_REPO_DIR: join(dir, 'no-repo') }
    const result = spawnSync(process.execPath, [join(import.meta.dirname, 'bash-hook.mjs')], {
      encoding: 'utf8',
      env,
      input: text,
      timeout: 10000,
    })
    return { code: result.status, out: result.stdout.trim(), err: result.stderr.trim() }
  }
  const rows = (dir) => {
    const file = join(dir, 'hook-faults.csv')
    return existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n').slice(1) : []
  }

  it('denies a forbidden command of a subagent and adds one fault row', () => {
    const dir = fresh()
    const result = call(dir, input('nvm install 24'))
    assert.equal(result.code, 0)
    const { hookSpecificOutput } = JSON.parse(result.out)
    assert.equal(hookSpecificOutput.hookEventName, 'PreToolUse')
    assert.equal(hookSpecificOutput.permissionDecision, 'deny')
    assert.match(hookSpecificOutput.permissionDecisionReason, /^bash-hook: command refused: R-001: /)
    const [row, ...more] = rows(dir)
    assert.equal(more.length, 0)
    assert.match(row, /,bash-hook,subagent,"R-001: use the default node/)
  })

  const tools = join(ENV.WISHEM_STATE_DIR ?? '/workspace/.agent/wishem', 'tools')
  const haveTools = existsSync(join(tools, 'metrics-lib.mjs')) && existsSync(join(tools, 'lead-fault-lib.mjs'))

  it('leaves a subagent refusal out of the lead fault readers', { skip: !haveTools }, async () => {
    const dir = fresh()
    call(dir, input('nvm install 24'))
    const { hookFaultSeries, parseCsv } = await import(join(tools, 'metrics-lib.mjs'))
    const { hookFaultSection } = await import(join(tools, 'lead-fault-lib.mjs'))
    const path = join(dir, 'hook-faults.csv')
    assert.equal(rows(dir).length, 1)
    const series = hookFaultSeries(parseCsv(readFileSync(path, 'utf8')), 0)
    assert.deepEqual([series.hookFaults, series.hookUsage], [[], []])
    assert.match(
      hookFaultSection({ from: null, to: Date.now() + 1000, path }),
      /0 faults\)\n- Per class: stop 0, usage 0/,
    )
  })

  it('permits gh pr view, gh pr checks, and gh issue view of a subagent', () => {
    const dir = fresh()
    for (const command of ['gh pr view 1 --json state', 'gh pr checks 1', 'gh issue view 1 --json title']) {
      assert.deepEqual(call(dir, input(command)), { code: 0, out: '', err: '' })
    }
    assert.equal(rows(dir).length, 0)
  })

  it('adds one row for each refusal', () => {
    const dir = fresh()
    call(dir, input('killall node'))
    call(dir, input('nvm install 24'))
    assert.equal(rows(dir).length, 2)
  })

  it('prints nothing for a permitted command, a lead call, a Read call, and the switch', () => {
    const dir = fresh()
    assert.equal(call(dir, input('git status')).out, '')
    assert.equal(call(dir, JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'pkill x' } })).out, '')
    assert.equal(call(dir, input('pkill x', { agent_id: '' })).out, '')
    assert.equal(call(dir, input('pkill x', { tool_name: 'Read' })).out, '')
    writeFileSync(join(dir, 'control/hook-off'), '')
    const off = call(dir, input('pkill node'))
    assert.equal(off.code, 0)
    assert.equal(off.out, '')
    assert.equal(rows(dir).length, 0)
  })

  it('permits the command and logs one line when the input is not JSON', () => {
    const dir = fresh()
    const result = call(dir, 'not json')
    assert.equal(result.code, 0)
    assert.equal(result.out, '')
    const lines = readFileSync(join(dir, 'control/hook-errors.log'), 'utf8').trim().split('\n')
    assert.equal(lines.length, 1)
    assert.match(lines[0], /^\S+ bash-hook: /)
  })

  it('keeps the deny when hook-faults.csv cannot be written', () => {
    const dir = fresh()
    mkdirSync(join(dir, 'hook-faults.csv'))
    const result = call(dir, input('pkill x'))
    assert.equal(result.code, 0)
    assert.equal(JSON.parse(result.out).hookSpecificOutput.permissionDecision, 'deny')
  })
})
