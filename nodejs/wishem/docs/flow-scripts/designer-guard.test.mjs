import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, describe, it } from 'node:test'
import { hook } from './designer-guard.mjs'

const root = mkdtempSync(join(tmpdir(), 'designer-guard-'))
after(() => rmSync(root, { recursive: true, force: true }))

const put = (file, text) => {
  mkdirSync(join(file, '..'), { recursive: true })
  writeFileSync(file, text)
  return file
}

const state = join(root, 'state')
const change = join(root, 'trial/change')
const run = join(change, 'runs/r1')
const requests = put(join(change, 'requests-v1.json'), '{"invented":true}\n')
const brief = put(join(change, 'brief-change.md'), 'You are the designer of run `<run-id>` of the change trial.\n')
const notes = put(join(run, 'notes.md'), 'x\n')
symlinkSync(requests, join(run, 'link.json'))
mkdirSync(state, { recursive: true })
const session = join(root, 'projects/s1.jsonl')
const agent = (id, content) =>
  put(
    join(root, `projects/s1/subagents/agent-${id}.jsonl`),
    `${JSON.stringify({ type: 'user', message: { role: 'user', content } })}\n`,
  )
agent('designer', `Role: fable-slot\nYou are the designer of run r1.\n- Run folder: ${run}\n`)
agent('slot', `Role: fable-slot\nIssue: #2330\nRead and follow your brief.\n`)
agent('brief', [{ type: 'text', text: `Read your brief.\n- Run folder: \`${run}\`\n- Brief: ${brief}\n` }])
agent('bare', 'You are the designer of a trial.\nNo values.\n')
agent('impl', `Role: implementer\nRun folder: ${run}\n`)

const input = (id, tool_name, tool_input, cwd = run) => ({
  hook_event_name: 'PreToolUse',
  transcript_path: session,
  agent_id: id,
  cwd,
  tool_name,
  tool_input,
})
const decide = (value) => hook(value, { state })?.hookSpecificOutput.permissionDecision ?? null
const log = () =>
  existsSync(join(run, 'designer-guard.log')) ? readFileSync(join(run, 'designer-guard.log'), 'utf8') : ''

describe('a designer of a trial', () => {
  const refused = [
    ['Read', { file_path: requests }],
    ['Read', { file_path: join(run, 'link.json') }],
    ['Grep', { pattern: 'x', path: requests }],
    ['Grep', { pattern: 'x', path: change }],
    ['Grep', { pattern: 'x', path: '../..' }],
    ['Bash', { command: `cat ${requests}` }],
    ['Bash', { command: `node -e 'require("fs").readFileSync("requests-v1.json")'` }],
    ['Bash', { command: `cat ${change}/req*` }],
    ['Bash', { command: 'cat ../../*' }],
    ['Bash', { command: `grep -r text ${change}` }],
    ['Bash', { command: 'cd ../.. && cat r*' }],
    ['Bash', { command: `head<${join(run, 'link.json')}` }],
  ]
  for (const [tool, args] of refused) {
    it(`is refused: ${tool} ${JSON.stringify(args).replaceAll(root, '')}`, () => {
      assert.equal(decide(input('designer', tool, args)), 'deny')
    })
  }

  it('is refused for a Grep with no path in the folder of the requests file', () => {
    assert.equal(decide(input('designer', 'Grep', { pattern: 'x' }, change)), 'deny')
  })

  const permitted = [
    ['Read', { file_path: brief }],
    ['Read', { file_path: notes }],
    ['Grep', { pattern: 'x' }],
    ['Bash', { command: `ls ${run} && node trial.js start ${run}/script --project /nowhere` }],
    ['Write', { file_path: notes, content: 'x' }],
  ]
  for (const [tool, args] of permitted) {
    it(`is permitted: ${tool} ${JSON.stringify(args).replaceAll(root, '')}`, () => {
      assert.equal(decide(input('designer', tool, args)), null)
    })
  }

  it('is permitted a recursive glob word in a folder with no requests file', () => {
    assert.equal(decide(input('designer', 'Bash', { command: 'echo **' }, state)), null)
  })

  it('is not known by the agent type in a hook input with no transcript path', () => {
    const value = { ...input('gone', 'Read', { file_path: requests }), transcript_path: undefined }
    assert.equal(decide({ ...value, agent_type: 'fable-slot' }), null)
    assert.equal(decide(value), null)
  })

  it('is known by the designer brief that the dispatch names', () => {
    assert.equal(decide(input('brief', 'Read', { file_path: requests })), 'deny')
  })

  it('writes one line to the run folder for each refusal, with no name of the file', () => {
    rmSync(join(run, 'designer-guard.log'), { force: true })
    const answer = hook(input('brief', 'Read', { file_path: requests }), { state })
    assert.match(log(), /^\S+Z designer-guard: refused Read of the requests file by the agent brief\n$/)
    assert.doesNotMatch(answer.hookSpecificOutput.permissionDecisionReason, /requests-v1/)
  })

  it('is refused with no run folder in its dispatch, with a row in hook-faults.csv', () => {
    assert.equal(decide(input('bare', 'Read', { file_path: requests })), 'deny')
    assert.match(
      readFileSync(join(state, 'hook-faults.csv'), 'utf8'),
      /,designer-guard,usage,"refused Read .*agent bare"/,
    )
  })
})

