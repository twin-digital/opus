import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createClaudeStream } from './claude-stream.js'
import type { StreamStep } from './claude-stream.js'
import type { AdapterResult } from './types.js'

const fixture = (name: string): string[] =>
  readFileSync(new URL(`../../tests/claude-stream/${name}.ndjson`, import.meta.url), 'utf8')
    .split('\n')
    .filter((line) => line !== '')

const play = (
  lines: readonly string[],
  exit: { code: number | null; stderr: string } = { code: 0, stderr: '' },
): { steps: StreamStep[]; result: AdapterResult } => {
  const stream = createClaudeStream()
  const steps: StreamStep[] = []
  for (const line of lines) {
    steps.push(...stream.line(line))
  }
  return { steps, result: stream.finish(exit) }
}

const problem = (name: string): { code: string; message: string } => {
  const { result } = play(fixture(name))
  if (result.ok) {
    throw new Error(`The fixture ${name} gave a reply.`)
  }
  return result.problem
}

const INIT = JSON.stringify({
  type: 'system',
  subtype: 'init',
  tools: ['mcp__wishem__query'],
  mcp_servers: [{ name: 'wishem', status: 'connected' }],
})
const result = (body: string, isError = true) =>
  JSON.stringify({ type: 'result', subtype: 'success', is_error: isError, result: body })
const rate = (info: Record<string, unknown>) => JSON.stringify({ type: 'rate_limit_event', rate_limit_info: info })

const NO_INIT = 'The Claude command sent no init message, so the wish did not start.'
const NO_SERVER = 'The agent could not connect to the tool server of the workbench, so the wish did not start.'
const notAllowed = (names: string) =>
  `The Claude command gave the agent the tools ${names}, which are not tools of Wishem, so the wish did not start.`

