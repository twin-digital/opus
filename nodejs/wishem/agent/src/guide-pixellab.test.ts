import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { FAKE_IMAGE_PATH, startFakeImageService } from '@thrashplay/wishem-fake-image-service'
import type { FakeImageService } from '@thrashplay/wishem-fake-image-service'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { GUIDE_FOLDER } from './guide.js'
import { connect, startFixture } from './test-support.js'
import type { Fixture } from './test-support.js'
import { newWishId } from './wish-id.js'
import { blocksOf } from '../tests/markdown-blocks.js'

const KEY = 'fake-key-5f2c'
const SOURCE_A = 'https://api.pixellab.ai/v2/openapi.json'
const SOURCE_B = 'https://www.pixellab.ai/pixellab-api'
const SOURCE_C = 'https://www.pixellab.ai/llms.txt'
const CHECKED = '2026-12-05'
const CALL = 'https://api.pixellab.ai/v2/create-image-pixen'
const CALLED = '2026-12-13'
const RECORDED = '2026-12-15'
const GENERATE_CALL = 'https://api.pixellab.ai/v2/generate-image-v2'
const EDIT_CALL = 'https://api.pixellab.ai/v2/edit-images-v2'
const NOT_VERIFIED = 'not verified'

/**
 * The source and the date of each row of the table of facts, in order.
 */
const FACT_ROWS: readonly (readonly [string, string])[] = [
  [SOURCE_A, CHECKED],
  [SOURCE_A, CHECKED],
  [SOURCE_A, CHECKED],
  [SOURCE_A, CHECKED],
  [SOURCE_A, CHECKED],
  [SOURCE_A, CHECKED],
  [SOURCE_A, CHECKED],
  [CALL, CALLED],
  [SOURCE_A, CHECKED],
  [SOURCE_A, CHECKED],
  [SOURCE_A, CHECKED],
  [SOURCE_A, NOT_VERIFIED],
  [SOURCE_B, CHECKED],
  [SOURCE_B, NOT_VERIFIED],
  [SOURCE_C, CHECKED],
  [GENERATE_CALL, RECORDED],
  [SOURCE_B, CHECKED],
  [SOURCE_A, NOT_VERIFIED],
  [SOURCE_A, NOT_VERIFIED],
  [SOURCE_A, NOT_VERIFIED],
  [SOURCE_A, NOT_VERIFIED],
  [SOURCE_B, NOT_VERIFIED],
  [SOURCE_A, NOT_VERIFIED],
  [SOURCE_A, NOT_VERIFIED],
  [SOURCE_A, RECORDED],
  [SOURCE_A, RECORDED],
  [GENERATE_CALL, RECORDED],
  [EDIT_CALL, RECORDED],
  [GENERATE_CALL, RECORDED],
  [GENERATE_CALL, RECORDED],
  [EDIT_CALL, RECORDED],
  [SOURCE_B, RECORDED],
]

let text = ''

beforeAll(async () => {
  text = await readFile(join(GUIDE_FOLDER, 'pixellab.md'), 'utf8')
})

/**
 * The text of a section `## <title>`, up to the next section.
 */
const section = (title: string): string => {
  const start = text.indexOf(`\n## ${title}\n`)
  expect(start, `section ${title}`).toBeGreaterThanOrEqual(0)
  const rest = text.slice(start + 1)
  const next = rest.indexOf('\n## ', 1)
  return next < 0 ? rest : rest.slice(0, next)
}

const jsonBlocks = () => blocksOf(text).filter((block) => block.language === 'json')

const requestBlock = () => jsonBlocks().find((block) => !block.text.includes('"image"'))

/**
 * The paths of the keys of a value, such as `usage.type`.
 */
const keyPaths = (value: unknown, prefix = ''): string[] =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ?
    Object.entries(value).flatMap(([key, item]) => {
      const path = prefix === '' ? key : `${prefix}.${key}`
      return [path, ...keyPaths(item, path)]
    })
  : []

