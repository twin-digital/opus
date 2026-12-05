import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { FIELD_TYPES } from '@thrashplay/wishem-core'
import { SCRIPT_EVENTS } from '@thrashplay/wishem-scripts'
import { beforeAll, describe, expect, it } from 'vitest'
import { GUIDE_FOLDER, listGuideTopics } from './guide.js'
import { TOOL_NAMES } from './mcp.js'
import { addAssetSchema, addEntitySchema, putImageSchema, replySchema } from './tools/schemas.js'
import { blocksOf } from '../tests/markdown-blocks.js'

const TOPICS = ['assets', 'model-contract', 'renderers', 'script-api', 'sidecars', 'view-api', 'workbench-and-product']

const texts = new Map<string, string>()

beforeAll(async () => {
  for (const topic of TOPICS) {
    texts.set(topic, await readFile(join(GUIDE_FOLDER, `${topic}.md`), 'utf8'))
  }
})

const text = (topic: string): string => texts.get(topic) ?? ''

describe('the first guide topics', () => {
  it('are the seven topics of the specification, in their order', async () => {
    const topics = await listGuideTopics()
    expect(topics.map((topic) => topic.name)).toEqual(TOPICS)
  })

  it('each have a title and a summary', async () => {
    for (const topic of await listGuideTopics()) {
      expect(topic.title, topic.name).not.toBe(topic.name)
      expect(topic.title.length, topic.name).toBeGreaterThan(0)
      expect(topic.summary.length, topic.name).toBeGreaterThan(20)
    }
  })

  it('each model literal in an example has assets', () => {
    for (const topic of TOPICS) {
      for (const block of blocksOf(text(topic))) {
        if (/definitions\s*:|"definitions"/.test(block.text)) {
          expect(block.text, `${topic}:${block.line}`).toMatch(/assets\s*:|"assets"/)
        }
      }
    }
  })

  it('each ts and tsx example is a whole module', () => {
    for (const topic of TOPICS) {
      for (const block of blocksOf(text(topic))) {
        if (block.language === 'ts' || block.language === 'tsx') {
          expect(block.text, `${topic}:${block.line}`).toMatch(/^(import|export) /m)
        }
      }
    }
  })
})

describe('script-api', () => {
  it('has one row in the event table for each script event, and no other row', () => {
    const rows = text('script-api')
      .split('\n')
      .filter((line) => line.startsWith('|'))
    const header = rows.findIndex((line) => /^\|\s*Event\s*\|/.test(line))
    expect(header).toBeGreaterThanOrEqual(0)
    const events = rows
      .slice(header + 2)
      .map((line) => /^\|\s*`([^`]+)`/.exec(line)?.[1])
      .filter((event) => event !== undefined)
    expect(events).toEqual([...SCRIPT_EVENTS])
  })

  it('gives the events that each change tool causes', () => {
    const body = text('script-api')
    for (const tool of [
      'addComponentType',
      'addField',
      'addEntity',
      'addComponent',
      'removeEntity',
      'removeComponent',
      'removeField',
      'setField',
      'clearField',
      'setEnabled',
      'addAsset',
      'removeAsset',
    ]) {
      expect(TOOL_NAMES).toContain(tool)
      expect(body, tool).toContain(`\`${tool}\``)
    }
  })

  it('gives the rule for a component that gets a different type, the faults, and the assets', () => {
    const body = text('script-api')
    expect(body).toMatch(/different (component )?type/)
    expect(body).toContain('update/start')
    expect(body).toMatch(/fault/i)
    expect(body).toMatch(/pause/i)
    expect(body).toMatch(/asset/)
  })
})

describe('script-api: live values', () => {
  it('says that the four change tools keep the live values', () => {
    const body = text('script-api')
    expect(body).toContain(
      '**Live values.** `addComponentType`, `addField`, `addComponent`, and `removeComponent` keep the live values of a running product, also of a paused one.',
    )
    expect(body).not.toContain('replace its model with the authored model')
  })

  it('does not point the item of addComponentType and addField to "Live values"', () => {
    const item = text('script-api')
      .split('\n')
      .find((line) => line.startsWith('- `addComponentType` and `addField`'))
    expect(item).toBeDefined()
    expect(item).not.toContain('See "Live values" below.')
  })
})

