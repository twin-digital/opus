// @vitest-environment node
/**
 * The stage types that the workbench reads from the scripts of the part `code`.
 */
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { codeInputs, createCode, createStore, type ComponentTypeDefinition } from '@thrashplay/wishem-core'
import type { StoredBytes } from '@thrashplay/wishem-host-nodejs'
import { createHub, type ModelSubsystem } from '@thrashplay/wishem-hub'
import { FILE_TYPE } from '@thrashplay/wishem-image-pipeline'
import { loadScripts } from '@thrashplay/wishem-scripts/node'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { attachWorkbenchPipelines, type WorkbenchPipelines } from '../scripts/pipelines.js'

const FLIP_TYPE = 'ct_11111111-1111-4111-8111-111111111111'
const PLAIN_TYPE = 'ct_22222222-2222-4222-8222-222222222222'

const SCRIPTS_PACKAGE = fileURLToPath(new URL('../../scripts', import.meta.url))

const definition = (id: string, label: string): ComponentTypeDefinition => ({ id, label, fields: [] })

const sidecar = (componentType: string, keys: object = {}): string =>
  JSON.stringify({ componentType, props: {}, ...keys })

/**
 * The files of the scripts folder, by their names. The byte order mark and the CR are part of the text.
 */
const SCRIPTS = {
  'Flip.script.json': sidecar(FLIP_TYPE, { stage: { each: true } }),
  'Flip.ts':
    "import { stage } from '@thrashplay/wishem-scripts'\nexport default stage(async () => ({ pictures: [] }))\n",
  'Plain.script.json': sidecar(PLAIN_TYPE),
  'Plain.ts': 'export default {}\n',
  'axis.ts': "﻿export const axis = 'x'\r\n",
}

describe('the stage types of the scripts of the part code', () => {
  let root = ''
  let folder = ''
  let pipelines: WorkbenchPipelines | undefined

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'wishem-pipelines-'))
    folder = join(root, 'scripts')
    mkdirSync(folder)
    mkdirSync(join(root, 'node_modules/@thrashplay'), { recursive: true })
    symlinkSync(SCRIPTS_PACKAGE, join(root, 'node_modules/@thrashplay/wishem-scripts'), 'junction')
  })

  afterEach(async () => {
    await pipelines?.close()
    rmSync(root, { recursive: true, force: true })
  })

  /**
   * The workbench pipelines of a hub whose part `code` holds the files of `scripts`, and one view file.
   */
  const attach = async (scripts: Readonly<Record<string, string>>) => {
    for (const [name, text] of Object.entries(scripts)) {
      writeFileSync(join(folder, name), text)
    }
    const hub = createHub({
      subsystems: [
        createStore({
          model: {
            definitions: [definition(FLIP_TYPE, 'Flip'), definition(PLAIN_TYPE, 'Plain')],
            entities: [],
            assets: [],
          },
        }),
        createStore({ id: 'product', model: { definitions: [], entities: [], assets: [] } }),
        createCode({
          id: 'code',
          files: {
            ...Object.fromEntries(Object.entries(scripts).map(([name, text]) => [`scripts/${name}`, text])),
            'views/label.ts': 'export {}\n',
          },
        }),
      ] as ModelSubsystem[],
    })
    hub.start()
    const unused = {} as StoredBytes
    const logs: string[] = []
    pipelines = await attachWorkbenchPipelines({
      hub,
      bytes: { workbench: unused, product: unused },
      log: (line) => logs.push(line),
    })
    expect(logs).toEqual([])
    const stageTypes = pipelines.stageTypes
    return { hub, stageTypes, ownTypes: () => stageTypes().filter((type) => !type.builtIn) }
  }

  const loadedCode = async (name: string): Promise<string | undefined> =>
    (await loadScripts(folder)).find((script) => script.name === name)?.code

  it('gives a stage type with the code hash that the loader gives', async () => {
    const { ownTypes } = await attach(SCRIPTS)

    expect(ownTypes()).toEqual([
      {
        componentType: FLIP_TYPE,
        label: 'Flip',
        builtIn: false,
        stage: { each: true },
        props: {},
        cost: false,
        code: await loadedCode('Flip'),
        offered: true,
      },
      {
        componentType: PLAIN_TYPE,
        label: 'Plain',
        builtIn: false,
        stage: {},
        props: {},
        cost: false,
        code: await loadedCode('Plain'),
        offered: false,
      },
    ])
  })

  it('gives the code hash of the loader after a change of a helper file', async () => {
    const { hub, ownTypes } = await attach(SCRIPTS)
    const before = ownTypes()[0]?.code
    const changed = "export const axis = 'y'\n"

    writeFileSync(join(folder, 'axis.ts'), changed)
    const input = hub.attach({ id: 'test', kind: 'input' })
    const outcome = await input.submit(codeInputs('code').setFiles({ 'scripts/axis.ts': changed }))
    expect(outcome).toMatchObject({ ok: true })

    expect(ownTypes()[0]?.code).toBe(await loadedCode('Flip'))
    expect(ownTypes()[0]?.code).not.toBe(before)
  })

  it('gives no stage type of a script for the component type of a stage type of Wishem', async () => {
    const { stageTypes, ownTypes } = await attach({
      ...SCRIPTS,
      'Mine.script.json': sidecar(FILE_TYPE, { stage: {} }),
      'Mine.ts': 'export default {}\n',
    })

    expect(stageTypes().filter(({ componentType }) => componentType === FILE_TYPE)).toHaveLength(1)
    expect(ownTypes().map(({ componentType }) => componentType)).toEqual([FLIP_TYPE, PLAIN_TYPE])
  })
})
