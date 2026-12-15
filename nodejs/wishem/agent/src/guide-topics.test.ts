import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { FIELD_TYPES, validateModel } from '@thrashplay/wishem-core'
import {
  DEFAULT_DEAD_ZONE,
  GAMEPAD_BUTTONS,
  inputMapProblems,
  KEY_NAMES,
} from '@thrashplay/wishem-renderer-react/input-map'
import { STANDARD_FIELDS } from '@thrashplay/wishem-image-pipeline/stage-types'
import { EVENT_VALUE_LIMITS, RESERVED_NOTES, SCRIPT_EVENTS } from '@thrashplay/wishem-scripts'
import { beforeAll, describe, expect, it } from 'vitest'
import { GLOBAL_FETCH_PROBLEM } from './check/check-program.js'
import { GUIDE_FOLDER, listGuideTopics } from './guide.js'
import { TOOL_NAMES } from './mcp.js'
import { connect, startFixture } from './test-support.js'
import { newWishId } from './wish-id.js'
import {
  addAssetSchema,
  addEntitySchema,
  addImageAssetSchema,
  addStageSchema,
  addStageTypeSchema,
  deriveStageTypeSchema,
  moveStageSchema,
  putImageSchema,
  readPipelineSchema,
  replySchema,
  runStageSchema,
  selectOutputSchema,
  setReferencesSchema,
  setResultSchema,
  setStageSchema,
  stageArgsSchema,
  stopStageSchema,
  writeScriptSchema,
  writeViewSchema,
} from './tools/schemas.js'
import { blocksOf } from '../tests/markdown-blocks.js'
import { readSystemPrompt } from './system-prompt.js'

const TOPICS = [
  'assets',
  'generators',
  'image-filters',
  'image-pipeline',
  'model-contract',
  'packages',
  'pixellab',
  'renderers',
  'script-api',
  'sidecars',
  'stage-types',
  'tasks',
  'view-api',
  'workbench-and-product',
]

const texts = new Map<string, string>()

beforeAll(async () => {
  for (const topic of TOPICS) {
    texts.set(topic, await readFile(join(GUIDE_FOLDER, `${topic}.md`), 'utf8'))
  }
})

const text = (topic: string): string => texts.get(topic) ?? ''