describe('createClaudeStream: turns and totals', () => {
  it('gives the turn and usage steps of success.ndjson', () => {
    const { steps } = play(fixture('success'))
    expect(steps.filter((step) => step.type !== 'tool')).toEqual([{ type: 'usage', turns: 2 }])
  })

  it('gives a turn step for each assistant line of real-success.ndjson, and the usage of the result line', () => {
    const { steps } = play(fixture('real-success'))
    expect(steps.filter((step) => step.type === 'turn')).toEqual([
      { type: 'turn', id: 'msg_fake01', outputTokens: 24, inputTokens: 10484, tools: ['guide'] },
      { type: 'turn', id: 'msg_fake01', outputTokens: 24, inputTokens: 10484, tools: ['query'] },
      { type: 'turn', id: 'msg_fake02', outputTokens: 8, inputTokens: 11270 },
      { type: 'turn', id: 'msg_fake02', outputTokens: 8, inputTokens: 11270, tools: ['guide'] },
      { type: 'turn', id: 'msg_fake03', outputTokens: 8, inputTokens: 14985 },
      { type: 'turn', id: 'msg_fake03', outputTokens: 8, inputTokens: 14985, tools: ['addEntity'] },
      { type: 'turn', id: 'msg_fake04', outputTokens: 242, inputTokens: 15375 },
    ])
    expect(steps.filter((step) => step.type === 'usage')).toEqual([
      { type: 'usage', apiMs: 9420, turns: 5, outputTokens: 734 },
    ])
  })

  it('gives the turn steps before the tool step of the same line, and the totals of turns.ndjson', () => {
    const { steps, result: outcome } = play(fixture('turns'))
    expect(steps).toEqual([
      { type: 'turn', id: 'msg_1' },
      { type: 'turn', id: 'msg_1', outputTokens: 120 },
      { type: 'turn', id: 'msg_2', tools: ['readScript'] },
      { type: 'tool', name: 'readScript' },
      { type: 'usage', apiMs: 301200, turns: 31, outputTokens: 48210 },
    ])
    expect(outcome).toEqual({ ok: true, reply: 'Done.' })
  })

  it('gives the input tokens and the tools of a line, and no input tokens for a line with no usage', () => {
    const { steps } = play(fixture('turn-tokens'))
    expect(steps).toEqual([
      { type: 'turn', id: 'msg_3', outputTokens: 60, inputTokens: 19204, tools: ['readScript', 'readView'] },
      { type: 'tool', name: 'readScript' },
      { type: 'tool', name: 'readView' },
      { type: 'turn', id: 'msg_4' },
      { type: 'usage', apiMs: 900, turns: 2, outputTokens: 70 },
    ])
  })

  it('counts a missing part of the input tokens as 0', () => {
    const line = (usage: Record<string, unknown>) =>
      JSON.stringify({ type: 'assistant', message: { id: 'm', content: [], usage } })
    expect(play([INIT, line({ cache_read_input_tokens: 7 })]).steps).toEqual([
      { type: 'turn', id: 'm', inputTokens: 7 },
    ])
    expect(play([INIT, line({ output_tokens: 3 })]).steps).toEqual([{ type: 'turn', id: 'm', outputTokens: 3 }])
  })

  it('leaves out a value of the result line that is not a whole number of 0 or more', () => {
    const { steps } = play(fixture('usage-bad'))
    expect(steps.at(-1)).toEqual({ type: 'usage', turns: 2 })
  })

  it('gives no turn for an assistant line with no message ID, and still gives its tools', () => {
    const { steps } = play([
      INIT,
      JSON.stringify({
        type: 'assistant',
        message: { content: [{ type: 'tool_use', name: 'mcp__wishem__query', input: {} }] },
      }),
    ])
    expect(steps).toEqual([{ type: 'tool', name: 'query' }])
  })

  it.each([[-1], [1.5], ['3']])('leaves out the output tokens %j of a line', (tokens) => {
    const { steps } = play([
      INIT,
      JSON.stringify({ type: 'assistant', message: { id: 'm', content: [], usage: { output_tokens: tokens } } }),
    ])
    expect(steps).toEqual([{ type: 'turn', id: 'm' }])
  })

  it('gives no usage step for a result line before init', () => {
    const { steps } = play([result('Not logged in', true)])
    expect(steps.some((step) => step.type === 'usage')).toBe(false)
  })

  it('gives no step after a stop', () => {
    const { steps } = play([
      INIT,
      JSON.stringify({ type: 'assistant', message: { id: 'a', content: [{ type: 'tool_use', name: 'Bash' }] } }),
      JSON.stringify({ type: 'assistant', message: { id: 'b', content: [] } }),
      JSON.stringify({ type: 'result', is_error: false, result: 'x', num_turns: 1 }),
    ])
    expect(steps.map((step) => step.type)).toEqual(['turn', 'stop'])
  })
})

describe('createClaudeStream: a recorded stream', () => {
  it('gives a tool event for each wishem tool, skips a line that is not JSON and an unknown type, and gives the reply', () => {
    const { steps: all, result: outcome } = play(fixture('success'))
    const steps = all.filter((step) => step.type === 'tool')
    expect(steps).toEqual([
      { type: 'tool', name: 'query' },
      { type: 'tool', name: 'writeScript' },
    ])
    expect(outcome).toEqual({ ok: true, reply: 'The script Count adds 10 to the count at each tick.' })
  })

  it('plays the real stream of one run of claude 2.1.334: four tools, the reply, and no usage limit for allowed_warning', () => {
    const lines = fixture('real-success')
    const { steps: all, result: outcome } = play(lines)
    const steps = all.filter((step) => step.type === 'tool')
    expect(steps).toEqual([
      { type: 'tool', name: 'guide' },
      { type: 'tool', name: 'query' },
      { type: 'tool', name: 'guide' },
      { type: 'tool', name: 'addEntity' },
    ])
    expect(outcome).toMatchObject({ ok: true })
    expect(outcome.ok ? outcome.reply : '').toMatch(/^I added one entity to the game/)
    const limit = lines.map((line) => JSON.parse(line) as { type: string; rate_limit_info?: Record<string, unknown> })
    expect(limit.find((line) => line.type === 'rate_limit_event')?.rate_limit_info).toMatchObject({
      status: 'allowed_warning',
      overageStatus: 'rejected',
    })
  })

  it('skips a JSON line that is not an object, an unknown type after init, and an empty line', () => {
    const { steps, result: outcome } = play([
      INIT,
      '',
      '42',
      'null',
      '[]',
      '{"type":"mystery"}',
      result('Done.', false),
    ])
    expect(steps).toEqual([{ type: 'usage' }])
    expect(outcome).toEqual({ ok: true, reply: 'Done.' })
  })

  it('gives a tool event for each tool_use block of one message, in order, and ignores a text block', () => {
    const content = [
      { type: 'text', text: 'a' },
      { type: 'tool_use', id: '1', name: 'mcp__wishem__query', input: {} },
      { type: 'tool_use', id: '2', name: 'mcp__wishem__addEntity', input: {} },
    ]
    const { steps } = play([INIT, JSON.stringify({ type: 'assistant', message: { content } })])
    expect(steps).toEqual([
      { type: 'tool', name: 'query' },
      { type: 'tool', name: 'addEntity' },
    ])
  })
})

