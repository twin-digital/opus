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
      },
      view: {
        code: await text('views/File.tsx'),
        sidecar: { kind: 'react', componentType: FILE_TYPE, props: { file: FILE_FIELDS.file } },
        helpers: {},
      },
    })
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
      },
    })
  })

  it('gives the helper files of the view folder, and not the other views', async () => {
    const folder = await folderWith({
      ...script,
      'views/Note.tsx': 'export default () => null\n',
      'views/Note.view.json': '{ "kind": "react", "componentType": "ct_note" }',
      'views/shared.ts': 'export const A = 1\n',
      'views/Other.tsx': 'export default () => null\n',
      'views/Other.view.json': '{ "kind": "react", "componentType": "ct_other" }',
    })

    expect((await readStageFrom(folder, [definition], 'Note'))?.view?.helpers).toEqual({
      'shared.ts': 'export const A = 1\n',
    })
  })
})
