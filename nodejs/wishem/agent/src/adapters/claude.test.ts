import { execFileSync, spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { closeSync, createReadStream, existsSync, openSync, readFileSync, readdirSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import ts from 'typescript'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseStat, processEnded, startFixture, within } from '../test-support.js'
import type { Fixture } from '../test-support.js'
import { newWishId } from '../wish-id.js'
import { createClaudeAdapter } from './claude.js'
import { wishPrompt } from './prompt.js'
import type { AdapterEvent, AdapterResult, WishRequest } from './types.js'

const FAKE = fileURLToPath(new URL('../../tests/fake-claude.mjs', import.meta.url))
const FAKE_SCRIPTS = new URL('../../tests/fake/', import.meta.url)
const SOURCE_FILES = ['claude', 'claude-stream', 'prompt', 'reaper']

/**
 * Writes the JavaScript of the adapter files from the TypeScript source into `folder`. Gives the URL of `claude.js`.
 */
const transpileAdapter = async (folder: string): Promise<string> => {
  for (const name of SOURCE_FILES) {
    const source = await readFile(fileURLToPath(new URL(`./${name}.ts`, import.meta.url)), 'utf8')
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    })
    await writeFile(join(folder, `${name}.js`), outputText)
  }
  return pathToFileURL(join(folder, 'claude.js')).href
}

const WAIT = 30_000
const TEST_TIMEOUT = 150_000

const NOT_INSTALLED =
  'The Claude command is not installed, so the agent cannot work. Install Claude Code, log in with "claude auth login", and send the wish again.'

type Script = Record<string, unknown>
type Outcome = AdapterResult | { ok: false; stopped: true }

interface FakeRecord {
  argv: string[]
  pid: number
  childPid?: number
  envNames: string[]
  mcpToolTimeout?: string
  cwd: string
  cwdEntries: string[]
  mcpPath: string
  mcpMode: string
  dirMode: string
  mcpConfig: string
  stdin: string
  calls: {
    tool: string
    isError: boolean
    structuredContent?: Record<string, unknown>
    text: string
    overlap: number
  }[]
  leaks: { tokenInArgv: boolean; tokenInEnv: boolean; textInArgv: boolean; textInEnv: boolean }
}

interface Run {
  wish: string
  token: string
  request: WishRequest
  controller: AbortController
  events: AdapterEvent[]
  done: Promise<Outcome>
  record(): FakeRecord
}

let fixture: Fixture
let work: string
let files: string
let oldTmpdir: string | undefined
let counter = 0
const records: string[] = []
const harnesses: ChildProcess[] = []
const fifos: string[] = []

beforeEach(async () => {
  fixture = await startFixture()
  work = await mkdtemp(join(tmpdir(), 'wishem-claude-test-'))
  files = join(work, 'files')
  await mkdir(files)
  oldTmpdir = process.env.TMPDIR
  process.env.TMPDIR = work
})

afterEach(async () => {
  process.env.TMPDIR = oldTmpdir
  if (oldTmpdir === undefined) {
    delete process.env.TMPDIR
  }
  delete process.env.WISHEM_FAKE_CLAUDE
  for (const fifo of fifos.splice(0)) {
    // Opening for read and write ends a read that waits for a writer.
    try {
      closeSync(openSync(fifo, 'r+'))
    } catch {
      // The FIFO is gone.
    }
  }
  for (const harness of harnesses.splice(0)) {
    harness.kill('SIGKILL')
  }
  for (const record of records.splice(0)) {
    try {
      const { pid } = JSON.parse(readFileSync(record, 'utf8')) as FakeRecord
      process.kill(-pid, 'SIGKILL')
    } catch {
      // The group is gone.
    }
  }
  await fixture.stop()
  await rm(work, { recursive: true, force: true })
})

const baseScript = async (name: string): Promise<Script> =>
  JSON.parse(await readFile(new URL(`${name}.json`, FAKE_SCRIPTS), 'utf8')) as Script

const claudeFolders = (): string[] =>
  readdirSync(work).filter((name) => name.startsWith('wishem-claude-') && name !== 'files')

