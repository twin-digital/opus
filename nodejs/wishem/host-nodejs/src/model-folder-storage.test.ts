import { existsSync, watch, writeFileSync } from 'node:fs'
import { chmod, mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createStore, isEqual, storeInputs, validateModel } from '@thrashplay/wishem-core'
import type { Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs } from '@thrashplay/wishem-hub'
import type { Hub, ModelSubsystem, Port } from '@thrashplay/wishem-hub'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { attachModelFolderStorage, FILES_ID, FILES_WRITER_ID } from './model-folder-storage.js'
import type { ModelFolderStorage, ModelFolderStorageOptions } from './model-folder-storage.js'
import { readModelFolder } from './read-model-folder.js'
import { cid, comp } from './test/components.js'
import { readFolderSync } from './test/model-folder.js'

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>()
  return { ...actual, watch: vi.fn(actual.watch) }
})

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>()
  return { ...actual, rename: vi.fn(actual.rename), rm: vi.fn(actual.rm), writeFile: vi.fn(actual.writeFile) }
})

vi.mock('@thrashplay/wishem-core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@thrashplay/wishem-core')>()
  return { ...actual, isEqual: vi.fn(actual.isEqual) }
})

vi.mock('./read-model-folder.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./read-model-folder.js')>()
  return { ...actual, readModelFolder: vi.fn(actual.readModelFolder) }
})

const actualRead = (await vi.importActual<typeof import('./read-model-folder.js')>('./read-model-folder.js'))
  .readModelFolder
const actualFs = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises')
const actualWriteFile = actualFs.writeFile
const actualWatch = (await vi.importActual<typeof import('node:fs')>('node:fs')).watch

const CT = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const FLD = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const E = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'

/**
 * The commits of the model files that ended (`written`: a file was placed, otherwise a file was removed).
 */
const commits: { target: string; written: boolean }[] = []
/**
 * The errors that the next writes of model files give.
 */
const writeFailures: Error[] = []
/**
 * Called after each commit of a model file.
 */
let afterCommit: ((target: string, written: boolean) => void) | undefined

/**
 * A counter of the events of the tests: the order of the file events, the reads, and the idle states.
 */
let sequence = 0
/**
 * The sequence number of the event that gave each name to a watch, for example a canary file.
 */
const delivered = new Map<string, number>()
/**
 * The sequence numbers of the starts of the reads of each model folder.
 */
const readStarts = new Map<string, number[]>()
/**
 * The sequence number of the last idle state of the storage subsystem of each model folder.
 */
const lastIdle = new Map<string, number>()

/**
 * The read of a model folder that records its start.
 */
const recordingRead: typeof actualRead = (target) => {
  const starts = readStarts.get(target) ?? []
  starts.push(++sequence)
  readStarts.set(target, starts)
  return actualRead(target)
}

/**
 * The watch of `node:fs` that records the sequence number of each event name.
 */
const recordingWatch = ((target: string, options: unknown, listener: (event: string, name: string | null) => void) =>
  actualWatch(target, options as { recursive: false }, (event, name) => {
    if (typeof name === 'string') {
      delivered.set(name, ++sequence)
    }
    listener(event, name)
  })) as typeof actualWatch

/**
 * The options that record the commits and the idle states, and give the failures of the writes.
 */
const hooks = (target: string): Pick<ModelFolderStorageOptions, 'holdWrite' | 'onCommitStep' | 'onIdle'> => ({
  holdWrite: (_paths, change) => {
    const failure = change === 'write' ? writeFailures.shift() : undefined
    return failure === undefined ? Promise.resolve() : Promise.reject(failure)
  },
  onCommitStep: (step, file) => {
    if (step === 'placed') {
      const written = existsSync(file)
      commits.push({ target: file, written })
      afterCommit?.(file, written)
    }
  },
  onIdle: () => {
    lastIdle.set(target, ++sequence)
  },
})

// eslint-disable-next-line wishem/no-fixed-wait -- for quiet windows only, which have no event
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const eventually = async (check: () => boolean | Promise<boolean>, ms = 10_000) => {
  await vi.waitFor(
    async () => {
      if (!(await check())) {
        throw new Error('timeout')
      }
    },
    { timeout: ms, interval: 20 },
  )
}

let canaries = 0

/**
 * Waits until the watch of a model folder gave the event of a new file. Gives the name of the file.
 */
const observed = async (target: string) => {
  const name = `canary-${String(++canaries)}.tmp`
  await actualWriteFile(path.join(target, name), '')
  await eventually(() => delivered.has(name))
  return name
}

/**
 * Waits until the storage subsystem of each model folder handled all file events that happened before the call. A new
 * file in the folder is the last event. The wait ends when a read that started after the event ended, with no job left.
 */
const settled = async (...targets: string[]) => {
  await Promise.all(
    targets.map(async (target) => {
      const name = await observed(target)
      await eventually(() => {
        const arrived = delivered.get(name)
        const start = arrived === undefined ? undefined : readStarts.get(target)?.find((value) => value > arrived)
        return start !== undefined && (lastIdle.get(target) ?? 0) > start
      })
    }),
  )
}

const definition = (label: string) => ({ id: CT, label, fields: [{ id: FLD, label: 'title', type: 'string' }] })
const CT2 = 'ct_7a1c2d3e-4b5f-4a6b-8c7d-9e0f1a2b3c4d'
const FLD2 = 'fld_1d2e3f40-5a6b-4c7d-8e9f-a0b1c2d3e4f5'
const E2 = 'e_d1e2f3a4-b5c6-4d7e-8f90-a1b2c3d4e5f6'
const rootCannotLock = process.getuid?.() === 0
const isHeld = (line: string) => line.includes('state.json is not written')
const isEqualAgain = (line: string) => line.includes('are equal to the files in definitions again')

const counter: ModelSubsystem<number> = {
  id: 'counter',
  inputs: ['counter/bump'],
  initial: 0,
  apply: (part) => part + 1,
}

const state = (title: string) => ({ entities: [{ id: E, enabled: true, components: [comp(E, CT, { [FLD]: title })] }] })

