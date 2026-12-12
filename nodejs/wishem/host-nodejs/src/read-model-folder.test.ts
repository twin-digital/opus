import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { validateModel } from '@thrashplay/wishem-core'
import type { Problem } from '@thrashplay/wishem-core'
import { locateProblems, modelRowMessage, readModelFolder, toAbsoluteSources, withSource } from './read-model-folder.js'
import { comp } from './test/components.js'

const CT = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const FLD = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const E = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'

const definition = (type = 'string') => ({ id: CT, label: 'AppBar', fields: [{ id: FLD, label: 'title', type }] })
const state = { entities: [{ id: E, enabled: true, components: [comp(E, CT, { [FLD]: 'Wishem' })] }] }

describe('readModelFolder', () => {
  let folder: string

  beforeEach(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'wishem-folder-'))
  })

  afterEach(async () => {
    await rm(folder, { recursive: true, force: true })
  })

  const write = async (name: string, content: unknown) => {
    await mkdir(path.dirname(path.join(folder, name)), { recursive: true })
    await writeFile(path.join(folder, name), typeof content === 'string' ? content : JSON.stringify(content))
  }

  it('reads one component type and one entity', async () => {
    await write(`definitions/${CT}.json`, definition())
    await write('state.json', state)
    const result = await readModelFolder(folder)
    expect(result.problems).toEqual([])
    expect(result.data).toStrictEqual({ definitions: [definition()], entities: state.entities })
  })

  it('gives a problem that names state.json when the file is missing', async () => {
    const result = await readModelFolder(folder)
    expect(result.data).toBeUndefined()
    expect(result.problems).toStrictEqual([
      { severity: 'error', message: 'the file does not exist', path: [], source: 'state.json' },
    ])
    expect(result.definitionFiles).toEqual([])
  })

  it('gives a problem with the error text when state.json cannot be read', async () => {
    await mkdir(path.join(folder, 'state.json'))
    const result = await readModelFolder(folder)
    expect(result.data).toBeUndefined()
    expect(result.problems).toHaveLength(1)
    expect(result.problems[0]?.source).toBe('state.json')
    expect(result.problems[0]?.message).toMatch(/^the file cannot be read \(.*EISDIR/)
  })

  it('gives the problem of state.json before the problems of definition files', async () => {
    await write('state.json', '{')
    await write('definitions/a.json', '{')
    await write('definitions/b.json', '{')
    const result = await readModelFolder(folder)
    expect(result.problems.map((problem) => problem.source)).toEqual([
      'state.json',
      path.join('definitions', 'a.json'),
      path.join('definitions', 'b.json'),
    ])
  })

  it('gives data with no entities for a state.json that holds null', async () => {
    await write('state.json', 'null')
    const result = await readModelFolder(folder)
    expect(result.problems).toEqual([])
    expect(result.data).toStrictEqual({ definitions: [], entities: undefined })
  })

  it('gives no component types and no problem when definitions is absent or empty', async () => {
    await write('state.json', { entities: [] })
    expect((await readModelFolder(folder)).data).toEqual({ definitions: [], entities: [] })
    await mkdir(path.join(folder, 'definitions'))
    const result = await readModelFolder(folder)
    expect(result.data).toEqual({ definitions: [], entities: [] })
    expect(result.problems).toEqual([])
  })

  it('ignores files that do not end in .json', async () => {
    await write('state.json', { entities: [] })
    await write('definitions/notes.txt', 'not json')
    const result = await readModelFolder(folder)
    expect(result.problems).toEqual([])
    expect(result.data).toEqual({ definitions: [], entities: [] })
  })

  it('gives a problem that names the path when the folder does not exist', async () => {
    const missing = path.join(folder, 'nope')
    const result = await readModelFolder(missing)
    expect(result.data).toBeUndefined()
    expect(result.problems[0]?.source).toBe(missing)
    expect(result.problems[0]?.message).toBe(`the model folder ${missing} does not exist`)
  })

  it('takes the ID from the file content, not the file name', async () => {
    await write('definitions/app-bar.json', definition())
    await write('state.json', { entities: [] })
    const result = await readModelFolder(folder)
    expect((result.data as { definitions: { id: string }[] }).definitions[0]?.id).toBe(CT)
  })

  it('gives a problem that names state.json for text that is not valid JSON', async () => {
    await write('state.json', '{ "entities": [')
    const result = await readModelFolder(folder)
    expect(result.data).toBeUndefined()
    expect(result.problems[0]?.source).toBe('state.json')
    expect(result.problems[0]?.message).toContain('not valid JSON')
  })

  it('gives a problem that names a definition file that is not valid JSON', async () => {
    await write('state.json', state)
    await write('definitions/bad.json', '{')
    const result = await readModelFolder(folder)
    expect(result.data).toBeUndefined()
    expect(result.problems[0]?.source).toBe(path.join('definitions', 'bad.json'))
  })

  it('names the definition file for a problem in a definition', async () => {
    await write(`definitions/${CT}.json`, definition('date'))
    await write('state.json', state)
    const result = await readModelFolder(folder)
    const validation = validateModel(result.data)
    expect(validation.ok).toBe(false)
    if (!validation.ok) {
      const problems = withSource(validation.problems, result)
      expect(problems.some((problem) => problem.source === path.join('definitions', `${CT}.json`))).toBe(true)
    }
  })

  it('names state.json for a component type that is not defined', async () => {
    await write('state.json', state)
    const result = await readModelFolder(folder)
    const validation = validateModel(result.data)
    expect(validation.ok).toBe(false)
    if (!validation.ok) {
      const problems = withSource(validation.problems, result)
      expect(problems.some((problem) => problem.source === 'state.json')).toBe(true)
    }
  })

  it('reads the assets of state.json into the data', async () => {
    const A = 'a_11111111-2222-4333-8444-555555555555'
    const assets = [{ id: A, enabled: true, components: [comp(A, CT, { [FLD]: 'x' })] }]
    await write(`definitions/${CT}.json`, definition())
    await write('state.json', { ...state, assets })
    const result = await readModelFolder(folder)
    expect(result.problems).toEqual([])
    expect(result.data).toEqual({ definitions: [definition()], entities: state.entities, assets })
  })

  it('names state.json for a problem of an asset', async () => {
    const A = 'a_11111111-2222-4333-8444-555555555555'
    const hashDefinition = { id: CT, label: 'Image', fields: [{ id: FLD, label: 'data', type: 'bytes' }] }
    const assets = [{ id: A, enabled: true, components: [comp(A, CT, { [FLD]: 'not a hash' })] }]
    await write(`definitions/${CT}.json`, hashDefinition)
    await write('state.json', { entities: [], assets })
    const result = await readModelFolder(folder)
    const validation = validateModel(result.data)
    expect(validation.ok).toBe(false)
    if (!validation.ok) {
      const problems = withSource(validation.problems, result)
      expect(problems.some((problem) => problem.path[0] === 'assets' && problem.source === 'state.json')).toBe(true)
    }
  })

  it('reads the definition files in the order of their names', async () => {
    const names = ['f', 'c', 'a', 'e', 'b', 'd']
    for (const name of names) {
      await write(`definitions/${name}.json`, { name })
    }
    await write('state.json', { entities: [] })
    const result = await readModelFolder(folder)
    const sorted = ['a', 'b', 'c', 'd', 'e', 'f']
    expect(result.definitionFiles).toEqual(sorted.map((name) => path.join('definitions', `${name}.json`)))
    expect((result.data as { definitions: unknown[] }).definitions).toEqual(sorted.map((name) => ({ name })))
  })

  it('gives a problem that names the path when the path is a file', async () => {
    await write('model-file', 'text')
    const target = path.join(folder, 'model-file')
    const result = await readModelFolder(target)
    expect(result.data).toBeUndefined()
    expect(result.problems[0]?.source).toBe(target)
  })

  it('names a line number of two digits', async () => {
    await write('state.json', `{${'\n'.repeat(11)}x}`)
    const result = await readModelFolder(folder)
    expect(result.problems[0]).toMatchObject({ message: 'the text is not valid JSON', line: 12, column: 1 })
  })

  it('names no line for an empty file', async () => {
    await write('state.json', '')
    const result = await readModelFolder(folder)
    expect(result.problems[0]?.message).toBe('the text is not valid JSON')
  })

  it('names the line of the error in text that is not valid JSON', async () => {
    await write('state.json', '{\n"entities": [],\n  x}')
    const result = await readModelFolder(folder)
    expect(result.problems[0]).toMatchObject({ message: 'the text is not valid JSON', line: 3, column: 3 })
  })

  it('names the second definition file for a problem in the second definition', async () => {
    await write('definitions/a.json', definition())
    await write('definitions/b.json', { ...definition('date'), id: 'ct_9a9a9a9a-0000-4000-8000-000000000000' })
    await write('state.json', { entities: [] })
    const result = await readModelFolder(folder)
    const validation = validateModel(result.data)
    expect(validation.ok).toBe(false)
    if (!validation.ok) {
      const problems = withSource(validation.problems, result)
      expect(problems.length).toBeGreaterThan(0)
      expect(problems.every((problem) => problem.source === path.join('definitions', 'b.json'))).toBe(true)
    }
  })
})

