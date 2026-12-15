// Usage: node --test logger-check.test.mjs
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { after, test } from 'node:test'
import { fresh, run } from './control-fixture.mjs'
import { ensureLogger, loggerRuns } from './logger-check.mjs'

const base = mkdtempSync(join(tmpdir(), 'logger-check-test-'))
after(() => rmSync(base, { recursive: true, force: true }))
const folder = (csv = true) => {
  const dir = mkdtempSync(join(base, 'state-'))
  if (csv) writeFileSync(join(dir, 'resources.csv'), 'time\n')
  return dir
}

test('it starts the logger and gives a note when no logger process runs', () => {
  const dir = folder()
  const started = []
  const line = ensureLogger({ stateDir: dir, running: () => false, start: (out) => started.push(out) })
  assert.deepEqual(started, [join(dir, 'resource-log.out')])
  assert.match(line, /^RESOURCE LOG started again: no logger ran/)
  assert.match(readFileSync(join(dir, 'resource-log.out'), 'utf8'), /^\S+ resource-log started again by the hook$/m)
})

test('it does nothing when a logger runs, or when the folder has no resources.csv', () => {
  const start = () => assert.fail('started')
  assert.equal(ensureLogger({ stateDir: folder(), running: () => true, start }), '')
  assert.equal(ensureLogger({ stateDir: folder(false), running: () => false, start }), '')
})

test('the dispatch hook of the lead starts the logger again with the script of WISHEM_LOGGER_SCRIPT, and a subagent does not', () => {
  const dir = fresh()
  writeFileSync(join(dir, 'resources.csv'), 'time\n')
  const bin = mkdtempSync(join(base, 'bin-'))
  const marker = join(dir, 'logger-started')
  const script = join(bin, 'logger.mjs')
  writeFileSync(script, `import { writeFileSync } from 'node:fs'\nwriteFileSync(${JSON.stringify(marker)}, 'x')\n`)
  writeFileSync(join(dir, 'control/limits.json'), JSON.stringify({ gates: { hookCheck: false }, caps: { total: 9 } }))
  const extra = { PATH: `${bin}:${process.env.PATH}`, WISHEM_LOGGER_SCRIPT: script }
  const call = JSON.stringify({ tool_name: 'Agent', tool_input: { subagent_type: 'fixer', prompt: 'Fix it.' } })
  const sub = JSON.stringify({
    tool_name: 'Agent',
    agent_id: 'a1',
    tool_input: { subagent_type: 'fixer', prompt: 'x' },
  })
  const subResult = run(dir, 'flow-hook.mjs', [], sub, extra)
  assert.doesNotMatch(subResult.out, /RESOURCE LOG started again/)
  assert.ok(!existsSync(marker))
  const result = run(dir, 'flow-hook.mjs', [], call, extra)
  assert.match(JSON.parse(result.out).hookSpecificOutput.additionalContext, /^RESOURCE LOG started again/m)
  const end = Date.now() + 15_000
  while (!existsSync(marker) && Date.now() < end) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50)
  assert.ok(existsSync(marker))
})

const children = []
after(() => children.forEach((child) => child.kill('SIGKILL')))
// Starts a process that waits, with argv[1] set to a script named resource-log.mjs or to another name.
const holder = async (dir, name, stateDir) => {
  const script = join(dir, name)
  writeFileSync(script, 'setTimeout(() => {}, 60_000)\n')
  const env = { ...process.env }
  delete env.WISHEM_STATE_DIR
  if (stateDir) env.WISHEM_STATE_DIR = stateDir
  const child = spawn(process.execPath, [script], { env, stdio: 'ignore' })
  children.push(child)
  await once(child, 'spawn')
  return child
}

test('a foreign process that holds the path does not hide a stopped logger', async () => {
  const dir = folder()
  const other = folder()
  // A shell line and a test runner that hold the path in their arguments.
  const shell = spawn('sh', ['-c', 'sleep 60', `${dir}/resource-log.mjs`], { stdio: 'ignore' })
  children.push(shell)
  await once(shell, 'spawn')
  const runner = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60_000)', 'x', `${dir}/resource-log.mjs`], {
    stdio: 'ignore',
  })
  children.push(runner)
  await once(runner, 'spawn')
  // Same state folder in the environment, the path in a later argument.
  const same = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60_000)', 'x', `${dir}/resource-log.mjs`], {
    env: { ...process.env, WISHEM_STATE_DIR: dir },
    stdio: 'ignore',
  })
  children.push(same)
  await once(same, 'spawn')
  await holder(other, 'resource-log.mjs', other)
  assert.equal(loggerRuns(dir), false)
  assert.equal(loggerRuns(other), true)
})

test('a logger of the state folder in use is found', async () => {
  const dir = folder()
  await holder(dir, 'resource-log.mjs', dir)
  assert.equal(loggerRuns(dir), true)
  assert.equal(loggerRuns(folder()), false)
})