describe('the storage subsystem for files', () => {
  let folder: string
  let lines: string[]
  let hub: Hub
  let storage: ModelFolderStorage
  let client: Port
  const inputs = storeInputs()

  const store = () => hub.read().store as Model
  const title = () => store().entities[0]?.components.find((component) => component.type === CT)?.fields[FLD]
  const stateText = () => readFile(path.join(folder, 'state.json'), 'utf8')
  const stateFile = async () => JSON.parse(await stateText()) as { entities: Model['entities'] }
  const fileTitle = async () =>
    (await stateFile()).entities[0]?.components.find((component) => component.type === CT)?.fields[FLD]
  const writes = () => commits.filter((commit) => commit.written).length
  const storeInputsRecorded = () => hub.record().filter((input) => input.source === FILES_ID)
  const setTitle = (value: string) => client.submit(inputs.setField({ component: cid(E, CT), field: FLD, value }))
  const definitionsFolder = () => path.join(folder, 'definitions')
  const definitionFile = (id = CT) => path.join(definitionsFolder(), `${id}.json`)
  const definitionNames = async () =>
    (await readdir(definitionsFolder())).filter((name) => name.endsWith('.json') && !name.startsWith('.')).sort()
  const readDefinition = async (id = CT) => JSON.parse(await readFile(definitionFile(id), 'utf8')) as unknown
  const locked: string[] = []
  /**
   * Makes a folder that cannot be written. The test skips when the user is root.
   */
  const lock = async (target: string) => {
    await chmod(target, 0o555)
    locked.push(target)
  }
  /**
   * Gives a file to the watch in one step: a temporary file in the same folder, and a rename.
   */
  const place = async (file: string, content: unknown) => {
    const temporary = `${file}.${String(Math.random()).slice(2)}.part`
    await actualWriteFile(temporary, typeof content === 'string' ? content : JSON.stringify(content))
    await actualFs.rename(temporary, file)
  }
  /**
   * The files that the storage subsystem wrote or removed, in order, relative to the model folder.
   */
  const order: string[] = []
  /**
   * A read of the model folder after each write or removal: the folder and the problems.
   */
  const folders: { step: string; ok: boolean; model?: Model }[] = []
  const filesInputs = () => hub.record().filter((input) => input.source === FILES_ID)
  let inputsBefore = 0
  const recordOrder = () => {
    inputsBefore = filesInputs().length
    afterCommit = (target, written) => {
      const relative = path.relative(folder, target)
      order.push(written ? relative : `rm ${relative}`)
      const result = readFolderSync(folder)
      folders.push({ step: relative, ok: result.ok, ...(result.ok ? { model: result.model } : {}) })
    }
  }
  const isProblemLine = (line: string) => line.includes('problem') || line.includes('the last correct model stays')

  beforeEach(async () => {
    lines = []
    order.length = 0
    folders.length = 0
    commits.length = 0
    writeFailures.length = 0
    afterCommit = undefined
    vi.mocked(rename).mockReset()
    vi.mocked(rename).mockImplementation(actualFs.rename)
    vi.mocked(rm).mockReset()
    vi.mocked(rm).mockImplementation(actualFs.rm)
    vi.mocked(rename).mockClear()
    vi.mocked(isEqual).mockClear()
    vi.mocked(watch).mockImplementation(recordingWatch)
    vi.mocked(readModelFolder).mockReset()
    vi.mocked(readModelFolder).mockImplementation(recordingRead)
    folder = await mkdtemp(path.join(tmpdir(), 'wishem-storage-'))
    await mkdir(path.join(folder, 'definitions'))
    await writeFile(path.join(folder, 'definitions', `${CT}.json`), JSON.stringify(definition('AppBar')))
    await writeFile(path.join(folder, 'state.json'), JSON.stringify(state('Wishem')))

    const result = validateModel((await actualRead(folder)).data)
    if (!result.ok) {
      throw new Error('the fixture is not correct')
    }
    hub = createHub({ subsystems: [createStore({ model: result.model }), counter] })
    storage = attachModelFolderStorage({
      folder,
      hub,
      first: result.model,
      log: (line) => lines.push(line),
      ...hooks(folder),
    })
    hub.start()
    storage.watch()
    client = hub.attach({ id: 'client', kind: 'input' })
    await settled(folder)
  })

  afterEach(async () => {
    await storage.close()
    if (hub.status === 'running') {
      hub.stop()
    }
    vi.mocked(readModelFolder).mockImplementation(recordingRead)
    await Promise.all(locked.splice(0).map((target) => chmod(target, 0o755)))
    vi.mocked(rename).mockImplementation(actualFs.rename)
    vi.mocked(rm).mockImplementation(actualFs.rm)
    await rm(folder, { recursive: true, force: true })
  })

  describe('The store follows the model files', () => {
    it('follows a hand edit to the authored state', async () => {
      await writeFile(path.join(folder, 'state.json'), JSON.stringify(state('Wishem workbench')))
      await eventually(() => title() === 'Wishem workbench')
    })

    it('follows a hand edit to a definition', async () => {
      await writeFile(path.join(folder, 'definitions', `${CT}.json`), JSON.stringify(definition('Bar')))
      await eventually(() => store().definitions[0]?.label === 'Bar')
    })

    it('follows a new definition file', async () => {
      const other = 'ct_7a1c2d3e-4b5f-4a6b-8c7d-9e0f1a2b3c4d'
      await writeFile(
        path.join(folder, 'definitions', `${other}.json`),
        JSON.stringify({ id: other, label: 'Card', fields: [] }),
      )
      await eventually(() => store().definitions.length === 2)
    })

    it('follows a save through a temporary file', async () => {
      await writeFile(path.join(folder, 'state.json.tmp'), JSON.stringify(state('Through temp')))
      await rename(path.join(folder, 'state.json.tmp'), path.join(folder, 'state.json'))
      await eventually(() => title() === 'Through temp')
    })

    it('records one replace-model input with the source files', async () => {
      await writeFile(path.join(folder, 'state.json'), JSON.stringify(state('Edited')))
      await eventually(() => title() === 'Edited')
      await settled(folder)
      expect(storeInputsRecorded().map(({ type }) => type)).toEqual(['store/replace-model'])
      expect(hub.record().map(({ source }) => source)).toEqual(['files'])
      expect(writes()).toBe(0)
    })
  })

  describe('The store follows state.json after the process wrote it', () => {
    const statePath = () => path.join(folder, 'state.json')
    const processWrites = async (value: string) => {
      const before = writes()
      expect((await setTitle(value)).ok).toBe(true)
      await eventually(() => writes() > before)
      await eventually(async () => (await fileTitle()) === value)
      await settled(folder)
    }
    const editInPlace = (value: string) => writeFile(statePath(), JSON.stringify(state(value)))
    const editByReplace = async (value: string) => {
      await writeFile(`${statePath()}.edit`, JSON.stringify(state(value)))
      await rename(`${statePath()}.edit`, statePath())
    }

    it('follows a write in place after one write of the process', async () => {
      await processWrites('Hello')
      await editInPlace('By hand')
      await eventually(() => title() === 'By hand')
    })

    it('follows a write in place after two writes of the process', async () => {
      await processWrites('One')
      await processWrites('Two')
      await editInPlace('By hand')
      await eventually(() => title() === 'By hand')
    })

    it('follows a replace of the file after a write of the process', async () => {
      await processWrites('Hello')
      await editByReplace('Replaced')
      await eventually(() => title() === 'Replaced')
    })

    it('follows a replace of the file, and then a write in place', async () => {
      await editByReplace('Replaced')
      await eventually(() => title() === 'Replaced')
      await editInPlace('In place')
      await eventually(() => title() === 'In place')
    })

    it('does not read again for the write of the process', async () => {
      await processWrites('Hello')
      expect(writes()).toBe(1)
      expect(storeInputsRecorded()).toHaveLength(0)
    })

    it('follows a state.json that is removed and made again', async () => {
      await rm(statePath())
      await settled(folder)
      expect(title()).toBe('Wishem')
      await editInPlace('Back')
      await eventually(() => title() === 'Back')
      await processWrites('After')
      await editInPlace('By hand')
      await eventually(() => title() === 'By hand')
    })

    it('follows a definitions folder that is removed and made again', async () => {
      const file = path.join(folder, 'definitions', `${CT}.json`)
      await rm(path.join(folder, 'definitions'), { recursive: true })
      await mkdir(path.join(folder, 'definitions'))
      await writeFile(file, JSON.stringify(definition('Bar')))
      await eventually(() => store().definitions[0]?.label === 'Bar')
      await writeFile(file, JSON.stringify(definition('Baz')))
      await eventually(() => store().definitions[0]?.label === 'Baz')
    })

    it('follows a definition file after a write of the process', async () => {
      await processWrites('Hello')
      await writeFile(path.join(folder, 'definitions', `${CT}.json`), JSON.stringify(definition('Bar')))
      await eventually(() => store().definitions[0]?.label === 'Bar')
    })
  })

  describe('The process prints the warnings of the model', () => {
    const other = 'ct_7a1c2d3e-4b5f-4a6b-8c7d-9e0f1a2b3c4d'
    const warnings = () => lines.filter((line) => line.includes('warning')).length

    it('prints a warning for two component types with the same label', async () => {
      await writeFile(
        path.join(folder, 'definitions', 'other.json'),
        JSON.stringify({ ...definition('AppBar'), id: other }),
      )
      await eventually(() => warnings() === 1)
      const line = lines.find((entry) => entry.includes('warning'))
      expect(line?.startsWith('wishem: warning in definitions/other.json:')).toBe(true)
      expect(line).toContain('have the same label "AppBar"')
    })

    it('prints one warning for a burst of writes', async () => {
      await writeFile(
        path.join(folder, 'definitions', 'other.json'),
        JSON.stringify({ ...definition('AppBar'), id: other }),
      )
      await eventually(() => warnings() === 1)
      for (let index = 0; index < 8; index++) {
        writeFileSync(path.join(folder, 'state.json'), JSON.stringify(state(`Burst ${String(index)}`)))
      }
      await eventually(() => title() === 'Burst 7')
      await eventually(() => warnings() === 2)
      // The wait is bounded: a canary read prints the warnings again.
      await pause(300)
      expect(warnings()).toBe(2)
    })
  })

  describe('The report of a correct model', () => {
    it('says that the model is correct only after a problem, and once', async () => {
      await writeFile(path.join(folder, 'state.json'), JSON.stringify(state('One')))
      await eventually(() => title() === 'One')
      await writeFile(path.join(folder, 'state.json'), '{')
      await eventually(() => lines.some((line) => line.includes('problem in state.json')))
      expect(lines.some((line) => line.includes('the model is correct'))).toBe(false)
      await writeFile(path.join(folder, 'state.json'), JSON.stringify(state('Two')))
      await eventually(() => lines.filter((line) => line.includes('the model is correct')).length === 1)
      await writeFile(path.join(folder, 'state.json'), JSON.stringify(state('Three')))
      await eventually(() => title() === 'Three')
      await settled(folder)
      expect(lines.filter((line) => line.includes('the model is correct'))).toHaveLength(1)
    })
  })

  describe('The last correct model stays', () => {
    it('names state.json for a model that is not correct although the JSON is valid', async () => {
      await writeFile(path.join(folder, 'state.json'), JSON.stringify({ entities: [{ id: 'bad' }] }))
      await eventually(() => lines.includes('wishem: the last correct model stays'))
      expect(lines.some((line) => line.startsWith('wishem: problem in state.json:'))).toBe(true)
      expect(title()).toBe('Wishem')
    })

    it('keeps the model for a file that is saved in part', async () => {
      const before = store()
      const count = hub.record().length
      await writeFile(path.join(folder, 'state.json'), '{ "entities": [')
      await eventually(() => lines.includes('wishem: the last correct model stays'))
      expect(lines.some((line) => line.startsWith('wishem: problem in state.json'))).toBe(true)
      expect(store()).toBe(before)
      expect(hub.record()).toHaveLength(count)
    })

    it('follows the file when it is corrected', async () => {
      await writeFile(path.join(folder, 'state.json'), '{ "entities": [')
      await eventually(() => lines.includes('wishem: the last correct model stays'))
      await writeFile(path.join(folder, 'state.json'), JSON.stringify(state('Fixed')))
      await eventually(() => title() === 'Fixed')
      expect(lines).toContain('wishem: the model is correct: 1 component type, 1 entity')
    })
  })

  describe('A change of the entities is written to state.json', () => {
    it('writes an input that sets a title, and a new read gives the same model', async () => {
      expect((await setTitle('Hello')).ok).toBe(true)
      await eventually(async () => (await fileTitle()) === 'Hello')
      const text = await stateText()
      expect(text).toBe(`${JSON.stringify({ entities: store().entities }, null, 2)}\n`)
      const reread = validateModel((await actualRead(folder)).data)
      expect(reread.ok && reread.model).toEqual(store())
    })

    it('holds the value of the second of two inputs', async () => {
      const first = setTitle('One')
      const second = setTitle('Two')
      await Promise.all([first, second])
      await eventually(async () => (await fileTitle()) === 'Two')
      await settled(folder)
      expect(await fileTitle()).toBe('Two')
    })

    it('writes the file of the definition and not state.json for a change of a definition only', async () => {
      const model = { definitions: [definition('Renamed')], entities: store().entities, assets: [] }
      expect((await client.submit(inputs.replaceModel(model as Model))).ok).toBe(true)
      await eventually(async () => ((await readDefinition()) as { label: string }).label === 'Renamed')
      await settled(folder)
      expect(writes()).toBe(1)
      expect(await stateText()).toBe(JSON.stringify(state('Wishem')))
      expect(lines.filter(isHeld)).toHaveLength(0)
      expect(filesInputs()).toHaveLength(0)
    })

    it('writes the title before Hello after a rewind to the point before Hello', async () => {
      const before = hub.record().at(-1)?.seq ?? 0
      expect((await setTitle('Hello')).ok).toBe(true)
      await eventually(async () => (await fileTitle()) === 'Hello')
      await settled(folder)

      expect((await client.submit(hubInputs.rewind(before))).ok).toBe(true)

      await eventually(async () => (await fileTitle()) === 'Wishem')
      expect(title()).toBe('Wishem')
    })

    it('compares no entities for an input that does not change the store', async () => {
      const store = hub.read().store
      vi.mocked(isEqual).mockClear()

      expect((await client.submit({ type: 'counter/bump', payload: {} })).ok).toBe(true)
      // The wait is bounded: a canary read calls `isEqual`.
      await pause(150)

      expect(hub.read().store).toBe(store)
      expect(isEqual).not.toHaveBeenCalled()
      expect(writes()).toBe(0)
    })

    it('writes an input that arrives directly before the stop', async () => {
      await setTitle('Last words')
      hub.stop()
      await storage.close()
      expect(await fileTitle()).toBe('Last words')
    })
  })

  describe('The model folder that the process writes always starts', () => {
    const second = { id: CT2, label: 'Card', fields: [{ id: FLD2, label: 'text', type: 'string' as const }] }
    const entity2 = () => ({ id: E2, enabled: true, components: [comp(E2, CT2, { [FLD2]: 'x' })] })
    const unchanged = async () => {
      await settled(folder)
      expect(writes()).toBe(0)
      expect(await stateText()).toBe(JSON.stringify(state('Wishem')))
    }
    const startsAgain = async () => {
      const result = validateModel((await actualRead(folder)).data)
      expect(result.ok).toBe(true)
    }
    const entityCount = async () => (await stateFile()).entities.length

    it('writes a new component type with an entity that uses it', async () => {
      const model = { definitions: [definition('AppBar'), second], entities: [...store().entities, entity2()] }
      expect((await client.submit(inputs.replaceModel(model as Model))).ok).toBe(true)
      await eventually(async () => (await entityCount()) === 2)
      expect(await definitionNames()).toEqual([`${CT}.json`, `${CT2}.json`])
      expect(lines.filter(isHeld)).toHaveLength(0)
      await startsAgain()
    })

    it('writes a new component type before an entity that uses it', async () => {
      const model = { definitions: [definition('AppBar'), second], entities: store().entities }
      expect((await client.submit(inputs.replaceModel(model as Model))).ok).toBe(true)
      await eventually(async () => (await definitionNames()).length === 2)
      expect((await client.submit(inputs.addEntity(entity2()))).ok).toBe(true)
      await eventually(async () => (await entityCount()) === 2)
      expect(await readDefinition(CT2)).toEqual(second)
      await startsAgain()
    })

    it('writes a new field before a value for it', async () => {
      const extra = { id: FLD2, label: 'text', type: 'string' }
      const changed = { ...definition('AppBar'), fields: [...definition('AppBar').fields, extra] }
      const model = { definitions: [changed], entities: store().entities }
      expect((await client.submit(inputs.replaceModel(model as Model))).ok).toBe(true)
      await eventually(async () => ((await readDefinition()) as { fields: unknown[] }).fields.length === 2)
      const result = await client.submit(inputs.setField({ component: cid(E, CT), field: FLD2, value: 'x' }))
      expect(result.ok).toBe(true)
      await eventually(async () => JSON.stringify(await stateFile()).includes('"x"'))
      await startsAgain()
    })

    it('does not hold for a change of the order of the definitions', async () => {
      await place(definitionFile(CT2), second)
      await eventually(() => store().definitions.length === 2)
      const before = hub.record().length
      const model = { definitions: [second, definition('AppBar')], entities: store().entities } as Model
      expect((await client.submit(inputs.replaceModel(model))).ok).toBe(true)
      expect((await setTitle('Waiting')).ok).toBe(true)
      await eventually(async () => (await fileTitle()) === 'Waiting')
      await settled(folder)
      expect(lines.filter(isHeld)).toHaveLength(0)
      expect(writes()).toBe(1)
      expect(
        hub
          .record()
          .slice(before)
          .map(({ type }) => type),
      ).toEqual(['store/replace-model', 'store/set-field'])
    })

    it('removes the file of a removed component type, and writes the entities without its components', async () => {
      const model = { definitions: [definition('AppBar'), second], entities: [...store().entities, entity2()] }
      expect((await client.submit(inputs.replaceModel(model as Model))).ok).toBe(true)
      await eventually(async () => (await entityCount()) === 2)
      const entities = [{ id: E, enabled: true, components: [] }]
      expect((await client.submit(inputs.replaceModel({ assets: [], definitions: [], entities }))).ok).toBe(true)
      await eventually(async () => (await definitionNames()).length === 0)
      expect((await stateFile()).entities).toEqual(entities)
      await settled(folder)
      expect(lines.filter(isHeld)).toHaveLength(0)
    })

    describe('with a definitions folder that cannot be written', () => {
      const lockDefinitions = () => lock(definitionsFolder())

      it.skipIf(rootCannotLock)('does not write a new component type with an entity that uses it', async () => {
        await lockDefinitions()
        const model = { definitions: [definition('AppBar'), second], entities: [...store().entities, entity2()] }
        expect((await client.submit(inputs.replaceModel(model as Model))).ok).toBe(true)
        await eventually(() => lines.some(isHeld))
        await unchanged()
      })

      it.skipIf(rootCannotLock)('does not write an entity for a component type that cannot be written', async () => {
        await lockDefinitions()
        expect((await client.submit(inputs.addComponentType({ componentType: second }))).ok).toBe(true)
        expect((await client.submit(inputs.addEntity(entity2()))).ok).toBe(true)
        await eventually(() => lines.some(isHeld))
        await unchanged()
        await startsAgain()
      })

      it.skipIf(rootCannotLock)('does not write a new field, then a value for it', async () => {
        await lockDefinitions()
        const extra = { id: FLD2, label: 'text', type: 'string' }
        const changed = { ...definition('AppBar'), fields: [...definition('AppBar').fields, extra] }
        const model = { definitions: [changed], entities: store().entities }
        expect((await client.submit(inputs.replaceModel(model as Model))).ok).toBe(true)
        const result = await client.submit(inputs.setField({ component: cid(E, CT), field: FLD2, value: 'x' }))
        expect(result.ok).toBe(true)
        await eventually(() => lines.some(isHeld))
        await unchanged()
      })

      it.skipIf(rootCannotLock)(
        'writes the definitions and the title when the folder can be written again',
        async () => {
          await lockDefinitions()
          expect((await client.submit(inputs.addComponentType({ componentType: second }))).ok).toBe(true)
          await eventually(() => lines.some(isHeld))
          await chmod(definitionsFolder(), 0o755)
          expect((await setTitle('Back')).ok).toBe(true)
          await eventually(async () => (await fileTitle()) === 'Back')
          expect(await definitionNames()).toEqual([`${CT}.json`, `${CT2}.json`])
          expect(lines.filter(isEqualAgain)).toHaveLength(1)
        },
      )
    })
  })

  describe('A change of the definitions is written to the definitions folder', () => {
    const second = { id: CT2, label: 'Flicker', fields: [{ id: FLD2, label: 'text', type: 'string' as const }] }
    const NEW_ID = 'ct_0c6a3d41-5b2e-4f7a-9d18-3e4b5a6c7d80'
    const labelOf = async (id = CT) => ((await readDefinition(id)) as { label: string }).label
    const sorted = (model: Model) => [...model.definitions].sort((a, b) => a.id.localeCompare(b.id))
    const flickerEntity = () => ({ id: E2, enabled: true, components: [comp(E2, CT2, { [FLD2]: 'x' })] })

    it('writes a new component type and an entity that uses it, and a new start gives the same model', async () => {
      expect((await client.submit(inputs.addComponentType({ componentType: second }))).ok).toBe(true)
      expect((await client.submit(inputs.addEntity(flickerEntity()))).ok).toBe(true)
      await eventually(async () => (await stateFile()).entities.length === 2)
      expect(await readDefinition(CT2)).toEqual(second)
      const reread = validateModel((await actualRead(folder)).data)
      expect(reread.ok).toBe(true)
      if (reread.ok) {
        expect(sorted(reread.model)).toEqual(sorted(store()))
        expect(reread.model.entities).toEqual(store().entities)
      }
    })

    it('writes a component type that comes back to the file of its ID', async () => {
      await place(path.join(definitionsFolder(), 'other.json'), second)
      await eventually(() => store().definitions.length === 2)
      expect((await client.submit(inputs.removeComponentType({ componentType: CT2 }))).ok).toBe(true)
      await eventually(async () => (await definitionNames()).length === 1)
      expect((await client.submit(inputs.addComponentType({ componentType: second }))).ok).toBe(true)
      await eventually(async () => (await definitionNames()).length === 2)
      expect(await definitionNames()).toEqual([`${CT}.json`, `${CT2}.json`].sort())
    })

    it('reports no lost change after the removal of a component type', async () => {
      await place(definitionFile(CT2), second)
      await eventually(() => store().definitions.length === 2)
      expect((await client.submit(inputs.removeComponentType({ componentType: CT2 }))).ok).toBe(true)
      await eventually(async () => (await definitionNames()).length === 1)
      await storage.close()
      expect(lines.filter((line) => line.includes('does not hold the last changes'))).toEqual([])
    })

    it('makes the definitions folder for a new component type', async () => {
      await rm(definitionsFolder(), { recursive: true })
      await settled(folder)
      expect((await client.submit(inputs.addComponentType({ componentType: second }))).ok).toBe(true)
      await eventually(() =>
        readDefinition(CT2).then(
          () => true,
          () => false,
        ),
      )
      expect(await readDefinition(CT2)).toEqual(second)
    })

    it('lists only the JSON files when a write comes before the first read', async () => {
      const other = await mkdtemp(path.join(tmpdir(), 'wishem-storage-'))
      await mkdir(path.join(other, 'definitions'))
      const original = JSON.stringify(definition('AppBar'))
      await writeFile(path.join(other, 'definitions', `${CT}.json`), original)
      await writeFile(path.join(other, 'definitions', 'a-copy.txt'), original)
      await writeFile(path.join(other, 'state.json'), JSON.stringify(state('Wishem')))
      const read = validateModel((await actualRead(other)).data)
      if (!read.ok) {
        throw new Error('the fixture is not correct')
      }
      const otherHub = createHub({ subsystems: [createStore({ model: read.model })] })
      const otherStorage = attachModelFolderStorage({
        folder: other,
        hub: otherHub,
        first: read.model,
        log: () => undefined,
      })
      otherHub.start()
      try {
        const peer = otherHub.attach({ id: 'peer', kind: 'input' })
        const changed = { ...read.model, definitions: [definition('Changed')] } as Model
        expect((await peer.submit(inputs.replaceModel(changed))).ok).toBe(true)
        await eventually(async () =>
          (await readFile(path.join(other, 'definitions', `${CT}.json`), 'utf8')).includes('Changed'),
        )
        expect(await readFile(path.join(other, 'definitions', 'a-copy.txt'), 'utf8')).toBe(original)
      } finally {
        await otherStorage.close()
        otherHub.stop()
        await rm(other, { recursive: true, force: true })
      }
    })

    it('writes only the file of the component type for a new field', async () => {
      await actualFs.rename(definitionFile(), path.join(definitionsFolder(), 'color.json'))
      await place(path.join(definitionsFolder(), 'other.json'), second)
      await eventually(() => store().definitions.length === 2)
      const other = await readFile(path.join(definitionsFolder(), 'other.json'), 'utf8')
      const alpha = { id: FLD2, label: 'alpha', type: 'string' as const }
      expect((await client.submit(inputs.addField({ componentType: CT, field: alpha }))).ok).toBe(true)
      await eventually(async () => {
        const color = JSON.parse(await readFile(path.join(definitionsFolder(), 'color.json'), 'utf8')) as {
          fields: unknown[]
        }
        return color.fields.length === 2
      })
      expect(await definitionNames()).toEqual(['color.json', 'other.json'])
      expect(await readFile(path.join(definitionsFolder(), 'other.json'), 'utf8')).toBe(other)
    })

    it('removes the file of a removed component type that has no component', async () => {
      await place(definitionFile(CT2), second)
      await eventually(() => store().definitions.length === 2)
      expect((await client.submit(inputs.removeComponentType({ componentType: CT2 }))).ok).toBe(true)
      await eventually(async () => (await definitionNames()).length === 1)
      expect(await definitionNames()).toEqual([`${CT}.json`])
    })

    it('removes the file of an added component type after a rewind', async () => {
      const before = hub.seq
      expect((await client.submit(inputs.addComponentType({ componentType: second }))).ok).toBe(true)
      await eventually(async () => (await definitionNames()).length === 2)
      await settled(folder)
      expect((await client.submit(hubInputs.rewind(before))).ok).toBe(true)
      await eventually(async () => (await definitionNames()).length === 1)
      expect(await definitionNames()).toEqual([`${CT}.json`])
      expect(store().definitions).toHaveLength(1)
    })

    it('restores a definition file after a rewind', async () => {
      const before = hub.seq
      const model = { definitions: [definition('Tint')], entities: store().entities, assets: [] }
      expect((await client.submit(inputs.replaceModel(model as Model))).ok).toBe(true)
      await eventually(async () => (await labelOf()) === 'Tint')
      await settled(folder)
      expect((await client.submit(hubInputs.rewind(before))).ok).toBe(true)
      await eventually(async () => (await labelOf()) === 'AppBar')
      expect(store().definitions[0]?.label).toBe('AppBar')
      expect(lines.filter(isHeld)).toHaveLength(0)
    })

    it('keeps a file name that is not the ID of the definition', async () => {
      await actualFs.rename(definitionFile(), path.join(definitionsFolder(), 'app-bar.json'))
      await settled(folder)
      const model = { definitions: [definition('Tint')], entities: store().entities, assets: [] }
      expect((await client.submit(inputs.replaceModel(model as Model))).ok).toBe(true)
      await eventually(async () => (await labelOf('app-bar')) === 'Tint')
      expect(await definitionNames()).toEqual(['app-bar.json'])
    })

    it('writes a new definition to a file <ID>.json with the keys id, label, and fields', async () => {
      const added = { id: NEW_ID, label: 'Card', fields: [{ id: FLD2, label: 'text', type: 'string' as const }] }
      expect((await client.submit(inputs.addComponentType({ componentType: added }))).ok).toBe(true)
      await eventually(async () => (await definitionNames()).length === 2)
      const text = await readFile(definitionFile(NEW_ID), 'utf8')
      expect(text).toBe(`${JSON.stringify({ id: NEW_ID, label: 'Card', fields: added.fields }, null, 2)}\n`)
      expect(Object.keys(JSON.parse(text) as object)).toEqual(['id', 'label', 'fields'])
    })

    it('sends no input for a read that gives the definitions in a different order', async () => {
      const added = { id: NEW_ID, label: 'Card', fields: [] }
      expect((await client.submit(inputs.addComponentType({ componentType: added }))).ok).toBe(true)
      await eventually(async () => (await definitionNames()).length === 2)
      await settled(folder)
      expect((await actualRead(folder)).definitionFiles).toEqual([
        `definitions/${NEW_ID}.json`,
        `definitions/${CT}.json`,
      ])
      expect(store().definitions.map(({ id }) => id)).toEqual([CT, NEW_ID])
      expect(hub.record().map(({ type }) => type)).toEqual(['store/add-component-type'])
      expect(writes()).toBe(1)
    })
  })

  describe('The storage subsystem writes in an order that keeps the model folder correct', () => {
    const CTF = 'ct_0c6a3d41-5b2e-4f7a-9d18-3e4b5a6c7d80'
    const FLF = 'fld_4e5f6a7b-8c9d-4e0f-8a1b-2c3d4e5f6a7b'
    const CTB = 'ct_5a6b7c8d-9e0f-4a1b-8c2d-3e4f5a6b7c8d'
    const FB = 'fld_6b7c8d9e-0f1a-4b2c-9d3e-4f5a6b7c8d9e'
    const A1 = 'a_9e0f1a2b-3c4d-4e5f-8a6b-7c8d9e0f1a2b'
    const H1 = `sha256-${'1'.repeat(64)}`
    const flicker = { id: CTF, label: 'Flicker', fields: [{ id: FLF, label: 'rate', type: 'string' as const }] }
    const flickerEntity = { id: E2, enabled: true, components: [comp(E2, CTF, { [FLF]: 'fast' })] }
    const ctFile = `definitions/${CT}.json`
    const flickerFile = `definitions/${CTF}.json`

    const finish = async (steps: number) => {
      await eventually(() => order.length === steps)
      await settled(folder)
      expect(order).toHaveLength(steps)
    }
    const expectCorrectAndQuiet = () => {
      expect(folders.map(({ ok }) => ok)).toEqual(order.map(() => true))
      expect(filesInputs()).toHaveLength(inputsBefore)
      expect(lines.filter(isProblemLine)).toEqual([])
    }

    it('writes state.json before the definition of a removed field that has a value', async () => {
      recordOrder()
      const result = await client.submit(inputs.removeField({ componentType: CT, field: FLD }))
      expect(result.ok).toBe(true)
      await finish(2)
      expect(order).toEqual(['state.json', ctFile])
      expect(folders[0]?.model?.definitions[0]?.fields).toHaveLength(1)
      expect(folders[0]?.model?.entities[0]?.components[0]?.fields).toEqual({})
      expectCorrectAndQuiet()
    })

    it('writes state.json before it removes the file of a component type that is removed with its components', async () => {
      expect((await client.submit(inputs.addComponentType({ componentType: flicker }))).ok).toBe(true)
      expect((await client.submit(inputs.addEntity(flickerEntity))).ok).toBe(true)
      await eventually(async () => (await stateFile()).entities.length === 2)
      await settled(folder)
      const known = hub.record().length
      recordOrder()
      const model = { definitions: [definition('AppBar')], entities: [store().entities[0]], assets: [] }
      expect((await client.submit(inputs.replaceModel(model as Model))).ok).toBe(true)
      await finish(2)
      expect(order).toEqual(['state.json', `rm ${flickerFile}`])
      expect(folders[0]?.model?.definitions).toHaveLength(2)
      expectCorrectAndQuiet()
      expect(hub.record()).toHaveLength(known + 1)
    })

    it('writes the added definition, then state.json, then the definition that removes a field', async () => {
      recordOrder()
      const model = {
        definitions: [{ ...definition('AppBar'), fields: [] }, flicker],
        entities: [{ id: E, enabled: true, components: [comp(E, CT)] }, flickerEntity],
        assets: [],
      }
      expect((await client.submit(inputs.replaceModel(model as Model))).ok).toBe(true)
      await finish(3)
      expect(order).toEqual([flickerFile, 'state.json', ctFile])
      expectCorrectAndQuiet()
    })

    describe('with more than one step before or after state.json', () => {
      const CTX = 'ct_a1b2c3d4-0001-4a1b-8c2d-3e4f5a6b7c01'
      const CTY = 'ct_a1b2c3d4-0002-4a1b-8c2d-3e4f5a6b7c02'
      const FX = 'fld_a1b2c3d4-0003-4a1b-8c2d-3e4f5a6b7c03'
      const FY = 'fld_a1b2c3d4-0004-4a1b-8c2d-3e4f5a6b7c04'
      const FY2 = 'fld_a1b2c3d4-0005-4a1b-8c2d-3e4f5a6b7c05'
      const fileOf = (id: string) => `definitions/${id}.json`
      const needs = (id: string, label: string, field: string, requires: string) => ({
        id,
        label,
        fields: [{ id: field, label: 'link', type: 'asset' as const, requires }],
      })
      const plain = (id: string, label: string, fields: string[]) => ({
        id,
        label,
        fields: fields.map((field) => ({ id: field, label: field.slice(-2), type: 'string' as const })),
      })
      const appBar = () => definition('AppBar')
      const bare = () => ({ ...appBar(), fields: [] })
      const bareEntity = () => ({ id: E, enabled: true, components: [comp(E, CT)] })

      /**
       * Writes the first model and clears the record of the order.
       */
      const setUp = async (model: object, steps: number) => {
        recordOrder()
        expect((await client.submit(inputs.replaceModel(model as Model))).ok).toBe(true)
        await finish(steps)
        order.length = 0
        folders.length = 0
        recordOrder()
      }

      it('writes a new component type before a new component type that requires it', async () => {
        recordOrder()
        const model = {
          definitions: [appBar(), needs(CTX, 'Needs', FX, CTY), plain(CTY, 'Target', [FY])],
          entities: store().entities,
          assets: [],
        }
        expect((await client.submit(inputs.replaceModel(model as Model))).ok).toBe(true)
        await finish(2)
        expect(order).toEqual([fileOf(CTY), fileOf(CTX)])
        expectCorrectAndQuiet()
      })

      it('keeps the given order of new component types that require each other', async () => {
        recordOrder()
        const model = {
          definitions: [appBar(), needs(CTX, 'First', FX, CTY), needs(CTY, 'Second', FY, CTX)],
          entities: store().entities,
          assets: [],
        }
        expect((await client.submit(inputs.replaceModel(model as Model))).ok).toBe(true)
        await finish(2)
        expect(order).toEqual([fileOf(CTX), fileOf(CTY)])
        expect(folders.at(-1)?.ok).toBe(true)
      })

      it('writes state.json before the late steps, so that an asset that is removed does not block a step', async () => {
        const holder = { id: A1, enabled: true, components: [comp(A1, CT, { [FLD]: 'y' })] }
        await setUp({ definitions: [appBar(), flicker], entities: store().entities, assets: [holder] }, 2)
        const model = { definitions: [bare()], entities: [bareEntity()], assets: [] }
        expect((await client.submit(inputs.replaceModel(model as Model))).ok).toBe(true)
        await finish(3)
        expect(order).toEqual(['state.json', fileOf(CT), `rm ${fileOf(CTF)}`])
        expectCorrectAndQuiet()
      })

      it('removes a component type before the type that it requires', async () => {
        const target = plain(CTX, 'Target', [FX])
        const user = needs(CTY, 'Needs', FY, CTX)
        await setUp({ definitions: [appBar(), target, user], entities: store().entities, assets: [] }, 2)
        const model = { definitions: [appBar()], entities: store().entities, assets: [] }
        expect((await client.submit(inputs.replaceModel(model as Model))).ok).toBe(true)
        await finish(2)
        expect(order).toEqual([`rm ${fileOf(CTY)}`, `rm ${fileOf(CTX)}`])
        expectCorrectAndQuiet()
      })
    })

    it('writes the assets in the same step as the entities', async () => {
      await place(definitionFile(CTB), {
        id: CTB,
        label: 'Image',
        fields: [{ id: FB, label: 'data', type: 'bytes', accept: ['image/*'] }],
      })
      await eventually(() => store().definitions.length === 2)
      await settled(folder)
      recordOrder()
      const asset = { id: A1, enabled: true, components: [comp(A1, CTB, { [FB]: H1 })] }
      const model = {
        definitions: [{ ...definition('AppBar'), fields: [] }, store().definitions[1]],
        entities: [{ id: E, enabled: true, components: [comp(E, CT)] }],
        assets: [asset],
      }
      expect((await client.submit(inputs.replaceModel(model))).ok).toBe(true)
      await finish(2)
      expect(order).toEqual(['state.json', ctFile])
      expect(folders[0]?.model?.assets).toHaveLength(1)
      expect(Object.keys((await stateFile()) as object)).toEqual(['entities', 'assets'])
      expectCorrectAndQuiet()
    })
  })

  describe('The process reports definitions that the model folder does not hold', () => {
    it.skipIf(rootCannotLock)('prints the line one time for two inputs while the definitions differ', async () => {
      await lock(definitionsFolder())
      const model = { definitions: [definition('Renamed')], entities: store().entities }
      await client.submit(inputs.replaceModel(model as Model))
      await setTitle('Title')
      await settled(folder)
      expect(lines.filter(isHeld)).toHaveLength(1)
      expect(lines.filter(isEqualAgain)).toHaveLength(0)
    })

    it.skipIf(rootCannotLock)('prints the line again for a second difference', async () => {
      await lock(definitionsFolder())
      const disk = { definitions: [definition('AppBar')], entities: store().entities } as Model
      const renamed = { definitions: [definition('Renamed')], entities: store().entities } as Model
      await client.submit(inputs.replaceModel(renamed))
      await eventually(() => lines.filter(isHeld).length === 1)
      await client.submit(inputs.replaceModel(disk))
      await eventually(() => lines.filter(isEqualAgain).length === 1)
      await client.submit(inputs.replaceModel(renamed))
      await eventually(() => lines.filter(isHeld).length === 2)
      await settled(folder)
      expect(lines.filter(isEqualAgain)).toHaveLength(1)
    })
  })

  describe('The process prints no line for a definition that is written', () => {
    it('prints no line that names definitions and state.json for a change of a label', async () => {
      const model = { definitions: [definition('Renamed')], entities: store().entities, assets: [] }
      expect((await client.submit(inputs.replaceModel(model as Model))).ok).toBe(true)
      await eventually(() => writes() === 1)
      await settled(folder)
      expect(lines.filter(isHeld)).toHaveLength(0)
    })
  })

  describe('A change of the assets is written to state.json', () => {
    const CTB = 'ct_5a6b7c8d-9e0f-4a1b-8c2d-3e4f5a6b7c8d'
    const FB = 'fld_6b7c8d9e-0f1a-4b2c-9d3e-4f5a6b7c8d9e'
    const CTU = 'ct_7c8d9e0f-1a2b-4c3d-8e4f-5a6b7c8d9e0f'
    const FU = 'fld_8d9e0f1a-2b3c-4d4e-9f5a-6b7c8d9e0f1a'
    const A1 = 'a_9e0f1a2b-3c4d-4e5f-8a6b-7c8d9e0f1a2b'
    const A2 = 'a_0f1a2b3c-4d5e-4f6a-9b7c-8d9e0f1a2b3c'
    const H1 = `sha256-${'1'.repeat(64)}`
    const H2 = `sha256-${'2'.repeat(64)}`
    const H3 = `sha256-${'3'.repeat(64)}`
    const bytesDefinition = {
      id: CTB,
      label: 'Image',
      fields: [{ id: FB, label: 'data', type: 'bytes', accept: ['image/*'] }],
    }
    const useDefinition = { id: CTU, label: 'Use', fields: [{ id: FU, label: 'asset', type: 'asset' }] }
    const newAsset = (hash: string, id = A1) => ({ id, components: [comp(id, CTB, { [FB]: hash })] })
    const addAsset = (hash = H1) => client.submit(inputs.addAsset(newAsset(hash)))
    const fileKeys = async () => Object.keys(JSON.parse(await stateText()) as object)
    const fileHash = async () => {
      const file = JSON.parse(await stateText()) as { assets?: Model['assets'] }
      return file.assets?.[0]?.components[0]?.fields[FB]
    }
    const hash = () => store().assets[0]?.components[0]?.fields[FB]
    const hasAssets = async () => (await fileKeys()).includes('assets')
    let recorded = 0
    const recordedTypes = () =>
      hub
        .record()
        .slice(recorded)
        .map(({ type }) => type)

    beforeEach(async () => {
      await writeFile(path.join(folder, 'definitions', `${CTB}.json`), JSON.stringify(bytesDefinition))
      await writeFile(path.join(folder, 'definitions', `${CTU}.json`), JSON.stringify(useDefinition))
      await eventually(() => store().definitions.length === 3)
      recorded = hub.record().length
    })

    it('writes the key entities and then the key assets for an added asset', async () => {
      expect((await addAsset()).ok).toBe(true)
      await eventually(hasAssets)
      expect(await fileKeys()).toEqual(['entities', 'assets'])
      const reread = validateModel((await actualRead(folder)).data)
      expect(reread.ok && reread.model).toEqual(store())
    })

    it('keeps the order and the flag enabled of two assets through a write and a read', async () => {
      await addAsset(H1)
      expect((await client.submit(inputs.addAsset(newAsset(H2, A2)))).ok).toBe(true)
      expect((await client.submit(inputs.setAssetEnabled({ asset: A1, enabled: false }))).ok).toBe(true)
      await eventually(async () => {
        const file = JSON.parse(await stateText()) as { assets?: Model['assets'] }
        return file.assets?.length === 2 && !file.assets[0]?.enabled
      })
      const reread = validateModel((await actualRead(folder)).data)
      expect(reread.ok && reread.model).toEqual(store())
      expect(store().assets.map((item) => [item.id, item.enabled])).toEqual([
        [A1, false],
        [A2, true],
      ])
    })

    it('writes only the key entities after the last asset is removed', async () => {
      await addAsset()
      await eventually(hasAssets)
      expect((await client.submit(inputs.removeAsset(A1))).ok).toBe(true)
      await eventually(async () => !(await hasAssets()))
      expect(await fileKeys()).toEqual(['entities'])
    })

    it('writes the hash before the change after a rewind', async () => {
      await addAsset(H1)
      await eventually(async () => (await fileHash()) === H1)
      const before = hub.seq
      await client.submit(inputs.setField({ component: cid(A1, CTB), field: FB, value: H2 }))
      await eventually(async () => (await fileHash()) === H2)

      expect((await client.submit(hubInputs.rewind(before))).ok).toBe(true)

      await eventually(async () => (await fileHash()) === H1)
      expect(hash()).toBe(H1)
    })

    it('writes no key assets for a model with no asset', async () => {
      await setTitle('Hello')
      await eventually(async () => (await fileTitle()) === 'Hello')
      expect(await fileKeys()).toEqual(['entities'])
    })

    it.skipIf(rootCannotLock)('writes nothing for an asset input while the definitions differ', async () => {
      await lock(definitionsFolder())
      const model = { definitions: [definition('Renamed'), bytesDefinition, useDefinition], entities: store().entities }
      expect((await client.submit(inputs.replaceModel(model as Model))).ok).toBe(true)
      await eventually(() => lines.filter(isHeld).length === 1)
      const text = await stateText()

      expect((await addAsset()).ok).toBe(true)
      await settled(folder)

      expect(writes()).toBe(0)
      expect(await stateText()).toBe(text)
    })

    it.skipIf(process.getuid?.() === 0)(
      'writes nothing for a definition change and then an asset while definitions is read-only',
      async () => {
        const definitions = path.join(folder, 'definitions')
        await chmod(definitions, 0o555)
        try {
          const model = {
            definitions: [definition('Renamed'), bytesDefinition, useDefinition],
            entities: store().entities,
          }
          expect((await client.submit(inputs.replaceModel(model as Model))).ok).toBe(true)
          expect((await addAsset()).ok).toBe(true)
          await settled(folder)
          expect(writes()).toBe(0)
          expect(await fileKeys()).toEqual(['entities'])
        } finally {
          await chmod(definitions, 0o755)
        }
      },
    )

    it('writes one time for an asset input, and sends no input for the write', async () => {
      await addAsset()
      await eventually(hasAssets)
      await settled(folder)
      expect(writes()).toBe(1)
      expect(recordedTypes()).toEqual(['store/add-asset'])
    })

    it('keeps the asset for a hand edit of a label in a definition file', async () => {
      await addAsset()
      await eventually(hasAssets)
      await writeFile(path.join(folder, 'definitions', `${CT}.json`), JSON.stringify(definition('Bar')))
      await eventually(() => store().definitions.find((item) => item.id === CT)?.label === 'Bar')
      await settled(folder)
      expect(store().assets).toHaveLength(1)
      expect(hash()).toBe(H1)
    })

    it('sends one replace-model input for a hand edit of a hash', async () => {
      await addAsset()
      await eventually(hasAssets)
      await settled(folder)
      await writeFile(path.join(folder, 'state.json'), (await stateText()).replace(H1, H3))
      await eventually(() => hash() === H3)
      await settled(folder)
      expect(recordedTypes()).toEqual(['store/add-asset', 'store/replace-model'])
    })

    it('sends one replace-model input for a hand edit that removes an asset that no entity uses', async () => {
      await addAsset()
      await eventually(hasAssets)
      await settled(folder)
      const file = JSON.parse(await stateText()) as { assets?: unknown }
      delete file.assets
      await writeFile(path.join(folder, 'state.json'), JSON.stringify(file))
      await eventually(() => store().assets.length === 0)
      await settled(folder)
      expect(recordedTypes()).toEqual(['store/add-asset', 'store/replace-model'])
    })

    it('shows a problem and keeps the store for a hand edit that removes an asset in use', async () => {
      await addAsset()
      const user = { id: E2, components: [comp(E2, CTU, { [FU]: A1 })] }
      expect((await client.submit(inputs.addEntity(user))).ok).toBe(true)
      await eventually(async () => (await stateText()).includes(E2))
      await settled(folder)
      const before = store()
      const count = hub.record().length
      const file = JSON.parse(await stateText()) as { assets?: unknown }
      delete file.assets
      await writeFile(path.join(folder, 'state.json'), JSON.stringify(file))

      await eventually(() => lines.some((line) => line.includes('state.json') && line.includes(A1)))
      await settled(folder)

      expect(store()).toBe(before)
      expect(hub.record()).toHaveLength(count)
    })
  })

  describe('A rewind past a change of the definitions', () => {
    it.skipIf(rootCannotLock)(
      'writes state.json when the rewind makes the definitions equal to the files',
      async () => {
        await lock(definitionsFolder())
        const before = hub.seq
        const model = { definitions: [definition('Renamed')], entities: store().entities }
        expect((await client.submit(inputs.replaceModel(model as Model))).ok).toBe(true)
        await eventually(() => lines.filter(isHeld).length === 1)
        expect(writes()).toBe(0)

        expect((await client.submit(hubInputs.rewind(before))).ok).toBe(true)

        await eventually(() => lines.filter(isEqualAgain).length === 1)
        expect((await stateFile()).entities).toEqual(store().entities)
        expect(store().definitions[0]?.label).toBe('AppBar')
      },
    )

    it('writes the definition of the store to the file when the rewind makes the definitions differ from the files', async () => {
      const before = hub.seq
      await place(definitionFile(), definition('Bar'))
      await eventually(() => store().definitions[0]?.label === 'Bar')
      await settled(folder)
      expect(lines.filter(isHeld)).toHaveLength(0)

      expect((await client.submit(hubInputs.rewind(before))).ok).toBe(true)

      await eventually(async () => ((await readDefinition()) as { label: string }).label === 'AppBar')
      await settled(folder)
      expect(store().definitions[0]?.label).toBe('AppBar')
      const [stamp] = await readdir(path.join(folder, '.wishem', 'replaced'))
      const kept = path.join(folder, '.wishem', 'replaced', stamp, 'definitions', `${CT}.json`)
      expect(JSON.parse(await readFile(kept, 'utf8'))).toEqual(definition('Bar'))
      expect(lines.filter((line) => line.includes('definitions'))).toEqual([
        `wishem: wrote definitions/${CT}.json (the file before it: ${kept})`,
        `wishem: the rewind replaced hand edits of definitions/${CT}.json. They are in ${path.dirname(path.dirname(kept))}. A rewind to ${String(before + 1)} restores them.`,
      ])
      expect(await stateText()).toBe(JSON.stringify(state('Wishem')))
    })
  })

  describe('A person adds the definition file', () => {
    it.skipIf(rootCannotLock)('writes the entities that wait, with no new input', async () => {
      await lock(definitionsFolder())
      const second = { id: CT2, label: 'Card', fields: [{ id: FLD2, label: 'text', type: 'string' }] }
      const entity = { id: E2, enabled: true, components: [comp(E2, CT2, { [FLD2]: 'x' })] }
      const model = { definitions: [definition('AppBar'), second], entities: [...store().entities, entity] }
      expect((await client.submit(inputs.replaceModel(model as Model))).ok).toBe(true)
      await eventually(() => lines.filter(isHeld).length === 1)
      const recorded = hub.record().length

      await chmod(definitionsFolder(), 0o755)
      await place(definitionFile(CT2), second)
      await eventually(() => lines.filter(isEqualAgain).length === 1)
      await eventually(async () => (await stateFile()).entities.length === 2)

      expect(hub.record()).toHaveLength(recorded)
      const result = validateModel((await readModelFolder(folder)).data)
      expect(result.ok).toBe(true)
      expect(result.ok && result.model.entities).toEqual(store().entities)
    })
  })

  describe('The construct stops during a read', () => {
    const gateReads = () => {
      let release: () => void = () => undefined
      const gate = new Promise<void>((resolve) => {
        release = resolve
      })
      vi.mocked(readModelFolder).mockClear()
      vi.mocked(readModelFolder).mockImplementation(async (target) => {
        const result = await recordingRead(target)
        await gate
        return result
      })
      return release
    }

    it.skipIf(rootCannotLock)('writes the entities that the read makes ready', async () => {
      await lock(definitionsFolder())
      const second = { id: CT2, label: 'Card', fields: [{ id: FLD2, label: 'text', type: 'string' }] }
      const entity = { id: E2, enabled: true, components: [comp(E2, CT2, { [FLD2]: 'x' })] }
      const model = { definitions: [definition('AppBar'), second], entities: [...store().entities, entity] }
      expect((await client.submit(inputs.replaceModel(model as Model))).ok).toBe(true)
      await eventually(() => lines.filter(isHeld).length === 1)
      const release = gateReads()
      await chmod(definitionsFolder(), 0o755)
      await place(definitionFile(CT2), second)
      await eventually(() => vi.mocked(readModelFolder).mock.calls.length === 1)
      const closing = storage.close()
      release()
      await closing
      expect((await stateFile()).entities).toHaveLength(2)
    })

    it('starts no read that waits in the queue', async () => {
      const release = gateReads()
      await writeFile(path.join(folder, 'state.json'), JSON.stringify(state('One')))
      await eventually(() => vi.mocked(readModelFolder).mock.calls.length === 1)
      await writeFile(path.join(folder, 'state.json'), JSON.stringify(state('Two')))
      await observed(folder)
      await pause(200)
      const closing = storage.close()
      release()
      await closing
      expect(vi.mocked(readModelFolder).mock.calls).toHaveLength(1)
    })
  })

  describe('An input puts back the definitions of the disk', () => {
    it.skipIf(rootCannotLock)('writes the entities that wait', async () => {
      await lock(definitionsFolder())
      const disk = { definitions: [definition('AppBar')], entities: store().entities } as Model
      await client.submit(inputs.replaceModel({ ...disk, definitions: [definition('Renamed')] } as Model))
      await eventually(() => lines.filter(isHeld).length === 1)
      expect((await setTitle('Waiting')).ok).toBe(true)
      await settled(folder)
      expect(await stateText()).toBe(JSON.stringify(state('Wishem')))
      await client.submit(
        inputs.replaceModel({ assets: [], definitions: disk.definitions, entities: store().entities }),
      )
      await eventually(() => lines.filter(isEqualAgain).length === 1)
      await eventually(async () => (await fileTitle()) === 'Waiting')
    })
  })

  describe('A read that the store refuses', () => {
    const isLost = (line: string) => line.includes('does not hold the last changes of the store')

    it.skipIf(rootCannotLock)('does not let the write of an entity without a definition file', async () => {
      const ct3 = 'ct_9b8a7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d'
      const fld3 = 'fld_2c3d4e5f-6a7b-4c8d-9e0f-a1b2c3d4e5f6'
      const e3 = 'e_3d4e5f60-7a8b-4c9d-8e1f-b2c3d4e5f607'
      const third = { id: ct3, label: 'Third', fields: [{ id: fld3, label: 'x', type: 'string' }] }
      const thirdFile = path.join(folder, 'definitions', `${ct3}.json`)
      await place(thirdFile, third)
      await eventually(() => store().definitions.length === 2)
      await lock(definitionsFolder())
      const afterStep2 = await stateText()
      const entity = { id: e3, enabled: true, components: [comp(e3, ct3, { [fld3]: 'x' })] }
      const withSecond = [definition('AppBar'), third, { id: CT2, label: 'Card', fields: [] }]
      const held = { definitions: withSecond, entities: [...store().entities, entity] } as Model
      expect((await client.submit(inputs.replaceModel(held))).ok).toBe(true)
      await eventually(() => lines.filter(isHeld).length === 1)

      await chmod(definitionsFolder(), 0o755)
      await rm(thirdFile)
      await chmod(definitionsFolder(), 0o555)
      await eventually(() => lines.includes('wishem: the last correct model stays'))
      await settled(folder)

      const equal = { definitions: [definition('AppBar'), third], entities: store().entities } as Model
      expect((await client.submit(inputs.replaceModel(equal))).ok).toBe(true)
      await settled(folder)

      expect(await stateText()).toBe(afterStep2)
      expect(lines.filter(isEqualAgain)).toHaveLength(0)
      const reread = validateModel((await actualRead(folder)).data)
      expect(reread.ok).toBe(true)

      await storage.close()
      expect(lines.filter(isLost)).toHaveLength(1)
    })
  })

  describe('The process reports a stop that loses changes', () => {
    const isLost = (line: string) => line.includes('does not hold the last changes of the store')
    const relabel = () =>
      client.submit(inputs.replaceModel({ definitions: [definition('Renamed')], entities: store().entities } as Model))

    it.skipIf(rootCannotLock)('prints the line one time, also for a second close', async () => {
      await lock(definitionsFolder())
      const before = await readFile(path.join(folder, 'definitions', `${CT}.json`), 'utf8')
      expect((await relabel()).ok).toBe(true)
      await storage.close()
      await storage.close()
      expect(lines.filter(isLost)).toHaveLength(1)
      expect(await stateText()).toBe(JSON.stringify(state('Wishem')))
      expect(await readdir(path.join(folder, 'definitions'))).toEqual([`${CT}.json`])
      expect(await readFile(path.join(folder, 'definitions', `${CT}.json`), 'utf8')).toBe(before)
    })

    it('prints no line for a title that is written', async () => {
      await setTitle('Title')
      await storage.close()
      expect(await fileTitle()).toBe('Title')
      expect(lines.filter(isLost)).toHaveLength(0)
    })
  })

  describe('A definitions folder that cannot be written', () => {
    it.skipIf(rootCannotLock)('keeps the definitions folder as it is', async () => {
      await lock(definitionsFolder())
      const before = await readFile(definitionFile(), 'utf8')
      const model = { definitions: [definition('Other label')], entities: store().entities }
      await client.submit(inputs.replaceModel(model as Model))
      await setTitle('Not written')
      await eventually(() => lines.some((line) => line.includes('cannot write')))
      await settled(folder)
      expect(await stateText()).toBe(JSON.stringify(state('Wishem')))
      expect(await definitionNames()).toEqual([`${CT}.json`])
      expect(await readFile(definitionFile(), 'utf8')).toBe(before)
    })
  })

  describe('A write of the model folder does not come back as a change', () => {
    it('sees the write and does not write again or send a replace-model input', async () => {
      await setTitle('Hello')
      await eventually(async () => (await fileTitle()) === 'Hello')
      await settled(folder)
      expect(writes()).toBe(1)
      const types = hub.record().map(({ type }) => type)
      expect(types).toEqual(['store/set-field'])
    })

    it('sees the write of a definition file and does not write again or send a replace-model input', async () => {
      const extra = { id: FLD2, label: 'text', type: 'string' as const }
      expect((await client.submit(inputs.addField({ componentType: CT, field: extra }))).ok).toBe(true)
      await eventually(async () => ((await readDefinition()) as { fields: unknown[] }).fields.length === 2)
      await settled(folder)
      expect(writes()).toBe(1)
      expect(hub.record().map(({ type }) => type)).toEqual(['store/add-field'])
    })

    it('sends no input for a file that is saved with no change', async () => {
      const count = hub.record().length
      await writeFile(path.join(folder, 'state.json'), await stateText())
      await settled(folder)
      expect(hub.record()).toHaveLength(count)
    })

    it('keeps a definition that an input changed when only state.json is saved', async () => {
      const renamed = { definitions: [definition('Renamed')], entities: store().entities }
      expect((await client.submit(inputs.replaceModel(renamed as Model))).ok).toBe(true)
      await writeFile(path.join(folder, 'state.json'), JSON.stringify(state('By hand')))
      await eventually(() => title() === 'By hand')
      expect(store().definitions[0]?.label).toBe('Renamed')
    })

    it('keeps the same part and writes nothing for a full model that is equal', async () => {
      const before = store()
      const result = await client.submit(inputs.replaceModel(JSON.parse(JSON.stringify(before)) as Model))
      expect(result.ok).toBe(true)
      await settled(folder)
      expect(hub.record().map(({ type }) => type)).toEqual(['store/replace-model'])
      expect(store()).toBe(before)
      expect(writes()).toBe(0)
    })

    it('keeps the new title for a read that started before an input', async () => {
      let release: () => void = () => undefined
      const gate = new Promise<void>((resolve) => {
        release = resolve
      })
      vi.mocked(readModelFolder).mockImplementation(async (target) => {
        const result = await recordingRead(target)
        await gate
        return result
      })
      await writeFile(path.join(folder, 'state.json'), await stateText())
      await eventually(() => vi.mocked(readModelFolder).mock.calls.length > 0)
      await setTitle('New title')
      release()
      await eventually(async () => (await fileTitle()) === 'New title')
      await settled(folder)
      expect(title()).toBe('New title')
      expect(hub.record().map(({ type }) => type)).toEqual(['store/set-field'])
    })
  })

  describe('The process reports a write that fails', () => {
    it('prints a line that names state.json, and keeps the state', async () => {
      writeFailures.push(new Error('EACCES: permission denied'))
      await setTitle('Unwritten')
      await eventually(() => lines.some((line) => line.includes('cannot write state.json')))
      expect(lines).toContain('wishem: cannot write state.json: EACCES: permission denied')
      expect(title()).toBe('Unwritten')
      await setTitle('Written')
      await eventually(async () => (await fileTitle()) === 'Written')
    })

    it.skipIf(rootCannotLock)('prints a line that names the definition file, and keeps the state', async () => {
      await lock(definitionsFolder())
      const extra = { id: FLD2, label: 'alpha', type: 'string' as const }
      expect((await client.submit(inputs.addField({ componentType: CT, field: extra }))).ok).toBe(true)
      await eventually(() => lines.some((line) => line.includes(`cannot write definitions/${CT}.json`)))
      expect(store().definitions[0]?.fields.map(({ id }) => id)).toEqual([FLD, FLD2])
    })

    it('writes state.json when an equal model arrives after a failed write', async () => {
      writeFailures.push(new Error('EACCES: permission denied'))
      await setTitle('Retried')
      await eventually(() => lines.some((line) => line.includes('cannot write state.json')))
      const before = store()
      const result = await client.submit(inputs.replaceModel(JSON.parse(JSON.stringify(before)) as Model))
      expect(result.ok).toBe(true)
      expect(store()).toBe(before)
      await eventually(async () => (await fileTitle()) === 'Retried')
    })
  })

  describe('the subsystems of the storage', () => {
    it('attaches the subsystems files and files-writer', () => {
      expect(FILES_ID).toBe('files')
      expect(FILES_WRITER_ID).toBe('files-writer')
      expect(() => hub.attach({ id: 'files', kind: 'input' })).toThrow()
      expect(() => hub.attach({ id: 'files-writer', kind: 'output' })).toThrow()
    })

    it('frees both subsystems at close', async () => {
      await storage.close()
      expect(() => {
        hub.attach({ id: 'files', kind: 'input' }).close()
      }).not.toThrow()
      expect(() => {
        hub.attach({ id: 'files-writer', kind: 'output' }).close()
      }).not.toThrow()
    })

    it('frees files when files-writer is already attached', () => {
      const other = createHub({ subsystems: [createStore({ model: store() })] })
      other.attach({ id: 'files-writer', kind: 'output' })
      expect(() => attachModelFolderStorage({ folder, hub: other, first: store(), log: () => undefined })).toThrow()
      expect(() => other.attach({ id: 'files', kind: 'input' })).not.toThrow()
    })
  })
})

