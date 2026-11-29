import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { FIELD_TYPES } from '@thrashplay/wishem-core'
import { SCRIPT_EVENTS } from '@thrashplay/wishem-scripts'
import { beforeAll, describe, expect, it } from 'vitest'
import { GUIDE_FOLDER, listGuideTopics } from './guide.js'
import { TOOL_NAMES } from './mcp.js'
import { blocksOf } from '../tests/markdown-blocks.js'

const TOPICS = ['model-contract', 'renderers', 'script-api', 'sidecars', 'view-api', 'workbench-and-product']

const texts = new Map<string, string>()

beforeAll(async () => {
  for (const topic of TOPICS) {
    texts.set(topic, await readFile(join(GUIDE_FOLDER, `${topic}.md`), 'utf8'))
  }
})

const text = (topic: string): string => texts.get(topic) ?? ''

describe('the first guide topics', () => {
  it('are the six topics of the specification, in their order', async () => {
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

describe('workbench-and-product', () => {
  it('says that product is "game" and workbench is "workbench"', () => {
    const body = text('workbench-and-product')
    expect(body).toMatch(/`product`[^.\n]*"game"/)
    expect(body).toMatch(/`workbench`[^.\n]*"workbench"/)
  })
})
