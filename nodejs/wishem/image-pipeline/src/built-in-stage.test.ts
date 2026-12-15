// @vitest-environment node
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { afterEach, describe, expect, it } from 'vitest'
import { readStageFrom } from './built-in-stage.js'
import { builtInDefinitions } from './definitions.js'
import { FILE_FIELDS, FILE_TYPE } from './ids.js'
import { readBuiltInStage, stagesFolder } from './node.js'

const text = (file: string) => readFile(join(stagesFolder, file), 'utf8')

const dirs: string[] = []

afterEach(async () => {
  for (const dir of dirs.splice(0)) {
    await rm(dir, { recursive: true, force: true })
  }
})

describe('readBuiltInStage', () => {
  it('gives the definition, the script, and the view of File', async () => {
    expect(await readBuiltInStage('File')).toEqual({
      definition: builtInDefinitions.find(({ id }) => id === FILE_TYPE),
      script: {
        code: await text('File.ts'),
        sidecar: { componentType: FILE_TYPE, props: { ...FILE_FIELDS }, stage: {} },
        helpers: {},
      },
      view: {
        code: await text('views/File.tsx'),
        sidecar: { kind: 'react', componentType: FILE_TYPE, props: { file: FILE_FIELDS.file } },
        helpers: {},
      },
    })
  })

  it('gives the helper generate-price.ts of the view of Generate', async () => {
    expect((await readBuiltInStage('Generate'))?.view?.helpers).toEqual({
      'generate-price.ts': await text('views/generate-price.ts'),
    })
  })

  it('gives the helper generate-requests.ts of the script of Generate', async () => {
    expect((await readBuiltInStage('Generate'))?.script.helpers).toEqual({
      'generate-requests.ts': await text('generate-requests.ts'),
    })
  })

  it('gives the script of Size check with the helpers check-stage.ts and image-checks.ts', async () => {
    const stage = await readBuiltInStage('Size check')
    expect(stage?.definition).toEqual(builtInDefinitions.find(({ label }) => label === 'Size check'))
    expect(stage?.script.code).toBe(await text('Size check.ts'))
    expect(stage?.script.sidecar.stage).toEqual({ each: true, action: 'Check', state: ['result'] })
    expect(stage?.script.helpers).toEqual({
      'check-stage.ts': await text('check-stage.ts'),
      'image-checks.ts': await text('image-checks.ts'),
    })
    expect(stage?.view).toBeUndefined()
  })

  it('gives no value for Pipeline, which is not a stage type', async () => {
    expect(await readBuiltInStage('Pipeline')).toBeUndefined()
  })

  it('gives no value for a label that is not a stage type of Wishem', async () => {
    expect(await readBuiltInStage('Flip')).toBeUndefined()
    expect(await readBuiltInStage('file')).toBeUndefined()
  })
})

describe('readStageFrom', () => {
  const folderWith = async (files: Record<string, string>): Promise<string> => {
    const dir = await mkdtemp(join(tmpdir(), 'wishem-stages-'))
    dirs.push(dir)
    await mkdir(join(dir, 'views'))
    for (const [path, content] of Object.entries(files)) {
      await writeFile(join(dir, path), content)
    }
    return dir
  }

  const definition: ComponentTypeDefinition = {
    id: 'ct_note',
    label: 'Note',
    fields: [{ id: 'fld_1', label: 'name', type: 'string' }],
  }
  const script = {
    'Note.ts': 'export default {}\n',
    'Note.script.json': JSON.stringify({
      componentType: 'ct_note',
      props: { name: 'fld_1' },
      secrets: ['key'],
      stage: {},
    }),
  }

  it('gives no view for a stage type with no view', async () => {
    const found = await readStageFrom(await folderWith(script), [definition], 'Note')

    expect(found).toEqual({
      definition,
      script: {
        code: 'export default {}\n',
        sidecar: { componentType: 'ct_note', props: { name: 'fld_1' }, secrets: ['key'], stage: {} },
        helpers: {},
      },
    })
  })

  it('gives the helper files that the script imports, also through a helper, and not the other files', async () => {
    const folder = await folderWith({
      ...script,
      'Note.ts': [
        "import { A } from './steps.js'",
        "import type { T } from './types.ts'",
        "import { B } from '@thrashplay/wishem-scripts'",
        "import { O } from './Other.ts'",
        'export default {}',
        '',
      ].join('\n'),
      'steps.ts': "import { D } from './deep.ts'\nexport const A = D\n",
      'deep.ts': 'export const D = 1\n',
      'types.ts': 'export type T = 1\n',
      'unused.ts': 'export const U = 1\n',
      'Other.ts': 'export const O = 1\n',
      'Other.script.json': JSON.stringify({ componentType: 'ct_other', props: {}, stage: {} }),
    })

    expect((await readStageFrom(folder, [definition], 'Note'))?.script.helpers).toEqual({
      'steps.ts': "import { D } from './deep.ts'\nexport const A = D\n",
      'deep.ts': 'export const D = 1\n',
      'types.ts': 'export type T = 1\n',
    })
  })

  it('gives the helper files that the view imports, and not the other files', async () => {
    const folder = await folderWith({
      ...script,
      'views/Note.tsx': [
        "import type { T } from './types.ts'",
        "import { A } from './shared.js'",
        "export { B } from './bare'",
        "import Other from './Other.tsx'",
        "import { C } from 'unused'",
        'export default () => null',
        '',
      ].join('\n'),
      'views/Note.view.json': '{ "kind": "react", "componentType": "ct_note" }',
      'views/types.ts': 'export type T = 1\n',
      'views/shared.ts': 'export const A = 1\n',
      'views/bare.tsx': 'export const B = 1\n',
      'views/unused.ts': 'export const C = 1\n',
      'views/Other.tsx': 'export default () => null\n',
      'views/Other.view.json': '{ "kind": "react", "componentType": "ct_other" }',
    })

    expect((await readStageFrom(folder, [definition], 'Note'))?.view?.helpers).toEqual({
      'bare.tsx': 'export const B = 1\n',
      'shared.ts': 'export const A = 1\n',
      'types.ts': 'export type T = 1\n',
    })
  })
})
