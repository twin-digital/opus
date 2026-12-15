// The fixture game of the bench case of the time of a wish (#2136): 6 component types, 6 scripts, 6 views.
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { generateScriptTypes } from '@thrashplay/wishem-scripts/script-types'

export type FixtureFiles = Record<string, string>

type FieldKind = 'number' | 'string' | 'boolean'

interface TypeSpec {
  name: string
  /**
   * The first field is a number. The handlers change it.
   */
  fields: readonly (readonly [label: string, kind: FieldKind])[]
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
]

const RULE_COUNT = 14
const HAND_SAVE_NAME = 'Score'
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

const modelFiles = (): FixtureFiles => {
  const files: FixtureFiles = {}
  const entities = TYPES.map((spec, index) => {
    files[`product/model/definitions/${typeId(index)}.json`] = `${JSON.stringify(definitionOf(spec, index), null, 2)}\n`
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
  files['product/model/state.json'] = `${JSON.stringify({ entities }, null, 2)}\n`
  return files
}

const tsType = (kind: FieldKind) => kind

/**
 * The text of the rule `j` of a script: a helper function of 11 lines.
 */
const ruleText = (index: number, j: number) => {
  const limit = 40 + index * 7 + j * 3
  return [
    `/** The rule ${String(j)} keeps the value below ${String(limit)}. */`,
    `const rule${String(j)} = (value: number, tick: number): number => {`,
    `  const base = value + tick * ${String(j)}`,
    `  if (base > ${String(limit)}) {`,
    `    return base - ${String(limit)}`,
    '  }',
    '  if (base < 0) {',
    '    return 0',
    '  }',
    '  return base',
    '}',
    '',
  ].join('\n')
}

/**
 * The text of a script. `mark` is the constant that the handler of `Score` sets.
 */
const scriptText = (spec: TypeSpec, index: number, mark?: number): string => {
  const name = spec.name
  const primary = spec.fields[0]?.[0] ?? ''
  const props = spec.fields.map(([label]) => label)
  const rules = Array.from({ length: RULE_COUNT }, (_, j) => `rule${String(j + 1)}`)
  const lines = [
    `import type { Handlers } from './${name}.script.gen.js'`,
    '',
    ...(mark === undefined ? [] : [`const MARK = ${String(mark)}`, '']),
    ...Array.from({ length: RULE_COUNT }, (_, j) => ruleText(index, j + 1)),
    `const RULES = [${rules.join(', ')}]`,
    '',
    'export default {',
    `  'time/advance': ({ ${primary} }, { event }) => {`,
    `    if (typeof ${primary} !== 'number') {`,
    '      return undefined',
    '    }',
    `    const next = RULES.reduce((total, rule) => rule(total, event.ticks), ${primary})`,
    `    return { ${primary}: next${mark === undefined ? '' : ', mark: MARK'} }`,
    '  },',
    `  '${lower(name)}-reset': ({ ${primary} }) => {`,
    `    return typeof ${primary} === 'number' ? { ${primary}: 0 } : undefined`,
    '  },',
    `} satisfies Handlers<'${lower(name)}-reset'>`,
    '',
  ]
  void props
  return lines.join('\n')
}

const viewText = (spec: TypeSpec): string => {
  const name = spec.name
  const members = spec.fields.map(([label, kind]) => `  ${label}: ${tsType(kind)} | undefined`)
  const labels = spec.fields.map(([label]) => label)
  return [
    "import type { ViewTools } from '@thrashplay/wishem-renderer-react'",
    '',
    'interface Props {',
    ...members,
    '  wishem: ViewTools',
    '}',
    '',
    `const ${name} = ({ ${labels.join(', ')} }: Props) => (`,
    `  <section aria-label='${name}'>`,
    ...labels.map((label) => `    <p>${label} {String(${label})}</p>`),
    '  </section>',
    ')',
    '',
    `export default ${name}`,
    '',
  ].join('\n')
}

const propMap = (spec: TypeSpec, index: number) =>
  Object.fromEntries(spec.fields.map(([label], field) => [label, fieldId(index, field)]))

const codeFiles = (): FixtureFiles => {
  const files: FixtureFiles = {}
  TYPES.forEach((spec, index) => {
    const mark = spec.name === HAND_SAVE_NAME ? HAND_SAVE_BASE : undefined
    files[`product/scripts/${spec.name}.ts`] = scriptText(spec, index, mark)
    files[`product/scripts/${spec.name}.script.json`] =
      `${JSON.stringify({ componentType: typeId(index), props: propMap(spec, index) }, null, 2)}\n`
    files[`product/views/${spec.name}.tsx`] = viewText(spec)
    files[`product/views/${spec.name}.view.json`] =
      `${JSON.stringify({ kind: 'react', componentType: typeId(index), props: propMap(spec, index) }, null, 2)}\n`
  })
  return files
}

/**
 * The files of the product folder, by the path under the folder of the fixture: `product/model`, `product/scripts`,
 * and `product/views`. A script has its sidecar. The generated type files come from `writeFixture`.
 */
export const wishFixture = (): FixtureFiles => ({ ...modelFiles(), ...codeFiles() })

/**
 * Writes the files of `wishFixture()` under `folder`, and the generated type file of each script.
 */
export const writeFixture = async (folder: string): Promise<void> => {
  for (const [path, text] of Object.entries(wishFixture())) {
    const target = join(folder, path)
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, text)
  }
  const result = await generateScriptTypes({
    definitions: TYPES.map(definitionOf),
    scripts: join(folder, 'product', 'scripts'),
    command: 'the bench case of the time of a wish',
  })
  if (result.errors.length > 0) {
    throw new Error(`the generated types of the fixture: ${result.errors.join('; ')}`)
  }
}

const WRITE_ORDER = 'S1 S2 S1 V1 S3 S2 S4 V2 S1 S5 V1 S3 V3 S2 S4 V2 S5 S1 V3 S3 V1 V2'.split(' ')

/**
 * The text of write `n` of a file: the base text, and the lines `const step1 = 1` to `const step<n> = <n>` before the
 * default export.
 */
const writtenText = (base: string, n: number): string => {
  const steps = Array.from({ length: n }, (_, k) => `const step${String(k + 1)} = ${String(k + 1)}\n`).join('')
  const at = base.indexOf('export default')
  return `${base.slice(0, at)}${steps}\n${base.slice(at)}`
}

/**
 * The 34 calls of the wish of the bench case: 12 reads, then 22 writes.
 */
export const fixtureCalls = (): { tool: string; arguments: Record<string, unknown> }[] => {
  const files = wishFixture()
  const names = TYPES.map((spec) => spec.name)
  const target = 'product'
  const reads = [
    ...names.map((name) => ({ tool: 'readScript', arguments: { target, name } })),
    ...names.map((name) => ({ tool: 'readView', arguments: { target, name } })),
  ]
  const counts = new Map<string, number>()
  const writes = WRITE_ORDER.map((token) => {
    const view = token.startsWith('V')
    const name = names[Number(token.slice(1)) - 1] ?? ''
    const key = `${token.slice(0, 1)}${name}`
    const n = (counts.get(key) ?? 0) + 1
    counts.set(key, n)
    const base = files[view ? `product/views/${name}.tsx` : `product/scripts/${name}.ts`] ?? ''
    return { tool: view ? 'writeView' : 'writeScript', arguments: { target, name, code: writtenText(base, n) } }
  })
  return [...reads, ...writes]
}

/**
 * The text of the script `Score` with the constant `1000 + k` of the field `mark`.
 */
export const handSaveText = (k: number): string => {
  const spec = TYPES.find((entry) => entry.name === HAND_SAVE_NAME)
  if (spec === undefined) {
    throw new Error('the fixture has no script Score')
  }
  return scriptText(spec, TYPES.indexOf(spec), HAND_SAVE_BASE + k)
}