describe('withSource', () => {
  const problem = (pathOfProblem: (string | number)[], source?: string): Problem => ({
    severity: 'error',
    message: 'm',
    path: pathOfProblem,
    ...(source === undefined ? {} : { source }),
  })
  const files = { definitionFiles: ['definitions/a.json', 'definitions/b.json'] }

  it('names the file at the index of a definition', () => {
    const result = withSource([problem(['definitions', 0, 'id']), problem(['definitions', 1])], files)
    expect(result.map((item) => item.source)).toEqual(['definitions/a.json', 'definitions/b.json'])
  })

  it('names state.json for an entity', () => {
    expect(withSource([problem(['entities', 3])], files)[0]?.source).toBe('state.json')
  })

  it('names state.json for an asset', () => {
    expect(withSource([problem(['assets', 0, 'id'])], files)[0]?.source).toBe('state.json')
  })

  it('keeps a source that is set', () => {
    expect(withSource([problem(['entities', 0], 'x.json')], files)[0]?.source).toBe('x.json')
    expect(withSource([problem(['definitions', 0], 'x.json')], files)[0]?.source).toBe('x.json')
  })

  it('sets no source for an index that has no file, or for another path', () => {
    const problems = [problem(['definitions', 5]), problem(['other', 0]), problem([])]
    expect(withSource(problems, files)).toStrictEqual(problems)
  })
})

