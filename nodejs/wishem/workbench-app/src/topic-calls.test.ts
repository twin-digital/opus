// @vitest-environment node
import { readGuideTopic } from '@thrashplay/wishem-agent'
import { beforeAll, describe, expect, it } from 'vitest'
import { runCalls, type ToolCall } from '../scripts/call-tools.js'
import { topicCalls, TopicCallsError } from '../scripts/topic-calls.js'

const SERVICE = 'http://127.0.0.1:1234/v2/create-image-pixen'
const ID = '00000000-0000-4000-8000-000000000001'

const fence = (language: string, text: string) => `\`\`\`${language}\n${text}\n\`\`\`\n`

const topicOf = (calls: unknown, code = '') => `# T\n\n## The calls\n\n${fence('json', JSON.stringify(calls))}\n${code}`

const writeCall = [{ tool: 'writeScript', arguments: { code: '<the ts block of this topic>' } }]

const failure = (text: string) => {
  try {
    topicCalls(text, SERVICE)
  } catch (error) {
    expect(error).toBeInstanceOf(TopicCallsError)
    return (error as TopicCallsError).message
  }
  throw new Error('topicCalls did not throw')
}

describe('topicCalls of the topic generators', () => {
  let calls: ToolCall[] = []

  beforeAll(async () => {
    calls = topicCalls(await readGuideTopic('generators'), SERVICE)
  })

  it('gives 7 calls in their order', () => {
    expect(calls.map((call) => [call.tool, call.arguments.target, call.arguments.label])).toEqual([
      ['addComponentType', 'product', 'Image'],
      ['addComponentType', 'workbench', 'Image'],
      ['addComponentType', 'workbench', 'Generation'],
      ['addComponentType', 'workbench', 'Generator'],
      ['writeScript', 'workbench', undefined],
      ['writeView', 'workbench', undefined],
      ['addEntity', 'workbench', undefined],
    ])
  })

  it('gives a reference for each placeholder, also in a key', () => {
    const text = JSON.stringify(calls.map((call) => ({ ...call.arguments, code: undefined })))
    expect(text).not.toContain(' of call ')
    expect(calls[3]?.arguments.fields).toContainEqual({
      label: 'outputs',
      type: 'asset-list',
      requires: '$3.componentType',
    })
    expect(calls[4]?.arguments.sidecar).toEqual({ componentType: '$4.componentType', secrets: ['pixellab'] })
    expect(calls[5]?.arguments.sidecar).toEqual({ componentType: '$4.componentType' })
    expect(calls[6]?.arguments.components).toEqual([
      {
        type: '$4.componentType',
        fields: {
          '$4.fields.0': 'a small red fox',
          '$4.fields.1': SERVICE,
          '$4.fields.2': 64,
          '$4.fields.3': 64,
          '$4.fields.4': true,
        },
      },
    ])
  })

  it('gives the code blocks with a reference in place of each ID', () => {
    const script = calls[4]?.arguments.code as string
    const view = calls[5]?.arguments.code as string
    expect(script).toContain('export default {')
    expect(script).toContain("const PRODUCT_IMAGE = '{{$1.componentType}}' // componentType of call 1")
    expect(script).toContain("const IMAGE_BYTES = '{{$2.fields.0}}' // fields.0 of call 2")
    expect(script).toContain("const SEED = '{{$3.fields.4}}' // fields.4 of call 3")
    expect(view).toContain('export default Generator')
    expect(view).toContain("const IMAGE = '{{$2.componentType}}' // componentType of call 2")
    expect(script + view).not.toMatch(/(ct|fld)_[0-9a-f-]{36}/)
  })

  it('gives code that holds the IDs of the results when the calls run', async () => {
    const sent: Record<string, unknown>[] = []
    await runCalls(
      calls,
      (_tool, args) => {
        const n = String(sent.push(args))
        const fields = Array.from({ length: 8 }, (_, index) => `fld_${n}_${String(index)}`)
        return Promise.resolve({ isError: false, text: '', structured: { componentType: `ct_${n}`, fields } })
      },
      () => undefined,
    )

    expect(sent).toHaveLength(7)
    expect(sent[4]?.code).toContain("const IMAGE = 'ct_2' // componentType of call 2")
    expect(sent[5]?.code).toContain("const IMAGE_BYTES = 'fld_2_0' // fields.0 of call 2")
    expect(`${String(sent[4]?.code)}${String(sent[5]?.code)}`).not.toContain('{{$')
  })
})

describe('the errors of topicCalls', () => {
  it('refuses a topic with no section "The calls"', () => {
    expect(failure(`# T\n\n${fence('json', '[]')}`)).toBe('has no section "The calls"')
  })

  it('refuses a section with no json block, also when a later section has one', () => {
    expect(failure(`# T\n\n## The calls\n\nText.\n\n## Other\n\n${fence('json', '[]')}`)).toBe(
      'has no json block in the section "The calls"',
    )
  })

  it('refuses a json block that is not a list', () => {
    const message = 'has a json block in the section "The calls" that is not a list of calls'
    expect(failure(`# T\n\n## The calls\n\n${fence('json', '[ nope')}`)).toBe(message)
    expect(failure(topicOf({}))).toBe(message)
  })

  it.each([
    ['a list', [1]],
    ['a text', 'x'],
    ['a number', 1],
  ])('refuses a call with arguments that are %s', (_what, args) => {
    expect(failure(topicOf([{ tool: 'query', arguments: args }]))).toBe(
      'has a json block in the section "The calls" that is not a list of calls',
    )
  })

  it('gives an empty object for a call with no arguments', () => {
    expect(topicCalls(topicOf([{ tool: 'query' }]), SERVICE)).toEqual([{ tool: 'query', arguments: {} }])
  })

  it('refuses a placeholder of a block that the topic does not have', () => {
    expect(failure(topicOf(writeCall))).toBe('has no ts block')
  })

  it.each([
    ['ct_', `const A = 'ct_${ID}'`],
    ['fld_', `const A = 'fld_${ID}' // the first field`],
  ])('refuses a %s value with no comment', (_prefix, line) => {
    expect(failure(topicOf(writeCall, fence('ts', line)))).toBe(`has an ID with no comment of its call: ${line}`)
  })

  it('refuses a line with two IDs', () => {
    const line = `const A = ['ct_${ID}', 'fld_${ID}'] // componentType of call 1`
    expect(failure(topicOf(writeCall, fence('ts', line)))).toBe(`has two or more IDs on one line: ${line}`)
  })
})