const TELL_VERB =
  /\b(warn|tell|ask|confirm|notify|inform|alert|remind|mention|say|flag|announce|advise|heads-up|check with|let\b.*\bknow|give\b.*\bnotice|prompt|request|consult|show|report)/i
const CHANGE_TOOLS = /\b(addComponentType|addField|addComponent|removeComponent)\b/
// Existing sentences about errors and checks; none is about live values.
const TELL_ALLOWED = [
  'Tell the designer that code is correct only when the check has no problem.',
  'Tell the designer to select a different component, or to repair the target, and then to press Resume.',
  'Say a fault to the designer in plain words.',
]

describe('script-api: live values rules', () => {
  const paragraph = (): string =>
    text('script-api')
      .split('\n')
      .find((line) => line.startsWith('**Live values.**')) ?? ''

  it('has no sentence that tells or asks the designer, or names a tool with the designer', () => {
    const sentences = text('script-api')
      .split(/(?<=[.!?:])\s+|\n/)
      .filter((sentence) => /\b(designer|user|person)s?\b/i.test(sentence))
      .filter((sentence) => TELL_VERB.test(sentence) || (/designer/i.test(sentence) && CHANGE_TOOLS.test(sentence)))
      .filter((sentence) => !TELL_ALLOWED.includes(sentence))
    expect(sentences).toEqual([])
  })

  it('gives the value of a removed, a new, and a retyped field or component', () => {
    const body = paragraph()
    expect(body).toContain('A removed field or component loses its value.')
    expect(body).toContain('A new field or component gets its authored value, or no value.')
    expect(body).toContain('A field with a new type gets its authored value, or no value.')
  })
})

describe('script-api: a write through a reference', () => {
  it('gives ref, through, the reserved name, the order, and the errors', () => {
    const body = text('script-api')
    expect(body).toContain("ref('target')")
    expect(body).toContain('through')
    expect(body).toMatch(/reserved name/)
    expect(body).toMatch(/sends no `changed`/)
    expect(body).toMatch(/product construct[^.]*fault/)
    expect(body).toMatch(/workbench[^.]*refuses the input/)
  })

  it('has a ts example of a handler that reads ref and returns through', () => {
    const blocks = blocksOf(text('script-api')).filter((block) => block.language === 'ts')
    expect(blocks.some((block) => block.text.includes("ref('target')") && block.text.includes('through:'))).toBe(true)
  })
})

describe('model-contract', () => {
  it('names each field type, accept, requires, and the assets', () => {
    const body = text('model-contract')
    for (const type of FIELD_TYPES) {
      expect(body, type).toContain(`\`${type}\``)
    }
    expect(body).toContain('`accept`')
    expect(body).toContain('`requires`')
    expect(body).toContain('`assets`')
  })

  it('says that an asset is not live and that no script gets an event for it', () => {
    const body = text('model-contract')
    expect(body).toMatch(/not live/)
    expect(body).toMatch(/no script gets an event/i)
  })
})

describe('script-api: assets', () => {
  it('says that addAsset, removeAsset, and a change of an asset component send no event', () => {
    expect(text('script-api')).toMatch(
      /`addAsset`, `removeAsset`, and a change of a component of an asset: no event, because an asset is not live/,
    )
  })
})

