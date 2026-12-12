// The large fixture game of the bench case of the read share (#2269): 20 component types, 20 scripts, 20 views.
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { generateScriptTypes } from '@thrashplay/wishem-scripts/script-types'

export type FixtureFiles = Record<string, string>

type FieldKind = 'number' | 'string' | 'boolean'

type FieldSpec = readonly [label: string, kind: FieldKind]

interface TypeSpec {
  name: string
  /**
   * The first field is a number. The handlers change it.
   */
  fields: readonly FieldSpec[]
}

const TYPES: readonly TypeSpec[] = [
  {
    name: 'Room',
    fields: [
      ['size', 'number'],
      ['light', 'number'],
      ['heat', 'number'],
      ['title', 'string'],
      ['locked', 'boolean'],
    ],
  },
  {
    name: 'Guard',
    fields: [
      ['alert', 'number'],
      ['speed', 'number'],
      ['post', 'number'],
      ['mood', 'string'],
    ],
  },
  {
    name: 'Hero',
    fields: [
      ['health', 'number'],
      ['stamina', 'number'],
      ['gold', 'number'],
      ['title', 'string'],
      ['hidden', 'boolean'],
      ['role', 'string'],
    ],
  },
  {
    name: 'Door',
    fields: [
      ['angle', 'number'],
      ['strength', 'number'],
      ['state', 'string'],
      ['locked', 'boolean'],
    ],
  },
  {
    name: 'Light',
    fields: [
      ['level', 'number'],
      ['flicker', 'number'],
      ['range', 'number'],
      ['color', 'string'],
      ['on', 'boolean'],
    ],
  },
  {
    name: 'Score',
    fields: [
      ['points', 'number'],
      ['mark', 'number'],
      ['combo', 'number'],
      ['rank', 'string'],
    ],
  },
  {
    name: 'Torch',
    fields: [
      ['fuel', 'number'],
      ['glow', 'number'],
      ['lit', 'boolean'],
      ['holder', 'string'],
    ],
  },
  {
    name: 'Chest',
    fields: [
      ['loot', 'number'],
      ['weight', 'number'],
      ['locked', 'boolean'],
      ['owner', 'string'],
      ['trapped', 'boolean'],
    ],
  },
  {
    name: 'Trap',
    fields: [
      ['damage', 'number'],
      ['delay', 'number'],
      ['range', 'number'],
      ['armed', 'boolean'],
      ['kind', 'string'],
    ],
  },
  {
    name: 'Key',
    fields: [
      ['uses', 'number'],
      ['weight', 'number'],
      ['door', 'string'],
      ['broken', 'boolean'],
    ],
  },
  {
    name: 'Lever',
    fields: [
      ['angle', 'number'],
      ['force', 'number'],
      ['pulled', 'boolean'],
      ['target', 'string'],
    ],
  },
  {
    name: 'Bridge',
    fields: [
      ['length', 'number'],
      ['load', 'number'],
      ['height', 'number'],
      ['open', 'boolean'],
      ['material', 'string'],
    ],
  },
  {
    name: 'Gate',
    fields: [
      ['height', 'number'],
      ['speed', 'number'],
      ['open', 'boolean'],
      ['side', 'string'],
    ],
  },
  {
    name: 'Coin',
    fields: [
      ['value', 'number'],
      ['spin', 'number'],
      ['taken', 'boolean'],
      ['metal', 'string'],
    ],
  },
  {
    name: 'Potion',
    fields: [
      ['dose', 'number'],
      ['potency', 'number'],
      ['age', 'number'],
      ['color', 'string'],
      ['sealed', 'boolean'],
    ],
  },
  {
    name: 'Shield',
    fields: [
      ['guard', 'number'],
      ['wear', 'number'],
      ['weight', 'number'],
      ['equipped', 'boolean'],
      ['crest', 'string'],
    ],
  },
  {
    name: 'Bat',
    fields: [
      ['hunger', 'number'],
      ['speed', 'number'],
      ['asleep', 'boolean'],
      ['roost', 'string'],
    ],
  },
  {
    name: 'Slime',
    fields: [
      ['mass', 'number'],
      ['split', 'number'],
      ['acid', 'number'],
      ['hue', 'string'],
      ['awake', 'boolean'],
    ],
  },
  {
    name: 'Banner',
    fields: [
      ['sway', 'number'],
      ['height', 'number'],
      ['torn', 'boolean'],
      ['motto', 'string'],
    ],
  },
  {
    name: 'Clock',
    fields: [
      ['ticks', 'number'],
      ['rate', 'number'],
      ['stopped', 'boolean'],
      ['face', 'string'],
    ],
  },
]

