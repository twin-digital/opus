// Reads the tool calls of a guide topic, for call-tools.ts.
import type { ToolCall } from './call-tools.ts'
import { toolCallOf } from './tool-call.ts'

const FAKE_SERVICE = 'http://127.0.0.1:5383/v2/create-image-pixen'
const VALUE_PLACEHOLDER = /^<([\w.]+) of call (\d+)>$/
const CODE_PLACEHOLDER = /^<the (ts|tsx) block of the section: (.+)>$/
const QUOTED_ID = /(['"`])(?:ct|fld)_[0-9a-f-]{36}\1/g
const SOURCE_COMMENT = /\/\/ ([\w.]+) of call (\d+)\s*$/

/**
 * The topic does not give its calls. The message completes the text `the topic <name> `.
 */
export class TopicCallsError extends Error {}

const blockOf = (text: string, language: string): string | undefined =>
  new RegExp(`^\`\`\`${language}[ \\t]*\\r?\\n([\\s\\S]*?)^\`\`\`[ \\t]*$`, 'm').exec(text)?.[1]

/**
 * The text between the heading `## <heading>` and the next `## ` heading.
 */
const sectionOf = (text: string, heading: string): string | undefined => {
  const part = text
    .split(/^## /m)
    .slice(1)
    .find((section) => section.split('\n', 1)[0].trimEnd() === heading)
  return part?.slice(part.split('\n', 1)[0].length)
}

const listedCalls = (block: string): ToolCall[] => {
  let data: unknown
  try {
    data = JSON.parse(block)
  } catch {
    data = undefined
  }
  const calls = Array.isArray(data) ? data.map(toolCallOf) : undefined
  if (!calls?.every((call) => typeof call === 'object')) {
    throw new TopicCallsError('has a json block in the section "The calls" that is not a list of calls')
  }
  return calls
}

const referenceLine = (line: string): string => {
  const ids = line.match(QUOTED_ID)
  if (ids === null) {
    return line
  }
  if (ids.length > 1) {
    throw new TopicCallsError(`has two or more IDs on one line: ${line.trim()}`)
  }
  const source = SOURCE_COMMENT.exec(line)
  if (source === null) {
    throw new TopicCallsError(`has an ID with no comment of its call: ${line.trim()}`)
  }
  const [, path, call] = source
  return line.replace(QUOTED_ID, (_id, quote: string) => `${quote}{{$${call}.${path}}}${quote}`)
}

const codeOf = (text: string, language: string, heading: string): string => {
  const block = blockOf(sectionOf(text, heading) ?? '', language)
  if (block === undefined) {
    throw new TopicCallsError(`has no ${language} block in the section "${heading}"`)
  }
  return block.split('\n').map(referenceLine).join('\n')
}

/**
 * The calls of the section "The calls" of a topic, in the form of a calls file: a value of an earlier result is a
 * reference, the code block of a named section replaces its placeholder, and `service` replaces the address of the fake
 * image service. Throws `TopicCallsError`.
 */
export const topicCalls = (text: string, service: string): ToolCall[] => {
  const section = sectionOf(text, 'The calls')
  if (section === undefined) {
    throw new TopicCallsError('has no section "The calls"')
  }
  const block = blockOf(section, 'json')
  if (block === undefined) {
    throw new TopicCallsError('has no json block in the section "The calls"')
  }
  const fill = (value: string): string => {
    const reference = VALUE_PLACEHOLDER.exec(value)
    if (reference !== null) {
      return `$${reference[2]}.${reference[1]}`
    }
    const code = CODE_PLACEHOLDER.exec(value)
    return code === null ? value.replaceAll(FAKE_SERVICE, () => service) : codeOf(text, code[1], code[2])
  }
  const walk = (value: unknown): unknown => {
    if (typeof value === 'string') {
      return fill(value)
    }
    if (Array.isArray(value)) {
      return value.map(walk)
    }
    if (typeof value === 'object' && value !== null) {
      return Object.fromEntries(Object.entries(value).map(([key, item]) => [fill(key), walk(item)]))
    }
    return value
  }
  return listedCalls(block).map((call) => ({
    tool: call.tool,
    arguments: walk(call.arguments) as ToolCall['arguments'],
  }))
}
