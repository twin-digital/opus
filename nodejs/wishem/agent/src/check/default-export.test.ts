import { join } from 'node:path'
import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { scriptSidecarTypes } from '@thrashplay/wishem-scripts/script-types'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { checkScriptDefaultExport, scriptProbe } from './default-export.js'
import { AMBIENT_SCRIPT, compilerOptions, createCheckHost, createHostSession } from './host.js'

const FOLDER = '/virtual/project/scripts'
const SESSION = createHostSession()
const COLOR = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const COLOR_FIELD = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'
const TARGET_FIELD = 'fld_6f7a8b9c-0d1e-4f2a-9b3c-5d6e7f809102'

const definition = {
  id: COLOR,
  label: 'Color',
  fields: [
    { id: COLOR_FIELD, label: 'color', type: 'string' },
    { id: TARGET_FIELD, label: 'target', type: 'component', requires: [{ name: 'image', type: 'string' }] },
  ],
} as ComponentTypeDefinition

const SIDECAR = JSON.stringify({ componentType: COLOR, props: { color: COLOR_FIELD, target: TARGET_FIELD } })

const problemsOf = (code: string, files: Record<string, string> = {}, isStage = false) => {
  const types = scriptSidecarTypes('A.script.json', SIDECAR, [definition], 'checkScript')
  const codePath = join(FOLDER, 'A.ts')
  const probePath = join(FOLDER, '__wishem_probe__.ts')
  const memory = new Map([
    [codePath, code],
    [join(FOLDER, 'A.script.gen.ts'), types.text ?? ''],
    [probePath, scriptProbe('A')],
    [join(FOLDER, '__wishem_ambient__.d.ts'), AMBIENT_SCRIPT],
  ])
  const host = createCheckHost({
    kind: 'script',
    root: FOLDER,
    folder: FOLDER,
    memory,
    answers: new Map(Object.entries(files)),
    session: SESSION,
  })
  const program = ts.createProgram({
    rootNames: [join(FOLDER, '__wishem_ambient__.d.ts'), codePath, probePath],
    options: compilerOptions('script'),
    host,
  })
  const own = program.getSemanticDiagnostics(program.getSourceFile(codePath))
  return {
    own: own.map((diagnostic) => diagnostic.code),
    problems: checkScriptDefaultExport({
      program,
      name: 'A',
      codePath,
      probePath,
      propNames: new Set(Object.keys(types.props ?? {})),
      isStage,
    }),
  }
}

const messages = (code: string) => problemsOf(code).problems.map((problem) => problem.message)

const TYPES =
  "import type { Handlers, Props, Refs } from './A.script.gen.ts'\nimport type { Script } from '@thrashplay/wishem-scripts'\n"

describe('the script of a stage type', () => {
  const STAGE_MESSAGE = 'A.ts: the script of a stage type is made with stage()'
  const stageMessages = (code: string) => problemsOf(code, {}, true).problems.map((problem) => problem.message)

  it('refuses a run made with task()', () => {
    const code =
      "import { task } from '@thrashplay/wishem-scripts'\nexport default { run: task(async () => undefined) }\n"
    expect(stageMessages(code)).toEqual([STAGE_MESSAGE])
  })

  it('accepts a script made with stage()', () => {
    const code = "import { stage } from '@thrashplay/wishem-scripts'\nexport default stage(() => ({ pictures: [] }))\n"
    expect(stageMessages(code)).toEqual([])
  })
})

describe('the default export of a script', () => {
  it('accepts the form of the sample scripts', () => {
    const code = `${TYPES}export default { 'time/advance': () => ({ color: '#fff' }) } satisfies Handlers\n`
    expect(problemsOf(code)).toEqual({ own: [], problems: [] })
  })

  it('accepts Script<Props>, a custom name, and an empty object', () => {
    expect(messages(`${TYPES}export default { start: () => ({ color: 'a' }) } satisfies Script<Props>`)).toEqual([])
    expect(
      messages(`${TYPES}export default { 'reset-color': () => ({ color: 'a' }) } satisfies Handlers<'reset-color'>`),
    ).toEqual([])
    expect(messages('export default {}')).toEqual([])
  })

  it('accepts its own Props and Refs', () => {
    const code = [
      "import type { Script } from '@thrashplay/wishem-scripts'",
      'interface Props { readonly color: string | undefined; readonly target: string | undefined }',
      'type Refs = { readonly target: { readonly image: string | undefined } }',
      "export default { start: (_p, { ref }) => ({ color: ref('target')?.image }) } satisfies Script<Props, never, Refs>",
    ].join('\n')
    expect(problemsOf(code).problems).toEqual([])
  })

  it('accepts a ref of a component field and a result with through', () => {
    const code = `${TYPES}export default { start: (_p, { ref }) => ({ through: { target: { image: ref('target')?.image } } }) } satisfies Handlers\n`
    expect(problemsOf(code)).toEqual({ own: [], problems: [] })
  })

  it('refuses no default export, a function, an array, and a number', () => {
    const text = 'A.ts: the default export is not an object of handlers'
    expect(messages('export const x = 1')).toEqual([text])
    expect(messages('export default () => ({})')).toEqual([text])
    expect(messages('export default [1]')).toEqual([text])
    expect(messages('export default 3')).toEqual([text])
  })

  it('refuses a handler that is not a function', () => {
    expect(messages('export default { start: 3 }')).toEqual(['A.ts: the handler "start" is not a function'])
  })

  it('refuses a handler name that is not correct', () => {
    expect(messages('export default { Reset_Title: () => undefined }')).toEqual([
      'A.ts: the handler name "Reset_Title" is not correct. A custom name has lowercase letters, digits, and hyphens.',
    ])
  })

  it('refuses a handler with no annotation and a wrong result at the default export', () => {
    const code = `${TYPES}\nexport default { 'time/advance': () => ({ color: 1 }) }\n`
    const [problem] = problemsOf(code).problems
    expect(problem).toMatchObject({ file: 'A.ts', code: 'TS1360', line: 4, column: 1 })
  })

  it('refuses an async handler', () => {
    const code = `${TYPES}export default { start: async () => ({ color: 'a' }) }\n`
    expect(problemsOf(code).problems).toHaveLength(1)
  })

  it('refuses through: undefined', () => {
    const code = `${TYPES}export default { start: () => ({ through: undefined }) }\n`
    expect(problemsOf(code).problems).toHaveLength(1)
  })

  it('refuses a prop that the prop map does not have', () => {
    const code = `${TYPES}export default { start: () => ({ color: '#b91c1c', colour: '#b91c1c' }) }\n`
    expect(messages(code)).toEqual([
      'The handler "start" returns the prop "colour", which the prop map of A.script.json does not hold.',
    ])
  })

  it('checks a class instance and gives no problem for a result with an index signature', () => {
    const klass = `${TYPES}class R { color = 'a'; other = 1 }\nexport default { start: () => new R() }\n`
    expect(messages(klass)).toEqual([
      'The handler "start" returns the prop "other", which the prop map of A.script.json does not hold.',
    ])
    const index = `${TYPES}const r: Record<string, string> = {}\nexport default { start: () => r }\n`
    expect(messages(index)).toEqual([])
  })

  it('runs the probe only when the rules pass', () => {
    const code = `${TYPES}export default { start: 3, other: () => ({ color: 1 }) }\n`
    expect(messages(code)).toEqual(['A.ts: the handler "start" is not a function'])
  })

  it('names the types of the script in the probe', () => {
    expect(scriptProbe('A')).toContain("from './A.ts'")
    expect(scriptProbe('A')).toContain("from './A.script.gen.ts'")
  })
})