const makeRequest = (wish: string, tools: { url: string; token: string }, text: string): WishRequest => ({
  wish,
  text,
  place: { kind: 'component-type', target: 'workbench', componentType: 'AppBar' },
  selection: ['entity-a', 'entity-b'],
  turns: [{ wish: 'Earlier wish', reply: 'Earlier reply' }],
  tools,
  systemPromptFile: '/prompts/system.md',
})

const startRun = async (
  script: Script,
  options: {
    stopMs?: number
    text?: string
    command?: readonly string[] | 'default'
    model?: string
    aborted?: boolean
  } = {},
): Promise<Run> => {
  counter += 1
  const wish = newWishId()
  const session = fixture.server.openSession(wish)
  const record = join(files, `record-${String(counter)}.json`)
  records.push(record)
  const scriptFile = join(files, `script-${String(counter)}.json`)
  await writeFile(scriptFile, JSON.stringify({ ...script, record }))
  process.env.WISHEM_FAKE_CLAUDE = scriptFile
  const request = makeRequest(wish, session, options.text ?? 'Make the SECRET-WISH-TEXT bar.')
  const controller = new AbortController()
  if (options.aborted === true) {
    controller.abort()
  }
  const events: AdapterEvent[] = []
  const adapter = createClaudeAdapter({
    ...(options.command === 'default' ? {} : { command: options.command ?? [process.execPath, FAKE] }),
    ...(options.stopMs === undefined ? {} : { stopMs: options.stopMs }),
    ...(options.model === undefined ? {} : { model: options.model }),
  })
  return {
    wish,
    token: session.token,
    request,
    controller,
    events,
    done: adapter.run(request, { signal: controller.signal, onEvent: (event) => events.push(event) }),
    record: () => JSON.parse(readFileSync(record, 'utf8')) as FakeRecord,
  }
}

const inputs = () => fixture.hub.record().map((input) => [input.source, input.type])

/**
 * Gives a promise for the first byte of a FIFO and one for the close of each writer.
 */
const openFifo = (name: string): { path: string; ready: Promise<void>; ended: Promise<void> } => {
  const path = join(files, name)
  execFileSync('mkfifo', [path])
  fifos.push(path)
  const stream = createReadStream(path)
  const ready = new Promise<void>((resolve) =>
    stream.once('data', () => {
      resolve()
    }),
  )
  const ended = new Promise<void>((resolve) =>
    stream.once('close', () => {
      resolve()
    }),
  )
  return { path, ready, ended }
}

const procStat = (pid: number): { text: string; pgrp: number } | undefined => {
  try {
    const text = readFileSync(`/proc/${String(pid)}/stat`, 'utf8')
    return { text, pgrp: parseStat(text).pgrp }
  } catch {
    return undefined
  }
}

/**
 * The processes of a group that are not zombies and not exiting.
 */
const liveMembers = (pgid: number): number[] =>
  readdirSync('/proc')
    .filter((name) => /^\d+$/.test(name))
    .map(Number)
    .filter((pid) => {
      const stat = procStat(pid)
      return stat?.pgrp === pgid && !processEnded(stat.text)
    })

const groupExists = (pgid: number): boolean => {
  try {
    process.kill(-pgid, 0)
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== 'ESRCH'
  }
}

const isAlive = (pid: number): boolean => {
  const stat = procStat(pid)
  return stat !== undefined && !processEnded(stat.text)
}

const untilTrue = async (done: () => boolean, ms: number, what: string): Promise<void> => {
  await vi.waitFor(
    () => {
      if (!done()) {
        throw new Error(`${what} stays after ${String(ms)} ms`)
      }
    },
    { timeout: ms, interval: 20 },
  )
}

/**
 * Waits until the process is gone. The test gets no exit event of a process that is not its child, so the wait
 * polls. It fails after `ms` when the process stays. A zombie counts as gone.
 */
const untilGone = (pid: number, ms = WAIT): Promise<void> =>
  untilTrue(() => !isAlive(pid), ms, `the process ${String(pid)}`)

/**
 * Waits until no live process is in the group. A zombie or an exiting process counts as ended.
 */
const untilGroupGone = (pgid: number, ms = WAIT): Promise<void> =>
  untilTrue(() => !groupExists(pgid), ms, `the group ${String(pgid)}`)