export const LARGE_GAME_NAMES: readonly string[] = TYPES.map((spec) => spec.name)

export const LARGE_GAME_WISH = 'When a trap is reset, set its damage to 5, not 0.'

const TRAP = 'Trap'
const RULE_COUNT = 11
const SECTION_COUNT = 33
const HAND_SAVE_BASE = 1000

const hex = (value: number, width: number) => value.toString(16).padStart(width, '0')

const makeId = (prefix: string, a: number, b: number) => `${prefix}_${hex(a, 8)}-0000-4000-8000-${hex(b, 12)}`

const typeId = (index: number) => makeId('ct', 1, index + 1)
const fieldId = (index: number, field: number) => makeId('fld', index + 1, field + 1)

const lower = (name: string) => name.toLowerCase()

const definitionOf = (spec: TypeSpec, index: number): ComponentTypeDefinition => ({
  id: typeId(index),
  label: spec.name,
  fields: spec.fields.map(([label, type], field) => ({ id: fieldId(index, field), label, type })),
})

const defaultOf = (kind: FieldKind): unknown =>
  kind === 'number' ? 0
  : kind === 'string' ? 'none'
  : false

const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`

const modelFiles = (): FixtureFiles => {
  const files: FixtureFiles = {}
  const entities = TYPES.map((spec, index) => {
    files[`product/model/definitions/${typeId(index)}.json`] = json(definitionOf(spec, index))
    return {
      id: makeId('e', 1, index + 1),
      enabled: true,
      components: [
        {
          id: makeId('c', 1, index + 1),
          type: typeId(index),
          enabled: true,
          fields: Object.fromEntries(spec.fields.map(([, kind], field) => [fieldId(index, field), defaultOf(kind)])),
        },
      ],
    }
  })
  files['product/model/state.json'] = json({ entities })
  return files
}

/**
 * The text of the rule `j` of a script: a function of 11 lines that uses `clamp`.
 */
const ruleText = (index: number, j: number) => {
  const limit = 40 + index * 7 + j * 3
  return [
    `/** The rule ${String(j)} keeps the value below ${String(limit)}. */`,
    `const rule${String(j)} = (value: number, tick: number): number => {`,
    `  const base = value + tick * ${String(j)}`,
    `  if (base > ${String(limit)}) {`,
    `    return clamp(base - ${String(limit)}, 0, ${String(limit)})`,
    '  }',
    '  if (base < 0) {',
    '    return 0',
    '  }',
    '  return base',
    '}',
    '',
  ].join('\n')
}

interface ScriptChange {
  /**
   * The value of the first field that `time/advance` gives.
   */
  advance?: number
  /**
   * The value of the first field that the reset event gives.
   */
  reset?: number
}

const scriptText = (spec: TypeSpec, index: number, change: ScriptChange = {}): string => {
  const name = spec.name
  const primary = spec.fields[0]?.[0] ?? ''
  const rules = Array.from({ length: RULE_COUNT }, (_, j) => `rule${String(j + 1)}`)
  const advance = change.advance === undefined ? 'next' : `${String(change.advance)} + Math.min(next, 0)`
  return [
    `import type { Handlers } from './${name}.script.gen.ts'`,
    "import { clamp } from './math.ts'",
    '',
    ...Array.from({ length: RULE_COUNT }, (_, j) => ruleText(index, j + 1)),
    `const RULES = [${rules.join(', ')}]`,
    '',
    'export default {',
    `  'time/advance': ({ ${primary} }, { event }) => {`,
    `    if (typeof ${primary} !== 'number') {`,
    '      return undefined',
    '    }',
    `    const next = RULES.reduce((total, rule) => rule(total, event.ticks), ${primary})`,
    `    return { ${primary}: ${advance} }`,
    '  },',
    `  '${lower(name)}-reset': () => {`,
    `    return { ${primary}: ${String(change.reset ?? 0)} }`,
    '  },',
    `} satisfies Handlers<'${lower(name)}-reset'>`,
    '',
  ].join('\n')
}

/**
 * The text of a view: a heading from `label` and `SECTION_COUNT` sections of 4 lines.
 */
const viewText = (spec: TypeSpec): string => {
  const name = spec.name
  const labels = spec.fields.map(([label]) => label)
  const sections = Array.from({ length: SECTION_COUNT }, (_, k) => {
    const label = labels[k % labels.length] ?? ''
    return [
      `    <section aria-label='${name} part ${String(k + 1)}'>`,
      `      <h3>{label('${label}')}</h3>`,
      `      <p>{String(${label})}</p>`,
      '    </section>',
    ].join('\n')
  })
  return [
    "import type { ViewTools } from '@thrashplay/wishem-renderer-react'",
    "import { label } from './format.ts'",
    '',
    'interface Props {',
    ...spec.fields.map(([field, kind]) => `  ${field}: ${kind} | undefined`),
    '  wishem: ViewTools',
    '}',
    '',
    `const ${name} = ({ ${labels.join(', ')} }: Props) => (`,
    `  <section aria-label='${name}'>`,
    `    <h2>{label('${name}')}</h2>`,
    ...sections,
    '  </section>',
    ')',
    '',
    `export default ${name}`,
    '',
  ].join('\n')
}

const propMap = (spec: TypeSpec, index: number) =>
  Object.fromEntries(spec.fields.map(([label], field) => [label, fieldId(index, field)]))

const MATH = [
  '/** Keeps `value` between `low` and `high`. */',
  'export const clamp = (value: number, low: number, high: number): number => Math.min(Math.max(value, low), high)',
  '',
].join('\n')

const FORMAT = [
  '/** The text of a heading or a name of a field. */',
  'export const label = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)',
  '',
].join('\n')

const HERO = LARGE_GAME_NAMES.indexOf('Hero')

const codeFiles = (): FixtureFiles => {
  const files: FixtureFiles = { 'product/scripts/math.ts': MATH, 'product/views/format.ts': FORMAT }
  TYPES.forEach((spec, index) => {
    const change = spec.name === TRAP ? { reset: 0 } : {}
    files[`product/scripts/${spec.name}.ts`] = scriptText(spec, index, change)
    files[`product/scripts/${spec.name}.script.json`] = json({
      componentType: typeId(index),
      props: propMap(spec, index),
    })
    files[`product/views/${spec.name}.tsx`] = viewText(spec)
    files[`product/views/${spec.name}.view.json`] = json({
      kind: 'react',
      componentType: typeId(index),
      props: propMap(spec, index),
    })
  })
  files['product/views/Hero.input.json'] = json({
    componentType: typeId(HERO),
    event: 'hero-reset',
    actions: { reset: { button: ['KeyR'] } },
  })
  return files
}

/**
 * The files of the product folder, by the path under the folder of the fixture: `product/model`, `product/scripts`,
 * and `product/views`. The generated type files come from `writeLargeGame`.
 */
export const largeGameFiles = (): FixtureFiles => ({ ...modelFiles(), ...codeFiles() })

export const largeGameDefinitions = (): ComponentTypeDefinition[] => TYPES.map(definitionOf)

const trapSpec = (): TypeSpec => {
  const spec = TYPES.find((entry) => entry.name === TRAP)
  if (spec === undefined) {
    throw new Error('the fixture has no type Trap')
  }
  return spec
}

/**
 * The script `Trap` that the wish asks for: `{ damage: 5 }` in `trap-reset`.
 */
export const largeGameAnswer = (): { name: 'Trap'; code: string } => ({
  name: TRAP,
  code: scriptText(trapSpec(), LARGE_GAME_NAMES.indexOf(TRAP), { reset: 5 }),
})

/**
 * The script `Trap` with `damage` `1000 + k` in `time/advance`.
 */
export const largeGameHandSave = (k: number): string =>
  scriptText(trapSpec(), LARGE_GAME_NAMES.indexOf(TRAP), { advance: HAND_SAVE_BASE + k })

/**
 * The 41 calls of the wish: 20 reads of a script, 20 reads of a view, and one write of `Trap`.
 */
export const largeGameCalls = (): { tool: string; arguments: Record<string, unknown> }[] => {
  const target = 'product'
  const answer = largeGameAnswer()
  return [
    ...LARGE_GAME_NAMES.map((name) => ({ tool: 'readScript', arguments: { target, name } })),
    ...LARGE_GAME_NAMES.map((name) => ({ tool: 'readView', arguments: { target, name } })),
    { tool: 'writeScript', arguments: { target, name: answer.name, code: answer.code } },
  ]
}

/**
 * Writes the files of `largeGameFiles()` under `folder`, and the generated type file of each script.
 */
export const writeLargeGame = async (folder: string): Promise<void> => {
  for (const [path, text] of Object.entries(largeGameFiles())) {
    const target = join(folder, path)
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, text)
  }
  const result = await generateScriptTypes({
    definitions: largeGameDefinitions(),
    scripts: join(folder, 'product', 'scripts'),
    command: 'the bench case of the read share',
  })
  if (result.errors.length > 0) {
    throw new Error(`the generated types of the fixture: ${result.errors.join('; ')}`)
  }
}
