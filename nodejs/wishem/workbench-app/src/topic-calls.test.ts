// @vitest-environment node
import { readGuideTopic } from '@thrashplay/wishem-agent'
import { beforeAll, describe, expect, it } from 'vitest'
import { runCalls, type ToolCall } from '../scripts/call-tools.js'
import { topicCalls, TopicCallsError } from '../scripts/topic-calls.js'

const SERVICE = 'http://127.0.0.1:1234/v2/create-image-pixen'
const ID = '00000000-0000-4000-8000-000000000001'

const fence = (language: string, text: string) => `\`\`\`${language}\n${text}\n\`\`\`\n`

const topicOf = (calls: unknown, code = '') => `# T\n\n## The calls\n\n${fence('json', JSON.stringify(calls))}\n${code}`

const placeholder = (language: string, heading: string) => `<the ${language} block of the section: ${heading}>`

const section = (heading: string, body: string) => `## ${heading}\n\n${body}\n`

const writeCall = [{ tool: 'writeScript', arguments: { code: placeholder('ts', 'The script') } }]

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

  it('gives 11 calls in their order', () => {
    expect(calls.map(({ tool, arguments: args }) => [tool, args.target, args.label ?? args.name])).toEqual([
      ['addComponentType', 'product', 'Image'],
      ['addComponentType', 'workbench', 'Image'],
      ['addComponentType', 'workbench', 'Generation'],
      ['addComponentType', 'workbench', 'Latest'],
      ['addComponentType', 'workbench', 'Generator'],
      ['writeScript', 'workbench', 'Generator'],
      ['writeView', 'workbench', 'Generator'],
      ['writeScript', 'workbench', 'Latest'],
      ['addEntity', 'workbench', undefined],
      ['addEntity', 'workbench', undefined],
      ['writeView', 'workbench', 'Latest'],
    ])
  })

  it('gives a reference for each placeholder, also in a key', () => {
    const text = JSON.stringify(calls.map((call) => ({ ...call.arguments, code: undefined })))
    expect(text).not.toContain(' of call ')
    expect(calls[4]?.arguments.fields).toContainEqual({
      label: 'outputs',
      type: 'asset-list',
      requires: '$3.componentType',
    })
    expect(calls[5]?.arguments.sidecar).toEqual({ componentType: '$5.componentType', secrets: ['pixellab'] })
    expect(calls[6]?.arguments.sidecar).toEqual({ componentType: '$5.componentType' })
    expect(calls[7]?.arguments.sidecar).toEqual({ componentType: '$4.componentType' })
    expect(calls[8]?.arguments.components).toEqual([{ type: '$4.componentType', fields: {} }])
    expect(calls[9]?.arguments.components).toEqual([
      {
        type: '$5.componentType',
        fields: {
          '$5.fields.0': 'a small red fox',
          '$5.fields.1': SERVICE,
          '$5.fields.2': 64,
          '$5.fields.3': 64,
          '$5.fields.4': true,
          '$5.fields.5': 4,
          '$5.fields.6': 'all',
          '$5.fields.7': '$9.components.0',
        },
      },
    ])
  })

  it('gives the block of the named section with a reference in place of each ID', () => {
    const script = calls[5]?.arguments.code as string
    const view = calls[6]?.arguments.code as string
    const select = calls[7]?.arguments.code as string
    expect(script).toContain('generate: task(')
    expect(script).toContain("const IMAGE_BYTES = '{{$2.fields.0}}' // fields.0 of call 2")
    expect(script).toContain("const SEED = '{{$3.fields.4}}' // fields.4 of call 3")
    expect(view).toContain('export default Generator')
    expect(view).toContain("const IMAGE = '{{$2.componentType}}' // componentType of call 2")
    expect(select).toContain('changed: task(')
    expect(select).not.toContain('generate: task(')
    expect(select).toContain("const PRODUCT_IMAGE = '{{$1.componentType}}' // componentType of call 1")
    expect(script + view + select).not.toMatch(/(ct|fld)_[0-9a-f-]{36}/)
  })

  it('gives code that holds the IDs of the results when the calls run', async () => {
    const sent: Record<string, unknown>[] = []
    await runCalls(
      calls,
      (_tool, args) => {
        const n = String(sent.push(args))
        const fields = Array.from({ length: 11 }, (_, index) => `fld_${n}_${String(index)}`)
        const structured = { componentType: `ct_${n}`, fields, components: [`c_${n}`] }
        return Promise.resolve({ isError: false, text: '', structured })
      },
      () => undefined,
    )

    expect(sent).toHaveLength(11)
    expect(sent[5]?.code).toContain("const IMAGE = 'ct_2' // componentType of call 2")
    expect(sent[6]?.code).toContain("const IMAGE_BYTES = 'fld_2_0' // fields.0 of call 2")
    expect(sent[7]?.code).toContain("const PRODUCT_IMAGE = 'ct_1' // componentType of call 1")
    expect([5, 6, 7].map((index) => String(sent[index]?.code)).join('')).not.toContain('{{$')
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

  it.each(['ts', 'tsx'])('refuses a %s placeholder of a section that the topic does not have', (language) => {
    const calls = [{ tool: 'writeScript', arguments: { code: placeholder(language, 'The view') } }]
    expect(failure(topicOf(calls, section('The script', fence(language, 'a'))))).toBe(
      `has no ${language} block in the section "The view"`,
    )
  })

  it('refuses a section with no block of the language, also when a later section has one', () => {
    const code = section('The script', fence('tsx', 'a')) + section('Other', fence('ts', 'b'))
    expect(failure(topicOf(writeCall, code))).toBe('has no ts block in the section "The script"')
  })

  it('gives the first block of the language in the named section', () => {
    const code =
      section('Other', fence('ts', 'a')) +
      section('The script', fence('tsx', 'b') + fence('ts', 'c') + fence('ts', 'd'))
    expect(topicCalls(topicOf(writeCall, code), SERVICE)[0]?.arguments.code).toBe('c\n')
  })

  it('keeps a text that names no section', () => {
    const calls = [{ tool: 'writeScript', arguments: { code: '<the ts block of this topic>' } }]
    expect(topicCalls(topicOf(calls, fence('ts', 'a')), SERVICE)).toEqual(calls)
  })

  it.each([
    ['ct_', `const A = 'ct_${ID}'`],
    ['fld_', `const A = 'fld_${ID}' // the first field`],
  ])('refuses a %s value with no comment', (_prefix, line) => {
    expect(failure(topicOf(writeCall, section('The script', fence('ts', line))))).toBe(
      `has an ID with no comment of its call: ${line}`,
    )
  })

  it('refuses a line with two IDs', () => {
    const line = `const A = ['ct_${ID}', 'fld_${ID}'] // componentType of call 1`
    expect(failure(topicOf(writeCall, section('The script', fence('ts', line))))).toBe(
      `has two or more IDs on one line: ${line}`,
    )
  })
})