describe('the first guide topics', () => {
  it('are the topics of the specification, in their order', async () => {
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

const LIVE_VALUES =
  '**Live values.** `addComponentType`, `addField`, `addComponent`, and `removeComponent` keep the live values of a running product, also of a paused one. A removed field or component loses its value. A new field or component gets its authored value, or no value. A field with a new `type`, `accept`, or `requires` gets its authored value, or no value. No tool gives a new order of entities or components, or a new type for a component that keeps its ID. Such a change sets each live value back to its authored value.'

const REMOVED_SENTENCES = [
  'These tools make the product construct replace its model with the authored model: `addComponentType`, `addField`, `addComponent`, and `removeComponent`.',
  'Each live value in the running product then goes back to its authored value.',
  'For example, a count that a script raised to 5 goes back to the authored 0.',
  'Real runs showed this for each of the four tools.',
  'Before you call one of the four tools on a running product, tell the designer that the live values will go back to their authored values.',
  'See "Live values" below.',
  '`addEntity`, `setField`, `clearField`, and `setEnabled` keep the live values of the other components.',
  '`addComponentType`, `addField`, `addComponent`, and `removeComponent` set the live values of a running product back to their authored values. Tell the designer before you call one of them.',
]

describe('script-api: live values', () => {
  it('holds the paragraph "Live values"', () => {
    expect(text('script-api')).toContain(LIVE_VALUES)
  })

  it.each(REMOVED_SENTENCES)('does not hold the sentence %s', (sentence) => {
    expect(text('script-api')).not.toContain(sentence)
  })

  it('does not hold the sentence in the system prompt', async () => {
    const prompt = await readSystemPrompt()
    for (const sentence of REMOVED_SENTENCES) {
      expect(prompt).not.toContain(sentence)
    }
  })

  it('does not point the item of addComponentType and addField to "Live values"', () => {
    const item = text('script-api')
      .split('\n')
      .find((line) => line.startsWith('- `addComponentType` and `addField`'))
    expect(item).toBeDefined()
    expect(item).not.toContain('See "Live values" below.')
  })
})

describe('script-api: a new script in a running product', () => {
  it('says that the component gets reload and not start, and that playTest does not show it', () => {
    const body = text('script-api')
    expect(body).toContain('the component gets `reload` and never `start`')
    expect(body).toContain('A `playTest` runs a new construct, which sends `start`, so it does not show this case.')
    expect(body).toContain('Do not set a value only in `start`')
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

describe('image-pipeline', () => {
  const SCHEMAS = {
    readPipeline: readPipelineSchema,
    addImageAsset: addImageAssetSchema,
    addStage: addStageSchema,
    removeStage: stageArgsSchema,
    moveStage: moveStageSchema,
    setStage: setStageSchema,
    runStage: runStageSchema,
    stopStage: stopStageSchema,
    selectOutput: selectOutputSchema,
    setResult: setResultSchema,
    keepOutput: stageArgsSchema,
    setReferences: setReferencesSchema,
  }

  const calls = () =>
    blocksOf(text('image-pipeline'))
      .filter((block) => block.language === 'json')
      .flatMap((block) => JSON.parse(block.text) as { tool: string; arguments: unknown }[])

  it('The list of topics: has a description of one line', async () => {
    const topic = (await listGuideTopics()).find(({ name }) => name === 'image-pipeline')
    expect(topic?.summary).toBeDefined()
    expect(topic?.summary).not.toContain('\n')
  })

  it('The terms: gives each term of the pipeline', () => {
    const body = text('image-pipeline')
    const terms = [
      'pipeline',
      'pipeline component',
      'stage',
      'stage type',
      'active picture',
      'label',
      'source hash',
      'out of date',
      'costs money',
    ]
    for (const term of terms) {
      expect(body, term).toContain(`**${term}**`)
    }
    expect(body).toContain('Do not change the picture of an image asset with `setField` on the asset.')
  })

  it('says what the reconciler does with a picture that changes outside its pipeline', () => {
    const body = text('image-pipeline')
    expect(body).toContain('changes outside its pipeline')
    expect(body).toContain('exactly one `File` stage')
    expect(body).toContain('writes the result of the pipeline again')
  })

  it('No automatic and no manual stage: holds no term of the two kinds, and no result stage', () => {
    for (const term of [/result stage/i, /automatic/i, /manual/i]) {
      expect(text('image-pipeline')).not.toMatch(term)
    }
  })

  it('says that runStage asks the designer before a run that costs money', () => {
    expect(text('image-pipeline')).toContain('`runStage` asks the designer before a run that costs money.')
  })

  it('The tool keepOutput: says that it starts no run, and when to call it', () => {
    expect(text('image-pipeline')).toContain(
      '`keepOutput` starts no run. Call it only when the wish asks to keep the output of a stage.',
    )
  })

  it('says that no tool changes a type of Wishem', () => {
    expect(text('image-pipeline')).toContain('No tool changes a type of Wishem.')
  })

  it('The example calls: has one call of each tool of the pipeline, and each passes its schema', () => {
    expect([...new Set(calls().map(({ tool }) => tool))].sort()).toEqual(Object.keys(SCHEMAS).sort())
    for (const call of calls()) {
      const result = SCHEMAS[call.tool as keyof typeof SCHEMAS].strict().safeParse(call.arguments)
      expect(result.success, `${call.tool}: ${JSON.stringify(result.error?.issues)}`).toBe(true)
    }
  })

  it('The stage Generate: gives its settings, the values of a run, and the price in readPipeline', () => {
    const body = text('image-pipeline')
    expect(body).toContain('## The stage Generate')
    for (const setting of ['prompt', 'width', 'height', 'count', 'references', 'transparent', 'service']) {
      expect(body, setting).toContain(`\`${setting}\``)
    }
    for (const part of [
      '`refine`',
      '`instructions`',
      '`add`',
      '`price`',
      '`spent`',
      '`cost`',
      '`pixellab`',
      'The stage type `Asset`',
    ]) {
      expect(body, part).toContain(part)
    }
    expect(body).toMatch(/`readPipeline`[^.]*`cost`/)
  })

  it('The tool setReferences: gives the two kinds of reference and the kept item', () => {
    const body = text('image-pipeline')
    expect(body).toContain('`setReferences`')
    expect(body).toMatch(/follows[^.]*asset/)
    expect(body).toMatch(/`picture`[^.]*fixed/)
    expect(body).toMatch(/`keep`/)
    const kinds = calls()
      .filter(({ tool }) => tool === 'setReferences')
      .flatMap(({ arguments: args }) => (args as { references: object[] }).references)
    expect(kinds.some((item) => 'asset' in item)).toBe(true)
    expect(kinds.some((item) => 'picture' in item)).toBe(true)
  })

  it('The example of a refine: calls runStage with refine and instructions', () => {
    const refine = calls().find(
      ({ tool, arguments: args }) =>
        tool === 'runStage' && typeof (args as { values?: { refine?: unknown } }).values?.refine === 'string',
    )
    expect(refine).toBeDefined()
    expect((refine?.arguments as { values: Record<string, unknown> }).values).toHaveProperty('instructions')
  })

  it('says that runStage asks the designer before a paid run, with the price, and that each run asks', () => {
    const body = text('image-pipeline')
    expect(body).toContain('`runStage` asks the designer before a run that costs money. The question gives the price.')
    expect(body).toContain('Each run asks.')
  })

  it('has a pointer from the topic assets', () => {
    expect(text('assets')).toContain('the topic `image-pipeline`')
    expect(text('assets')).toContain('the pipeline component')
  })
})

describe('stage-types', () => {
  const SCHEMAS = {
    addStageType: addStageTypeSchema,
    writeScript: writeScriptSchema,
    writeView: writeViewSchema,
    deriveStageType: deriveStageTypeSchema,
  }

  const calls = () =>
    blocksOf(text('stage-types'))
      .filter((block) => block.language === 'json')
      .flatMap((block) => JSON.parse(block.text) as { tool: string; arguments: Record<string, unknown> }[])

  it('The list of topics: has a description of one line', async () => {
    const topic = (await listGuideTopics()).find(({ name }) => name === 'stage-types')
    expect(topic?.summary).toBeDefined()
    expect(topic?.summary).not.toContain('\n')
  })

  it('has a call of each tool that makes a stage type, and each call passes its schema', () => {
    expect([...new Set(calls().map(({ tool }) => tool))].sort()).toEqual(Object.keys(SCHEMAS).sort())
    for (const call of calls()) {
      expect(TOOL_NAMES).toContain(call.tool)
      const result = SCHEMAS[call.tool as keyof typeof SCHEMAS].strict().safeParse(call.arguments)
      expect(result.success, `${call.tool}: ${JSON.stringify(result.error?.issues)}`).toBe(true)
    }
    const write = calls().find(({ tool }) => tool === 'writeScript')?.arguments
    expect(write).toMatchObject({ target: 'workbench', name: 'Flip', sidecar: { stage: { each: true } } })
  })

  /**
   * The text of the topic from the line `start` to the line that starts with `end`.
   */
  const part = (start: string, end: string): string => {
    const body = text('stage-types')
    const from = body.indexOf(`\n${start}\n`)
    const to = body.indexOf(`\n${end}`, from + start.length + 2)
    expect(from, start).toBeGreaterThan(-1)
    expect(to, end).toBeGreaterThan(from)
    return body.slice(from, to)
  }

  it('gives stage(), its request, and its context', () => {
    const body = text('stage-types')
    expect(body).toContain('`stage()`')
    for (const word of ['input', 'settings', 'values', 'runs', 'run', 'add']) {
      expect(body, word).toContain(`- \`${word}\`:`)
    }
    const context = part('The context:', '`make` gives')
    for (const word of ['bytes', 'png', 'fetch', 'secrets', 'signal', 'progress', 'ref', 'self']) {
      expect(context, word).toContain(`\`${word}\``)
    }
  })

  it('gives each standard field and each reserved note', () => {
    const body = text('stage-types')
    for (const { name, type } of STANDARD_FIELDS) {
      expect(body, name).toMatch(new RegExp(`^\\| \`${name}\` +\\| \`${type}\` +\\|`, 'm'))
    }
    const notes = part('## The reserved notes', '## ')
    for (const note of RESERVED_NOTES) {
      expect(notes, note).toContain(`\`${note}\``)
    }
  })

  it('says when a stage runs, and that no stage has an automatic or a manual kind', () => {
    const body = text('stage-types')
    expect(body).toContain('source hash')
    expect(body).toContain('A stage has no automatic kind and no manual kind.')
  })

  it('says what makes a stage cost money, and that only a person starts its run', () => {
    const body = text('stage-types')
    expect(body).toContain('A stage costs money when its script has a secret.')
    expect(body).toContain('`sidecar.secrets`')
    expect(body).toContain('`cost`')
    expect(body).toContain('only an action of a person starts its run')
  })

  it('gives how to declare the name of a secret for stage()', () => {
    const paid = part('## A stage that costs money', '## ')
    expect(paid).toContain('the third type parameter of `stage()`')
    const example = blocksOf(paid).find((block) => block.language === 'ts')?.text ?? ''
    expect(example).toContain("stage<Settings, Record<string, never>, 'upscaler'>(")
    expect(example).toContain('secrets.upscaler')
  })

  it('says which refusals of addStageType are for a setting and which for the label of the type', () => {
    expect(text('stage-types')).toContain(
      '`addStageType` refuses a setting with the label of a standard field. It also refuses the `label` of the type when a component type of the workbench has that label, and the `label` `Result`.',
    )
  })

  it('names stage as a value that a script imports, also in the topics script-api and tasks', () => {
    expect(text('script-api')).toContain('the values `task` and `stage` of `@thrashplay/wishem-scripts`')
    expect(text('tasks')).toContain(
      '`task` and `stage` are the values that a script imports from `@thrashplay/wishem-scripts`.',
    )
  })

  it('gives each, the reason of a dropped picture, and the pictures that failed', () => {
    const body = text('stage-types')
    expect(body).toContain('`each`')
    expect(body).toContain('the note `dropped`')
    expect(body).toContain('`failed`')
  })

  it('gives the view and the derived stage type', () => {
    const body = text('stage-types')
    expect(body).toContain('`writeView`')
    expect(body).toContain('`stage.from`')
    expect(body).toContain('`Pipeline` is not a stage type')
  })

  it('has a pointer from the topic image-pipeline', () => {
    expect(text('image-pipeline')).toContain('the topic `stage-types`')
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
    expect(body).toMatch(/asset holds settings that are true in each use/i)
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

describe('assets: the files of the designer', () => {
  it('says that the import accepts only PNG, and that an audio file cannot be imported', () => {
    const body = text('assets')
    expect(body).toContain('The import of the workbench accepts only PNG files.')
    expect(body).toContain('An audio file cannot be imported.')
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

describe('packages', () => {
  it('names the tools, the two sides, the answers, the limit, and the result fields', () => {
    const body = text('packages')
    for (const word of [
      '`addPackage`',
      '`removePackage`',
      '`product`',
      '`workbench`',
      '**Allow**',
      '**Deny**',
      '10 minutes',
      '`entryPoints`',
      '`typesText`',
      '`pending`',
      '@types/',
      '`unchanged`',
    ]) {
      expect(body, word).toContain(word)
    }
  })

  it('says what a script imports, how to repeat a pending call, and what the request shows', () => {
    const body = text('packages')
    expect(body).toMatch(/A script imports only the packages of its side/)
    expect(body).toMatch(/call `addPackage` again with the same input/i)
    expect(body).toMatch(/request shows only the install script of the package itself/)
    expect(body).toMatch(/`addPackage` with the same range[^.]*package that the side has/)
  })

  it('says that a script cannot import a package with no types, and that an added package had the Allow of the designer', () => {
    const body = text('packages')
    expect(body).toContain('a script cannot import the package')
    expect(body).toContain('suggest a package that has types')
    expect(body).toContain('A result with no `unchanged` means that the designer selected **Allow**.')
  })

  it('says that a removal can break a script, and to change the scripts in the same wish', () => {
    const body = text('packages')
    expect(body).toMatch(/`warnings`/)
    expect(body).toMatch(/same wish/)
  })

  it('has two ts examples, each a fixture package block', () => {
    const blocks = blocksOf(text('packages')).filter((block) => block.language === 'ts')
    expect(blocks).toHaveLength(2)
    for (const block of blocks) {
      expect(block.text.split('\n')[0]).toBe('// fixture package')
    }
  })

  it('points to the topic in script-api', () => {
    expect(text('script-api')).toContain('the topic `packages`')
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

  it('has the section `The files of the project` with the two tools and the rule', () => {
    const body = text('workbench-and-product')
    expect(body).toContain('## The files of the project')
    const section = body.split('## The files of the project')[1]?.split(/\n## /)[0] ?? ''
    expect(section).toContain('`listProjectFiles`')
    expect(section).toContain('`readProjectFile`')
    expect(section).toContain(
      'When the wish names a file of the project, read it with `readProjectFile` before you use its content. Do not guess the content.',
    )
  })

  it('says that the project file tools write nothing and which files they refuse', () => {
    const body = text('workbench-and-product')
    const section = body.split('## The files of the project')[1]?.split(/\n## /)[0] ?? ''
    expect(section).toContain('write nothing')
    expect(section).toContain('a path outside the project folder')
    expect(section).toContain('a file that can hold a secret')
    expect(section).toContain('a file that git ignores')
  })

  it('says which tool reads which file, and to read the model with `query`', () => {
    const body = text('workbench-and-product')
    const section = body.split('## The files of the project')[1]?.split(/\n## /)[0] ?? ''
    expect(section).toContain('`readScript`')
    expect(section).toContain('`readView`')
    expect(section).toContain('`query`')
    expect(section).toContain('not the tool for code of the model')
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

  it('says what the place of the panel of a component type means, and that writeScript stores the wish', () => {
    const body = text('workbench-and-product')
    expect(body).toContain('The place of the wish: the panel of the component type <ID> of the <target>.')
    expect(body).toMatch(/The text of the wish is the stored wish of that type/)
    expect(body).toMatch(/`wish` with `by: "designer"`/)
    expect(body).toMatch(/Call `writeScript` for that script, also when the code does not change/)
    expect(body).toMatch(/For a type with no script, call `writeScript` with a new script/)
    expect(body).toMatch(/Give no argument `wish` in this place/)
  })

  it('says that the reply of a wish from the panel tags the stored wish also when no code changes', () => {
    const body = text('workbench-and-product')
    expect(body).toMatch(/the reply of a wish from the panel tags that change, also when `writeScript` changes no code/)
    expect(body).toMatch(/"game" for the target `product` and "workbench" for the target `workbench`/)
  })

  it('says that the argument wish replaces the stored wish of the agent in a wish from the wish box', () => {
    const body = text('workbench-and-product')
    expect(body).toMatch(
      /give the argument `wish` of `writeScript` or `editScript` for each script that you write or edit for a component type/,
    )
    expect(body).toMatch(/it replaces the earlier stored wish of the agent/)
    expect(body).toMatch(/the status of the script is `Hand-written`/)
    expect(body).toMatch(/stays in agreement with that wish in a wish from the wish box/)
    expect(body).toMatch(/say in the reply that the stored wish of that type no longer agrees/)
  })

  it('adds no code example to the panel sections', () => {
    const body = text('workbench-and-product')
    const section = body.slice(
      body.indexOf('## The panel of a component type'),
      body.indexOf('## The context of a wish'),
    )
    expect(section).not.toContain('```')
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

describe('the tools that remove code', () => {
  it.each(['script-api', 'view-api', 'workbench-and-product'])('%s names removeScript and removeView', (topic) => {
    expect(text(topic)).toContain('`removeScript`')
    expect(text(topic)).toContain('`removeView`')
  })

  it('workbench-and-product says that one undo brings a removed script or view back', () => {
    expect(text('workbench-and-product')).toContain(
      '`removeScript` and `removeView` remove a script or a view of the target. One undo of the wish brings it back. A view of the installed workbench cannot be removed.',
    )
  })
})

describe('sidecars', () => {
  it('shows a script sidecar with wish and wishCode that parses', () => {
    const blocks = blocksOf(text('sidecars')).filter((block) => block.language === 'json')
    const script = blocks
      .map((block) => JSON.parse(block.text) as Record<string, unknown>)
      .find((item) => 'wish' in item)
    expect(script).toMatchObject({
      wish: { by: 'designer' },
      wishCode: expect.stringMatching(/^fnv1a64-[0-9a-f]{16}$/),
    })
  })

  it('says that the agent declares secrets with writeScript, that [] removes them, and that a write keeps them', () => {
    const item = text('sidecars')
      .split('\n')
      .find((line) => line.startsWith('- `secrets`'))
    expect(item).toContain('`sidecar.secrets` of `writeScript`')
    expect(item).toContain('`[]`')
    expect(item).toMatch(/with no `secrets` keeps the names/)
  })

  it('says that a write sets wishCode, and that the agent never changes a wish of the designer', () => {
    const body = text('sidecars')
    expect(body).toMatch(/`wishCode`: .*A write sets it/)
    expect(body).toMatch(/A stored wish with `by: "designer"` is never changed by the agent/)
  })
})

describe('asset-list in the guide', () => {
  it('the topic assets names asset-list and says that each model has assets', () => {
    const body = text('assets')
    expect(body).toContain('`asset-list`')
    expect(body).toMatch(/model of the workbench and the model of the product each have `assets`/)
    expect(body).toMatch(/value names only an asset of its own model/)
  })

  it('the table of the type of a prop in view-api has a row for each field type', () => {
    const body = text('view-api')
    for (const type of FIELD_TYPES) {
      expect(body, type).toMatch(new RegExp(`^\\| \`${type}\` +\\|`, 'm'))
    }
    expect(body).toMatch(/^\| `asset-list` +\| `readonly string\[\] \\\| undefined`/m)
  })

  it('model-contract gives requires of asset-list and the empty list', () => {
    const body = text('model-contract')
    expect(body).toMatch(/`asset-list`[^.]*`requires`|`requires`[^.]*`asset-list`/)
    expect(body).toMatch(/`asset-list` value of `\[\]`/)
  })

  it('model-contract names the count of the field types', () => {
    const words = [
      'zero',
      'one',
      'two',
      'three',
      'four',
      'five',
      'six',
      'seven',
      'eight',
      'nine',
      'ten',
      'eleven',
      'twelve',
    ]
    expect(text('model-contract')).toContain(`A field has one of ${words[FIELD_TYPES.length]} types.`)
  })

  it('model-contract says that asset-list has requires', () => {
    expect(text('model-contract')).toMatch(/An `asset` field and an `asset-list` field can have `requires`\./)
    expect(text('model-contract')).toMatch(
      /Only an `asset` field, an `asset-list` field, a `component` field, and a `component-list` field have `requires`\./,
    )
  })

  it('script-api and renderers say what an asset-list prop gives', () => {
    expect(text('script-api')).toMatch(/An `asset` field gives the ID, and an `asset-list` field gives a list of IDs/)
    expect(text('renderers')).toMatch(/The prop of an `asset-list` field is the list of IDs/)
  })
})

describe('renderers: the status of a task', () => {
  it('names the tools of a task in the row of pixi', () => {
    const row = /^\| `pixi` .*$/m.exec(text('renderers'))?.[0] ?? ''
    for (const member of ['`task`', '`stopTask()`', '`taskOf(component)`']) {
      expect(row, member).toContain(member)
    }
  })

  it('says in the section of Godot that a Godot view gets no status of a task', () => {
    const section =
      text('renderers')
        .split(/^## /m)
        .find((part) => part.startsWith('Godot')) ?? ''
    expect(section).toContain('A Godot view gets no status of a task.')
  })
})

describe('image-list in the guide', () => {
  it('model-contract has one row for each field type, and the row image-list names the item keys', () => {
    const body = text('model-contract')
    for (const type of FIELD_TYPES) {
      expect(body, type).toMatch(new RegExp(`^\\| \`${type}\` +\\|`, 'm'))
    }
    const row = /^\| `image-list` .*$/m.exec(body)?.[0] ?? ''
    expect(row).toContain('`image`')
    expect(row).toContain('`candidate`')
    expect(row).toContain('`notes`')
  })

  it('the table of view-api gives a list of strings in the row component-list', () => {
    expect(text('view-api')).toMatch(/^\| `component-list` +\| `readonly string\[\] \\\| undefined`/m)
  })

  it('script-api says that a component-list prop is a list of IDs, and that ref and through do not take it', () => {
    expect(text('script-api')).toContain('A `component-list` field gives a list of component IDs.')
    expect(text('script-api')).toContain('`ref` and `through` do not take a `component-list` prop.')
  })

  it('the table of view-api gives the list type of the items in the row image-list', () => {
    expect(text('view-api')).toMatch(/^\| `image-list` +\| `readonly \{.*notes.*\}\[\] \\\| undefined`/m)
  })

  it('assets gives the item form, notes that can be empty, and add-reference', () => {
    const body = text('assets')
    expect(body).toContain('{ "image": "sha256-…", "candidate": "a_…", "notes": { "changed": 12 } }')
    expect(body).toMatch(/`notes` is required and can be `\{\}`/)
    expect(body).toMatch(/`add-reference` does not apply to a list of images/)
    expect(body).toMatch(/item image has no asset file/)
    expect(body).toMatch(/`candidate`[^.]*use/)
  })

  it('The topic assets names clear', () => {
    const body = text('assets')
    const at = body.indexOf('## Remove an asset')
    expect(at).toBeGreaterThan(-1)
    const section = body.slice(at).split(/\n## /)[0] ?? ''
    for (const word of ['clear: true', '`asset`', '`asset-list`', '`candidate`']) {
      expect(section, word).toContain(word)
    }
  })

  it('script-api says that a written list replaces the list and that a list cannot go into a bytes field', () => {
    const body = text('script-api')
    expect(body).toMatch(/replaces the whole list of the target/)
    expect(body).toContain('It does not read the list of the target with `ref`.')
    expect(body).not.toContain("ref('target')?.images")
    expect(body).toMatch(/select step/)
    expect(body).toMatch(/`bytes` field/)
    const blocks = blocksOf(body).filter((block) => block.language === 'ts')
    expect(blocks.some((block) => block.text.includes('push') && block.text.includes('through:'))).toBe(true)
  })

  it('view-api gives the limit of a long list in the rules of a view', () => {
    const section =
      text('view-api')
        .split(/^## /m)
        .find((part) => part.startsWith('The rules of a view')) ?? ''
    const lines = section.split('\n').filter((line) => line.includes('`image-list`'))
    expect(lines).toHaveLength(1)
    const [line] = lines
    expect(line).toContain('`asset-list`')
    expect(line).toContain('the last 8 items')
    expect(line).toContain('the newest last')
    expect(line).toContain('`8 of <count> shown`')
    expect(line).toContain('`Show all <count>`')
    expect(line).toContain('`Show the last 8`')
  })
})

describe('tasks', () => {
  it('names the handler, the options, the context, and the writes', () => {
    const body = text('tasks')
    for (const word of [
      '`task`',
      '`timeLimit`',
      '`bytes.put`',
      '`bytes.get`',
      '`signal`',
      '`progress`',
      '`through`',
      "import { task } from '@thrashplay/wishem-scripts'",
    ]) {
      expect(body, word).toContain(word)
    }
    expect(body).toMatch(/1 to 3600 seconds/)
    expect(body).toMatch(/default is 120/)
    expect(body).toMatch(/A task has no other way to change the model/)
    expect(body).toContain('`changed`')
    expect(body).toContain('enters a cycle')
    expect(body).not.toMatch(/same rules as for a handler/)
  })

  it('gives the four statuses, the texts of an end, and the rules of a run', () => {
    const body = text('tasks')
    for (const word of ['`working`', '`idle`', '`failed`', '`interrupted`', '`start`', '`time/advance`']) {
      expect(body, word).toContain(word)
    }
    expect(body).toContain('The task was stopped.')
    expect(body).toContain('The task did not end in <n> seconds.')
    expect(body).toContain('One task runs for each component at a time.')
    expect(body).toContain('A rewind and a replay run no task again.')
  })

  it('names secrets, writeScript, Needs a key, and the field Key of <name>', () => {
    const body = text('tasks')
    for (const word of ['`secrets`', '`writeScript`', '`sidecar.secrets`', 'Needs a key', 'Key of <name>']) {
      expect(body, word).toContain(word)
    }
  })

  it('names each item of the secrets of a task, with no text that says a part comes later', () => {
    const body = text('tasks')
    for (const word of [
      '## The secrets of a task',
      'See "The secrets of a task".',
      '`secrets`',
      '`writeScript`',
      'Needs a key',
      'Key of <name>',
      '`context.secrets`',
      '`Handlers`',
      '`Secrets`',
      'The secret "<name>" is not in the secret store.',
      'The task result holds the value of the secret "<name>". The result is refused.',
      '`[secret <name>]`',
      'Base64, a split, or a change of case',
      'The record, the joined state, and the files of the project hold no value of a key.',
      'The guard does not check a request.',
      '`WISHEM_SECRETS_FILE`',
      '`README.txt`',
    ]) {
      expect(body, word).toContain(word)
    }
    for (const word of ['comes with #1272', 'not documented', 'The secrets of a script', 'fake-key']) {
      expect(body, word).not.toContain(word)
    }
  })

  it('says how a task reads a secret, with the errors of the store', () => {
    const body = text('tasks')
    for (const word of [
      "`context.secrets['fake-image']`",
      '`Handlers`',
      'The secret "<name>" is not in the secret store.',
      'The secret "<name>" has no usable value.',
      'the path of the store file',
      '`wishem start` and a product build use the store of the user who runs them',
    ]) {
      expect(body, word).toContain(word)
    }
    expect(body).not.toContain('#1272')
    expect(body).not.toContain('fake-key')
  })

  it('gives the secret guard and its limits', () => {
    const body = text('tasks')
    for (const word of [
      'The task result holds the value of the secret "<name>". The result is refused.',
      'The put holds the value of the secret "<name>". The put is refused.',
      'The get holds the value of the secret "<name>". The get is refused.',
      '`[secret <name>]`',
      'the exact text of a key, its URL-encoded text, and its JSON-escaped text. It finds no other form.',
      'can send a value away',
      'On Node.js 24 the permission model does not limit the network.',
      '`--allow-net`',
      'each name of the store',
      'raw `run` message',
      '#1356',
    ]) {
      expect(body, word).toContain(word)
    }
  })

  it('gives the fetch of the context, TaskFetch, and the problem of a global fetch', () => {
    const body = text('tasks')
    for (const word of [
      '- `fetch`:',
      '`task(async (props, { fetch }) => ...)`',
      'A script has no global `fetch`. The check refuses it',
      '`globalThis.fetch`',
      GLOBAL_FETCH_PROBLEM,
      '`TaskFetch`',
      'The task ended, so it cannot use the network.',
    ]) {
      expect(body, word).toContain(word)
    }
    expect(body).not.toContain('The check does not refuse')
  })

  it('gives what a global fetch does in each host, as the reason of the rule', () => {
    const body = text('tasks')
    expect(body).toContain('The rule has this reason.')
    expect(body).toContain('`ERR_ACCESS_DENIED`')
    expect(body).toContain('the script <name> has an asynchronous error')
    expect(body).toMatch(/workbench[^.]*Node\.js 26[^.]*`ERR_ACCESS_DENIED`/)
    expect(body).toMatch(/product construct[^.]*Node\.js 25 or later[^.]*Node\.js 24[^.]*request goes out/)
    expect(body).toMatch(/the record does not hold it, and a replay sends it again/)
    expect(body).toMatch(/top-level `await fetch\(\.\.\.\)` runs at each load/)
  })

  it('decodes base64 with atob and says not to use fromBase64, toBase64, or Temporal', () => {
    const body = text('tasks')
    expect(body).toMatch(/Do not use `Uint8Array\.fromBase64`, `toBase64`, or `Temporal`/)
    const examples = blocksOf(body).filter((block) => block.language === 'ts')
    expect(examples[0]?.text).toContain('atob(')
    expect(examples[0]?.text).toMatch(/async \(\{ description, service \}, \{[^}]*\bfetch\b[^}]*\}\)/)
    expect(examples[0]?.text).toContain('await fetch(')
    expect(examples[0]?.text).toContain('authorization: `Bearer ${secrets.pixellab}`')
    expect(examples[0]?.text).toContain('image.base64.slice(')
    expect(examples[0]?.text).toContain('return { image:')
  })

  it('names the sidecar and the props of the example', () => {
    const body = text('tasks')
    const start = body.indexOf('\n## Example\n')
    const intro = body.slice(start, body.indexOf('```ts', start))
    for (const word of ['"secrets": ["pixellab"]', '`description`', '`service`', '`image`', '`bytes`']) {
      expect(intro, word).toContain(word)
    }
  })
})

const sectionOf = (body: string, title: string): string =>
  body.split(/^## /m).find((part) => part.startsWith(`${title}\n`)) ?? ''

/**
 * The warning of `validateModel` for a component that refers to itself, with placeholders for its values.
 */
const cycleWarningForm = (): string => {
  const type = 'ct_aaaaaaaa-0000-4000-8000-000000000001'
  const field = 'fld_aaaaaaaa-0000-4000-8000-000000000002'
  const component = 'c_cccccccc-0000-4000-8000-000000000003'
  const result = validateModel({
    definitions: [{ id: type, label: 'Step', fields: [{ id: field, label: 'next', type: 'component' }] }],
    entities: [
      {
        id: 'e_eeeeeeee-0000-4000-8000-000000000004',
        components: [{ id: component, type, fields: { [field]: component } }],
      },
    ],
    assets: [],
  })
  const message = result.ok ? (result.warnings[0]?.message ?? '') : ''
  return message
    .replace(/^.* refers to the component/, '<thing> refers to the component')
    .replace(component, '<via>')
    .replace(/cycle: .*$/, 'cycle: <cycle>')
}

describe('tasks: the status in a view', () => {
  const section = () => sectionOf(text('tasks'), 'The status in a view')

  it('names the members of a view, TaskStatus, outOfDate, the file, and view-api, with no code block', () => {
    for (const word of [
      '`wishem.task`',
      '`wishem.stopTask()`',
      '`wishem.taskOf(component)`',
      '`TaskStatus` of `@thrashplay/wishem-ui`',
      '`outOfDate`',
      '`.wishem/tasks.json`',
      'the topic `view-api`',
    ]) {
      expect(section(), word).toContain(word)
    }
    expect(section()).not.toContain('```')
  })

  it('says what makes a component out of date, and where the fact stays', () => {
    expect(section()).toMatch(/successful result records the props that it was made from/)
    expect(section()).toMatch(/change of one of these props[^.]*out of date[^.]*until the next successful result/)
    expect(section()).toMatch(/again has the value that the result was made from/)
    expect(section()).toMatch(/run that fails keeps/)
    expect(section()).toMatch(/workbench keeps[^\n]*across a restart/)
    expect(section()).toMatch(/product construct starts with no status/)
  })
})

describe('tasks: a chain of tasks', () => {
  const section = () => sectionOf(text('tasks'), 'A chain of tasks')

  it('holds no text that says that the chain text comes later', () => {
    for (const word of ['except one', '#1358', 'The full text of a chain of tasks comes']) {
      expect(text('tasks'), word).not.toContain(word)
    }
  })

  it('names changed, path, cycle, the error of a cycle, and the pending marks', () => {
    for (const word of [
      '`changed`',
      '`path`',
      '`cycle`',
      'The write through the reference "<prop>" enters a cycle: <cycle>.',
      'pending mark',
    ]) {
      expect(section(), word).toContain(word)
    }
  })

  it('holds the warning of the validation in the words of validateModel', () => {
    const warning = cycleWarningForm()
    expect(warning).toBe('<thing> refers to the component "<via>", and the component references make a cycle: <cycle>')
    expect(section()).toContain(warning)
    expect(section()).toContain('It is not an error')
  })

  it('gives the rules of a chain', () => {
    expect(section()).toMatch(/component of the task gets no `changed` from its own result/)
    expect(section()).toMatch(/write `through` of a pure handler sends no `changed`/)
    expect(section()).toMatch(/Only a write that changes a field of a component on the path enters a cycle\./)
    expect(section()).toMatch(
      /ends with a result, an error, a write problem, or a cycle, the first pending mark starts/,
    )
    expect(section()).toMatch(/keeps `cycle`/)
    expect(section()).toMatch(/Two paths to one component run it two times\./)
    expect(section()).toMatch(/A chain has no depth limit/)
  })

  it('says what empties the pending marks', () => {
    expect(section()).toMatch(
      /A stop, an interrupt, and a fault that the construct holds when the result comes empty the pending marks/,
    )
    expect(section()).toMatch(/rewind that ends the run also drops them/)
    expect(section()).toMatch(
      /fault that a handler of a target makes in the same input also empties `pending`[^.]*`idle`, not `failed`/,
    )
  })

  it('gives the clear of a field with undefined and the two errors of null', () => {
    const body = text('tasks')
    expect(body).toContain(
      'A value `undefined` of an own prop, or of a name of `through`, in a task result clears the field, as in the result of a pure handler. This holds also through a reference.',
    )
    expect(body).toContain('A `null` at these places fails the task with')
    expect(body).toContain('`The value of the prop "<name>" is not a prop value.`')
    expect(body).toContain('`The value of "through.<prop>.<name>" is not a prop value.`')
  })

  it('gives the differences of the writes of a task as one list', () => {
    const writes = sectionOf(text('tasks'), 'The writes of a task')
    const items = writes.split('\n').filter((line) => line.startsWith('- '))
    expect(items).toHaveLength(4)
    expect(items[0]).toContain('sends `changed` to its target')
    expect(items[1]).toContain('can enter a cycle')
    expect(items[2]).toContain('makes no fault, and the time does not pause')
    expect(items[3]).toContain('`newAssets`')
  })
})

describe('view-api: the values of a custom event', () => {
  it('gives wishem.send(name, values) with each limit of EVENT_VALUE_LIMITS', () => {
    const line =
      text('view-api')
        .split('\n')
        .find((candidate) => candidate.startsWith('- `wishem.send(name, values)`')) ?? ''
    const { keys, keyLength, textLength, maxBytes } = EVENT_VALUE_LIMITS
    expect(line).toContain(`at most ${keys} values`)
    expect(line).toContain(`at most ${keyLength} characters`)
    expect(line).toContain(`text of at most ${textLength} characters`)
    expect(line).toContain(`at most ${maxBytes} bytes`)
  })

  it('has a tsx example that sends move with x and y', () => {
    const blocks = blocksOf(text('view-api')).filter((block) => block.language === 'tsx')
    expect(blocks.some((block) => block.text.includes("wishem.send('move', { x, y })"))).toBe(true)
  })

  it('says to send one event with values, and only when a value changes', () => {
    const body = text('view-api')
    expect(body).toContain('Send one event with values, and not one event name for each value.')
    expect(body).toContain('Send an event only when a value changes')
  })
})

describe('script-api: the values of a custom event', () => {
  it('has a ts example of a handler move that checks x and writes moveX', () => {
    expect(text('script-api')).toContain('`context.event.values`')
    const blocks = blocksOf(text('script-api')).filter((block) => block.language === 'ts')
    const example = blocks.find((block) => block.text.includes('context.event.values'))?.text ?? ''
    expect(example).toContain('move: (_props, context) =>')
    expect(example).toContain("typeof x === 'number'")
    expect(example).toContain('moveX: x')
  })
})

describe('the system prompt: the values of a custom event', () => {
  it('says that an input with a value uses wishem.send(name, values) and context.event.values', async () => {
    const prompt = await readSystemPrompt()
    expect(prompt).toContain('`wishem.send(name, values)`')
    expect(prompt).toContain('`context.event.values`')
  })
})

describe('script-api: the exception of a task', () => {
  const paragraph = () =>
    text('script-api')
      .split('\n')
      .find((line) => line.includes('A handler is synchronous.')) ?? ''

  it('names task() and the topic tasks in the paragraph of the synchronous handler', () => {
    expect(paragraph()).toContain('`task()`')
    expect(paragraph()).toContain('the topic `tasks`')
  })

  it('says that the check refuses a global fetch, and that a helper gets TaskFetch', () => {
    const body = paragraph()
    expect(body).toContain('A script has no global `fetch`. The check refuses it')
    expect(body).toContain(GLOBAL_FETCH_PROBLEM)
    expect(body).toContain('`TaskFetch`')
    expect(body).not.toContain('Code that is not a task can call `fetch`')
  })
})

describe('tasks: new assets', () => {
  const REFUSAL =
    'The new asset <id> cannot go into the product: only a task of a workbench with a product can do this.'
  const between = (body: string, from: string, to: string): string => {
    const start = body.indexOf(from)
    expect(start, from).toBeGreaterThanOrEqual(0)
    const end = body.indexOf(to, start + from.length)
    expect(end, to).toBeGreaterThan(start)
    return body.slice(start, end)
  }
  const section = (): string => {
    const body = text('tasks')
    const start = body.indexOf('\n## New assets\n')
    expect(start).toBeGreaterThan(body.indexOf('\n## Example\n'))
    return body.slice(start)
  }

  it('gives newId in the context and newAssets in the writes', () => {
    const body = text('tasks')
    expect(between(body, '## The context of a task', '## The writes of a task')).toContain('- `newId`:')
    expect(between(body, '## The writes of a task', 'differ from')).toContain('`newAssets`')
  })

  it('names newAssets in the list of the differences', () => {
    const list = between(text('tasks'), 'differ from the writes of a pure handler:', 'When a write breaks a rule')
    expect(list).toContain('`newAssets`')
  })

  it('gives the form, product: true, the order, the refusals, and the replay in the last section', () => {
    const body = section()
    expect(body.slice(1)).not.toContain('\n## ')
    for (const word of [
      '`{ id, product?, enabled?, components }`',
      '`{ id, type, enabled?, fields }`',
      '`product: true`',
      '`newId`',
      'The new assets apply first, in the order of the list, then the own props, and then `through`.',
      'no write of the result applies',
      'The value of "newAssets" is not a list.',
      'The item <index> of "newAssets" is not an asset: it needs a string "id" and a list "components".',
      'The component <index> of the new asset <id> needs a string "id", a string "type", and an object "fields".',
      'The ID <id> of a new asset or component is already in use.',
      REFUSAL,
      'add the same assets with the same IDs',
    ]) {
      expect(body, word).toContain(word)
    }
  })

  it('has one ts example that adds a candidate and a product asset', () => {
    const examples = blocksOf(section()).filter((block) => block.language === 'ts')
    expect(examples).toHaveLength(1)
    for (const word of [
      'newAssets: [candidate, product]',
      'product: true',
      "newId('asset')",
      'outputs: [',
      'picked: candidate.id',
      'target: ',
      'through: { target: { bytes: hash } }',
    ]) {
      expect(examples[0]?.text, word).toContain(word)
    }
  })
})

describe('script-api: the reserved key newAssets', () => {
  it('names through and newAssets in one item, with the fault and the topic tasks', () => {
    const item = text('script-api')
      .split('\n')
      .find((line) => line.startsWith('- ') && line.includes('reserved name'))
    expect(item).toContain('`through`')
    expect(item).toContain('`newAssets`')
    expect(item).toContain('The key "newAssets" is only for the result of a task.')
    expect(item).toContain('the topic `tasks`')
  })
})

describe('sidecars: the input map', () => {
  const section = () => sectionOf(text('sidecars'), 'The input map')
  const example = () =>
    JSON.parse(blocksOf(section()).find((block) => block.text.includes('"actions"'))?.text ?? 'null') as {
      actions: Record<string, object>
    } | null

  it('has an example with a direction and a button that passes the rules of an input map', () => {
    const actions = Object.values(example()?.actions ?? {})
    expect(actions.some((action) => 'direction' in action)).toBe(true)
    expect(actions.some((action) => 'button' in action)).toBe(true)
    expect(inputMapProblems(example())).toEqual([])
  })

  it('gives the file name, the keys of the object, the kinds with their values, and the tools', () => {
    for (const word of [
      '`views/<Name>.input.json`',
      '`componentType`',
      '`event`',
      '`actions`',
      '`button`',
      '`axis`',
      '`negative`',
      '`positive`',
      '`direction`',
      '`<action>X`',
      '`<action>Y`',
      '`Math.SQRT1_2`',
      '`readInputMap`',
      '`checkInputMap`',
      '`writeInputMap`',
    ]) {
      expect(section(), word).toContain(word)
    }
  })

  it('names each valid key name, with ranges for the letters and the digits', () => {
    for (const [first, last] of [
      ['KeyA', 'KeyZ'],
      ['Digit0', 'Digit9'],
      ['Numpad0', 'Numpad9'],
    ]) {
      expect(section(), first).toContain([first, last].map((key) => '`' + key + '`').join(' to '))
    }
    for (const key of [...KEY_NAMES].filter((name) => !/^(Key[A-Z]|Digit\d|Numpad\d)$/.test(name))) {
      expect(section(), key).toContain('`' + key + '`')
    }
    expect(section()).toContain('`KeyW` is the key W on a US keyboard')
  })

  it('gives the keys that are not valid and the limits', () => {
    const { keys, keyLength } = EVENT_VALUE_LIMITS
    expect(section()).toContain('`Tab`')
    expect(section()).toContain('`Escape`')
    expect(section()).toContain('at most ' + String(keys) + ' values')
    expect(section()).toContain('at most ' + String(keyLength) + ' characters')
  })

  it('gives one map for each component type, each enabled component, and what to do for a second map', () => {
    expect(section()).toContain('A component type has at most one input map.')
    expect(section()).toContain('each enabled component of the component type')
    expect(section()).toContain('`already has the input map`')
    expect(section()).toContain('ask the designer to remove the other file')
  })

  it('says that the default export of the script is an object literal', () => {
    expect(section()).toContain('Write the default export of the script as an object literal.')
  })

  it('says that each event has each value, and gives the send step of playTest', () => {
    expect(section()).toContain('The keyboard sends each value of the map in each event.')
    expect(section()).toContain(
      '{ "send": { "component": "<component ID>", "name": "player-input", "values": { "moveX": 1, "moveY": 0, "sword": false } } }',
    )
  })
})

describe('sidecars: the gamepad sources', () => {
  const section = () => sectionOf(text('sidecars'), 'The input map')
  const example = () =>
    JSON.parse(blocksOf(section()).find((block) => block.text.includes('"gamepad"'))?.text ?? 'null') as {
      actions: Record<string, { gamepad?: object }>
    } | null

  it('has an example with gamepad sources for a direction and a button that passes the rules', () => {
    const actions = Object.values(example()?.actions ?? {})
    expect(actions.some((action) => 'direction' in action && action.gamepad !== undefined)).toBe(true)
    expect(actions.some((action) => 'button' in action && action.gamepad !== undefined)).toBe(true)
    expect(inputMapProblems(example())).toEqual([])
  })

  it('gives each button name, the default dead zone, and the value gamepad', () => {
    for (const name of GAMEPAD_BUTTONS) {
      expect(section(), name).toContain('`' + name + '`')
    }
    expect(section()).toContain('`' + String(DEFAULT_DEAD_ZONE) + '`')
    expect(section()).toContain('`gamepad`')
  })

  it('gives the labels, the sticks, the dead zone, the steps, the order, and the rules', () => {
    for (const word of [
      'Xbox',
      'PlayStation',
      '`LeftX`',
      '`RightY`',
      '`deadZone`',
      '`stick`',
      '`buttons`',
      '1/8',
      'keys, then gamepad buttons, then the stick',
      'The whole vector of a direction comes from one source.',
      'The button "A" is not a valid button name.',
      'The action name `gamepad` is the name of the gamepad value.',
      'A browser gives a gamepad to the page only after the player presses a button of it.',
      'No `Controller ready`: open the console. A gamepad with no standard mapping is not read.',
    ]) {
      expect(section(), word).toContain(word)
    }
  })

  it('gives the send step with a gamepad', () => {
    expect(section()).toContain(
      '{ "send": { "component": "<component ID>", "name": "player-input", "values": { "moveX": 0.5, "moveY": 0, "sword": false, "gamepad": true } } }',
    )
  })
})

describe('view-api: the keys of the player', () => {
  it('puts the keys into an input map of the topic sidecars', () => {
    const section = sectionOf(text('view-api'), 'A player input')
    expect(section).toContain('input map')
    expect(section).toContain('`sidecars`')
    expect(section).toContain('A view does not read keys for a player input.')
  })

  it('has no example that reads a key', () => {
    for (const block of blocksOf(text('view-api'))) {
      expect(block.text, String(block.line)).not.toMatch(/onKey|KeyboardEvent|'key(down|up)'/)
    }
  })

  it('has an example with buttons that sends at each pointer event', () => {
    const example = blocksOf(text('view-api')).find((block) => block.text.includes("wishem.send('move', { x, y })"))
    for (const word of ['<button', 'onPointerDown', 'onPointerUp', 'onPointerLeave']) {
      expect(example?.text, word).toContain(word)
    }
  })
})

describe('view-api: the tab of a workbench tool', () => {
  it('gives the tab of a tool, its Name field, the other entities, the scroll, and the hidden panel', () => {
    const section = sectionOf(text('view-api'), 'The tab of a workbench tool')
    for (const sentence of [
      'The page shows each top-level entity of the workbench that draws a view in its own tab.',
      'A tool is one top-level entity.',
      'Give the entity of a tool a `Name` field with the name of the tool.',
      'Put the other entities of the tool under that entity through `reference` fields and `reference-list` fields of its view.',
      'The panel of a tool can be as tall as it needs, because its tab scrolls.',
      'While its tab is not selected, a panel is hidden, and a view that measures itself gets 0 pixels.',
      'The entity of the app bar has no tab.',
    ]) {
      expect(section, sentence).toContain(sentence)
    }
  })
})

const NO_IMAGE = 'No image to select: the list has no image that is not dropped.'

describe('image-filters', () => {
  it('has the title and the sections in their order', () => {
    expect(text('image-filters').startsWith('# Image filters\n')).toBe(true)
    expect([...text('image-filters').matchAll(/^## (.+)$/gm)].map((match) => match[1])).toEqual([
      'A step',
      'The items',
      'The push chain',
      'eachImage',
      'The background',
      'PNG files',
      'A repair step',
      'A measure step',
      'A select step',
      'A fit step',
    ])
  })

  it('names the parts of a chain', () => {
    for (const name of ['eachImage', 'dropped', 'candidate', 'changed', 'target', 'fast-png', 'addPackage']) {
      expect(text('image-filters'), name).toContain(name)
    }
    expect(text('image-filters')).toContain('topic `tasks`')
    expect(text('image-filters')).toContain('See the topic `generators`.')
  })

  it('gives a step and its items', () => {
    const step = sectionOf(text('image-filters'), 'A step')
    for (const word of ['workbench', 'task on `changed`', '`image-list`', '`component`', 'requirement']) {
      expect(step, word).toContain(word)
    }
    for (const form of ['**repair**', '**measure**', '**select**']) {
      expect(step, form).toContain(form)
    }
    const items = sectionOf(text('image-filters'), 'The items')
    expect(items).toContain('{ image, candidate?, notes }')
    expect(items).toContain('`dropped`')
    expect(items).toContain('keeps `candidate`')
  })

  it('gives the push chain, its runs, and a cycle', () => {
    const chain = sectionOf(text('image-filters'), 'The push chain')
    for (const word of ['generator', '`target`', '`bytes`', '`changed`', 'option field', 'equal', 'warning']) {
      expect(chain, word).toContain(word)
    }
    expect(chain).toContain('A list cannot go into a field of one image.')
    expect(chain).toContain('The write through the reference "target" enters a cycle: <cycle>.')
  })

  it.each([
    'eachImage(items, fn, options?)',
    'The function of eachImage gave a value that is not an object.',
    'The image of a result of eachImage is not a Uint8Array.',
    'The drop of a result of eachImage is not a text.',
    'A result of eachImage gives image or drop, not both.',
    'The note "dropped" is reserved. Give drop to drop an image.',
    'The note "<name>" of a result of eachImage is not a string, a number, or a boolean.',
    'The bytes of the image <hash> are not in the store.',
    'The task was stopped.',
    'ended (eachImage: <run> run, <cached> from the cache)',
    'task process',
    'replay',
    'restart',
    '`fn` must not read `ref`, the event values, a secret, the clock, or `Math.random`.',
    'A task can read the clock and use `Math.random`, because the record holds its result.',
  ])('gives in the section eachImage: %s', (words) => {
    expect(sectionOf(text('image-filters'), 'eachImage')).toContain(words)
  })

  it('gives the package of the PNG files', () => {
    const png = sectionOf(text('image-filters'), 'PNG files')
    for (const word of ['addPackage', 'fast-png', '^8.0.0', 'workbench', 'decode', 'encode', 'channels', 'depth']) {
      expect(png, word).toContain(word)
    }
    expect(png).toContain('no `Buffer`')
    expect(png).toContain('no image API')
  })

  it('has three examples, each with one task on changed', () => {
    const blocks = blocksOf(text('image-filters')).filter((block) => block.language === 'ts')
    expect(blocks).toHaveLength(4)
    for (const block of blocks) {
      expect(block.text.startsWith('// fixture package\n'), String(block.line)).toBe(true)
      expect(block.text).toMatch(/^import \{ task \} from '@thrashplay\/wishem-scripts'$/m)
      expect(block.text).toMatch(/^import type \{ ImageListItem, Script \} from '@thrashplay\/wishem-scripts'$/m)
      expect(block.text).toContain('Script<Props, never, Refs>')
      expect(block.text.match(/\btask\(/g)).toHaveLength(1)
      expect(block.text).toMatch(/\bchanged: task\(/)
    }
    const [snap, fill, best, fit] = blocks.map((block) => block.text)
    expect(snap).toContain("import { decode, encode } from 'fast-png'")
    expect(fill).toContain("import { decode } from 'fast-png'")
    expect(snap).toContain('eachImage(')
    expect(fill).toContain('eachImage(')
    expect(best).toContain(NO_IMAGE)
    expect(fit).toContain("import { decode, encode } from 'fast-png'")
    expect(fit).toContain('eachImage(')
  })

  it('gives the rule of an empty list', () => {
    const select = sectionOf(text('image-filters'), 'A select step')
    expect(select).toContain(NO_IMAGE)
    expect(select).toContain('The target keeps its last image.')
    expect(select).toContain('`failed`')
  })

  it.each([
    ['a step', 'A step', 'A step is a component type of the workbench with a task on `changed`.'],
    ['the images field', 'A step', '- `images` (`image-list`): the input of the step.'],
    ['the option fields', 'A step', '- The option fields: the settings of the step, for example a number or a string.'],
    [
      'the target field',
      'A step',
      '- `target` (`component`): the component that gets the output of the step. It has a requirement',
    ],
    ['repair', 'A step', '- A **repair** step changes images.'],
    ['measure', 'A step', '- A **measure** step gives notes to each image, and can drop an image.'],
    ['select', 'A step', '- A **select** step takes one image of the list.'],
    [
      'the requirement of a select step',
      'The push chain',
      'The requirement of its `target` is `bytes` of the type `bytes` that accepts `image/*`.',
    ],
    [
      'the list of the generator',
      'The push chain',
      'To add images, the generator keeps its list in its own field `images`, adds the new items to it, and writes that list.',
    ],
    [
      'the target of Best',
      'A select step',
      '- `target` (`component`): it requires `bytes` of the type `bytes` that accepts `image/*`.',
    ],
    ['the item form', 'The items', 'An item of an `image-list` value is `{ image, candidate?, notes }`:'],
    ['the reserved note', 'The items', 'The note `dropped` is reserved.'],
    ['candidate', 'The items', 'A step keeps `candidate` of each item.'],
    ['the generator pushes', 'The push chain', 'pushes its images into `images` of the first step.'],
    [
      'each step pushes',
      'The push chain',
      'Each repair step and measure step pushes its list through `target` into `images` of the next step.',
    ],
    ['a select step pushes', 'The push chain', 'A select step pushes one image into a `bytes` field.'],
    [
      'a write sends changed',
      'The push chain',
      'A write through a reference in a task result sends `changed` to its target',
    ],
    [
      'an option change',
      'The push chain',
      'The step runs again on its images, and each step after it that gets a new list also runs.',
    ],
    ['no call of the generator', 'The push chain', 'The generator is not called.'],
    ['an equal list', 'The push chain', 'An equal list gives no write.'],
    ['the warning of a cycle', 'The push chain', 'A cycle of targets gives a warning of the validation.'],
    ['the result image', 'eachImage', '- `image`: the bytes of a new image, a `Uint8Array`.'],
    ['the result notes', 'eachImage', '- `notes`: notes to add.'],
    ['the result drop', 'eachImage', '- `drop`: the reason to drop the item.'],
    ['the order', 'eachImage', 'The result is a new list in the order of `items`.'],
    [
      'a dropped item passes',
      'eachImage',
      'An input item with the note `dropped` goes into the result with no change and no call of `fn`.',
    ],
    [
      'key: the script',
      'eachImage',
      '- The name of the script, and the digest of its file, its sidecar, and the helper files of its folder.',
    ],
    ['key: the event', 'eachImage', '- The event of the task.'],
    ['key: the call', 'eachImage', '- The position of the `eachImage` call in the run.'],
    ['key: the media type', 'eachImage', '- The media type.'],
    ['key: the image', 'eachImage', '- The hash of the input image.'],
    [
      'key: the option fields',
      'eachImage',
      '- The name and the value of each prop that is not an `image-list` field or a `component` field.',
    ],
    [
      'a hit',
      'eachImage',
      'For an item in the cache, `eachImage` does not get the image, does not call `fn`, and does not decode the image.',
    ],
    ['the life of the cache', 'eachImage', 'The cache lives only as long as its task process.'],
    ['a replay', 'eachImage', 'A replay uses the recorded task results and not the cache.'],
    ['what fn depends on', 'eachImage', 'The result of `fn` must depend only on the image and the option fields.'],
    ['fn cannot', 'eachImage', '`fn` cannot, because a hit gives the stored result again.'],
    ['the check of the pixels', 'PNG files', 'Check `channels === 4 && depth === 8` before you read pixels.'],
    [
      'not RGBA',
      'A repair step',
      'An image that is not RGBA with 8 bits gives `{}`: it passes unchanged, with no note and no drop.',
    ],
    [
      'not RGBA',
      'A measure step',
      'An image that is not RGBA with 8 bits gives `{}`: it passes unchanged, with no note and no drop.',
    ],
    ['a dropped item stays', 'The items', 'A dropped item stays in the list'],
    ['select skips dropped', 'A select step', 'A select step looks only at the items with no note `dropped`.'],
    ['no push', 'A select step', 'The step pushes nothing'],
    ['the empty list', 'A select step', 'it throws `No image to select: the list has no image that is not dropped.`'],
    [
      'the status in a view',
      'A select step',
      'Show the status of the task in a view of the step: give `wishem.task` to `TaskStatus`.',
    ],
    ['the pointer to tasks', 'A select step', 'See the topic `tasks`, "The status in a view".'],
  ])('%s: the section %s holds %s', (_clause, section, sentence) => {
    expect(sectionOf(text('image-filters'), section)).toContain(sentence)
  })

  it('has a pointer in the context list of the topic tasks', () => {
    expect(sectionOf(text('tasks'), 'The context of a task')).toContain(
      '- `eachImage`: `eachImage(items, fn, options?)` runs `fn` on each image of a list, with a cache. See the topic `image-filters`.',
    )
  })
})

describe('the requirement name of a label with a space', () => {
  it('is in the topic model-contract', () => {
    const body = text('model-contract')
    expect(body).toContain('Tile size')
    expect(body).toContain('tileSize')
  })

  it('is in the section of a write through a reference of script-api', () => {
    const body = text('script-api')
    const at = body.indexOf('## A write through a reference')
    const section = body.slice(at).split(/\n## /, 2)[0] ?? ''
    expect(section).toContain("ref('room')?.tileSize")
    expect(section).toContain('needs no script and no sidecar')
  })
})

describe('a workbench image of putImage and the held fault of a tool result', () => {
  it('has in the section `The tool putImage` of assets that a workbench image goes into the product', () => {
    const section = sectionOf(text('assets'), 'The tool putImage')
    expect(section).toContain(
      'With the target `workbench`, `putImage` also keeps the bytes in the byte storage of the product.',
    )
    expect(section).toContain('Thus a script of the workbench can write the hash into a product asset.')
  })

  it('gives in script-api the key fault of a tool result, the reload, Resume, and the reply', () => {
    const section = sectionOf(text('script-api'), 'A fault')
    for (const sentence of [
      'A tool result whose key `fault` is not `null` means that a script is stopped.',
      'A reload of the script does not clear the fault.',
      'Only the designer clears the fault, with the button Resume.',
      'Name the fault and the button Resume in your reply.',
    ]) {
      expect(section).toContain(sentence)
    }
  })

  it('has the sentences of putImage and reply in the descriptions of the tools', async () => {
    const fixture = await startFixture()
    try {
      const connection = await connect(fixture.server.openSession(newWishId()))
      try {
        const { tools } = await connection.client.listTools()
        const description = (name: string) => tools.find((tool) => tool.name === name)?.description ?? ''
        expect(description('putImage')).toContain(
          'With the target workbench, the bytes also go into the byte storage of the product, so a workbench script can write the hash into a product asset.',
        )
        expect(description('reply')).toContain(
          'When the result holds `fault`, a script is stopped: correct the script if the wish caused it, call `reply` again, and name the fault and the button Resume in the text.',
        )
      } finally {
        await connection.close()
      }
    } finally {
      await fixture.stop()
    }
  })
})