describe('other callers', () => {
  it('permits an implementer', () => {
    assert.equal(decide(input('impl', 'Read', { file_path: requests })), null)
  })

  it('permits a Fable slot with no designer brief a Grep of the folder that holds the requests file', () => {
    assert.equal(decide(input('slot', 'Grep', { pattern: 'x', path: change })), null)
  })

  it('permits the lead', () => {
    assert.equal(decide({ ...input('designer', 'Read', { file_path: requests }), agent_id: undefined }), null)
  })

  it('permits each call while control/hook-off exists', () => {
    const off = join(root, 'off')
    put(join(off, 'control/hook-off'), '')
    assert.equal(hook(input('designer', 'Read', { file_path: requests }), { state: off }), null)
  })
})

describe('the process', () => {
  const env = { ...process.env, WISHEM_STATE_DIR: state }
  const call = (script, value) =>
    spawnSync(process.execPath, [join(import.meta.dirname, script)], {
      input: JSON.stringify(value),
      encoding: 'utf8',
      env,
      timeout: 30_000,
    })

  it('refuses through the dispatcher with the rule table', { timeout: 40_000 }, () => {
    const result = call('hook-dispatch.mjs', input('designer', 'Grep', { pattern: 'x', path: change }))
    assert.equal(result.status, 0)
    assert.equal(JSON.parse(result.stdout).hookSpecificOutput.permissionDecision, 'deny')
  })

  it('permits the call and logs one line when it cannot read the transcript', { timeout: 40_000 }, () => {
    const result = call('designer-guard.mjs', input('gone', 'Read', { file_path: requests }))
    assert.deepEqual([result.status, result.stdout], [0, ''])
    assert.match(readFileSync(join(state, 'control/hook-errors.log'), 'utf8'), / designer-guard: .*ENOENT/)
  })
})

describe('the flow text of the trial', () => {
  const doc = (name) => readFileSync(join(import.meta.dirname, '../flow', name), 'utf8')
  const json = (text) => JSON.parse(/```json\n([\s\S]*?)\n *```/.exec(text)[1])

  it('gives the PreToolUse settings entry that runs the guard', () => {
    const section = doc('briefs-and-reviews.md').split('### The designer of a trial\n')[1].split('\n### ')[0]
    assert.match(section, /```json\n/)
    assert.deepEqual(json(section).hooks, { PreToolUse: json(doc('starting-the-lead.md')).hooks.PreToolUse })
  })
})