describe('two storage subsystems on one hub', () => {
  const PRODUCT_CT = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
  const PRODUCT_FLD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
  const PRODUCT_E = 'e_99969ed3-f499-4dbb-bf6d-958db4542884'
  const IDS = { input: 'product-files', output: 'product-files-writer' }

  const productDefinition = (label: string) => ({
    id: PRODUCT_CT,
    label,
    fields: [{ id: PRODUCT_FLD, label: 'count', type: 'string' }],
  })
  const productState = (count: string) => ({
    entities: [{ id: PRODUCT_E, enabled: true, components: [comp(PRODUCT_E, PRODUCT_CT, { [PRODUCT_FLD]: count })] }],
  })

  let folder: string
  let productFolder: string
  let lines: string[]
  let productLines: string[]
  let hub: Hub
  let storage: ModelFolderStorage
  let productStorage: ModelFolderStorage
  let client: Port
  const workbenchInputs = storeInputs()
  const productInputs = storeInputs('product')

  const part = (id: string) => hub.read()[id] as Model
  const count = () =>
    part('product').entities[0]?.components.find((component) => component.type === PRODUCT_CT)?.fields[PRODUCT_FLD]
  const workbenchTitle = () =>
    part('store').entities[0]?.components.find((component) => component.type === CT)?.fields[FLD]
  const readJson = async (target: string) =>
    JSON.parse(await readFile(path.join(target, 'state.json'), 'utf8')) as unknown
  const fileHas = async (target: string, text: string) => JSON.stringify(await readJson(target)).includes(text)
  const renamedInto = (target: string) =>
    commits.filter((commit) => commit.written && commit.target === path.join(target, 'state.json')).length
  const setCount = (value: string) =>
    client.submit(productInputs.setField({ component: cid(PRODUCT_E, PRODUCT_CT), field: PRODUCT_FLD, value }))
  const setTitle = (value: string) =>
    client.submit(workbenchInputs.setField({ component: cid(E, CT), field: FLD, value }))
  const relabelProduct = () =>
    client.submit(
      productInputs.replaceModel({
        definitions: [productDefinition('Renamed')],
        entities: part('product').entities,
      } as Model),
    )
  const isProblem = (line: string) => line.startsWith('wishem: problem in ')
  const isLost = (line: string) => line.includes('does not hold the last changes')
  const locked: string[] = []
  /**
   * Makes the `definitions` folder of a model folder that cannot be written.
   */
  const lockDefinitions = async (target: string) => {
    const definitions = path.join(target, 'definitions')
    await chmod(definitions, 0o555)
    locked.push(definitions)
  }

  const model = async (target: string) => {
    const result = validateModel((await actualRead(target)).data)
    if (!result.ok) {
      throw new Error('the fixture is not correct')
    }
    return result.model
  }

  const attach = async (options: { productFolder?: string; absoluteSources?: boolean } = {}) => {
    const first = await model(folder)
    const productFirst = await model(productFolder)
    hub = createHub({
      subsystems: [createStore({ model: first }), createStore({ id: 'product', model: productFirst })],
    })
    storage = attachModelFolderStorage({ folder, hub, first, log: (line) => lines.push(line), ...hooks(folder) })
    productStorage = attachModelFolderStorage({
      folder: options.productFolder ?? productFolder,
      hub,
      first: productFirst,
      log: (line) => productLines.push(line),
      storeId: 'product',
      subsystemIds: IDS,
      absoluteSources: options.absoluteSources ?? true,
      ...hooks(options.productFolder ?? productFolder),
    })
    hub.start()
    storage.watch()
    productStorage.watch()
    client = hub.attach({ id: 'client', kind: 'input' })
    await settled(folder, options.productFolder ?? productFolder)
  }

  beforeEach(async () => {
    lines = []
    productLines = []
    commits.length = 0
    writeFailures.length = 0
    vi.mocked(rename).mockReset()
    vi.mocked(rename).mockImplementation(actualFs.rename)
    vi.mocked(watch).mockImplementation(recordingWatch)
    vi.mocked(readModelFolder).mockReset()
    vi.mocked(readModelFolder).mockImplementation(recordingRead)
    folder = await mkdtemp(path.join(tmpdir(), 'wishem-storage-a-'))
    productFolder = await mkdtemp(path.join(tmpdir(), 'wishem-storage-b-'))
    await mkdir(path.join(folder, 'definitions'))
    await mkdir(path.join(productFolder, 'definitions'))
    await writeFile(path.join(folder, 'definitions', `${CT}.json`), JSON.stringify(definition('AppBar')))
    await writeFile(path.join(folder, 'state.json'), JSON.stringify(state('Wishem')))
    await writeFile(
      path.join(productFolder, 'definitions', `${PRODUCT_CT}.json`),
      JSON.stringify(productDefinition('Counter')),
    )
    await writeFile(path.join(productFolder, 'state.json'), JSON.stringify(productState('0')))
  })

  afterEach(async () => {
    await Promise.all([storage.close(), productStorage.close()])
    if (hub.status === 'running') {
      hub.stop()
    }
    vi.mocked(readModelFolder).mockImplementation(recordingRead)
    await Promise.all(locked.splice(0).map((target) => chmod(target, 0o755)))
    await rm(folder, { recursive: true, force: true })
    await rm(productFolder, { recursive: true, force: true })
  })

  describe('A storage subsystem keeps one store', () => {
    it('sends one product/replace-model with the source product-files for a hand edit of the product', async () => {
      await attach()
      const before = part('store')
      await writeFile(path.join(productFolder, 'state.json'), JSON.stringify(productState('5')))
      await eventually(() => count() === '5')
      await settled(folder, productFolder)
      expect(hub.record().map(({ type, source }) => [type, source])).toEqual([['product/replace-model', IDS.input]])
      expect(part('store')).toBe(before)
    })

    it('sends one store/replace-model with the source files for a hand edit of the model folder', async () => {
      await attach()
      const before = part('product')
      await writeFile(path.join(folder, 'state.json'), JSON.stringify(state('By hand')))
      await eventually(() => workbenchTitle() === 'By hand')
      await settled(folder, productFolder)
      expect(hub.record().map(({ type, source }) => [type, source])).toEqual([['store/replace-model', FILES_ID]])
      expect(part('product')).toBe(before)
    })

    it('writes only the file of the store that the input changed', async () => {
      await attach()
      await setCount('7')
      await eventually(() => fileHas(productFolder, '"7"'))
      await settled(folder, productFolder)
      expect(renamedInto(productFolder)).toBe(1)
      expect(renamedInto(folder)).toBe(0)
      await setTitle('Second')
      await eventually(() => fileHas(folder, 'Second'))
      await settled(folder, productFolder)
      expect(renamedInto(folder)).toBe(1)
      expect(renamedInto(productFolder)).toBe(1)
      expect(await readJson(productFolder)).toEqual(productState('7'))
    })

    it.skipIf(rootCannotLock)('holds the write of the product and not the write of the model folder', async () => {
      await attach()
      await lockDefinitions(productFolder)
      expect((await relabelProduct()).ok).toBe(true)
      await eventually(() => productLines.some(isHeld))
      await setTitle('Second')
      await eventually(() => fileHas(folder, 'Second'))
      await setCount('3')
      await settled(folder, productFolder)
      expect(await readJson(productFolder)).toEqual(productState('0'))
      expect(productLines.filter(isHeld)).toHaveLength(1)
      expect(lines.filter(isHeld)).toHaveLength(0)
    })

    it.skipIf(rootCannotLock)('holds the write of the model folder and not the write of the product', async () => {
      await attach()
      await lockDefinitions(folder)
      await client.submit(
        workbenchInputs.replaceModel({
          definitions: [definition('Renamed')],
          entities: part('store').entities,
        } as Model),
      )
      await eventually(() => lines.some(isHeld))
      await setCount('4')
      await eventually(() => fileHas(productFolder, '"4"'))
      expect(productLines.filter(isHeld)).toHaveLength(0)
      expect(lines.filter(isHeld)).toHaveLength(1)
    })

    it('does not wait for a read of the other folder', async () => {
      await attach()
      let release: () => void = () => undefined
      const gate = new Promise<void>((resolve) => {
        release = resolve
      })
      vi.mocked(readModelFolder).mockImplementation(async (target) => {
        const result = await actualRead(target)
        if (target === productFolder) {
          await gate
        }
        return result
      })
      await writeFile(path.join(productFolder, 'state.json'), JSON.stringify(productState('6')))
      await eventually(() => vi.mocked(readModelFolder).mock.calls.some(([target]) => target === productFolder))
      await setTitle('Second')
      await eventually(() => fileHas(folder, 'Second'))
      release()
      await eventually(() => count() === '6')
    })

    it('keeps following the other folder after one storage subsystem closes', async () => {
      await attach()
      await productStorage.close()
      await writeFile(path.join(folder, 'state.json'), JSON.stringify(state('Still open')))
      await eventually(() => workbenchTitle() === 'Still open')
      await writeFile(path.join(productFolder, 'state.json'), JSON.stringify(productState('9')))
      // The closed watch gives no event. The wait is bounded.
      await pause(300)
      expect(count()).toBe('0')
    })

    it.skipIf(rootCannotLock)(
      'prints the line of a stop with a hold only for the storage subsystem that is held',
      async () => {
        await attach()
        await lockDefinitions(productFolder)
        await relabelProduct()
        await storage.close()
        await productStorage.close()
        expect(lines.filter(isLost)).toHaveLength(0)
        expect(productLines.filter(isLost)).toHaveLength(1)
      },
    )
  })

  describe('The storage subsystems of the product have their own IDs', () => {
    it('attaches the given IDs, and not the default IDs twice', async () => {
      await attach()
      expect(() => hub.attach({ id: IDS.input, kind: 'input' })).toThrow()
      expect(() => hub.attach({ id: IDS.output, kind: 'output' })).toThrow()
      expect(() => hub.attach({ id: FILES_ID, kind: 'input' })).toThrow()
      expect(() => hub.attach({ id: FILES_WRITER_ID, kind: 'output' })).toThrow()
    })

    it('frees the given IDs at close', async () => {
      await attach()
      await productStorage.close()
      expect(() => {
        hub.attach({ id: IDS.input, kind: 'input' }).close()
      }).not.toThrow()
      expect(() => {
        hub.attach({ id: IDS.output, kind: 'output' }).close()
      }).not.toThrow()
      expect(() => hub.attach({ id: FILES_ID, kind: 'input' })).toThrow()
    })
  })

  describe('The option absoluteSources', () => {
    it('names the absolute path of a file in each problem', async () => {
      await attach()
      await writeFile(path.join(productFolder, 'state.json'), '{')
      await eventually(() => productLines.some(isProblem))
      expect(productLines[0]).toBe(
        `wishem: problem in ${path.join(productFolder, 'state.json')}:1:2: the text is not valid JSON`,
      )
      expect(lines).toEqual([])
    })

    it('names the absolute path for a folder that is given as a relative path', async () => {
      await attach({ productFolder: path.relative(process.cwd(), productFolder) })
      await writeFile(path.join(productFolder, 'state.json'), '{')
      await eventually(() => productLines.some(isProblem))
      expect(productLines[0]?.startsWith(`wishem: problem in ${path.join(productFolder, 'state.json')}:1:2: `)).toBe(
        true,
      )
    })

    it('names the absolute path for a problem that the core finds', async () => {
      await attach()
      await writeFile(path.join(productFolder, 'state.json'), JSON.stringify({ entities: [{ id: 'bad' }] }))
      await eventually(() => productLines.some(isProblem))
      const named = productLines.filter((line) => line.startsWith('wishem: problem'))
      expect(named.length).toBeGreaterThan(0)
      named.forEach((line) => {
        expect(line.startsWith(`wishem: problem in ${path.join(productFolder, 'state.json')}:`)).toBe(true)
      })
    })

    it('names the absolute path of state.json in the line of a write that fails', async () => {
      await attach()
      writeFailures.push(new Error('EACCES'))
      await setCount('2')
      await eventually(() => productLines.some((line) => line.includes('cannot write')))
      expect(productLines).toContain(`wishem: cannot write ${path.join(productFolder, 'state.json')}: EACCES`)
    })

    it('names the absolute path of the later definition file in a warning', async () => {
      await attach({ absoluteSources: true })
      const file = path.join(productFolder, 'definitions', 'zz-copy.json')
      await writeFile(file, JSON.stringify({ ...productDefinition('Counter'), id: CT2 }))
      await eventually(() => productLines.some((line) => line.includes('warning')))
      expect(productLines.find((line) => line.includes('warning'))?.startsWith(`wishem: warning in ${file}:`)).toBe(
        true,
      )
    })

    it('names the relative path of the later definition file in a warning when the option is false', async () => {
      await attach({ absoluteSources: false })
      await writeFile(
        path.join(productFolder, 'definitions', 'zz-copy.json'),
        JSON.stringify({ ...productDefinition('Counter'), id: CT2 }),
      )
      await eventually(() => productLines.some((line) => line.includes('warning')))
      expect(
        productLines
          .find((line) => line.includes('warning'))
          ?.startsWith('wishem: warning in definitions/zz-copy.json:'),
      ).toBe(true)
    })

    it('keeps the relative source by default', async () => {
      await attach({ absoluteSources: false })
      await writeFile(path.join(productFolder, 'state.json'), '{')
      await eventually(() => productLines.some(isProblem))
      expect(productLines[0]).toBe('wishem: problem in state.json:1:2: the text is not valid JSON')
    })
  })
})

