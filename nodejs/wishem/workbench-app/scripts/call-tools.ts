// Starts the workbench, opens one wish session, and sends the tool calls and the inputs of a file, or the tool calls of
// a guide topic.
// Each question that a tool of the session asks gets the answer of --answer. The default is deny.
// Usage: node call-tools.ts (--calls <file> | --topic <name> --service <url>) [--answer allow|deny]
//   [the options of start.ts]
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { newWishId, readGuideTopic } from '@thrashplay/wishem-agent'
import { AGENT_ID, agentInputs, type AgentPart } from '@thrashplay/wishem-agent/wishes'
import { CONSTRUCTS_ID, type ConstructList, type PassResult } from '@thrashplay/wishem-construct-manager'
import type { Hub, Input, Port, SubmitResult } from '@thrashplay/wishem-hub'
import { resolveArguments, UnresolvedReference, type Results } from '../src/test/call-references.ts'
import { CALL_TOOLS_SOURCE } from './pipelines.ts'
import { OPTION_SPEC, optionsFromValues, runWorkbench, type Workbench } from './start.ts'
import { toolCallOf } from './tool-call.ts'
import { topicCalls, TopicCallsError } from './topic-calls.ts'

export interface ToolCall {
  tool: string
  arguments: Record<string, unknown>
}

/**
 * One item of the calls file: a tool call, or an input to the workbench construct.
 */
export type CallItem = ToolCall | { input: Input }

/**
 * What `send` gives for one call.
 */
export interface CallResult {
  isError: boolean
  /**
   * The text of the result, for an error.
   */
  text: string
  structured?: unknown
}

export type Send = (tool: string, args: Record<string, unknown>) => Promise<CallResult>

export interface InputSender {
  send(input: Input): Promise<CallResult>
  /**
   * The input port `call-tools`, which the first use attaches.
   */
  port(): Port
  close(): void
}

/**
 * The answer to a question of a tool.
 */
export type QuestionAnswer = 'allow' | 'deny'

// Longer than the 30 s that a construct start can take to fail.
const WAIT_LIMIT_MS = 40_000

const failure = (text: string): CallResult => ({ isError: true, text })

const textOf = (result: Exclude<PassResult, { ok: true }> | Exclude<SubmitResult, { ok: true }>): string =>
  'message' in result ? result.message : result.problems.map((problem) => problem.message).join(' ') || result.reason

/**
 * What an accepted input waits for. `check` gives `undefined` while the wait goes on. Only `constructs/start`,
 * `constructs/stop`, and `constructs/send` wait.
 */
const waitOf = (port: Port, input: Input, seq: number) => {
  const construct = (input.payload as { construct?: string } | undefined)?.construct ?? ''
  const entry = () => (port.read()[CONSTRUCTS_ID] as ConstructList | undefined)?.constructs[construct]
  const done: CallResult = { isError: false, text: '', structured: { seq } }
  const late = (what: string) => `The construct ${construct} did not ${what} in ${String(WAIT_LIMIT_MS / 1000)} s.`
  switch (input.type) {
    case `${CONSTRUCTS_ID}/start`:
      return {
        late: late('start'),
        check: () => {
          const now = entry()
          if (now?.startSeq !== seq) {
            return failure(`The construct ${construct} already runs.`)
          }
          if (now.status === 'failed') {
            return failure(now.message ?? '')
          }
          return now.status === 'running' ? done : undefined
        },
      }
    case `${CONSTRUCTS_ID}/stop`:
      return {
        late: late('stop'),
        check: () => {
          const status = entry()?.status
          return status === 'stopped' || status === 'failed' ? done : undefined
        },
      }
    case `${CONSTRUCTS_ID}/send`:
      return {
        late: late('report the input'),
        check: () => {
          const last = entry()?.lastSend
          if (last?.seq !== seq) {
            return undefined
          }
          return last.result.ok ? done : failure(textOf(last.result))
        },
      }
    default:
      return { late: '', check: () => done }
  }
}

/**
 * Sends inputs to the workbench construct through the input port `call-tools`, which the first input attaches.
 * The result of `constructs/start`, `constructs/stop`, or `constructs/send` comes after the report of the construct
 * manager. The result of each other input comes when the hub accepts it.
 */
