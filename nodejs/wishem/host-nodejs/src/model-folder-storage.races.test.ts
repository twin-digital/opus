import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createStore, storeInputs, validateModel } from '@thrashplay/wishem-core'
import type { Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs } from '@thrashplay/wishem-hub'
import type { Hub, Port } from '@thrashplay/wishem-hub'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { attachModelFolderStorage } from './model-folder-storage.js'
import type { ModelFolderStorage, ModelFolderStorageOptions } from './model-folder-storage.js'
import { readModelFolder } from './read-model-folder.js'
import { cid, comp } from './test/components.js'

const CT = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const FLD = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const E = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'

const definition = { id: CT, label: 'AppBar', fields: [{ id: FLD, label: 'title', type: 'string' }] }
const stateOf = (title: string) => ({
  entities: [{ id: E, enabled: true, components: [comp(E, CT, { [FLD]: title })] }],
})
const textOf = (title: string) => `${JSON.stringify(stateOf(title), null, 2)}\n`
const STAMP = /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z-[0-9a-f]{4}$/

const eventually = async (check: () => boolean, ms = 3000) => {
  const deadline = Date.now() + ms
  while (!check()) {
    if (Date.now() > deadline) {
      throw new Error('timeout')
    }
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
}

describe('the writes of the model folder storage with real files', () => {
  let folder: string
  let lines: string[]
  let hub: Hub
  let storage: ModelFolderStorage
  let client: Port
  const inputs = storeInputs()
  const stateFile = () => path.join(folder, 'state.json')
  const definitionFile = () => path.join(folder, 'definitions', `${CT}.json`)
  const store = () => hub.read().store as Model
  const titleOf = (model: Model) => model.entities[0]?.components[0]?.fields[FLD]
  const setTitle = (value: string) => client.submit(inputs.setField({ component: cid(E, CT), field: FLD, value }))
  const replaced = () => path.join(folder, '.wishem', 'replaced')
  const replacedFiles = () =>
    fs.existsSync(replaced()) ?
      fs.readdirSync(replaced(), { recursive: true, encoding: 'utf8' }).filter((name) => name.includes('.'))
    : []

  const start = async (extra: Partial<ModelFolderStorageOptions> = {}, watch = false) => {
    const read = validateModel((await readModelFolder(folder)).data)
    if (!read.ok) {
      throw new Error('the fixture is not correct')
    }
    hub = createHub({ subsystems: [createStore({ model: read.model })] })
    storage = attachModelFolderStorage({
      folder,
      hub,
      first: read.model,
      log: (line) => lines.push(line),
      ...extra,
    })
    hub.start()
    if (watch) {
      storage.watch()
    }
    client = hub.attach({ id: 'client', kind: 'input' })
  }

  beforeEach(() => {
    lines = []
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'wishem-races-'))
    fs.mkdirSync(path.join(folder, 'definitions'))
    fs.writeFileSync(definitionFile(), JSON.stringify(definition))
    fs.writeFileSync(stateFile(), textOf('Wishem'))
  })

  afterEach(async () => {
    await storage.close()
    hub.stop()
    fs.rmSync(folder, { recursive: true, force: true })
  })

  it('does not overwrite a version of state.json that a person saves between the last read and the write', async () => {
    const PERSON = textOf('Person')
    await start({
      holdWrite: (paths) => {
        if (paths.includes('state.json')) {
          fs.writeFileSync(stateFile(), PERSON)
        }
        return Promise.resolve()
      },
    })
    await setTitle('Tool')
    await storage.close()
    expect(fs.readFileSync(stateFile(), 'utf8')).toBe(PERSON)
  })

  it('does not overwrite a version of a definition file that a person saves between the last read and the write', async () => {
    const PERSON = JSON.stringify({ ...definition, label: 'Person' })
    await start({
      holdWrite: (paths) => {
        if (paths.includes(path.join('definitions', `${CT}.json`))) {
          fs.writeFileSync(definitionFile(), PERSON)
        }
        return Promise.resolve()
      },
    })
    const added = { id: 'fld_00000000-0000-4000-8000-0000000000aa', label: 'extra', type: 'string' as const }
    await client.submit(inputs.addField({ componentType: CT, field: added }))
    await storage.close()
    expect(fs.readFileSync(definitionFile(), 'utf8')).toBe(PERSON)
  })

  it('takes the saved version as input and writes the next change on it', async () => {
    const PERSON = textOf('Person')
    let saved = false
    await start(
      {
        holdWrite: (paths) => {
          if (!saved && paths.includes('state.json')) {
            saved = true
            fs.writeFileSync(stateFile(), PERSON)
          }
          return Promise.resolve()
        },
      },
      true,
    )
    await setTitle('Tool')
    await eventually(() => titleOf(store()) === 'Person')
    await setTitle('Next')
    await eventually(() => fs.readFileSync(stateFile(), 'utf8') === textOf('Next'))
    expect(replacedFiles().length).toBeGreaterThan(0)
  })

  it('keeps a copy of the hand edit that a rewind replaces, and names it in a line', async () => {
    await start({}, true)
    const PERSON = textOf('Person')
    fs.writeFileSync(stateFile(), PERSON)
    await eventually(() => titleOf(store()) === 'Person')
    const before = hub.seq
    await client.submit(hubInputs.rewind(0))
    await eventually(() => fs.readFileSync(stateFile(), 'utf8') === textOf('Wishem'))
    await eventually(() => lines.some((line) => line.startsWith('wishem: the rewind replaced')))
    const [name] = fs.readdirSync(replaced())
    expect(name).toMatch(STAMP)
    const kept = path.join(replaced(), name, 'model', 'state.json')
    expect(fs.readFileSync(kept, 'utf8')).toBe(PERSON)
    expect(lines.filter((line) => line.startsWith('wishem: the rewind replaced'))).toEqual([
      `wishem: the rewind replaced hand edits of state.json. They are in ${path.dirname(path.dirname(kept))}. A rewind to ${String(before)} restores them.`,
    ])
  })

  const keptTexts = () =>
    fs.existsSync(replaced()) ?
      fs
        .readdirSync(replaced(), { recursive: true, encoding: 'utf8' })
        .filter((name) => name.endsWith('.json'))
        .map((name) => fs.readFileSync(path.join(replaced(), name), 'utf8'))
    : []

  it('keeps the pending model when a read replaces it after an invalid state.json is fixed', async () => {
    await start({}, true)
    fs.writeFileSync(stateFile(), '{')
    await eventually(() => lines.some((line) => line.includes('the last correct model stays')))
    await setTitle('Agent')
    await eventually(() => lines.includes('wishem: saves wait until state.json is fixed'))
    fs.writeFileSync(stateFile(), textOf('Person'))
    await eventually(() => titleOf(store()) === 'Person')
    await eventually(() => keptTexts().some((text) => text.includes('Agent')))
    expect(lines.filter((line) => line.startsWith('wishem: saves wait'))).toHaveLength(1)
    expect(lines.some((line) => line.includes('the model changes that were not saved are in '))).toBe(true)
  })

  it('keeps the pending model when a read replaces it after an invalid definition file is fixed', async () => {
    await start({}, true)
    fs.writeFileSync(definitionFile(), '{')
    await eventually(() => lines.some((line) => line.includes('the last correct model stays')))
    const added = { id: 'fld_00000000-0000-4000-8000-0000000000aa', label: 'extra', type: 'string' as const }
    await client.submit(inputs.addField({ componentType: CT, field: added }))
    await eventually(() => lines.includes(`wishem: saves wait until definitions/${CT}.json is fixed`))
    fs.writeFileSync(definitionFile(), JSON.stringify({ ...definition, label: 'Person' }))
    await eventually(() => (store().definitions[0]?.label ?? '') === 'Person')
    await eventually(() => keptTexts().some((text) => text.includes('extra')))
    expect(lines.filter((line) => line.startsWith('wishem: saves wait'))).toHaveLength(1)
  })

  it('keeps a copy of a file that the storage read at the start when the first write replaces it', async () => {
    await start()
    await setTitle('Tool')
    await storage.close()
    expect(keptTexts()).toContain(textOf('Wishem'))
    expect(lines.some((line) => line.startsWith('wishem: wrote state.json (the file before it: '))).toBe(true)
  })
})