describe('toAbsoluteSources', () => {
  const problem = (source?: string): Problem => ({
    severity: 'error',
    message: 'm',
    path: [],
    ...(source === undefined ? {} : { source }),
  })

  it('sets the folder of a source that is the folder itself', () => {
    const result = toAbsoluteSources([problem('models/one')], 'models/one')
    expect(result[0]?.source).toBe(path.resolve('models/one'))
  })

  it('sets a source below the folder', () => {
    const result = toAbsoluteSources(
      [problem('state.json'), problem(path.join('definitions', 'a.json'))],
      '/models/one',
    )
    expect(result.map((item) => item.source)).toEqual([
      path.resolve('/models/one', 'state.json'),
      path.resolve('/models/one', 'definitions', 'a.json'),
    ])
  })

  it('keeps a problem with no source', () => {
    const problems = [problem()]
    expect(toAbsoluteSources(problems, '/models/one')).toStrictEqual(problems)
  })
})

describe('the position of a parse failure', () => {
  let folder: string

  beforeEach(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'wishem-folder-'))
  })

  afterEach(async () => {
    await rm(folder, { recursive: true, force: true })
  })

  const failureOf = async (text: string) => {
    await writeFile(path.join(folder, 'state.json'), text)
    const result = await readModelFolder(folder)
    return result.problems[0]
  }

  it('gives the line and the column of a missing comma', async () => {
    const problem = await failureOf('{\n  "entities": [\n    { "id": "a" }\n    { "id": "b" }\n  ]\n}\n')
    expect(problem).toMatchObject({ source: 'state.json', line: 4, column: 5 })
  })

  it('gives the line and the column of an unclosed string', async () => {
    const problem = await failureOf('{\n  "entities": "abc')
    expect(problem).toMatchObject({ source: 'state.json', line: 2, column: 15 })
  })

  it('gives the line 1 and the column 1 of an empty file', async () => {
    const problem = await failureOf('')
    expect(problem).toMatchObject({ source: 'state.json', line: 1, column: 1 })
  })

  it('gives the position of a definition file that is not valid', async () => {
    await writeFile(path.join(folder, 'state.json'), '{ "entities": [] }')
    await mkdir(path.join(folder, 'definitions'))
    await writeFile(path.join(folder, 'definitions', 'a.json'), '{\n  "id": 1,\n  "label": }\n')
    const result = await readModelFolder(folder)
    expect(result.problems[0]).toMatchObject({ source: path.join('definitions', 'a.json'), line: 3, column: 12 })
  })

  it('refuses a comment and a trailing comma with a position', async () => {
    expect(await failureOf('{ "entities": [] // x\n}')).toMatchObject({ line: 1 })
    expect(await failureOf('{ "entities": [],\n}')).toMatchObject({ line: 2 })
  })

  it('keeps the text of the message', async () => {
    const problem = await failureOf('{')
    expect(problem.message).toContain('the text is not valid JSON')
  })
})