describe('model-contract: addComponent', () => {
  it('does not say that addComponent adds a component only to an entity', () => {
    expect(text('model-contract')).not.toMatch(/addComponent` adds a component only to an entity/)
    expect(text('model-contract')).toMatch(/`addComponent`[^.]*entity or to an asset/)
  })
})

describe('assets', () => {
  it('names the collection, the field types, the layers, and the two forms', () => {
    const body = text('assets')
    for (const word of [
      '`assets`',
      '`bytes`',
      '`asset`',
      '`putImage`',
      '`pixels`',
      '`svg`',
      '`palette`',
      '`rows`',
      '`scale`',
    ]) {
      expect(body, word).toContain(word)
    }
    expect(body).toMatch(/bytes hold only the data/i)
    expect(body).toMatch(/asset holds the settings of each use/i)
    expect(body).toMatch(/hash/)
    expect(body).toMatch(/ID of an asset/)
    expect(body).toMatch(/PixiJS and Godot draw no SVG/)
    expect(body).toMatch(/sprite[^.]*`pixels`/)
  })

  it('has a json example with putImage, addAsset, and addEntity in that order', () => {
    const block = blocksOf(text('assets')).find((candidate) => candidate.language === 'json')
    expect(block).toBeDefined()
    const calls = JSON.parse(block?.text ?? '[]') as { tool: string; arguments: unknown }[]
    expect(calls.map((call) => call.tool)).toEqual(['putImage', 'addAsset', 'addEntity'])
  })

  it('has calls that pass the schema of each tool once the placeholders have fitting values', () => {
    const block = blocksOf(text('assets')).find((candidate) => candidate.language === 'json')
    const calls = JSON.parse(block?.text ?? '[]') as { tool: string; arguments: unknown }[]
    const schemas = { putImage: putImageSchema, addAsset: addAssetSchema, addEntity: addEntitySchema }
    const fill = (value: unknown): unknown => {
      if (typeof value === 'string' && /^<.*>$/.test(value)) {
        return value.includes('hash') ? `sha256-${'0'.repeat(64)}` : `x_${'1'.repeat(8)}`
      }
      if (Array.isArray(value)) {
        return value.map(fill)
      }
      if (value !== null && typeof value === 'object') {
        return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, fill(item)]))
      }
      return value
    }
    expect(calls.length).toBe(3)
    for (const call of calls) {
      const schema = schemas[call.tool as keyof typeof schemas]
      expect(schema, call.tool).toBeDefined()
      const result = schema.safeParse(fill(call.arguments))
      expect(result.success, `${call.tool}: ${JSON.stringify(result.error?.issues)}`).toBe(true)
    }
  })
})

describe('assets field names', () => {
  it('names the real field labels of the sample product', async () => {
    const dir = new URL('../../sample-product/model/definitions/', import.meta.url)
    interface Definition {
      label: string
      fields: { label: string; type: string }[]
    }
    const files = (await readdir(dir)).filter((file) => file.endsWith('.json'))
    const types = await Promise.all(
      files.map(async (file) => JSON.parse(await readFile(new URL(file, dir), 'utf8')) as Definition),
    )
    const labelOf = (type: string, fieldType: string) =>
      types.find((candidate) => candidate.label === type)?.fields.find((field) => field.type === fieldType)?.label
    const body = text('assets')
    expect(body).toContain(`<ID of the ${labelOf('Image', 'bytes') ?? '?'} field of Image>`)
    expect(body).toContain(`<ID of the ${labelOf('Sprite', 'asset') ?? '?'} field of Sprite>`)
  })
})

describe('workbench-and-product', () => {
  it('says that product is "game" and workbench is "workbench"', () => {
    const body = text('workbench-and-product')
    expect(body).toMatch(/`product`[^.\n]*"game"/)
    expect(body).toMatch(/`workbench`[^.\n]*"workbench"/)
  })

  it('names the write tools, and says that a write is live and that one undo restores the code', () => {
    const body = text('workbench-and-product')
    expect(body).toContain('`writeScript`')
    expect(body).toContain('`writeView`')
    expect(body).toMatch(/A write is live\. One undo of the wish restores the code\./)
    expect(body).toContain('A view of the installed workbench cannot be written.')
  })

  it('says to call reply after the last change and again after a later change', () => {
    const body = text('workbench-and-product')
    expect(body).toMatch(/Call `reply` after your last change/)
    expect(body).toMatch(/A change after the call of `reply` needs a new call/)
  })

  it('has one json example of reply that the schema accepts', () => {
    const blocks = blocksOf(text('workbench-and-product')).filter((block) => block.language === 'json')
    const replies = blocks.filter((block) => block.text.includes('"assumptions"'))
    expect(replies).toHaveLength(1)
    expect(replySchema.safeParse(JSON.parse(replies[0]?.text ?? '')).success).toBe(true)
  })

  it('gives the lines of the context of a wish and the form of the selection', () => {
    const body = text('workbench-and-product')
    expect(body).toContain('The place of the wish:')
    expect(body).toContain('The selection:')
    expect(body).toContain('The last turns:')
    expect(body).toContain('`product:e_7b1c2d3e-4f50-4a61-8b72-9c83d4e5f607`')
    expect(body).toMatch(/Use the target of a selected item for a change of that entity/)
  })
})