describe('createClaudeStream: the init guard', () => {
  it('stops for a tool that is not a tool of Wishem and names it', () => {
    const { steps, result: outcome } = play(fixture('tools-not-allowed'))
    const expected = { code: 'tools-not-allowed', message: notAllowed('Bash') }
    expect(steps).toEqual([{ type: 'stop', problem: expected }])
    expect(outcome).toEqual({ ok: false, problem: expected })
  })

  it('stops for another server and names it', () => {
    expect(problem('other-server')).toEqual({ code: 'tools-not-allowed', message: notAllowed('claude_ai_Gmail') })
  })

  it('names each tool and each server, joined with a comma and a space', () => {
    const line = JSON.stringify({
      type: 'system',
      subtype: 'init',
      tools: ['Bash', 'mcp__wishem__query', 'Read'],
      mcp_servers: [
        { name: 'wishem', status: 'connected' },
        { name: 'a', status: 'connected' },
      ],
    })
    expect(play([line]).result).toEqual({
      ok: false,
      problem: { code: 'tools-not-allowed', message: notAllowed('Bash, Read, a') },
    })
  })

  it.each(['needs-auth', 'disabled', 'failed'])('stops with no-tool-server for the status %s of wishem', (status) => {
    const line = JSON.stringify({
      type: 'system',
      subtype: 'init',
      tools: [],
      mcp_servers: [{ name: 'wishem', status }],
    })
    const { steps, result: outcome } = play([line])
    const expected = { code: 'no-tool-server', message: NO_SERVER }
    expect(steps).toEqual([{ type: 'stop', problem: expected }])
    expect(outcome).toEqual({ ok: false, problem: expected })
  })

  it('stops with no-tool-server for the fixtures needs-auth and disabled', () => {
    expect(problem('no-tool-server-needs-auth')).toEqual({ code: 'no-tool-server', message: NO_SERVER })
    expect(problem('no-tool-server-disabled')).toEqual({ code: 'no-tool-server', message: NO_SERVER })
  })

  it('accepts the status pending of wishem', () => {
    const { steps, result: outcome } = play(fixture('no-tool-server-pending'))
    expect(steps).toEqual([{ type: 'usage', turns: 2 }])
    expect(outcome).toEqual({ ok: true, reply: 'The reply.' })
  })

  it('stops for the status pending of another server', () => {
    const line = JSON.stringify({
      type: 'system',
      subtype: 'init',
      tools: [],
      mcp_servers: [
        { name: 'wishem', status: 'pending' },
        { name: 'other', status: 'pending' },
      ],
    })
    expect(play([line]).result).toEqual({
      ok: false,
      problem: { code: 'tools-not-allowed', message: notAllowed('other') },
    })
  })

  it('stops with a tool that is not allowed when wishem is pending', () => {
    const line = JSON.stringify({
      type: 'system',
      subtype: 'init',
      tools: ['Bash'],
      mcp_servers: [{ name: 'wishem', status: 'pending' }],
    })
    expect(play([line]).result).toEqual({
      ok: false,
      problem: { code: 'tools-not-allowed', message: notAllowed('Bash') },
    })
  })

  it('stops with no-tool-server when mcp_servers has no wishem', () => {
    const line = JSON.stringify({ type: 'system', subtype: 'init', tools: [], mcp_servers: [] })
    expect(play([line]).result).toEqual({ ok: false, problem: { code: 'no-tool-server', message: NO_SERVER } })
  })

  it('stops with no-tool-server when tools or mcp_servers is not a list', () => {
    for (const body of [{ mcp_servers: [{ name: 'wishem', status: 'connected' }] }, { tools: [] }]) {
      const line = JSON.stringify({ type: 'system', subtype: 'init', ...body })
      expect(play([line]).result).toEqual({ ok: false, problem: { code: 'no-tool-server', message: NO_SERVER } })
    }
  })

  it('gives no later step after a stop', () => {
    const { steps } = play([
      JSON.stringify({ type: 'system', subtype: 'init', tools: ['Bash'], mcp_servers: [] }),
      JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'mcp__wishem__query' }] } }),
    ])
    expect(steps).toHaveLength(1)
  })

  it('applies the guard to a second init message', () => {
    const second = JSON.stringify({
      type: 'system',
      subtype: 'init',
      tools: ['Bash'],
      mcp_servers: [{ name: 'wishem', status: 'connected' }],
    })
    expect(play([INIT, second]).result).toEqual({
      ok: false,
      problem: { code: 'tools-not-allowed', message: notAllowed('Bash') },
    })
  })
})