const untilEnded = (pgid: number, ms = WAIT): Promise<void> =>
  untilTrue(() => !groupExists(pgid) || liveMembers(pgid).length === 0, ms, `the group ${String(pgid)}`)

describe('untilGone', () => {
  it('fails when the process stays', async () => {
    await expect(untilGone(process.pid, 100)).rejects.toThrow('stays after 100 ms')
  })
})

describe('createClaudeAdapter: the command', () => {
  it(
    'passes the model option to the command with --model, and no --model without the option',
    async () => {
      const withModel = await startRun(await baseScript('call-and-reply'), { model: 'model-x' })
      await within(withModel.done, WAIT)
      const argv = withModel.record().argv
      expect(argv.slice(argv.indexOf('--model'), argv.indexOf('--model') + 2)).toEqual(['--model', 'model-x'])
      const without = await startRun(await baseScript('call-and-reply'))
      await within(without.done, WAIT)
      expect(without.record().argv).not.toContain('--model')
    },
    TEST_TIMEOUT,
  )

  it(
    'starts the command with the arguments of D8 and no other argument',
    async () => {
      const run = await startRun(await baseScript('call-and-reply'))
      await within(run.done, WAIT)
      const record = run.record()
      const [folder] = [record.mcpPath.slice(0, -'/mcp.json'.length)]
      expect(record.argv).toEqual([
        '-p',
        'Do the wish that the input gives.',
        '--output-format',
        'stream-json',
        '--verbose',
        '--no-session-persistence',
        '--system-prompt-file',
        '/prompts/system.md',
        '--mcp-config',
        record.mcpPath,
        '--strict-mcp-config',
        '--tools',
        '',
        '--allowedTools',
        'mcp__wishem__*',
        '--permission-mode',
        'dontAsk',
        '--restricted',
        '--disable-slash-commands',
      ])
      expect(folder.startsWith(join(work, 'wishem-claude-'))).toBe(true)
      expect(record.mcpPath).toBe(join(folder, 'mcp.json'))
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the child process MCP_TOOL_TIMEOUT 900000 and no other new variable',
    async () => {
      const run = await startRun(await baseScript('call-and-reply'))
      await within(run.done, WAIT)
      const record = run.record()
      expect(record.mcpToolTimeout).toBe('900000')
      const expected = new Set([...Object.keys(process.env), 'MCP_TOOL_TIMEOUT'])
      expect(new Set(record.envNames)).toEqual(expected)
    },
    TEST_TIMEOUT,
  )

  it(
    'runs in a new empty working folder that is not the folder of mcp.json',
    async () => {
      const run = await startRun(await baseScript('call-and-reply'))
      await within(run.done, WAIT)
      const record = run.record()
      expect(record.cwd.startsWith(join(work, 'wishem-claude-'))).toBe(true)
      expect(record.cwdEntries).toEqual([])
      expect(record.mcpPath.startsWith(`${record.cwd}/`)).toBe(false)
    },
    TEST_TIMEOUT,
  )

  it(
    'puts the prompt on the standard input and neither the token nor the wish text in the arguments or the environment',
    async () => {
      const run = await startRun(await baseScript('call-and-reply'))
      await within(run.done, WAIT)
      const record = run.record()
      expect(record.stdin).toBe(wishPrompt(run.request))
      expect(record.stdin).toContain('SECRET-WISH-TEXT')
      expect(record.leaks).toEqual({ tokenInArgv: false, tokenInEnv: false, textInArgv: false, textInEnv: false })
      expect(record.envNames).not.toContain('WISHEM_TOKEN')
    },
    TEST_TIMEOUT,
  )

  it(
    'writes mcp.json with mode 0600 in a folder of mode 0700, and the file holds the URL and the bearer token',
    async () => {
      const run = await startRun(await baseScript('call-and-reply'))
      await within(run.done, WAIT)
      const record = run.record()
      expect(record.mcpMode).toBe('600')
      expect(record.dirMode).toBe('700')
      expect(JSON.parse(record.mcpConfig)).toEqual({
        mcpServers: {
          wishem: {
            type: 'http',
            url: run.request.tools.url,
            headers: { Authorization: `Bearer ${run.token}` },
          },
        },
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the reply and the tool events of a recorded stream, and a tool call of the command reaches the hub with the wish ID as source',
    async () => {
      const run = await startRun(await baseScript('call-and-reply'))
      const outcome = await within(run.done, WAIT)
      expect(outcome).toEqual({ ok: true, reply: 'The script Count adds 10 to the count at each tick.' })
      expect(run.events.filter((event) => event.type === 'tool')).toEqual([
        { type: 'tool', name: 'query' },
        { type: 'tool', name: 'writeScript' },
      ])
      expect(run.record().calls).toEqual([
        {
          tool: 'addEntity',
          isError: false,
          structuredContent: expect.objectContaining({ ok: true }) as unknown,
          text: expect.any(String) as unknown,
          overlap: 0,
        },
      ])
      expect(inputs()).toEqual([[run.wish, 'store/add-entity']])
    },
    TEST_TIMEOUT,
  )

  it(
    'reports the turn and usage events of a recorded stream in the order of the lines',
    async () => {
      const run = await startRun({ fixture: 'turns' })
      const outcome = await within(run.done, WAIT)
      expect(outcome).toEqual({ ok: true, reply: 'Done.' })
      expect(run.events).toEqual([
        { type: 'turn', id: 'msg_1' },
        { type: 'turn', id: 'msg_1', outputTokens: 120 },
        { type: 'turn', id: 'msg_2' },
        { type: 'tool', name: 'readScript' },
        { type: 'usage', apiMs: 301200, turns: 31, outputTokens: 48210 },
      ])
    },
    TEST_TIMEOUT,
  )

  it(
    'records tool, isError, structuredContent and text of each result',
    async () => {
      const run = await startRun({
        fixture: 'success',
        calls: [
          { tool: 'addEntity', arguments: { target: 'workbench' } },
          { tool: 'writeScript', arguments: { target: 'product', name: 'x'.repeat(50), code: '' } },
        ],
      })
      await within(run.done, WAIT)
      const [ok, failed] = run.record().calls
      expect(ok).toMatchObject({ tool: 'addEntity', isError: false, structuredContent: { ok: true } })
      expect(ok.text).not.toBe('')
      expect(failed).toMatchObject({ tool: 'writeScript', isError: true })
      expect(failed.structuredContent).toBeUndefined()
      expect(failed.text).not.toBe('')
    },
    TEST_TIMEOUT,
  )

  it.each([
    [1999, 1999],
    [2000, 2000],
    [2001, 2000],
    [5000, 2000],
  ])(
    'records a result text of %i characters with %i characters',
    async (size, recorded) => {
      const call = async (name: string) => {
        const run = await startRun({
          fixture: 'success',
          calls: [{ tool: 'writeScript', arguments: { target: 'product', name, code: '' } }],
        })
        await within(run.done, WAIT)
        return run.record().calls[0]
      }
      const overhead = (await call('')).text.length
      const result = await call('-'.repeat(size - overhead))
      expect(result.isError).toBe(true)
      expect(result.text.length).toBe(recorded)
    },
    TEST_TIMEOUT,
  )

  it(
    'sends the calls one after the other, or at once with parallel',
    async () => {
      const calls = [
        { tool: 'addEntity', arguments: { target: 'workbench' } },
        { tool: 'addEntity', arguments: { target: 'workbench' } },
      ]
      const sequential = await startRun({ fixture: 'success', calls })
      await within(sequential.done, WAIT)
      expect(sequential.record().calls.map((call) => call.overlap)).toEqual([0, 0])
      const parallel = await startRun({ fixture: 'success', parallel: true, calls })
      await within(parallel.done, WAIT)
      expect(
        parallel
          .record()
          .calls.map((call) => call.overlap)
          .sort(),
      ).toEqual([0, 1])
    },
    TEST_TIMEOUT,
  )

  it(
    'removes the folder of mcp.json and the working folder after a pass, and the group is gone',
    async () => {
      const run = await startRun(await baseScript('call-and-reply'))
      await within(run.done, WAIT)
      expect(claudeFolders()).toEqual([])
      expect(groupExists(run.record().pid)).toBe(false)
    },
    TEST_TIMEOUT,
  )

  it(
    'writes the token to no log line, no event, and no result',
    async () => {
      const lines: string[] = []
      const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((method) =>
        vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
          lines.push(args.map(String).join(' '))
        }),
      )
      const stdout = vi.spyOn(process.stdout, 'write').mockImplementation((chunk: unknown) => {
        lines.push(String(chunk))
        return true
      })
      try {
        const run = await startRun(await baseScript('call-and-reply'))
        const outcome = await within(run.done, WAIT)
        lines.push(JSON.stringify(outcome), JSON.stringify(run.events))
        expect(lines.join('\n')).not.toContain(run.token)
      } finally {
        stdout.mockRestore()
        for (const spy of spies) {
          spy.mockRestore()
        }
      }
    },
    TEST_TIMEOUT,
  )
})

describe('createClaudeAdapter: the problems', () => {
  it.each([
    ['not-logged-in', 'not-logged-in'],
    ['usage-limit', 'usage-limit'],
    ['credits-required', 'usage-limit'],
    ['context-limit', 'failed'],
    ['oauth-org', 'failed'],
    ['failure', 'failed'],
  ])(
    'gives the problem of the fixture %s',
    async (name, code) => {
      const run = await startRun({ fixture: name })
      const outcome = await within(run.done, WAIT)
      expect(outcome).toMatchObject({ ok: false, problem: { code } })
      expect(claudeFolders()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the exact text of a usage limit',
    async () => {
      const run = await startRun({ fixture: 'usage-limit' })
      expect(await within(run.done, WAIT)).toEqual({
        ok: false,
        problem: {
          code: 'usage-limit',
          message:
            'The Claude command reached a usage limit. Send the wish again after the limit resets at 2026-12-03T14:00:00Z.',
        },
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'gives not-installed for a command that does not exist, and leaves no folder',
    async () => {
      const run = await startRun({}, { command: [join(work, 'no-such-command')] })
      expect(await within(run.done, WAIT)).toEqual({
        ok: false,
        problem: { code: 'not-installed', message: NOT_INSTALLED },
      })
      expect(claudeFolders()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'gives failed with the error output for an exit with no result',
    async () => {
      const run = await startRun(await baseScript('boom'))
      expect(await within(run.done, WAIT)).toEqual({
        ok: false,
        problem: { code: 'failed', message: 'The Claude command failed: boom.' },
      })
      expect(claudeFolders()).toEqual([])
      expect(groupExists(run.record().pid)).toBe(false)
    },
    TEST_TIMEOUT,
  )

  it(
    'keeps the process running when the command ends before it reads the standard input',
    async () => {
      const run = await startRun(await baseScript('exit-early'), { text: 'x'.repeat(4_000_000) })
      expect(await within(run.done, WAIT)).toEqual({
        ok: false,
        problem: { code: 'failed', message: 'The Claude command failed: gone.' },
      })
      expect(claudeFolders()).toEqual([])
    },
    TEST_TIMEOUT,
  )
})

const LATE_TOOL = JSON.stringify({
  type: 'assistant',
  message: { role: 'assistant', content: [{ type: 'tool_use', id: 't9', name: 'mcp__wishem__query', input: {} }] },
})
const LATE_RESULT = JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result: 'late reply' })

describe('createClaudeAdapter: the guard', () => {
  // The positive control is the test "gives the reply and the tool events ..." (an unguarded call reaches the hub).
  it.each([
    ['tools-not-allowed', 'tools-not-allowed', 'Bash', 1],
    ['other-server', 'tools-not-allowed', 'claude_ai_Gmail', 1],
    ['no-tool-server-needs-auth', 'no-tool-server', undefined, 1],
    ['no-tool-server-disabled', 'no-tool-server', undefined, 1],
    ['no-init', 'failed', undefined, 1],
    ['tool-use-bash', 'tools-not-allowed', 'Bash', 2],
  ])(
    'stops the fixture %s at its guarded line, with %s, and the later lines have no effect',
    async (name, code, named, printLines) => {
      const marker = join(files, `sigterm-${name}`)
      // The fake prints up to the guarded line, holds, and prints a tool line and a result only after SIGTERM.
      const run = await startRun({
        ...(await baseScript('guarded')),
        fixture: name,
        printLines,
        sigtermMarker: marker,
        afterSigterm: [LATE_TOOL, LATE_RESULT],
      })
      const outcome = await within(run.done, WAIT)
      expect(outcome).toMatchObject({ ok: false, problem: { code } })
      if (named !== undefined && !outcome.ok && 'problem' in outcome) {
        expect(outcome.problem.message).toContain(named)
      }
      expect(existsSync(marker)).toBe(true)
      expect(run.events).toEqual([])
      expect(groupExists(run.record().pid)).toBe(false)
      expect(claudeFolders()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'accepts the status pending of wishem',
    async () => {
      const run = await startRun({ ...(await baseScript('call-and-reply')), fixture: 'no-tool-server-pending' })
      expect(await within(run.done, WAIT)).toEqual({ ok: true, reply: 'The reply.' })
      expect(inputs()).toEqual([[run.wish, 'store/add-entity']])
    },
    TEST_TIMEOUT,
  )
})

describe('createClaudeAdapter: a stop', () => {
  it(
    'ends the command and its child at a stop during a wait, removes the folders, and leaves no process',
    async () => {
      const fifo = openFifo('child.fifo')
      const run = await startRun({ ...(await baseScript('wait-with-child')), fifo: fifo.path })
      await within(fifo.ready, WAIT)
      const record = run.record()
      expect(groupExists(record.pid)).toBe(true)
      expect(isAlive(record.childPid ?? 0)).toBe(true)
      run.controller.abort()
      expect(await within(run.done, WAIT)).toEqual({ ok: false, stopped: true })
      await within(fifo.ended, WAIT)
      await untilGroupGone(record.pid)
      await untilEnded(record.pid)
      await untilGone(record.childPid ?? 0)
      expect(claudeFolders()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'sends SIGKILL to the group after stopMs when the command ignores SIGTERM',
    async () => {
      const fifo = openFifo('child.fifo')
      const run = await startRun(
        { ...(await baseScript('wait-with-child')), fifo: fifo.path, ignoreSigterm: true },
        { stopMs: 300 },
      )
      await within(fifo.ready, WAIT)
      const record = run.record()
      run.controller.abort()
      expect(await within(run.done, WAIT)).toEqual({ ok: false, stopped: true })
      await within(fifo.ended, WAIT)
      await untilGroupGone(record.pid)
      await untilGone(record.childPid ?? 0)
    },
    TEST_TIMEOUT,
  )

  it(
    'sends SIGTERM to the command first: its handler runs and it ends before the SIGKILL of stopMs',
    async () => {
      const fifo = openFifo('child.fifo')
      const marker = join(files, 'sigterm-marker')
      const run = await startRun(
        { ...(await baseScript('wait-with-child')), fifo: fifo.path, sigtermMarker: marker },
        { stopMs: 600_000 },
      )
      await within(fifo.ready, WAIT)
      const record = run.record()
      run.controller.abort()
      expect(await within(run.done, WAIT)).toEqual({ ok: false, stopped: true })
      await within(fifo.ended, WAIT)
      expect(readFileSync(marker, 'utf8')).toBe('SIGTERM')
      await untilGone(record.childPid ?? 0)
    },
    TEST_TIMEOUT,
  )

  it(
    'does not start the command when the signal is aborted before the run',
    async () => {
      const run = await startRun(await baseScript('call-and-reply'), { aborted: true })
      expect(await within(run.done, WAIT)).toEqual({ ok: false, stopped: true })
      expect(existsSync(join(files, 'record-' + String(counter) + '.json'))).toBe(false)
      expect(claudeFolders()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'sends SIGKILL to the group when the leader ends and its child holds the standard output',
    async () => {
      const fifo = openFifo('child.fifo')
      const run = await startRun({ ...(await baseScript('leader-ends-first')), fifo: fifo.path })
      const outcome = await within(run.done, WAIT)
      expect(outcome).toEqual({ ok: true, reply: 'The script Count adds 10 to the count at each tick.' })
      await within(fifo.ended, WAIT)
      const record = run.record()
      await untilGroupGone(record.pid)
      await untilGone(record.childPid ?? 0)
      expect(claudeFolders()).toEqual([])
    },
    TEST_TIMEOUT,
  )
})

describe('createClaudeAdapter: the default command and stop time', () => {
  const DECOY_VARIABLES = [
    'WISHEM_CLAUDE_COMMAND',
    'WISHEM_CLAUDE',
    'CLAUDE_COMMAND',
    'CLAUDE_BIN',
    'CLAUDE_PATH',
    'CLAUDE_CODE_EXECPATH',
  ]

  it(
    'starts claude from the PATH and no variable of the environment replaces the command',
    async () => {
      const bin = join(work, 'bin')
      await mkdir(bin)
      const wrapper = join(bin, 'claude')
      await writeFile(wrapper, `#!/bin/sh\nexec '${process.execPath}' '${FAKE}' "$@"\n`, { mode: 0o755 })
      const decoy = join(bin, 'decoy')
      const decoyMark = join(work, 'decoy-ran')
      await writeFile(decoy, `#!/bin/sh\necho ran > '${decoyMark}'\n`, { mode: 0o755 })
      const oldPath = process.env.PATH
      process.env.PATH = `${bin}:${oldPath ?? ''}`
      for (const name of DECOY_VARIABLES) {
        process.env[name] = decoy
      }
      try {
        const run = await startRun(await baseScript('call-and-reply'), { command: 'default' })
        expect(await within(run.done, WAIT)).toMatchObject({ ok: true })
        expect(run.record().argv[0]).toBe('-p')
        expect(existsSync(decoyMark)).toBe(false)
      } finally {
        process.env.PATH = oldPath
        for (const name of DECOY_VARIABLES) {
          Reflect.deleteProperty(process.env, name)
        }
      }
    },
    TEST_TIMEOUT,
  )

  it(
    'waits 5000 ms between SIGTERM and SIGKILL when the option stopMs is not set',
    async () => {
      const delays: number[] = []
      const real = globalThis.setTimeout
      const spy = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((handler: () => void, delay?: number) => {
        delays.push(delay ?? 0)
        return real(handler, delay)
      }) as typeof setTimeout)
      try {
        const fifo = openFifo('child.fifo')
        const marker = join(files, 'sigterm-marker')
        const run = await startRun(
          { ...(await baseScript('wait-with-child')), fifo: fifo.path, sigtermMarker: marker },
          {},
        )
        await within(fifo.ready, WAIT)
        run.controller.abort()
        await within(run.done, WAIT)
        expect(delays).toContain(5000)
      } finally {
        spy.mockRestore()
      }
    },
    TEST_TIMEOUT,
  )
})

const HARNESS = `
const [url, payload] = process.argv.slice(1)
const { createClaudeAdapter } = await import(url)
const request = JSON.parse(payload)
const adapter = createClaudeAdapter({ command: [process.execPath, request.fake] })
await adapter.run(request, { signal: new AbortController().signal, onEvent() {} })
`

describe('createClaudeAdapter: the reaper', () => {
  it(
    'kills the process group of the command within 15 seconds when the parent gets SIGKILL',
    async () => {
      const fifo = openFifo('child.fifo')
      const scriptFile = join(files, 'harness-script.json')
      const record = join(files, 'harness-record.json')
      records.push(record)
      await writeFile(scriptFile, JSON.stringify({ ...(await baseScript('wait-with-child')), fifo: fifo.path, record }))
      const request = { fake: FAKE, ...makeRequest(newWishId(), { url: 'http://127.0.0.1:1/mcp', token: 't' }, 'wish') }
      const harness = spawn(
        process.execPath,
        ['--input-type=module', '-e', HARNESS, await transpileAdapter(files), JSON.stringify(request)],
        { env: { ...process.env, WISHEM_FAKE_CLAUDE: scriptFile }, stdio: 'ignore' },
      )
      harnesses.push(harness)
      const harnessEnded = new Promise<void>((resolve) =>
        harness.once('close', () => {
          resolve()
        }),
      )
      await within(fifo.ready, WAIT)
      const { pid, childPid } = JSON.parse(readFileSync(record, 'utf8')) as FakeRecord
      expect(groupExists(pid)).toBe(true)
      harness.kill('SIGKILL')
      await within(harnessEnded, WAIT)
      await within(fifo.ended, 15_000)
      await untilEnded(pid)
      await untilGone(childPid ?? 0)
    },
    TEST_TIMEOUT,
  )
})
