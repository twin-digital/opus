import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { runInThisContext } from 'node:vm'
import ts from 'typescript'
import { beforeAll, describe, expect, it } from 'vitest'
import { GUIDE_FOLDER } from './guide.js'
import { addComponentTypeSchema, addEntitySchema, writeScriptSchema, writeViewSchema } from './tools/schemas.js'
import { blocksOf } from '../tests/markdown-blocks.js'

interface Call {
  readonly tool: string
  readonly arguments: {
    readonly target?: string
    readonly label?: string
    readonly fields?: readonly { readonly label: string; readonly requires?: unknown }[]
    readonly components?: readonly { readonly type: string; readonly fields?: Readonly<Record<string, unknown>> }[]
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

const argumentsOf = (number: number): Call['arguments'] => calls()[number - 1]?.arguments ?? {}

const EMPTY_LIST = 'No image to select: the list has no image that is not dropped.'

describe('the topic generators', () => {
  it('has its title and its sections in order', () => {
    expect(body.startsWith('# Generators\n')).toBe(true)
    expect([...body.matchAll(/^## (.+)$/gm)].map((match) => match[1])).toEqual([
      'The pattern',
      'The batch and the list',
      'The raw image',
      'The progress and the price',
      'The types',
      'The calls',
      'The script',
      'The view',
      'The select step',
      'The view of the select step',
      'The settings of each slot',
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
    const words = ['`outputs`', '`picked`', '`images`', '`target`', '`Generation`', '`newAssets`', '`product: true`']
    for (const word of [...words, '`through`']) {
      expect(pattern, word).toContain(word)
    }
    expect(pattern).toContain('the secret `pixellab`')
    expect(body).toContain('`assetComponent`')
    expect(pattern).toContain('a workbench asset with an image component and a Generation component')
  })

  it('says that each candidate is kept, and that each image of a batch is one request', () => {
    const pattern = sectionOf('The pattern')
    expect(pattern).toContain('Each candidate is kept.')
    expect(pattern).toContain('Each image of a batch is one request and one candidate.')
    expect(pattern).toContain('The bytes have no provenance.')
    expect(pattern).toMatch(/write of the hash into the image component of a candidate[^.]*is the provenance/)
    expect(pattern).toContain('An item holds the hash, the candidate, and the notes.')
    expect(pattern).toMatch(/seed[^.]*when the service gives one/)
  })

  it('says what a push writes', () => {
    const pattern = sectionOf('The pattern')
    expect(pattern).toContain(
      'The push writes the bytes and each other field of the image component of the result that the target component also has, with the same name and type.',
    )
    expect(pattern).toContain(
      'An item of a list holds only the hash, so the push of a list writes only the items. A select step reads the image component of the candidate of its item, and pushes the other fields.',
    )
  })

  it('says when the service is called', () => {
    const pattern = sectionOf('The pattern')
    expect(pattern).toContain('Only the task `generate` calls the service.')
    expect(pattern).toContain('A rewind and a replay never call it.')
    expect(pattern).toMatch(/change of the prompt or of a setting makes the generator out of date/)
    expect(pattern).toContain('The product does not refer to the generator.')
  })
})

describe('the batch and the list', () => {
  it('give the batch size and the list setting with their defaults', () => {
    const section = sectionOf('The batch and the list')
    expect(section).toContain('The batch size is an integer from 1 to 8. The default is 1.')
    expect(section).toContain('The list setting is `this batch` or `all`. The default is `all`.')
    expect(section).toContain('`all` gives an item for each candidate in `outputs`, in the order of generation.')
    expect(section).toContain('`this batch` gives the items of the last **Generate**.')
  })

  it('give the errors of a value that is not valid', () => {
    const section = sectionOf('The batch and the list')
    expect(section).toContain('`The batch size is not an integer from 1 to 8.`')
    expect(section).toContain('`The list setting is not "this batch" or "all".`')
  })
})

describe('the new rules of the topic generators', () => {
  it('keeps the raw image, and gives the price and the progress', () => {
    const raw = sectionOf('The raw image')
    expect(raw).toContain('A repair step reads the `image` of its items, so it reads the raw image.')
    expect(raw).toContain('The service gets no request, and no image costs money.')
    const price = sectionOf('The progress and the price')
    expect(price).toContain('for example `Image 2 of 4, 37 s`')
    expect(price).toContain('`usage.usd`')
  })

  it('selects a candidate by its ID, and keeps settings for each slot', () => {
    expect(sectionOf('The select step')).toContain(
      'A new batch does not change the image. When that item is dropped or not in the list, the task fails with `The selected candidate is not in the list or is dropped.`',
    )
    expect(sectionOf('The settings of each slot')).toContain('Add one generator for each slot')
    expect(sectionOf('The settings of each slot')).toContain('Do not share one field between slots.')
  })
})

describe('the select step of the topic generators', () => {
  it('gives the rule of a wish with no selection', () => {
    expect(sectionOf('The select step')).toContain(
      'When a wish asks for a generator and says nothing about a selection, add a select step `Latest`, and set `target` of the generator to it.',
    )
    expect(body).toContain('A list cannot go into the image of a product asset, so a select step is necessary.')
  })

  it('says what a list with no image to select does', () => {
    const section = sectionOf('The select step')
    expect(section).toContain('With no item that has no note `dropped`')
    expect(section).toContain(`the task fails with \`${EMPTY_LIST}\``)
    expect(section).toContain('The product asset keeps its image.')
  })

  it('says what the select step pushes', () => {
    const section = sectionOf('The select step')
    expect(section).toContain(
      'The requirement of `target` names `bytes` and each other field that the image type of the candidate and the image type of the product both have, with the same name and type. `PUSHED` holds each of these names other than `bytes`.',
    )
    expect(section).toContain(
      'The step always pushes `bytes`, with the image of the item. Add each name of `PUSHED` to `Refs`, with the type of its field.',
    )
    expect(section).toContain(
      'Put a name in `PUSHED` only when the target accepts each value of the candidate field: the type is `string`, `number`, `boolean`, or `bytes`, and for `bytes` the `accept` of the field of the product covers each media type in the `accept` of the field of the candidate. Do not push a field of a different type. The store refuses the whole task result for one value that the target does not accept.',
    )
    expect(section).toContain(
      'Read the image of the candidate with `assetComponent`, and use it only when `image?.fields.bytes === item.image`.',
    )
    expect(section).toContain(
      'An item with no candidate, or a candidate with no enabled image component or with other bytes, pushes `bytes` and `undefined` for each name of `PUSHED`, so the target holds no value in these fields. A name of `PUSHED` with no value in the image component of the candidate also gets `undefined`. Each other name of `PUSHED` gets `undefined`, which clears the field of the target, so the target holds no stale value.',
    )
  })

  it('refers to the topic image-filters', () => {
    expect(sectionOf('The select step')).toContain('See the topic `image-filters`')
  })
})

/**
 * Runs the task of the select block, with `pushed` as its `PUSHED`, for one item whose candidate holds `fields`.
 */
const pushOf = async (pushed: readonly string[], fields: Readonly<Record<string, unknown>>) => {
  const [block] = blocksOf(sectionOf('The select step')).filter((item) => item.language === 'ts')
  const source = block.text.replace(/^const PUSHED = .*$/m, `const PUSHED = ${JSON.stringify(pushed)} as const`)
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  const exports: {
    default?: { changed: (props: object, context: object) => Promise<{ through: { target: object } }> }
  } = {}
  const load = runInThisContext(`(exports, require) => {${outputText}}`) as (
    target: object,
    require: () => object,
  ) => void
  load(exports, () => ({ task: (handler: unknown) => handler }))
  const result = await exports.default?.changed(
    { images: [{ image: 'sha256-a', candidate: 'as_1', notes: {} }], target: 'cmp_1' },
    { event: { props: ['images'] }, newId: () => 'id', assetComponent: () => ({ fields }) },
  )
  return result?.through.target
}

describe('the push of the select block', () => {
  it('copies each field of PUSHED, of each type', async () => {
    const fields = { bytes: 'sha256-a', prompt: 'a fox', width: 0, tiled: false, extra: 'x' }
    expect(await pushOf(['prompt', 'width', 'tiled'], fields)).toStrictEqual({
      bytes: 'sha256-a',
      prompt: 'a fox',
      width: 0,
      tiled: false,
    })
  })

  it('gives undefined for a field with no value', async () => {
    expect(await pushOf(['prompt', 'width'], { bytes: 'sha256-a' })).toStrictEqual({
      bytes: 'sha256-a',
      prompt: undefined,
      width: undefined,
    })
  })

  it('gives undefined for a number field and a boolean field with no value', async () => {
    expect(await pushOf(['prompt', 'width', 'tiled'], { bytes: 'sha256-a', prompt: 'a fox' })).toStrictEqual({
      bytes: 'sha256-a',
      prompt: 'a fox',
      width: undefined,
      tiled: undefined,
    })
  })

  it('pushes bytes and undefined for a candidate with other bytes', async () => {
    expect(await pushOf(['width'], { bytes: 'sha256-b', width: 3 })).toStrictEqual({
      bytes: 'sha256-a',
      width: undefined,
    })
  })
})

describe('the calls of the topic generators', () => {
  it('have the tools in their order, and the secret of the generator only', () => {
    expect(calls().map((call) => call.tool)).toEqual([
      'addComponentType',
      'addComponentType',
      'addComponentType',
      'addComponentType',
      'addComponentType',
      'writeScript',
      'writeView',
      'writeScript',
      'addEntity',
      'addEntity',
      'writeView',
    ])
    const types = calls().slice(0, 5)
    expect(types.map((call) => [call.arguments.target, call.arguments.label])).toEqual([
      ['product', 'Image'],
      ['workbench', 'Image'],
      ['workbench', 'Generation'],
      ['workbench', 'Latest'],
      ['workbench', 'Generator'],
    ])
    expect(argumentsOf(6).sidecar).toEqual({ componentType: '<componentType of call 5>', secrets: ['pixellab'] })
    expect(argumentsOf(7).sidecar).toEqual({ componentType: '<componentType of call 5>' })
    expect(argumentsOf(8).sidecar).toEqual({ componentType: '<componentType of call 4>' })
    expect(argumentsOf(11).sidecar).toEqual({ componentType: '<componentType of call 4>' })
  })

  it('give each code as a placeholder that names the section of a block', () => {
    const code = [6, 7, 8, 11].map((number) => argumentsOf(number).code)
    expect(code).toEqual([
      '<the ts block of the section: The script>',
      '<the tsx block of the section: The view>',
      '<the ts block of the section: The select step>',
      '<the tsx block of the section: The view of the select step>',
    ])
    for (const placeholder of code) {
      const [, language, title = ''] = /^<the (tsx?) block of the section: (.+)>$/.exec(placeholder ?? '') ?? []
      const blocks = blocksOf(sectionOf(title)).filter((block) => block.language === language)
      expect(blocks, placeholder).toHaveLength(1)
    }
  })

  it('give the batch of the example and its target', () => {
    expect(argumentsOf(9).components).toEqual([{ type: '<componentType of call 4>', fields: {} }])
    const [generator] = argumentsOf(10).components ?? []
    expect(generator.type).toBe('<componentType of call 5>')
    const values = Object.fromEntries(
      Object.entries(generator.fields ?? {}).map(([key, value]) => [
        argumentsOf(5).fields?.[Number(/^<fields\.(\d+) of call 5>$/.exec(key)?.[1])]?.label,
        value,
      ]),
    )
    expect(values).toEqual({
      prompt: 'a small red fox',
      service: 'http://127.0.0.1:5383/v2/create-image-pixen',
      width: 64,
      height: 64,
      transparent: true,
      batch: 4,
      list: 'all',
      target: '<components.0 of call 9>',
    })
  })

  it('give the generator and the select step their requirements', () => {
    const requiresOf = (number: number) => argumentsOf(number).fields?.find(({ label }) => label === 'target')?.requires
    expect(requiresOf(4)).toEqual([
      { name: 'bytes', type: 'bytes', accept: 'image/*' },
      { name: 'prompt', type: 'string' },
    ])
    expect(requiresOf(5)).toEqual([{ name: 'images', type: 'image-list' }])
  })

  it.each([
    [1, 'image/*'],
    [2, 'image/png'],
  ])('give the image type of call %i the fields bytes and prompt', (number, accept) => {
    expect(argumentsOf(number).fields).toEqual([
      { label: 'bytes', type: 'bytes', accept: [accept] },
      { label: 'prompt', type: 'string' },
    ])
  })

  it('give the same fields in the section of the types', () => {
    const rows = sectionOf('The types').split('\n')
    const images = rows.filter((row) => row.startsWith('| `Image`'))
    expect(images).toHaveLength(2)
    for (const row of images) {
      expect(row).toContain('`prompt` (`string`)')
    }
    expect(rows.find((row) => row.startsWith('| `Latest`'))).toContain(
      'requires `bytes` of the type `bytes` that accepts `image/*`, and `prompt` of the type `string`',
    )
  })

  it('take each value of an earlier result from a call before it', () => {
    calls().forEach((call, index) => {
      for (const [, number] of JSON.stringify(call).matchAll(/<[\w.]+ of call (\d+)>/g)) {
        expect(Number(number), `call ${index + 1}`).toBeLessThanOrEqual(index)
      }
    })
  })

  it('have arguments that the schemas of the tools take', () => {
    const schemas = new Map<string, { parse: (value: unknown) => unknown }>([
      ['addComponentType', addComponentTypeSchema],
      ['writeScript', writeScriptSchema],
      ['writeView', writeViewSchema],
      ['addEntity', addEntitySchema],
    ])
    for (const call of calls()) {
      expect(schemas.get(call.tool)?.parse(call.arguments), call.tool).toEqual(call.arguments)
    }
  })

  it('say when to skip an image type, and to replace the address of the fake service', () => {
    const section = sectionOf('The calls')
    expect(section).toContain(
      'Skip call 1 only when the product has an image type with a field `bytes` of the type `bytes` that accepts `image/*` and a field `prompt` of the type `string`.',
    )
    expect(section).toContain(
      'Skip call 2 only when the workbench has an image type with a field `bytes` of the type `bytes` that accepts `image/png` and a field `prompt` of the type `string`.',
    )
    expect(section).toContain('The address in call 10 is the address of a fake image service for a test.')
    expect(section).toContain('For a real generator, replace it with the address of the service.')
  })

  it('give each writeScript its wish, and no wish from the panel of the type', () => {
    expect([6, 8].map((number) => argumentsOf(number).wish)).toEqual([
      'The generator asks the image service for a batch of images of its prompt, keeps each raw image and its price as a candidate, shows the count and the time of the batch, and pushes the list of its list setting into the next step.',
      'The select step pushes the candidate of its selected ID, or the latest image when it has no ID, with its prompt, into the image of the product.',
    ])
    expect(sectionOf('The wish argument')).toContain('A wish from the panel of the type `Generator` gives no `wish`.')
    expect(sectionOf('The wish argument')).toContain('A wish from the panel of the type `Latest` gives no `wish`.')
  })

  it('give a wish from the wish box only for a script with no stored wish of the designer', () => {
    expect(sectionOf('The wish argument')).toContain(
      'only when the script of the type `Generator` has no stored wish of the designer.',
    )
  })
})

describe('the view of the topic generators', () => {
  it('gives Thumbnail a stable bytesUrl', () => {
    const code = blocksOf(body).find((block) => block.language === 'tsx')?.text ?? ''
    expect(code).toContain("import { useCallback } from 'react'")
    expect(code).toContain(
      "const bytesUrl = useCallback((value: string) => wishem.bytesUrl(value) ?? '', [wishem.bytesUrl])",
    )
    expect(code).toContain('bytesUrl={bytesUrl}')
  })

  it('saves the prompt on blur and on Enter, and the batch size on blur', () => {
    const code = blocksOf(body).find((block) => block.language === 'tsx')?.text ?? ''
    expect(code).toContain(
      "if (event.key === 'Enter') {\n              void wishem.setField('prompt', event.currentTarget.value)",
    )
    expect(code).toContain("void wishem.setField('prompt', event.currentTarget.value)")
    expect(code).toContain("void wishem.setField('batch', next)")
  })
})

describe('the view of the select step of the topic generators', () => {
  it('sets selected with a Pick button', () => {
    const code =
      blocksOf(sectionOf('The view of the select step')).find((block) => block.language === 'tsx')?.text ?? ''
    expect(code).toContain("void wishem.setField('selected', item.candidate)")
    expect(code).toContain('Pick')
  })
})

describe('a change of a generator', () => {
  it('says which generator the topic sidecars means', () => {
    expect(sectionOf('A change of a generator')).toContain(
      'In the topic `sidecars`, "the generator" is the generator of the prop map, not a generator of images.',
    )
  })
})

const WORKBENCH_IMAGE = ['workbench', 'Image']
const GENERATION_TYPE = ['workbench', 'Generation']

// The target and the label of the component type of each ID constant.
const TYPE_OF_CONSTANT = new Map([
  ['PRODUCT_IMAGE', ['product', 'Image']],
  ['IMAGE', WORKBENCH_IMAGE],
  ['IMAGE_BYTES', WORKBENCH_IMAGE],
  ['IMAGE_PROMPT', WORKBENCH_IMAGE],
  ['GENERATION', GENERATION_TYPE],
  ['PROMPT', GENERATION_TYPE],
  ['SETTINGS', GENERATION_TYPE],
  ['SERVICE', GENERATION_TYPE],
  ['TIME', GENERATION_TYPE],
  ['SEED', GENERATION_TYPE],
  ['PRICE', GENERATION_TYPE],
])

describe('the IDs of the code of the topic generators', () => {
  it.each(['The script', 'The view', 'The select step'])('each have the comment of their source in %s', (title) => {
    const code = blocksOf(sectionOf(title))[0]?.text ?? ''
    const lines = code.split('\n').filter((line) => /\b(ct|fld)_[0-9a-f-]{36}/.test(line))
    expect(lines.length).toBeGreaterThan(0)
    for (const line of lines) {
      const match = /^const (\w+) = '(ct|fld)_[0-9a-f-]{36}' \/\/ (componentType|fields\.(\d+)) of call (\d+)$/.exec(
        line,
      )
      expect(match, line).not.toBeNull()
      const [, name = '', kind, path, index, number] = match ?? []
      expect(path === 'componentType', line).toBe(kind === 'ct')
      const call = calls()[Number(number) - 1]
      expect(call.tool, line).toBe('addComponentType')
      expect([call.arguments.target, call.arguments.label], line).toEqual(TYPE_OF_CONSTANT.get(name))
      if (path !== 'componentType') {
        const label = name.split('_').at(-1)?.toLowerCase()
        expect(call.arguments.fields?.[Number(index)]?.label, line).toBe(label)
      }
    }
  })
})
