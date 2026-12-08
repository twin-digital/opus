import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { GUIDE_FOLDER } from './guide.js'
import { addComponentTypeSchema, addEntitySchema } from './tools/schemas.js'
import { blocksOf } from '../tests/markdown-blocks.js'

interface Call {
  readonly tool: string
  readonly arguments: {
    readonly target?: string
    readonly label?: string
    readonly code?: string
    readonly wish?: string
    readonly sidecar?: { readonly componentType?: string; readonly secrets?: readonly string[] }
  }
}

let body = ''

beforeAll(async () => {
  body = await readFile(join(GUIDE_FOLDER, 'generators.md'), 'utf8')
})

const sectionOf = (title: string): string => {
  const start = body.indexOf(`\n## ${title}\n`)
  expect(start, title).toBeGreaterThanOrEqual(0)
  const end = body.indexOf('\n## ', start + 1)
  return body.slice(start, end === -1 ? undefined : end)
}

const calls = (): Call[] => {
  const blocks = blocksOf(sectionOf('The calls')).filter((block) => block.language === 'json')
  expect(blocks).toHaveLength(1)
  return JSON.parse(blocks[0]?.text ?? '[]') as Call[]
}

const callOf = (tool: string): Call['arguments'] => calls().find((call) => call.tool === tool)?.arguments ?? {}

describe('the topic generators', () => {
  it('has its title and its sections in order', () => {
    expect(body.startsWith('# Generators\n')).toBe(true)
    expect([...body.matchAll(/^## (.+)$/gm)].map((match) => match[1])).toEqual([
      'The pattern',
      'The types',
      'The calls',
      'The script',
      'The view',
      'The wish argument',
      'A change of a generator',
    ])
  })

  it('refers to the topics pixellab and tasks', () => {
    expect(body).toContain('the topic `pixellab`')
    expect(body).toContain('the topic `tasks`')
  })
})

describe('the pattern of a generator', () => {
  it('names the parts of the pattern', () => {
    const pattern = sectionOf('The pattern')
    for (const word of ['`outputs`', '`picked`', '`target`', '`Generation`', '`newAssets`', '`product: true`']) {
      expect(pattern, word).toContain(word)
    }
    expect(pattern).toContain('`through`')
    expect(pattern).toContain('the secret `pixellab`')
    expect(pattern).toContain('a workbench asset with an image component and a Generation component')
  })

  it('says that each candidate is kept, that a generation gives one result, and what the push writes', () => {
    const pattern = sectionOf('The pattern')
    expect(pattern).toContain('Each candidate is kept.')
    expect(pattern).toContain('One generation gives one result.')
    expect(pattern).toContain('The bytes have no provenance.')
    expect(pattern).toMatch(/write of the hash into the image component of a candidate[^.]*is the provenance/)
    expect(pattern).toContain('each other field of the image component that the target has with the same name and type')
    expect(pattern).toMatch(/seed[^.]*when the service gives one/)
  })

  it('says when the service is called', () => {
    const pattern = sectionOf('The pattern')
    expect(pattern).toContain('Only the task `generate` calls the service.')
    expect(pattern).toContain('A rewind and a replay never call it.')
    expect(pattern).toMatch(/change of the prompt or of a setting makes the generator out of date/)
    expect(pattern).toContain('The product does not refer to the generator.')
  })
})

describe('the calls of the topic generators', () => {
  it('have the tools in their order, and the secret of the script', () => {
    expect(calls().map((call) => call.tool)).toEqual([
      'addComponentType',
      'addComponentType',
      'addComponentType',
      'addComponentType',
      'writeScript',
      'writeView',
      'addEntity',
    ])
    const types = calls().slice(0, 4)
    expect(types.map((call) => [call.arguments.target, call.arguments.label])).toEqual([
      ['product', 'Image'],
      ['workbench', 'Image'],
      ['workbench', 'Generation'],
      ['workbench', 'Generator'],
    ])
    expect(callOf('writeScript').sidecar?.secrets).toEqual(['pixellab'])
  })

  it('give each code as a placeholder that names a block of the topic', () => {
    expect(callOf('writeScript').code).toBe('<the ts block of this topic>')
    expect(callOf('writeView').code).toBe('<the tsx block of this topic>')
    for (const language of ['ts', 'tsx']) {
      const blocks = blocksOf(body).filter((block) => block.language === language)
      expect(blocks, language).toHaveLength(1)
    }
  })

  it('take each value of an earlier result from a call before it', () => {
    calls().forEach((call, index) => {
      for (const [, number] of JSON.stringify(call).matchAll(/<[\w.]+ of call (\d+)>/g)) {
        expect(Number(number), `call ${index + 1}`).toBeLessThanOrEqual(index)
      }
    })
  })

  it('have arguments that the schemas of the tools take', () => {
    for (const call of calls()) {
      if (call.tool === 'addComponentType') {
        expect(addComponentTypeSchema.safeParse(call.arguments).error).toBeUndefined()
      } else if (call.tool === 'addEntity') {
        expect(addEntitySchema.safeParse(call.arguments).error).toBeUndefined()
      }
    }
  })

  it('give a wish of 1 to 20000 characters, and no wish from the panel of the type', () => {
    const wish = callOf('writeScript').wish ?? ''
    expect(wish.length).toBeGreaterThan(0)
    expect(wish.length).toBeLessThanOrEqual(20_000)
    expect(sectionOf('The wish argument')).toContain('A wish from the panel of the type `Generator` gives no `wish`.')
  })
})

describe('the IDs of the code of the topic generators', () => {
  it.each(['ts', 'tsx'])('each have the comment of their source in the %s block', (language) => {
    const code = blocksOf(body).find((block) => block.language === language)?.text ?? ''
    const lines = code.split('\n').filter((line) => /\b(ct|fld)_[0-9a-f-]{36}/.test(line))
    expect(lines.length).toBeGreaterThan(0)
    for (const line of lines) {
      const match = /^const \w+ = '(ct|fld)_[0-9a-f-]{36}' \/\/ (componentType|fields\.\d+) of call (\d+)$/.exec(line)
      expect(match, line).not.toBeNull()
      expect(match?.[2] === 'componentType', line).toBe(match?.[1] === 'ct')
      expect(calls()[Number(match?.[3]) - 1]?.tool, line).toBe('addComponentType')
    }
  })
})