describe('the topic pixellab: the parts of the API', () => {
  it('names the endpoint, the header, the keys, the response, and the five statuses', () => {
    for (const part of [
      'POST https://api.pixellab.ai/v2/create-image-pixen',
      'Authorization: Bearer',
      '`description`',
      '`image_size`',
      '`width`',
      '`height`',
      '`no_background`',
      '`seed`',
      '`image.base64`',
      '`data:image/png;base64,`',
      '`usage`',
    ]) {
      expect(text, part).toContain(part)
    }
    const errors = section('Errors')
    for (const status of ['401', '402', '422', '429', '529']) {
      expect(errors, status).toMatch(new RegExp(`^\\| ${status} +\\|`, 'm'))
    }
    expect(errors).toMatch(/`detail`[^.]*list/)
  })

  it('gives the two forms of image.base64 and how to read each one', () => {
    const body = section('The response')
    expect(body).toContain('a `data:` URL')
    expect(body).toMatch(/plain base64[^.]*`format` field/)
    expect(body).toContain('For a `data:` URL, take the text after `base64,`.')
    expect(body).toContain('For plain base64, take all of the text.')
  })

  it('gives a time limit of some minutes and the price of one image', () => {
    expect(section('The request')).toMatch(/some minutes/)
    expect(section('Price')).toContain('$0.00718')
  })

  it('has the title, a summary, and the sections in order', () => {
    expect(text.startsWith('# PixelLab\n\n')).toBe(true)
    const titles = [...text.matchAll(/^## (.+)$/gm)].map((match) => match[1])
    expect(titles).toEqual([
      'Where the call runs',
      'The request',
      'The response',
      'Errors',
      'Reference pictures and edits',
      'Price',
      'Decisions',
      'Small sprites',
      'Facts',
    ])
  })

  it('gives the other keys of PixelLab in one line and says that the agent does not send them', () => {
    expect(section('The request')).toMatch(/^.*`outline`.*`detail`.*`view`.*`direction`.*not send.*$/m)
  })
})

describe('the topic pixellab: where the call runs', () => {
  it('says that a handler has no secret and no network on Node.js 26, and has no ts block', () => {
    const body = section('Where the call runs')
    expect(body).toContain('A handler of a script has no secret, and on Node.js 26 it has no network.')
    expect(blocksOf(text).filter((block) => block.language === 'ts' || block.language === 'tsx')).toEqual([])
  })

  it('sends the call to a task that reads a declared secret', () => {
    const body = section('Where the call runs')
    expect(body).toContain('Make the call in a task')
    expect(body).toContain('`task()` of `@thrashplay/wishem-scripts`')
    expect(body).toContain('Only a task calls PixelLab, with the `fetch` of its context')
    expect(body).toContain('Declare the secret `pixellab` in `sidecar.secrets`')
    expect(body).toContain('in `context.secrets.pixellab`')
    expect(body).toContain('in the panel of the component type')
    expect(body).toContain('The example of the topic `tasks` is a call of this endpoint.')
    expect(body).toContain('`timeLimit: 300`')
  })
})

describe('the topic pixellab: the table of facts', () => {
  const rows = (): string[][] =>
    section('Facts')
      .split('\n')
      .filter((line) => line.startsWith('|'))
      .slice(2)
      .map((line) =>
        line
          .split('|')
          .slice(1, -1)
          .map((cell) => cell.trim()),
      )

  it('has the header Fact, Source, Checked', () => {
    const header = section('Facts')
      .split('\n')
      .find((line) => line.startsWith('|'))
    expect(header?.split('|').map((cell) => cell.trim())).toEqual(['', 'Fact', 'Source', 'Checked', ''])
  })

  it('has a full URL and the date or the mark in each row', () => {
    for (const row of rows()) {
      expect(row, row.join('|')).toHaveLength(3)
      expect(row[1]).toMatch(/^https:\/\/\S+$/)
      expect(row[2]).toMatch(/^(2026-12-05|2026-12-13|2026-12-15|not verified)$/)
    }
  })

  it('gives each row the source and the date of its fact', () => {
    expect(rows().map((row) => [row[1], row[2]])).toEqual(FACT_ROWS)
  })
})

describe('the topic pixellab: the endpoints of a reference picture and of an edit', () => {
  const body = () => section('Reference pictures and edits')

  it('gives the request of generate-image-v2 with a reference picture', () => {
    const part = body()
    expect(part).toContain('POST https://api.pixellab.ai/v2/generate-image-v2')
    for (const key of ['reference_images', 'usage_description', '`size`', '`image`', 'at most 4']) {
      expect(part, key).toContain(key)
    }
  })

  it('gives the request of an edit by text, and says that edit-images-v2 takes no reference_images', () => {
    const part = body()
    expect(part).toContain('POST https://api.pixellab.ai/v2/edit-images-v2')
    for (const key of ['`method`', '`edit_with_text`', '`edit_images`', '`image_size`', '`description`']) {
      expect(part, key).toContain(key)
    }
    expect(part).toMatch(/`edit-images-v2` takes no `reference_images`/)
  })

  it('gives the background job: the answer, the read, the statuses, and the place of the pictures', () => {
    const part = body()
    for (const text_ of [
      '202',
      '`background_job_id`',
      'GET https://api.pixellab.ai/v2/background-jobs/<id>',
      '`processing`',
      '`completed`',
      '`failed`',
      '`last_response.images`',
      'plain base64',
    ]) {
      expect(part, text_).toContain(text_)
    }
    expect(part).toMatch(/`usage`[^.]*top level/)
    expect(part).toMatch(/`usage.type` `generations`[^\n]*no price in dollars/)
  })

  it('gives the number of pictures of one answer and the price of a request, not of a picture', () => {
    expect(body()).toMatch(/up to 64 pictures/)
    expect(section('Price')).toMatch(/\| generate-image-v2 +\| up to 256 by 256 +\| \$0\.08 +\|/)
    expect(section('Price')).toMatch(/\| edit-images-v2 +\| up to 256 by 256 +\| \$0\.08 +\|/)
    expect(section('Price')).toMatch(/price of a request/)
  })

  it('has no json block for these requests and answers', () => {
    expect(body()).not.toContain('```')
  })

  it('has one row for a real answer of each endpoint, each with its date', () => {
    const recorded = section('Facts')
      .split('\n')
      .filter((line) => line.startsWith('|') && line.includes('A real answer of'))
      .map((line) => line.split('|').map((cell) => cell.trim()))
    expect(recorded.map((row) => [/`([a-z0-9-]+)`/.exec(row[1] ?? '')?.[1], row[2], row[3]])).toEqual([
      ['generate-image-v2', GENERATE_CALL, RECORDED],
      ['edit-images-v2', EDIT_CALL, RECORDED],
    ])
  })
})

describe('the topic pixellab: the decisions', () => {
  it('gives the default size, the range, the size from the PNG, no_background, and the area limit', () => {
    const body = section('Decisions')
    expect(body).toMatch(/`64` by `64`/)
    expect(body).toMatch(/`32` to `400`/)
    expect(body).toMatch(/multiple of 4/)
    expect(body).toMatch(/size of a result[^.]*PNG/)
    expect(body).toMatch(/No field/)
    expect(body).toMatch(/`no_background` to `true`/)
    expect(body).toMatch(/transparent/)
    expect(body).toContain('`65,536`')
    expect(body).toMatch(/256 by 256/)
    expect(body).toMatch(/refuses a larger/)
    expect(body).toMatch(/No filter/)
  })
})

describe('the topic pixellab: the examples', { timeout: 30_000 }, () => {
  let service: FakeImageService

  beforeEach(async () => {
    service = await startFakeImageService({ key: KEY })
  })

  afterEach(async () => {
    await service.close()
  })

  const send = (body: string, key: string | null = KEY): Promise<Response> =>
    fetch(`${service.url}${FAKE_IMAGE_PATH}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(key === null ? {} : { Authorization: `Bearer ${key}` }) },
      body,
      signal: AbortSignal.timeout(10_000),
    })

  it('has exactly one request block and one response block', () => {
    const blocks = jsonBlocks()
    expect(blocks).toHaveLength(2)
    expect(blocks.map((block) => 'image' in (JSON.parse(block.text) as object))).toEqual([false, true])
  })

  it('has a request block with a transparent 64 by 64 sprite that the fake service accepts', async () => {
    const request = requestBlock()
    expect(request).toBeDefined()
    const parsed = JSON.parse(request?.text ?? '') as Record<string, unknown>
    expect(parsed.no_background).toBe(true)
    expect(parsed.image_size).toEqual({ width: 64, height: 64 })
    const response = await send(request?.text ?? '')
    expect(response.status).toBe(200)
  })

  it('has a response block with the keys of a response of the fake service', async () => {
    const example = JSON.parse(jsonBlocks().find((block) => block.text.includes('"image"'))?.text ?? '') as {
      image: { base64: string }
    }
    const real = await (await send(requestBlock()?.text ?? '')).json()
    expect(keyPaths(example).sort()).toEqual(keyPaths(real).sort())
    expect(keyPaths(example)).toEqual(expect.arrayContaining(['usage.type', 'usage.usd', 'image.type', 'image.base64']))
    expect(example.image.base64.startsWith('data:image/png;base64,')).toBe(true)
  })

  it('has a request block that the fake service refuses with no key', async () => {
    expect((await send(requestBlock()?.text ?? '', null)).status).toBe(401)
  })
})

describe('the topic pixellab through the tool server', { timeout: 30_000 }, () => {
  let fixture: Fixture

  beforeEach(async () => {
    fixture = await startFixture({ guideFolder: GUIDE_FOLDER })
  })

  afterEach(async () => {
    await fixture.stop()
  })

  it('is in the list between packages and renderers, with the title PixelLab', async () => {
    const connection = await connect(fixture.server.openSession(newWishId()))
    try {
      const list = await connection.client.callTool({ name: 'guide', arguments: {} })
      const topics = (list.structuredContent as { topics: { name: string; title: string }[] }).topics
      const names = topics.map((topic) => topic.name)
      expect(names.indexOf('pixellab')).toBe(names.indexOf('packages') + 1)
      expect(names.indexOf('renderers')).toBe(names.indexOf('pixellab') + 1)
      expect(topics.find((topic) => topic.name === 'pixellab')?.title).toBe('PixelLab')
      for (const removed of ['generators', 'image-filters']) {
        const result = await connection.client.callTool({ name: 'guide', arguments: { topic: removed } })
        expect(result.isError, removed).toBe(true)
        expect(JSON.stringify(result.content), removed).toContain(`No guide topic has the name \\"${removed}\\".`)
      }
    } finally {
      await connection.close()
    }
  })

  it('gives the text of the topic, and names pixellab in the error for a topic that does not exist', async () => {
    const connection = await connect(fixture.server.openSession(newWishId()))
    try {
      const topic = await connection.client.callTool({ name: 'guide', arguments: { topic: 'pixellab' } })
      expect(topic.isError).not.toBe(true)
      expect(topic.structuredContent).toEqual({ topic: 'pixellab', text })
      const missing = await connection.client.callTool({ name: 'guide', arguments: { topic: 'physics' } })
      expect(missing.isError).toBe(true)
      expect(JSON.stringify(missing.content)).toContain(
        'No guide topic has the name \\"physics\\". The topics are: assets, image-pipeline, model-contract, packages, pixellab, renderers, script-api, sidecars, stage-types, tasks, view-api, workbench-and-product.',
      )
    } finally {
      await connection.close()
    }
  })
})