test('the dispatch hook starts the logger again and names it in the refusal when the log is stale', () => {
  const dir = fresh()
  const csv = join(dir, 'resources.csv')
  writeFileSync(
    csv,
    `time,anon_mb,mem_max_mb,mem_psi_some60\n${new Date(Date.now() - 10 * 60_000).toISOString()},1000,10000,0\n`,
  )
  const bin = mkdtempSync(join(base, 'bin-'))
  const marker = join(dir, 'logger-started')
  const script = join(bin, 'logger.mjs')
  writeFileSync(script, `import { writeFileSync } from 'node:fs'\nwriteFileSync(${JSON.stringify(marker)}, 'x')\n`)
  writeFileSync(join(dir, 'control/limits.json'), JSON.stringify({ caps: { total: 9 } }))
  const extra = { PATH: `${bin}:${process.env.PATH}`, WISHEM_LOGGER_SCRIPT: script }
  const call = JSON.stringify({
    tool_name: 'Agent',
    tool_input: {
      subagent_type: 'fixer',
      prompt:
        'Role: fixer\nIssue: #1\nCheck: --implementers 1 --total 4 --stability-running 0 --stability-ready 0 --row "r"\nFix it.',
    },
  })
  const result = run(dir, 'flow-hook.mjs', [], call, extra)
  const output = JSON.parse(result.out).hookSpecificOutput
  assert.equal(output.permissionDecision, 'deny')
  assert.match(output.permissionDecisionReason, /log is \d+ min old/)
  assert.match(output.permissionDecisionReason, /RESOURCE LOG started again/)
  assert.match(output.permissionDecisionReason, /RESOURCE LOG started again: .*\. Dispatch again in about 10 s\./)
  const end = Date.now() + 15_000
  while (!existsSync(marker) && Date.now() < end) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50)
  assert.ok(existsSync(marker))
})

const procError = () => Object.assign(new Error("EACCES: permission denied, scandir '/proc'"), { path: '/proc' })

test('it starts no logger and gives a note when /proc cannot be read', () => {
  const dir = folder()
  const running = () => {
    throw procError()
  }
  const line = ensureLogger({ stateDir: dir, running, start: () => assert.fail('started') })
  assert.equal(
    line,
    "RESOURCE LOG not checked: /proc cannot be read (EACCES: permission denied, scandir '/proc'). The hook started no logger.",
  )
  assert.ok(!existsSync(join(dir, 'resource-log.out')))
})

test('it gives no note for a different error', () => {
  const running = () => {
    throw new Error('other')
  }
  assert.equal(ensureLogger({ stateDir: folder(), running, start: () => assert.fail('started') }), '')
})

test('the dispatch hook names an unreadable /proc in its answer and in a refusal', () => {
  const bin = mkdtempSync(join(base, 'bin-'))
  // Only this test preloads the module: it makes the read of /proc fail in the hook process.
  const preload = join(bin, 'no-proc.mjs')
  writeFileSync(
    preload,
    `import fs from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
const real = fs.readdirSync
fs.readdirSync = (path, ...rest) => {
  if (path === '/proc') throw Object.assign(new Error('EACCES: test'), { path })
  return real(path, ...rest)
}
syncBuiltinESMExports()
`,
  )
  const extra = { PATH: `${bin}:${process.env.PATH}`, NODE_OPTIONS: `--import=${preload}` }
  const answer = (limits, prompt, age) => {
    const dir = fresh()
    writeFileSync(
      join(dir, 'resources.csv'),
      `time,anon_mb,mem_max_mb,mem_psi_some60\n${new Date(Date.now() - age).toISOString()},1000,10000,0\n`,
    )
    writeFileSync(join(dir, 'control/limits.json'), JSON.stringify(limits))
    const call = JSON.stringify({ tool_name: 'Agent', tool_input: { subagent_type: 'fixer', prompt } })
    const result = run(dir, 'flow-hook.mjs', [], call, extra)
    assert.ok(!existsSync(join(dir, 'resource-log.out')))
    return JSON.parse(result.out).hookSpecificOutput
  }
  const note = /RESOURCE LOG not checked: \/proc cannot be read \(EACCES: test\)\. The hook started no logger\./g
  const allowed = answer({ gates: { hookCheck: false }, caps: { total: 9 } }, 'Fix it.', 0)
  assert.equal(allowed.additionalContext.match(note)?.length, 1)
  const refused = answer(
    { caps: { total: 9 } },
    'Role: fixer\nIssue: #1\nCheck: --implementers 1 --total 4 --stability-running 0 --stability-ready 0 --row "r"\nFix it.',
    10 * 60_000,
  )
  assert.equal(refused.permissionDecision, 'deny')
  assert.equal(refused.permissionDecisionReason.match(note)?.length, 1)
  assert.doesNotMatch(refused.permissionDecisionReason, /Dispatch again/)
})