export const inputSender = (hub: Pick<Hub, 'attach'>): InputSender => {
  let port: Port | undefined
  const attach = () => (port ??= hub.attach({ id: CALL_TOOLS_SOURCE, kind: 'input' }))
  return {
    port: attach,
    send: async (input) => {
      const attached = attach()
      const accepted = await attached.submit(input)
      if (!accepted.ok) {
        return failure(textOf(accepted))
      }
      const { check, late } = waitOf(attached, input, accepted.seq)
      return (
        check() ??
        new Promise<CallResult>((resolve) => {
          const end = (result: CallResult) => {
            clearTimeout(timer)
            unsubscribe()
            resolve(result)
          }
          const unsubscribe = attached.subscribe((event) => {
            const result = event.type === 'applied' ? check() : undefined
            if (result !== undefined) {
              end(result)
            }
          })
          const timer = setTimeout(() => {
            end(failure(late))
          }, WAIT_LIMIT_MS)
        })
      )
    },
    close: () => {
      port?.close()
    },
  }
}

/**
 * A `send` that answers each waiting request of the wish while a call runs.
 */
export const answeringSend =
  (send: Send, inputs: Pick<InputSender, 'port'>, wish: string, answer: QuestionAnswer): Send =>
  async (tool, args) => {
    const port = inputs.port()
    const answered = new Set<number>()
    const check = () => {
      const entry = (port.read()[AGENT_ID] as AgentPart | undefined)?.wishes.find((item) => item.wish === wish)
      const seq = entry?.requests?.find((request) => request.status === 'waiting')?.seq
      if (seq !== undefined && !answered.has(seq)) {
        answered.add(seq)
        void port.submit(agentInputs.approve({ wish, seq, answer }))
      }
    }
    const unsubscribe = port.subscribe((event) => {
      if (event.type === 'applied') {
        check()
      }
    })
    try {
      check()
      return await send(tool, args)
    } finally {
      unsubscribe()
    }
  }

/**
 * The value of the option `--answer`. Throws `CallsFileError`.
 */
export const parseAnswer = (value: string | undefined): QuestionAnswer => {
  if (value === undefined) {
    return 'deny'
  }
  if (value !== 'allow' && value !== 'deny') {
    throw new CallsFileError('--answer is "allow" or "deny"')
  }
  return value
}

/**
 * The source of the calls is not correct. The message names the file, the topic, or the option.
 */
export class CallsFileError extends Error {}

/**
 * Reads the list of calls from the text of a file. Throws `CallsFileError`.
 */
export const parseCalls = (text: string, file: string): CallItem[] => {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new CallsFileError(`the calls file ${file} is not valid JSON`)
  }
  if (!Array.isArray(data)) {
    throw new CallsFileError(`the calls file ${file} is not a list of calls`)
  }
  return data.map((item: unknown, index) => {
    const wrong = (what: string) =>
      new CallsFileError(`the calls file ${file} is not correct: item ${String(index + 1)} ${what}`)
    const call = toolCallOf(item)
    if (call === 'arguments') {
      throw wrong('has no object "arguments"')
    }
    if (call !== 'tool') {
      return call
    }
    const entry = item as { input?: unknown } | null
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry) || entry.input === undefined) {
      throw wrong('has no "tool" and no "input"')
    }
    const input: Partial<Input> | null = entry.input
    if (typeof input?.type !== 'string') {
      throw wrong('has no object "input" with a string "type"')
    }
    return { input: input as Input }
  })
}

/**
 * The line for one result.
 */
export const formatLine = (n: number, tool: string, result: CallResult): string =>
  result.isError ?
    `wishem: call ${String(n)} ${tool}: error: ${result.text.replace(/\s*\n\s*/g, ' ')}`
  : `wishem: call ${String(n)} ${tool}: ok ${JSON.stringify(result.structured ?? null)}`

/**
 * Sends each item in order and logs one line for each result. A reference that does not resolve gives an
 * error line and sends nothing. Returns after the last item.
 */
export const runCalls = async (
  calls: readonly CallItem[],
  send: Send,
  log: (line: string) => void,
  inputs: Pick<InputSender, 'send'> = { send: () => Promise.reject(new Error('No hub takes an input.')) },
): Promise<void> => {
  const results: Results = new Map()
  for (const [index, call] of calls.entries()) {
    const n = index + 1
    const name = 'input' in call ? 'input' : call.tool
    let args: Record<string, unknown>
    try {
      args = resolveArguments('input' in call ? { ...call.input } : call.arguments, n, results)
    } catch (error) {
      if (!(error instanceof UnresolvedReference)) {
        throw error
      }
      log(formatLine(n, name, { isError: true, text: error.message }))
      continue
    }
    let result: CallResult
    try {
      result = await ('input' in call ? inputs.send(args as unknown as Input) : send(call.tool, args))
    } catch (error) {
      result = { isError: true, text: error instanceof Error ? error.message : String(error) }
    }
    if (!result.isError) {
      results.set(n, result.structured)
    }
    log(formatLine(n, name, result))
  }
}