describe('the row text of a file that cannot be read', () => {
  let folder: string

  beforeEach(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'wishem-folder-'))
  })

  afterEach(async () => {
    await rm(folder, { recursive: true, force: true })
  })

  it('gives no path for a file that cannot be read', async () => {
    await mkdir(path.join(folder, 'state.json'))
    const result = await readModelFolder(folder)
    expect(modelRowMessage(result.problems[0])).toBe('the file cannot be read (EISDIR)')
  })

  it('gives no path for a model folder that does not exist', async () => {
    const result = await readModelFolder(path.join(folder, 'nope'))
    expect(modelRowMessage(result.problems[0])).toBe('the model folder does not exist')
  })

  it('gives no line in the text of a parse failure', () => {
    const problem: Problem = {
      severity: 'error',
      message: 'the text is not valid JSON (line 4)',
      path: [],
      source: 'state.json',
    }
    expect(modelRowMessage(problem)).toBe('the text is not valid JSON')
  })

  it('keeps each other message', () => {
    const problem: Problem = { severity: 'error', message: 'the file does not exist', path: [], source: 'state.json' }
    expect(modelRowMessage(problem)).toBe('the file does not exist')
  })
})

describe('locateProblems', () => {
  const FILE = path.join('definitions', 'a.json')
  const stateText = [
    '{',
    '  "entities": [',
    '    {',
    `      "id": "${E}",`,
    '      "components": [',
    '        {',
    '          "id": "c1",',
    `          "type": "${CT}",`,
    '          "fields": {',
    `            "${FLD}": "ten"`,
    '          }',
    '        }',
    '      ]',
    '    }',
    '  ],',
    '  "assets": [',
    '    { "id": "as_1", "components": [] }',
    '  ]',
    '}',
    '',
  ].join('\n')
  const definitionText = [
    '{',
    `  "id": "${CT}",`,
    '  "label": "AppBar",',
    '  "fields": [',
    `    { "id": "${FLD}", "type": "money" }`,
    '  ]',
    '}',
    '',
  ].join('\n')
  const result = {
    texts: new Map([
      ['state.json', stateText],
      [FILE, definitionText],
    ]),
    definitionFiles: [FILE],
  }
  const problem = (path: (string | number)[]): Problem => ({ severity: 'error', message: 'm', path })

  it('gives the line and the column of the value of a path of state.json', () => {
    const [located] = locateProblems([problem(['entities', 0, 'components', 0, 'fields', FLD])], result)
    expect(located).toMatchObject({ line: 10, column: 57 })
  })

  it('gives the position of an entity and of an asset', () => {
    const located = locateProblems([problem(['entities', 0]), problem(['assets', 0])], result)
    expect(located.map(({ line, column }) => [line, column])).toEqual([
      [3, 5],
      [17, 5],
    ])
  })

  it('gives the position of the value of a definition file', () => {
    const [located] = locateProblems([problem(['definitions', 0, 'fields', 0, 'type'])], result)
    expect(located).toMatchObject({ line: 5, column: 65 })
  })

  it('gives the position of the nearest value for a missing key', () => {
    const [located] = locateProblems([problem(['entities', 0, 'components', 0, 'fields', 'fld_missing'])], result)
    expect(located).toMatchObject({ line: 9, column: 21 })
    const [definition] = locateProblems([problem(['definitions', 0, 'fields', 0, 'default'])], result)
    expect(definition).toMatchObject({ line: 5, column: 5 })
  })

  it('gives the position of the first value for a path that names no value at all', () => {
    const [located] = locateProblems([problem(['entities', 5, 'id'])], result)
    expect(located).toMatchObject({ line: 2, column: 15 })
  })

  it('keeps a problem with no text, no file, or another section', () => {
    const problems = [problem(['definitions', 3, 'label']), problem(['other']), problem([])]
    expect(locateProblems(problems, result)).toStrictEqual(problems)
    expect(locateProblems([problem(['entities', 0])], { texts: new Map(), definitionFiles: [] })).toStrictEqual([
      problem(['entities', 0]),
    ])
  })

  it('does not change the problems that it gets', () => {
    const input = [problem(['entities', 0])]
    locateProblems(input, result)
    expect(input).toStrictEqual([problem(['entities', 0])])
  })
})