describe('createClaudeStream: a line before init', () => {
  it('stops an assistant message with failed and the text of the spec', () => {
    const { steps, result: outcome } = play(fixture('no-init'))
    const expected = { code: 'failed', message: NO_INIT }
    expect(steps).toEqual([{ type: 'stop', problem: expected }])
    expect(outcome).toEqual({ ok: false, problem: expected })
  })

  it('stops a result with is_error false', () => {
    expect(play([result('x', false)]).result).toEqual({ ok: false, problem: { code: 'failed', message: NO_INIT } })
  })

  it('stops a JSON line of an unknown type', () => {
    expect(play(['{"type":"mystery"}']).result).toEqual({ ok: false, problem: { code: 'failed', message: NO_INIT } })
  })

  it.each(['5', 'null', '[]', '"text"', 'true'])('stops a JSON line that is not an object: %s', (text) => {
    const { steps, result: outcome } = play([text])
    const expected = { code: 'failed', message: NO_INIT }
    expect(steps).toEqual([{ type: 'stop', problem: expected }])
    expect(outcome).toEqual({ ok: false, problem: expected })
  })

  it('skips a line that is not JSON and gives its problem for a result with is_error true', () => {
    expect(play(['not json', result('Not logged in')]).result).toEqual({
      ok: false,
      problem: {
        code: 'not-logged-in',
        message: 'The Claude command is not logged in. Run "claude auth login" in a terminal, and send the wish again.',
      },
    })
  })

  it('gives a tool_use of another name after init and stops at once', () => {
    const { steps } = play(fixture('tool-use-bash'))
    expect(steps).toEqual([{ type: 'stop', problem: { code: 'tools-not-allowed', message: notAllowed('Bash') } }])
  })

  it('gives the events before a tool_use of another name in the same message, then stops', () => {
    const content = [
      { type: 'tool_use', name: 'mcp__wishem__query' },
      { type: 'tool_use', name: 'Bash' },
      { type: 'tool_use', name: 'mcp__wishem__addEntity' },
    ]
    const { steps } = play([INIT, JSON.stringify({ type: 'assistant', message: { content } })])
    expect(steps).toEqual([
      { type: 'tool', name: 'query' },
      { type: 'stop', problem: { code: 'tools-not-allowed', message: notAllowed('Bash') } },
    ])
  })

  it('does not accept a name that only contains the prefix', () => {
    const content = [{ type: 'tool_use', name: 'x_mcp__wishem__query' }]
    expect(play([INIT, JSON.stringify({ type: 'assistant', message: { content } })]).steps).toEqual([
      { type: 'stop', problem: { code: 'tools-not-allowed', message: notAllowed('x_mcp__wishem__query') } },
    ])
  })
})