describe('The option targets', () => {
  const GEN = 'ct_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e'
  const TARGET = 'fld_6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d'
  const OTHER_TARGET = 'fld_7b8c9d0e-1f2a-4b3c-8d4e-5f6a7b8c9d0e'
  const SPRITE = 'ct_7c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f'
  const OWNER = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
  const SPRITE_COMPONENT = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
  const generator = {
    id: GEN,
    label: 'Generator',
    fields: [
      { id: TARGET, label: 'target', type: 'component' },
      { id: OTHER_TARGET, label: 'other', type: 'component' },
    ],
  }
  const generatorState = (fields: Record<string, string>) => ({
    entities: [{ id: E, enabled: true, components: [comp(E, GEN, fields)] }],
  })
  const productModel: Model = {
    definitions: [{ id: SPRITE, label: 'Sprite', fields: [] }],
    entities: [],
    assets: [
      { id: OWNER, enabled: true, components: [{ id: SPRITE_COMPONENT, type: SPRITE, enabled: true, fields: {} }] },
    ],
  }

  let folder: string
  let lines: string[]
  let hub: Hub
  let storage: ModelFolderStorage

  /**
   * Starts the storage, writes a changed state.json, and waits for the `replace-model` of the storage.
   */
  const editAndWait = async (targets?: () => readonly Model[]) => {
    const first = (await actualRead(folder)).data as Model
    const valid = validateModel(first, { targets: targets?.() })
    if (!valid.ok) {
      throw new Error('the fixture is not correct')
    }
    hub = createHub({ subsystems: [createStore({ model: valid.model })] })
    storage = attachModelFolderStorage({ folder, hub, first: valid.model, log: (line) => lines.push(line), targets })
    hub.start()
    storage.watch()
    const watcher = hub.attach({ id: 'watcher', kind: 'output' })
    const replaced = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error('no replace-model of the storage'))
      }, 2000)
      watcher.subscribe((event) => {
        if (event.type === 'applied' && event.input.source === FILES_ID) {
          clearTimeout(timer)
          resolve()
        }
      })
    })
    // One step: a temporary file outside the watched folder, and a rename.
    const temporary = `${folder}.part`
    await actualWriteFile(
      temporary,
      JSON.stringify(generatorState({ [TARGET]: SPRITE_COMPONENT, [OTHER_TARGET]: SPRITE_COMPONENT })),
    )
    await actualFs.rename(temporary, path.join(folder, 'state.json'))
    await replaced
    await new Promise((resolve) => setImmediate(resolve))
  }

  beforeEach(async () => {
    lines = []
    folder = await mkdtemp(path.join(tmpdir(), 'wishem-storage-targets-'))
    await mkdir(path.join(folder, 'definitions'))
    await writeFile(path.join(folder, 'definitions', `${GEN}.json`), JSON.stringify(generator))
    await writeFile(path.join(folder, 'state.json'), JSON.stringify(generatorState({ [TARGET]: SPRITE_COMPONENT })))
  })

  afterEach(async () => {
    await storage.close()
    hub.stop()
    await rm(folder, { recursive: true, force: true })
  })

  it('finds a target of the product at each read', async () => {
    await editAndWait(() => [productModel])
    expect(lines.filter((line) => line.includes('warning'))).toEqual([])
  })

  it('gives no target when the option is absent', async () => {
    await editAndWait()
    const found = lines.filter((line) => line.includes('warning'))
    expect(found).toEqual([
      expect.stringContaining('and no component has that ID'),
      expect.stringContaining('and no component has that ID'),
    ])
  })
})
