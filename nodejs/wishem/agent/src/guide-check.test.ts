import { createRequire } from 'node:module'
import { cpSync, mkdirSync, realpathSync, symlinkSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { STANDARD_FIELDS } from '@thrashplay/wishem-image-pipeline/stage-types'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { blocksOf } from '../tests/markdown-blocks.js'
import { installPackage, makeProject } from './check/packages-test-support.js'
import { createCodeChecker } from './check/checker.js'
import type { CodeChecker } from './check/checker.js'
import { readSystemPrompt } from './system-prompt.js'

// The examples run through the real check process of `dist/check/process.js`. Build the package first.
const TIMEOUT = 60_000

const ID = (letter: string) =>
  `${letter.repeat(8)}-${letter.repeat(4)}-4${letter.repeat(3)}-8${letter.repeat(3)}-${letter.repeat(12)}`

interface Fixture {
  readonly sidecar: object
  readonly definition: ComponentTypeDefinition
}

type FieldType = ComponentTypeDefinition['fields'][number]['type']

const fixtureOf = (letter: string, fields: readonly (readonly [name: string, type: FieldType])[]): Fixture => ({
  sidecar: {
    componentType: `ct_${ID(letter)}`,
    props: Object.fromEntries(fields.map(([name], index) => [name, `fld_${ID((index + 1).toString(16))}`])),
  },
  definition: {
    id: `ct_${ID(letter)}`,
    label: 'Example',
    fields: fields.map(([name, type], index) => ({ id: `fld_${ID((index + 1).toString(16))}`, label: name, type })),
  },
})

const withSecrets = ({ sidecar, definition }: Fixture, secrets: readonly string[]): Fixture => ({
  sidecar: { ...sidecar, secrets },
  definition,
})

const stageFixture = (): Fixture => {
  const { sidecar, definition } = fixtureOf(
    'd',
    STANDARD_FIELDS.map(({ name, type }) => [name, type] as const),
  )
  return { sidecar: { ...sidecar, stage: { each: true } }, definition }
}

const referenceFixture = (): Fixture => {
  const base = fixtureOf('4', [
    ['target', 'component'],
    ['prompt', 'string'],
  ])
  const fields = base.definition.fields.map((field) =>
    field.label === 'target' ? { ...field, requires: [{ name: 'image', type: 'string' }] } : field,
  )
  return { sidecar: base.sidecar, definition: { ...base.definition, fields } as ComponentTypeDefinition }
}

const listFixture = (): Fixture => {
  const base = fixtureOf('7', [
    ['target', 'component'],
    ['image', 'string'],
    ['images', 'image-list'],
  ])
  const fields = base.definition.fields.map((field) =>
    field.label === 'target' ? { ...field, requires: [{ name: 'images', type: 'image-list' }] } : field,
  )
  return { sidecar: base.sidecar, definition: { ...base.definition, fields } as ComponentTypeDefinition }
}

const pictureFixture = (): Fixture =>
  fixtureOf('9', [
    ['description', 'string'],
    ['service', 'string'],
    ['image', 'bytes'],
  ])

const assetsFixture = (): Fixture => {
  const base = fixtureOf('b', [
    ['prompt', 'string'],
    ['service', 'string'],
    ['target', 'component'],
    ['outputs', 'asset-list'],
    ['picked', 'asset'],
  ])
  const fields = base.definition.fields.map((field) =>
    field.label === 'target' ? { ...field, requires: [{ name: 'bytes', type: 'bytes', accept: ['image/*'] }] } : field,
  )
  return { sidecar: base.sidecar, definition: { ...base.definition, fields } as ComponentTypeDefinition }
}

const withRequirement = (base: Fixture, name: string, type: FieldType, accept?: string): Fixture => {
  const fields = base.definition.fields.map((field) =>
    field.label === 'target' ?
      { ...field, requires: [{ name, type, ...(accept === undefined ? {} : { accept }) }] }
    : field,
  )
  return { sidecar: base.sidecar, definition: { ...base.definition, fields } }
}

const filterFixture = (letter: string, option: string, type: FieldType): Fixture =>
  withRequirement(
    fixtureOf(letter, [
      ['images', 'image-list'],
      [option, type],
      ['target', 'component'],
    ]),
    'images',
    'image-list',
  )

const FILTERS: readonly (readonly [name: string, fixture: Fixture])[] = [
  ['Snap', filterFixture('c', 'palette', 'string')],
  ['Fill', filterFixture('d', 'minFill', 'number')],
  [
    'Best',
    withRequirement(
      fixtureOf('e', [
        ['images', 'image-list'],
        ['target', 'component'],
      ]),
      'bytes',
      'bytes',
      'image/*',
    ),
  ],
  [
    'Fit',
    withRequirement(
      fixtureOf('f', [
        ['images', 'image-list'],
        ['width', 'number'],
        ['height', 'number'],
        ['outline', 'string'],
        ['target', 'component'],
      ]),
      'images',
      'image-list',
    ),
  ],
]

/**
 * Copies the real `fast-png` and its dependencies into the pnpm layout of a project, for the side `workbench`.
 */
const installFastPng = (root: string): void => {
  // The package exports no `package.json`, so the folder comes from the entry `lib/index.js`.
  const real = dirname(dirname(createRequire(import.meta.url).resolve('fast-png')))
  const modules = (name: string) => join(root, 'node_modules', '.pnpm', `${name}@1.0.0`, 'node_modules')
  const link = (target: string, path: string) => {
    mkdirSync(dirname(path), { recursive: true })
    symlinkSync(target, path, 'dir')
  }
  for (const name of ['fast-png', 'fflate', 'iobuffer']) {
    const folder = join(modules(name), name)
    cpSync(realpathSync(join(dirname(real), name)), folder, { recursive: true })
    link(folder, name === 'fast-png' ? join(root, 'workbench', 'node_modules', name) : join(modules('fast-png'), name))
  }
}

const generatorFixture = (): Fixture => {
  const base = fixtureOf('c', [
    ['prompt', 'string'],
    ['service', 'string'],
    ['width', 'number'],
    ['height', 'number'],
    ['transparent', 'boolean'],
    ['target', 'component'],
    ['outputs', 'asset-list'],
    ['picked', 'asset'],
    ['batch', 'number'],
    ['list', 'string'],
    ['images', 'image-list'],
    ['price', 'number'],
  ])
  const requires: Record<string, unknown> = {
    target: [{ name: 'images', type: 'image-list' }],
    outputs: `ct_${ID('d')}`,
  }
  const fields = base.definition.fields.map((field) =>
    field.label in requires ? { ...field, requires: requires[field.label] } : field,
  )
  return { sidecar: base.sidecar, definition: { ...base.definition, fields } as ComponentTypeDefinition }
}

const latestFixture = (shared: readonly (readonly [name: string, type: FieldType])[] = []): Fixture => {
  const base = fixtureOf('f', [
    ['images', 'image-list'],
    ['target', 'component'],
    ['selected', 'string'],
  ])
  const requires = [
    { name: 'bytes', type: 'bytes', accept: 'image/*' },
    { name: 'prompt', type: 'string' },
    ...shared.map(([name, type]) => ({ name, type })),
  ]
  const fields = base.definition.fields.map((field) => (field.label === 'target' ? { ...field, requires } : field))
  return { sidecar: base.sidecar, definition: { ...base.definition, fields } as ComponentTypeDefinition }
}

interface GuideCase {
  readonly file: string
  readonly kind: 'script' | 'view'
  readonly language: 'ts' | 'tsx'
  readonly fixtures: readonly Fixture[]
  /**
   * The name of the script or of the view. Default: `Example`.
   */
  readonly name?: string
  /**
   * The heading of the section that holds the examples. Default: the whole topic.
   */
  readonly section?: string
  /**
   * The check gets the map of the toolkit of a workbench view.
   */
  readonly toolkit?: boolean
}

const GUIDES: readonly GuideCase[] = [
  {
    file: 'generators.md',
    kind: 'script',
    language: 'ts',
    name: 'Generator',
    section: 'The script',
    fixtures: [withSecrets(generatorFixture(), ['pixellab'])],
  },
  {
    file: 'generators.md',
    kind: 'script',
    language: 'ts',
    name: 'Latest',
    section: 'The select step',
    fixtures: [latestFixture()],
  },
  {
    file: 'generators.md',
    kind: 'view',
    language: 'tsx',
    name: 'Generator',
    section: 'The view',
    toolkit: true,
    fixtures: [generatorFixture()],
  },
  {
    file: 'generators.md',
    kind: 'view',
    language: 'tsx',
    name: 'Latest',
    section: 'The view of the select step',
    toolkit: true,
    fixtures: [latestFixture()],
  },
  {
    file: 'script-api.md',
    kind: 'script',
    language: 'ts',
    fixtures: [
      fixtureOf('1', [['count', 'number']]),
      fixtureOf('3', [
        ['moveX', 'number'],
        ['moveY', 'number'],
      ]),
      fixtureOf('5', [
        ['picked', 'asset'],
        ['prompt', 'string'],
      ]),
      fixtureOf('2', [
        ['total', 'number'],
        ['seed', 'number'],
      ]),
      referenceFixture(),
      listFixture(),
    ],
  },
  { file: 'sidecars.md', kind: 'script', language: 'ts', fixtures: [fixtureOf('1', [['count', 'number']])] },
  {
    file: 'stage-types.md',
    kind: 'script',
    language: 'ts',
    name: 'Upscale',
    section: 'A stage that costs money',
    fixtures: [withSecrets(stageFixture(), ['upscaler'])],
  },
  {
    file: 'stage-types.md',
    kind: 'script',
    language: 'ts',
    name: 'Flip',
    section: 'The example Flip',
    fixtures: [stageFixture()],
  },
  {
    file: 'tasks.md',
    kind: 'script',
    language: 'ts',
    name: 'Picture',
    fixtures: [withSecrets(pictureFixture(), ['pixellab']), assetsFixture()],
  },
  {
    file: 'view-api.md',
    kind: 'view',
    language: 'tsx',
    toolkit: true,
    fixtures: [
      fixtureOf('8', [['title', 'string']]),
      fixtureOf('1', [['title', 'string']]),
      fixtureOf('2', [['title', 'string']]),
      fixtureOf('3', [['image', 'asset']]),
      fixtureOf('6', [['mark', 'string']]),
      fixtureOf('a', []),
      fixtureOf('7', [['source', 'component']]),
      fixtureOf('4', [['items', 'reference-list']]),
    ],
  },
  { file: 'view-api.md', kind: 'script', language: 'ts', fixtures: [fixtureOf('6', [['mark', 'string']])] },
  { file: 'renderers.md', kind: 'view', language: 'tsx', fixtures: [fixtureOf('5', [['color', 'string']])] },
]

const UI = '@thrashplay/wishem-ui'
const toolkitMap = { [UI]: dirname(createRequire(import.meta.url).resolve(`${UI}/package.json`)) }

const guideText = (file: string): Promise<string> => readFile(new URL(`../guide/${file}`, import.meta.url), 'utf8')

const sectionOf = (text: string, section: string | undefined): string =>
  section === undefined ? text : (text.split(/^## /m).find((part) => part.startsWith(`${section}\n`)) ?? '')

let base: string
let checker: CodeChecker

beforeAll(async () => {
  base = await mkdtemp(join(tmpdir(), 'wishem-guide-check-'))
  await mkdir(join(base, 'scripts'))
  await mkdir(join(base, 'views'))
  checker = createCodeChecker()
})

afterAll(async () => {
  await checker.close()
  await rm(base, { recursive: true, force: true })
})

describe.each(GUIDES)(
  'the $language examples of guide/$file ($kind $name)',
  ({ file, kind, language, fixtures, section, toolkit, name = 'Example' }) => {
    it(
      'give no problem in the real check process',
      async () => {
        const text = sectionOf(await guideText(file), section)
        const examples = blocksOf(text).filter((block) => block.language === language)
        expect(examples).toHaveLength(fixtures.length)
        for (const [index, example] of examples.entries()) {
          const { sidecar, definition } = fixtures[index]
          const full = kind === 'view' ? { ...sidecar, kind: 'react' } : sidecar
          const result = await checker.checkCode(kind, name, example.text, JSON.stringify(full), [definition], {
            folder: join(base, kind === 'view' ? 'views' : 'scripts'),
            ...(toolkit === true ? { packages: toolkitMap } : {}),
          })
          expect({ file, line: example.line, problems: result.problems }).toEqual({
            file,
            line: example.line,
            problems: [],
          })
        }
      },
      TIMEOUT,
    )
  },
)

describe('the first ts example of guide/tasks.md', () => {
  it(
    'takes the names of its secrets from the sidecar',
    async () => {
      const [example] = blocksOf(await guideText('tasks.md')).filter((block) => block.language === 'ts')
      const { sidecar, definition } = pictureFixture()
      const result = await checker.checkCode('script', 'Picture', example.text, JSON.stringify(sidecar), [definition], {
        folder: join(base, 'scripts'),
      })
      expect(JSON.stringify(result.problems)).toContain('pixellab')
    },
    TIMEOUT,
  )
})

describe('the ts example of guide/generators.md', () => {
  it(
    'gives a problem that names pixellab with a sidecar that declares no secret',
    async () => {
      const [example] = blocksOf(await guideText('generators.md')).filter((block) => block.language === 'ts')
      const { sidecar, definition } = generatorFixture()
      const result = await checker.checkCode(
        'script',
        'Generator',
        example.text,
        JSON.stringify(sidecar),
        [definition],
        {
          folder: join(base, 'scripts'),
        },
      )
      expect(JSON.stringify(result.problems)).toContain('pixellab')
    },
    TIMEOUT,
  )
})

describe('a copy of the ts example of guide/generators.md', () => {
  it(
    'gives a problem when it pushes a string into images of the target',
    async () => {
      const [example] = blocksOf(await guideText('generators.md')).filter((block) => block.language === 'ts')
      const code = example.text.replace(/target: \{ images[^}]*\}/, "target: { images: 'x' }")
      expect(code).not.toBe(example.text)
      const { sidecar, definition } = withSecrets(generatorFixture(), ['pixellab'])
      const result = await checker.checkCode('script', 'Generator', code, JSON.stringify(sidecar), [definition], {
        folder: join(base, 'scripts'),
      })
      expect(JSON.stringify(result.problems)).toContain('string')
    },
    TIMEOUT,
  )
})

describe('a copy of the select block of guide/generators.md', () => {
  it(
    'gives a problem when it pushes a number into prompt of the target',
    async () => {
      const text = sectionOf(await guideText('generators.md'), 'The select step')
      const [example] = blocksOf(text).filter((block) => block.language === 'ts')
      const code = example.text.replace('{ target: push }', '{ target: { ...push, prompt: 1 } }')
      expect(code).not.toBe(example.text)
      const { sidecar, definition } = latestFixture()
      const result = await checker.checkCode('script', 'Latest', code, JSON.stringify(sidecar), [definition], {
        folder: join(base, 'scripts'),
      })
      expect(JSON.stringify(result.problems)).toContain('number')
    },
    TIMEOUT,
  )
})

describe('a copy of the select block of guide/generators.md with a number field and a boolean field', () => {
  it(
    'gives no problem',
    async () => {
      const text = sectionOf(await guideText('generators.md'), 'The select step')
      const [example] = blocksOf(text).filter((block) => block.language === 'ts')
      const code = example.text
        .replace("['prompt'] as const", "['prompt', 'width', 'tiled'] as const")
        .replace(
          'readonly prompt: string | undefined',
          'readonly prompt: string | undefined; readonly width: number | undefined; readonly tiled: boolean | undefined',
        )
      expect(code).toContain('readonly tiled')
      const { sidecar, definition } = latestFixture([
        ['width', 'number'],
        ['tiled', 'boolean'],
      ])
      const result = await checker.checkCode('script', 'Latest', code, JSON.stringify(sidecar), [definition], {
        folder: join(base, 'scripts'),
      })
      expect(result.problems).toEqual([])
    },
    TIMEOUT,
  )
})

describe('the ts examples of guide/packages.md', () => {
  let root: string

  beforeAll(() => {
    root = makeProject({ product: { dependencies: ['noise'] } }, base)
    installPackage(root, 'product', 'noise', 'typed', 'export declare function step(): number\n')
  })

  const checkOf = (code: string) => {
    const { sidecar, definition } = fixtureOf('1', [['count', 'number']])
    return checker.checkCode('script', 'Example', code, JSON.stringify(sidecar), [definition], {
      folder: join(root, 'product', 'scripts'),
    })
  }

  it(
    'give no problem against the fixture package noise',
    async () => {
      const examples = blocksOf(await guideText('packages.md')).filter((block) => block.language === 'ts')
      expect(examples.length).toBeGreaterThan(0)
      for (const example of examples) {
        expect({ line: example.line, problems: (await checkOf(example.text)).problems }).toEqual({
          line: example.line,
          problems: [],
        })
      }
    },
    TIMEOUT,
  )

  it(
    'fail for a call of step with a string',
    async () => {
      const code = [
        "import type { Script } from '@thrashplay/wishem-scripts'",
        "import { step } from 'noise'",
        '',
        "const script: Script<{ readonly count: number | undefined }> = { 'time/advance': () => ({ count: step('a') }) }",
        '',
        'export default script',
      ].join('\n')
      expect((await checkOf(code)).problems.length).toBeGreaterThan(0)
    },
    TIMEOUT,
  )
})

describe('the ts examples of guide/image-filters.md', () => {
  let root: string

  beforeAll(() => {
    root = makeProject({ workbench: { dependencies: ['fast-png'] } }, base)
    installFastPng(root)
  })

  const checkOf = (name: string, code: string, { sidecar, definition }: Fixture) =>
    checker.checkCode('script', name, code, JSON.stringify(sidecar), [definition], {
      folder: join(root, 'workbench', 'scripts'),
    })

  const examplesOf = async () =>
    blocksOf(await guideText('image-filters.md')).filter((block) => block.language === 'ts')

  it(
    'give no problem against the real fast-png',
    async () => {
      const examples = await examplesOf()
      expect(examples).toHaveLength(FILTERS.length)
      for (const [index, example] of examples.entries()) {
        const [name, fixture] = FILTERS[index]
        const { problems } = await checkOf(name, example.text, fixture)
        expect({ name, line: example.line, problems }).toEqual({ name, line: example.line, problems: [] })
      }
    },
    TIMEOUT,
  )

  it(
    'fail for a copy of Snap that writes a string into images of the target',
    async () => {
      const [snap] = await examplesOf()
      const code = snap.text.replace(/target: \{ images[^}]*\}/, "target: { images: 'a string' }")
      expect(code).not.toBe(snap.text)
      const [name, fixture] = FILTERS[0]
      expect(JSON.stringify((await checkOf(name, code, fixture)).problems)).toContain('string')
    },
    TIMEOUT,
  )
})

describe('the text of the guide', () => {
  it('script-api tells the agent to check a script and gives what a script imports', async () => {
    const text = await guideText('script-api.md')
    expect(text).toContain('`checkScript`')
    expect(text).toContain(
      'imports only files of its folder, types of `@thrashplay/wishem-scripts`, the values `task` and `stage` of `@thrashplay/wishem-scripts`, and the packages of the `package.json` of its side (`product/` or `workbench/`)',
    )
    expect(text).toContain('A package of `devDependencies` gives types only')
    expect(text).toContain('`.ts` path')
  })

  it('view-api tells the agent to check a view and gives what a view imports', async () => {
    const text = await guideText('view-api.md')
    expect(text).toContain('`checkView`')
    expect(text).toContain(
      'imports only `react`, `react-dom`, files of its folder, and types of `@thrashplay/wishem-renderer-react`',
    )
    expect(text).toContain('the components of the toolkit from `@thrashplay/wishem-ui`')
    expect(text).toContain('from no subpath of it')
  })

  it('sidecars says how the check makes a prop map from the labels', async () => {
    const text = await guideText('sidecars.md')
    expect(text).toContain('`checkScript`')
    expect(text).toContain('`checkView`')
    expect(text).toContain('no `props`')
    expect(text).toContain('label')
  })

  it('workbench-and-product says that each target can have a scripts folder', async () => {
    const text = await guideText('workbench-and-product.md')
    expect(text).toContain('Each target can have a scripts folder')
    expect(text).not.toContain('The target `workbench` has no folder of scripts')
  })

  it('names writeScript and writeView, and no topic says that no tool writes code', async () => {
    for (const file of ['script-api.md', 'view-api.md', 'sidecars.md']) {
      const text = await guideText(file)
      expect(text, file).toContain('`writeScript`')
      expect(text, file).toContain('`writeView`')
      expect(text, file).toContain('writes nothing when the check finds a problem')
    }
    for (const file of ['script-api.md', 'view-api.md', 'sidecars.md', 'workbench-and-product.md']) {
      const text = await guideText(file)
      expect(text, file).not.toMatch(/No tool writes/i)
      expect(text, file).not.toContain('#1015')
      expect(text, file).not.toContain('#875')
    }
  })

  it('view-api and the system prompt tell the agent that a player input of a product view uses wishem.send and a handler', async () => {
    const text = await guideText('view-api.md')
    expect(text).toContain('## A player input')
    expect(text).toContain('A view sends each click or pointer input with `wishem.send(name)`.')
    expect(text).toContain('Never use `wishem.setField` or `wishem.submit` for a player input.')
    expect(text).toContain('It refuses each other input with `not-permitted`')
    expect(text).not.toContain('gives the views of the product no input port')
    const prompt = await readSystemPrompt()
    expect(prompt).toContain('A player input of a view of the product')
    expect(prompt).toContain('uses `wishem.send(name)` and a handler with the same name')
    expect(prompt).toContain('the stage takes only custom events and the stop of a task')
    expect(text).toContain('The stage takes only `update/send` and `tasks/stop`.')
  })

  it('view-api tells the agent to keep a choice in a field and to set it with wishem.setField', async () => {
    const text = await guideText('view-api.md')
    const part = sectionOf(text, 'The prop wishem')
    expect(part).toContain('A choice that must stay after a reload goes in a field of the component.')
    expect(part).toContain('The view reads it from its prop and changes it with `wishem.setField`.')
    expect(part).toContain('Use view state only for a short display state.')
  })

  it('view-api gives the status of a task in a view', async () => {
    const text = await guideText('view-api.md')
    const words = ['wishem.task', 'wishem.stopTask()', 'wishem.taskOf(component)', 'IDLE_TASK', 'outOfDate']
    for (const word of [...words, "'idle'", "'working'", "'failed'", "'interrupted'"]) {
      expect(text).toContain(word)
    }
  })

  it('sidecars says that a write always writes a prop map', async () => {
    expect(await guideText('sidecars.md')).toContain('A write always writes a prop map')
  })

  it('workbench-and-product says that a write is live, that one undo restores the code, and that a view of the installed workbench cannot be written', async () => {
    const text = await guideText('workbench-and-product.md')
    expect(text).toContain('A write is live.')
    expect(text).toContain('One undo of the wish restores the code.')
    expect(text).toContain('A view of the installed workbench cannot be written.')
  })

  it('the system prompt names the write tools and tells the agent to read the code first and keep each hand edit', async () => {
    const prompt = await readSystemPrompt()
    expect(prompt).toContain('`writeScript`')
    expect(prompt).toContain('`writeView`')
    expect(prompt).toContain('Read the code first')
    expect(prompt).toContain('keep each hand edit that the wish does not change')
    expect(prompt).not.toContain('#1015')
    expect(prompt).not.toContain('#875')
    expect(prompt).not.toMatch(/No tool writes/i)
    expect(prompt).toContain('Correct each problem of a check')
  })

  it('names editScript and editView, and the rule of an edit', async () => {
    for (const file of ['script-api.md', 'view-api.md', 'sidecars.md']) {
      const text = await guideText(file)
      expect(text, file).toContain('`editScript`')
      expect(text, file).toContain('`editView`')
    }
    for (const file of ['script-api.md', 'view-api.md']) {
      const text = await guideText(file)
      expect(text, file).toContain('for a small change')
      expect(text, file).toContain('for a new')
    }
    for (const file of ['script-api.md', 'view-api.md', 'sidecars.md']) {
      const text = await guideText(file)
      expect(text, file).toContain('writes nothing when the check finds a problem')
    }
  })
})