describe('createClaudeStream: the problems', () => {
  it('gives not-logged-in with the exact text', () => {
    expect(problem('not-logged-in')).toEqual({
      code: 'not-logged-in',
      message: 'The Claude command is not logged in. Run "claude auth login" in a terminal, and send the wish again.',
    })
  })

  it.each(['Not logged in', 'Login expired', 'Invalid API key'])(
    'gives not-logged-in for the result text %s',
    (body) => {
      expect(play([INIT, result(`${body} · fix it`)]).result).toMatchObject({ problem: { code: 'not-logged-in' } })
    },
  )

  it('gives usage-limit with the reset time of a number of seconds', () => {
    expect(problem('usage-limit')).toEqual({
      code: 'usage-limit',
      message:
        'The Claude command reached a usage limit. Send the wish again after the limit resets at 2026-12-03T14:00:00Z.',
    })
  })

  it('gives the same reset time for a number of milliseconds', () => {
    const lines = [INIT, rate({ status: 'rejected', resetsAt: 1796306400000 }), result('x')]
    expect(play(lines).result).toEqual({
      ok: false,
      problem: {
        code: 'usage-limit',
        message:
          'The Claude command reached a usage limit. Send the wish again after the limit resets at 2026-12-03T14:00:00Z.',
      },
    })
  })

  it('reads a number that is one below 10^12 as seconds and 10^12 as milliseconds', () => {
    const at = (resetsAt: number) => play([INIT, rate({ status: 'rejected', resetsAt }), result('x')]).result
    const text = (value: AdapterResult) => (value.ok ? '' : value.problem.message)
    expect(text(at(999_999_999_999))).toContain('at +033658-09-27T01:46:39Z')
    expect(text(at(1_000_000_000_000))).toContain('at 2001-09-09T01:46:40Z')
  })

  it('gives the text without a time when resetsAt is missing or not usable', () => {
    for (const resetsAt of [undefined, 'soon', Number.NaN, 1e300]) {
      const lines = [INIT, rate({ status: 'rejected', resetsAt }), result('x')]
      expect(play(lines).result).toEqual({
        ok: false,
        problem: {
          code: 'usage-limit',
          message: 'The Claude command reached a usage limit. Send the wish again when the limit resets.',
        },
      })
    }
  })

  it('gives the text of no credits for the errorCode credits_required', () => {
    expect(problem('credits-required')).toEqual({
      code: 'usage-limit',
      message: 'The Claude command has no credits left. Add credits, and send the wish again.',
    })
  })

  it('reads errorCode also on the event itself', () => {
    const line = JSON.stringify({
      type: 'rate_limit_event',
      errorCode: 'credits_required',
      rate_limit_info: { status: 'rejected' },
    })
    expect(play([INIT, line, result('x')]).result).toMatchObject({
      problem: { message: 'The Claude command has no credits left. Add credits, and send the wish again.' },
    })
  })

  it('ignores a rate_limit_event whose status is not rejected', () => {
    const lines = [INIT, rate({ status: 'allowed', resetsAt: 1796306400 }), result('Done.', false)]
    expect(play(lines).result).toEqual({ ok: true, reply: 'Done.' })
  })

  it.each(['rate_limit', 'billing_error'])('gives usage-limit for the assistant error %s', (error) => {
    const line = JSON.stringify({ type: 'assistant', message: { content: [] }, error })
    expect(play([INIT, line, result('x')]).result).toMatchObject({ problem: { code: 'usage-limit' } })
  })

  it.each(['usage limit', 'rate limit', 'Credit balance'])('gives usage-limit for the result text with %s', (body) => {
    expect(play([INIT, result(`The ${body} is out.`)]).result).toEqual({
      ok: false,
      problem: {
        code: 'usage-limit',
        message: 'The Claude command reached a usage limit. Send the wish again when the limit resets.',
      },
    })
  })

  it('gives failed, not usage-limit, for the text Context limit reached', () => {
    expect(problem('context-limit')).toEqual({
      code: 'failed',
      message: 'The Claude command failed: Context limit reached.',
    })
  })

  it('gives failed with the text of the result for the error oauth_org_not_allowed', () => {
    expect(problem('oauth-org')).toEqual({
      code: 'failed',
      message: 'The Claude command failed: Your organization is not allowed to use this login.',
    })
  })

  it('gives failed for oauth_org_not_allowed also when the result text names a login', () => {
    const line = JSON.stringify({ type: 'assistant', message: { content: [] }, error: 'oauth_org_not_allowed' })
    expect(play([INIT, line, result('Not logged in')]).result).toMatchObject({ problem: { code: 'failed' } })
  })

  it('gives the first line of errors for a result with no text', () => {
    expect(problem('failure')).toEqual({ code: 'failed', message: 'The Claude command failed: Something broke.' })
  })

  it('prefers a known problem to the text rules for a result with is_error true', () => {
    const lines = [
      INIT,
      JSON.stringify({ type: 'assistant', message: { content: [] }, error: 'rate_limit' }),
      result('Not logged in'),
    ]
    expect(play(lines).result).toMatchObject({ problem: { code: 'usage-limit' } })
  })

  it('gives the reply when is_error is false even after a rate_limit_event', () => {
    const lines = [INIT, rate({ status: 'rejected' }), result('Done.', false)]
    expect(play(lines).result).toEqual({ ok: true, reply: 'Done.' })
  })

  it('cuts the text to 300 characters', () => {
    const { result: outcome } = play([INIT, result('x'.repeat(500))])
    expect(outcome).toEqual({
      ok: false,
      problem: { code: 'failed', message: `The Claude command failed: ${'x'.repeat(300)}.` },
    })
  })

  it('keeps a text of exactly 300 characters', () => {
    const { result: outcome } = play([INIT, result('y'.repeat(300))])
    expect(outcome).toEqual({
      ok: false,
      problem: { code: 'failed', message: `The Claude command failed: ${'y'.repeat(300)}.` },
    })
  })
})