/**
 * Sends the calls of the workbench through a client of its tool server, with a new wish session.
 */
const sendThroughClient = async (workbench: Workbench, inputs: InputSender, answer: QuestionAnswer): Promise<Send> => {
  const wish = newWishId()
  const session = workbench.tools.openSession(wish)
  const client = new Client({ name: 'wishem-call-tools', version: '0.0.0' })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(session.url), {
      requestInit: { headers: { Authorization: `Bearer ${session.token}` } },
    }),
  )
  const send: Send = async (tool, args) => {
    const result = await client.callTool({ name: tool, arguments: args })
    const content = result.content as { type: string; text?: string }[]
    return {
      isError: result.isError === true,
      text: content.map((part) => part.text ?? '').join('\n'),
      structured: result.structuredContent,
    }
  }
  return answeringSend(send, inputs, wish, answer)
}

/**
 * Sends the calls through a client of the tool server. Returns the exit code: 1 when the client cannot connect,
 * and 0 after the last call.
 */
export const callThroughClient = async (
  workbench: Workbench,
  calls: readonly CallItem[],
  log: (line: string) => void,
  connect: (workbench: Workbench, inputs: InputSender) => Promise<Send> = (target, inputs) =>
    sendThroughClient(target, inputs, 'deny'),
): Promise<number> => {
  let send: Send
  const inputs = inputSender(workbench.hub)
  try {
    send = await connect(workbench, inputs)
  } catch (error) {
    log(`wishem: error: cannot connect to the tool server: ${error instanceof Error ? error.message : String(error)}`)
    return 1
  }
  await runCalls(calls, send, log, inputs)
  inputs.close()
  log('wishem: the calls are done')
  return 0
}

const callsOfFile = (value: string | undefined): CallItem[] => {
  if (value === undefined || value === '') {
    throw new CallsFileError('--calls needs a file')
  }
  const file = resolve(process.env.INIT_CWD ?? process.cwd(), value)
  let text: string
  try {
    text = readFileSync(file, 'utf8')
  } catch {
    throw new CallsFileError(`the calls file ${file} cannot be read`)
  }
  return parseCalls(text, file)
}

const callsOfTopic = async (topic: string, service: string | undefined): Promise<ToolCall[]> => {
  if (service === undefined || service === '') {
    throw new CallsFileError('--topic needs --service')
  }
  const text = await readGuideTopic(topic)
  try {
    return topicCalls(text, service)
  } catch (error) {
    if (!(error instanceof TopicCallsError)) {
      throw error
    }
    throw new CallsFileError(`the topic ${topic} ${error.message}`)
  }
}

const main = async () => {
  let calls: CallItem[]
  let options
  let answer: QuestionAnswer
  try {
    const { values } = parseArgs({
      options: {
        ...OPTION_SPEC,
        calls: { type: 'string' },
        topic: { type: 'string' },
        service: { type: 'string' },
        answer: { type: 'string' },
      },
    })
    options = optionsFromValues(values)
    answer = parseAnswer(values.answer)
    if (values.topic !== undefined && values.calls !== undefined) {
      throw new CallsFileError('--topic and --calls cannot be used together')
    }
    if (values.topic === undefined && values.service !== undefined) {
      throw new CallsFileError('--service needs --topic')
    }
    calls = values.topic === undefined ? callsOfFile(values.calls) : await callsOfTopic(values.topic, values.service)
  } catch (error) {
    console.log(`wishem: ${error instanceof Error ? error.message : String(error)}`)
    process.exit(1)
  }
  await runWorkbench(options, async (workbench) => {
    const code = await callThroughClient(
      workbench,
      calls,
      (line) => {
        console.log(line)
      },
      (target, inputs) => sendThroughClient(target, inputs, answer),
    )
    if (code !== 0) {
      await workbench.close().catch(() => undefined)
      process.exit(code)
    }
  })
}

if (import.meta.filename === process.argv[1]) {
  void main()
}
