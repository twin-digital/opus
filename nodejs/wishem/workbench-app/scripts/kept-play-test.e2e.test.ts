// @vitest-environment node
/**
 * A wish keeps, lists, and removes a kept play-test of the product, and one undo restores it. The workbench runs in this
 * process with a scripted adapter. `wishem test` is the built command in a child process.
 *
 * Local time of the whole test: 1.4 s. Each limit is at least 3 times the time of its step and below the test timeout.
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { agentInputs, newWishId, type AdapterResult, type AgentAdapter, type AgentPart } from '@thrashplay/wishem-agent'
import { COUNT_FIELD, COUNTER_COMPONENT } from '@thrashplay/wishem-sample-product'
import {
  drive,
  makeGuideFolders,
  removeGuideFolders,
  startGuide,
  untilNoProcess,
  type Driven,
  type Guide,
  type GuideFolders,
} from '../src/test/code-guide.js'

const WAIT_MS = 15_000
const COMMAND_MS = 15_000
const TEST_MS = 120_000
const NAME = 'count-adds-three'
const FILE = `tests/${NAME}.playtest.json`

const command = join(
  dirname(createRequire(import.meta.url).resolve('@thrashplay/wishem-command/package.json')),
  'dist',
  'cli.js',
)

interface Call {
  tool: string
  arguments: Record<string, unknown>
}

/**
 * An adapter that makes the calls of the script of the wish, one wish after the other, and keeps each result.
 */
const recordingAdapter = (wishes: Call[][], results: unknown[][]): AgentAdapter => {
  let next = 0
  return {
    name: 'recording',
    run: async (request): Promise<AdapterResult> => {
      const calls = wishes[next] ?? []
      const seen: unknown[] = []
      results[next] = seen
      next += 1
      const client = new Client({ name: 'kept-play-test', version: '0.0.0' })
      try {
        await client.connect(
          new StreamableHTTPClientTransport(new URL(request.tools.url), {
            requestInit: { headers: { Authorization: `Bearer ${request.tools.token}` } },
          }),
        )
        for (const call of calls) {
          seen.push(await client.callTool({ name: call.tool, arguments: call.arguments }))
        }
        return { ok: true, reply: 'done' }
      } finally {
        await client.close().catch(() => undefined)
      }
    },
  }
}

const reply = (text: string): Call => ({
  tool: 'reply',
  arguments: { text, changes: [{ target: 'product', text: 'A kept play-test.' }], assumptions: [] },
})

const keep: Call = {
  tool: 'keepPlayTest',
  arguments: {
    name: NAME,
    rule: 'Three ticks add 3 to count.',
    steps: [{ advance: { ticks: 3 } }],
    expect: [{ step: 1, component: COUNTER_COMPONENT, field: COUNT_FIELD, value: 3 }],
  },
}

const structured = (result: unknown): unknown =>
  (result as { structuredContent?: unknown }).structuredContent ?? `no structured content: ${JSON.stringify(result)}`

/**
 * Runs the built command to its end, or kills its group after `ms`.
 */
const runCommand = (args: string[], ms: number) =>
  new Promise<{ code: number | null; out: string[] }>((resolve) => {
    const child = spawn(process.execPath, [command, ...args], { detached: true, stdio: ['ignore', 'pipe', 'pipe'] })
    let out = ''
    child.stdout.on('data', (chunk: Buffer) => (out += chunk.toString()))
    child.stderr.on('data', (chunk: Buffer) => (out += chunk.toString()))
    const timer = setTimeout(() => {
      try {
        process.kill(-(child.pid ?? 0), 'SIGKILL')
      } catch {
        // The group has ended.
      }
    }, ms)
    child.on('close', (code) => {
      clearTimeout(timer)
      try {
        process.kill(-(child.pid ?? 0), 'SIGKILL')
      } catch {
        // The group has ended.
      }
      resolve({ code, out: out.split('\n').filter((line) => line !== '') })
    })
  })

describe('a wish keeps a play-test', () => {
  let folders: GuideFolders
  let tests = ''
  let guide: Guide | undefined

  beforeAll(() => {
    if (!existsSync(command)) {
      throw new Error(
        `${command} is missing: build @thrashplay/wishem-command first (pnpm turbo build --filter @thrashplay/wishem-command).`,
      )
    }
  })

  beforeEach(() => {
    folders = makeGuideFolders()
    tests = join(folders.root, 'tests')
    mkdirSync(tests)
  })

  afterEach(async () => {
    try {
      await guide?.close()
    } finally {
      guide = undefined
      const left = await untilNoProcess(folders.root)
      removeGuideFolders(folders)
      expect(left).toEqual([])
    }
  })

  const partOf = (driven: Driven) => driven.workbench.output.read().agent as AgentPart

  const wish = async (driven: Driven, text: string) => {
    const id = newWishId()
    const sent = await driven.workbench.input.submit(agentInputs.wish({ wish: id, text, place: { kind: 'wish-box' } }))
    expect(sent).toMatchObject({ ok: true })
    await guide?.until(
      () => partOf(driven).wishes.find((entry) => entry.wish === id)?.status === 'done',
      `the wish ${text} done`,
      WAIT_MS,
    )
  }

  const undo = async (driven: Driven) => {
    const after = partOf(driven).undo?.seq ?? 0
    expect(await driven.workbench.input.submit(agentInputs.undo())).toMatchObject({ ok: true })
    await guide?.until(
      () => {
        const last = partOf(driven).undo
        return last !== undefined && last.seq > after && last.status === 'done'
      },
      'the undo done',
      WAIT_MS,
    )
  }

  const untilFile = (present: boolean) =>
    guide?.until(
      () => existsSync(join(tests, `${NAME}.playtest.json`)) === present,
      `the file ${present ? '' : 'not '}there`,
      WAIT_MS,
    )

  it('keeps, runs, lists, removes, and undoes', { timeout: TEST_MS }, async () => {
    const results: unknown[][] = []
    guide = await startGuide(folders, {
      productTests: tests,
      agent: recordingAdapter(
        [
          [keep, reply('Kept count-adds-three.')],
          [
            { tool: 'listPlayTests', arguments: {} },
            { tool: 'removePlayTest', arguments: { name: NAME } },
            { tool: 'listPlayTests', arguments: {} },
            reply('Removed it.'),
          ],
        ],
        results,
      ),
    })
    const driven = await drive(guide)
    const file = join(tests, `${NAME}.playtest.json`)
    expect(existsSync(file)).toBe(false)

    // The first wish keeps the play-test.
    await wish(driven, 'keep a test for this rule')
    expect(structured(results[0]?.[0])).toMatchObject({ name: NAME, path: FILE, replaced: false })
    await untilFile(true)
    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ rule: 'Three ticks add 3 to count.' })

    // The built command runs it.
    const ran = await runCommand(
      ['test', '--product', folders.model, '--product-scripts', folders.scripts, '--tests', tests],
      COMMAND_MS,
    )
    expect(ran.out).toContain(`pass ${NAME}`)
    expect(ran.out.at(-1)).toBe('wishem: 1 passed, 0 failed')
    expect(ran.code).toBe(0)

    // The second wish lists and removes it.
    await wish(driven, 'remove that test')
    expect(structured(results[1]?.[0])).toMatchObject({ tests: [{ name: NAME }] })
    expect(structured(results[1]?.[2])).toEqual({ tests: [] })
    await untilFile(false)

    // The first undo restores the removed file. The second undo removes the file of the first wish.
    await undo(driven)
    await untilFile(true)
    await undo(driven)
    await untilFile(false)
  })
})