describe('createClaudeStream: an end with no result', () => {
  it('gives the last line of the error output', () => {
    expect(play([INIT], { code: 3, stderr: 'noise\nboom\n' }).result).toEqual({
      ok: false,
      problem: { code: 'failed', message: 'The Claude command failed: boom.' },
    })
  })

  it('gives the exit code when the error output is empty', () => {
    expect(play([INIT], { code: 3, stderr: '\n' }).result).toEqual({
      ok: false,
      problem: { code: 'failed', message: 'The Claude command failed: exit code 3.' },
    })
  })

  it('gives the exit code of a signal as null text', () => {
    expect(play([], { code: null, stderr: '' }).result).toEqual({
      ok: false,
      problem: { code: 'failed', message: 'The Claude command failed: exit code null.' },
    })
  })

  it('gives the known problem of the stream when the process ends with no result', () => {
    const line = JSON.stringify({ type: 'assistant', message: { content: [] }, error: 'authentication_failed' })
    expect(play([INIT, line], { code: 1, stderr: 'x' }).result).toMatchObject({ problem: { code: 'not-logged-in' } })
  })

  it('uses the error output of a result with no text', () => {
    const line = JSON.stringify({ type: 'result', is_error: true })
    expect(play([INIT, line], { code: 1, stderr: 'from stderr' }).result).toEqual({
      ok: false,
      problem: { code: 'failed', message: 'The Claude command failed: from stderr.' },
    })
  })

  it('cuts the text of the error output to 300 characters', () => {
    expect(play([], { code: 1, stderr: 'z'.repeat(400) }).result).toEqual({
      ok: false,
      problem: { code: 'failed', message: `The Claude command failed: ${'z'.repeat(300)}.` },
    })
  })
})
