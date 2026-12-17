import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fieldName } from '@thrashplay/wishem-core'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { GuideTopicError, listGuideTopics, readGuideTopic } from './guide.js'
import { guide } from './tools/guide.js'
import type { ToolContext } from './tools/types.js'

let folder: string

const write = (name: string, text: string) => writeFile(join(folder, name), text)

const context = (): ToolContext => ({
  port: undefined as never,
  wish: 'wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73',
  stores: { workbench: 'store', product: 'product' },
  folders: {},
  bytes: {},
  byteIndexes: { workbench: 'bytes', product: 'product-bytes' },
  codeParts: { workbench: 'code', product: 'product-code' },
  guideFolder: folder,
  packagesPart: 'packages',
  checker: undefined as never,
  whenClosed: new Promise<void>(() => undefined),
  session: {},
  isOpen: () => true,
  record: () => [],
  setAnswer: () => undefined,
})

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'wishem-guide-'))
  await write('script-api.md', '# Script API\n\nA script has handlers.\nEach handler gets a context.\n\nMore text.\n')
  await write('model-contract.md', '# Model contract\n\nThe model has definitions and entities.\n')
  await write('sidecars.md', '# Sidecars\n\nA sidecar maps props.\n')
})

afterEach(async () => {
  await rm(folder, { recursive: true, force: true })
})

describe('listGuideTopics', () => {
  it('gives the name, the title, and the summary of each topic in the order of the names', async () => {
    expect(await listGuideTopics(folder)).toEqual([
      { name: 'model-contract', title: 'Model contract', summary: 'The model has definitions and entities.' },
      { name: 'script-api', title: 'Script API', summary: 'A script has handlers. Each handler gets a context.' },
      { name: 'sidecars', title: 'Sidecars', summary: 'A sidecar maps props.' },
    ])
  })

  it('names a file that a test adds while the server runs, with no restart', async () => {
    expect((await listGuideTopics(folder)).map((topic) => topic.name)).not.toContain('sounds')
    await write('sounds.md', '# Sounds\n\nSounds play.\n')
    const topics = await listGuideTopics(folder)
    expect(topics.find((topic) => topic.name === 'sounds')).toEqual({
      name: 'sounds',
      title: 'Sounds',
      summary: 'Sounds play.',
    })
  })

  it('names neither a file with a name that is not a topic name nor a file that is not Markdown', async () => {
    await write('Notes.md', '# Notes\n\nNo.\n')
    await write('draft.txt', '# Draft\n\nNo.\n')
    await write('two_words.md', '# Two\n\nNo.\n')
    expect((await listGuideTopics(folder)).map((topic) => topic.name)).toEqual([
      'model-contract',
      'script-api',
      'sidecars',
    ])
  })

  it('takes the title from the first line that starts with "# "', async () => {
    await write('later.md', 'Intro line.\n\n## Not it\n\n# The title\n\nSummary text.\n')
    const topic = (await listGuideTopics(folder)).find((entry) => entry.name === 'later')
    expect(topic).toEqual({ name: 'later', title: 'The title', summary: 'Summary text.' })
  })
})

describe('readGuideTopic', () => {
  it('gives the full text of the file of the topic', async () => {
    expect(await readGuideTopic('script-api', folder)).toBe(
      '# Script API\n\nA script has handlers.\nEach handler gets a context.\n\nMore text.\n',
    )
  })

  it('rejects for a topic that does not exist, with the exact text and the names of the folder', async () => {
    const error = await readGuideTopic('physics', folder).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(GuideTopicError)
    expect((error as Error).message).toBe(
      'No guide topic has the name "physics". The topics are: model-contract, script-api, sidecars.',
    )
  })

  it('rejects for a name with a path and reads no file outside the folder', async () => {
    await writeFile(join(folder, '..', 'wishem-guide-outside.md'), '# Outside\n')
    try {
      const error = await readGuideTopic('../prompt/system', folder).catch((caught: unknown) => caught)
      expect(error).toBeInstanceOf(GuideTopicError)
      expect((error as Error).message).toBe(
        'No guide topic has the name "../prompt/system". The topics are: model-contract, script-api, sidecars.',
      )
      expect(await readGuideTopic('../wishem-guide-outside', folder).catch((caught: unknown) => caught)).toBeInstanceOf(
        GuideTopicError,
      )
    } finally {
      await rm(join(folder, '..', 'wishem-guide-outside.md'), { force: true })
    }
  })
})

describe('the tool guide', () => {
  it('gives the list of topics for no argument', async () => {
    const result = await guide(context(), {})
    expect(result).toMatchObject({ ok: true })
    const topics = (result.ok ? result.value.topics : []) as { name: string }[]
    expect(topics.map((topic) => topic.name)).toEqual(['model-contract', 'script-api', 'sidecars'])
  })

  it('gives the text of the topic', async () => {
    const result = await guide(context(), { topic: 'sidecars' })
    expect(result).toEqual({
      ok: true,
      value: { topic: 'sidecars', text: '# Sidecars\n\nA sidecar maps props.\n' },
      text: '# Sidecars\n\nA sidecar maps props.\n',
    })
  })

  it('gives an error result for a topic that does not exist', async () => {
    expect(await guide(context(), { topic: 'physics' })).toEqual({
      ok: false,
      text: 'No guide topic has the name "physics". The topics are: model-contract, script-api, sidecars.',
    })
  })

  it('gives the error result for a name with a path', async () => {
    const result = await guide(context(), { topic: '../prompt/system' })
    expect(result.ok).toBe(false)
  })
})

describe('the guide on the names of props', () => {
  const text = async (name: string) => readFile(join(import.meta.dirname, '..', 'guide', `${name}.md`), 'utf8')

  it('gives the rule for a word in capitals, with the label `HP max`', async () => {
    const sidecars = await text('sidecars')
    expect(sidecars).toContain('`HP max` gives the name `hPMax`')
    expect(fieldName('HP max')).toBe('hPMax')
  })

  it('gives the name of a label with a word in capitals in the contract of the component field', async () => {
    expect(await text('model-contract')).toContain('`HP max` gives `hPMax`')
  })
})
