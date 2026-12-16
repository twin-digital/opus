import { EventEmitter } from 'node:events'
import type { watch as watchType } from 'node:fs'
import { existsSync, watch } from 'node:fs'
import { chmod, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import * as fsp from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createStore, isEqual, storeInputs, validateModel } from '@thrashplay/wishem-core'
import type { Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs, InputRefusedError } from '@thrashplay/wishem-hub'
import type { Hub, ModelSubsystem, Port } from '@thrashplay/wishem-hub'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { attachModelFolderStorage } from './model-folder-storage.js'
import type { ModelFolderStorage } from './model-folder-storage.js'
import { readModelFolder } from './read-model-folder.js'
import { startConstruct } from './start-construct.js'
import { cid, comp } from './test/components.js'

vi.mock('node:fs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:fs')>()),
  watch: vi.fn(),
}))

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>()
  return {
    ...actual,
    readdir: vi.fn(actual.readdir),
    rename: vi.fn(actual.rename),
    writeFile: vi.fn(actual.writeFile),
    rm: vi.fn(actual.rm),
  }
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

const CT = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const FLD = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const E = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'

const rootCannotLock = process.getuid?.() === 0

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

/**
 * A promise that the test settles by hand.
 */
const deferred = () => {
  let release: () => void = () => undefined
  const promise = new Promise<void>((resolve) => {
    release = resolve
  })
  return { promise, release }
}

/**
 * A watcher that the test controls.
 */
class FakeWatcher extends EventEmitter {
  readonly close = vi.fn()

  constructor(
    readonly target: string,
    readonly change: (event?: string, name?: string | null) => void,
  ) {
    super()
  }
}

const counter: ModelSubsystem<number> = {
  id: 'counter',
  inputs: ['counter/bump'],
  initial: 0,
  apply: (part) => part + 1,
}

const definition = { id: CT, label: 'AppBar', fields: [{ id: FLD, label: 'title', type: 'string' }] }
const state = (title: string) => ({ entities: [{ id: E, enabled: true, components: [comp(E, CT, { [FLD]: title })] }] })

describe('the storage subsystem with a controlled watcher, reader, and writer', () => {
  let folder: string
  let lines: string[]
  let hub: Hub
  let storage: ModelFolderStorage
  let client: Port
  let watcher: FakeWatcher
  let watchers: FakeWatcher[]
  let first: Model
  const inputs = storeInputs()

  const store = () => hub.read().store as Model
  const title = () => store().entities[0]?.components.find((component) => component.type === CT)?.fields[FLD]
  const fileTitle = async () => {
    // The file is absent for a moment while a commit moves it aside.
    const text = await readFile(path.join(folder, 'state.json'), 'utf8').catch(() => undefined)
    return text === undefined ? undefined : (
        (JSON.parse(text) as ReturnType<typeof state>).entities[0]?.components.find(
          (component) => component.type === CT,
        )?.fields[FLD]
      )
  }
  const setTitle = (value: string) => client.submit(inputs.setField({ component: cid(E, CT), field: FLD, value }))
  const reads = () => vi.mocked(readModelFolder).mock.calls.length
  /**
   * Waits until the storage has started its first read.
   */
  const firstRead = () => eventually(() => reads() >= 1)

  /**
   * The next read ends when the returned function is called. It returns the file content from before the call.
   */
  const holdNextRead = () => {
    const gate = deferred()
    vi.mocked(readModelFolder).mockImplementationOnce(async (target) => {
      const result = await actualRead(target)
      await gate.promise
      return result
    })
    return gate.release
  }

  /**
   * The hold hooks of the storage: each write and removal of a model file, in the order of the holds.
   */
  let holds: { file: string; change: 'write' | 'remove' }[]
  let placed: { file: string; written: boolean }[]
  let holding: { when: (n: number) => boolean; promise: Promise<void> } | undefined
  let failures: Error[]
  const writeCalls = () => holds.filter((hold) => hold.change === 'write').length

  /**
   * The next write of a file ends when the returned function is called.
   */
  const holdNextWrite = () => holdWrite(writeCalls() + 1)

  const locked: string[] = []
  /**
   * The functions that end each hold of a test, so that a failed test leaves no hold.
   */
  const gates: (() => void)[] = []
  /**
   * Makes the `definitions` folder that cannot be written. The test skips when the user is root.
   */
  const lockDefinitions = async () => {
    const definitions = path.join(folder, 'definitions')
    await chmod(definitions, 0o555)
    locked.push(definitions)
  }

  /**
   * The write of the `n`-th file (counted from 1) ends when the returned function is called.
   */
  const holdWrite = (n: number) => {
    const gate = deferred()
    gates.push(gate.release)
    holding = { when: (count) => count === n, promise: gate.promise }
    return gate.release
  }

  /**
   * The removal of the file ends when the returned function is called.
   */
  const holdRemoval = () => {
    const gate = deferred()
    gates.push(gate.release)
    holding = { when: () => false, promise: gate.promise }
    holdsRemoval = true
    return gate.release
  }
  let holdsRemoval = false

  /**
   * The next write of a file fails with the error.
   */
  const failNextWrite = (error: Error) => {
    failures.push(error)
  }

  /**
   * The files whose write ended, in the order of the writes.
   */
  const writtenFiles = () => placed.filter((entry) => entry.written).map((entry) => entry.file)
  const renames = () => writtenFiles().length
  const removedFiles = () => holds.filter((hold) => hold.change === 'remove').map((hold) => hold.file)

  /**
   * Emits the event of the watcher and waits for the end of the read that it starts. Gives the read.
   */
  const readAfterEvent = async () => {
    const count = reads()
    watcher.change()
    await eventually(() => reads() > count)
    return (await vi.mocked(readModelFolder).mock.results.at(-1)?.value) as Awaited<ReturnType<typeof actualRead>>
  }
  const isProblemLine = (line: string) => line.includes('problem') || line.includes('the last correct model stays')

  const start = (customHub?: Hub, extra: { onIdle?: () => void } = {}) => {
    hub = customHub ?? createHub({ subsystems: [createStore({ model: first })] })
    storage = attachModelFolderStorage({
      folder,
      hub,
      first,
      log: (line) => lines.push(line),
      holdWrite: async (paths, change) => {
        holds.push({ file: paths[0], change })
        const failure = change === 'write' ? failures.shift() : undefined
        if (failure !== undefined) {
          throw failure
        }
        if (holding !== undefined && (change === 'remove' ? holdsRemoval : holding.when(writeCalls()))) {
          await holding.promise
        }
      },
      onCommitStep: (step, target) => {
        if (step === 'placed') {
          placed.push({ file: path.relative(folder, target), written: existsSync(target) })
        }
      },
      ...extra,
    })
    hub.start()
    storage.watch()
    client = hub.attach({ id: 'client', kind: 'input' })
  }

  beforeEach(async () => {
    lines = []
    holds = []
    placed = []
    holding = undefined
    holdsRemoval = false
    failures = []
    vi.mocked(isEqual).mockClear()
    folder = await mkdtemp(path.join(tmpdir(), 'wishem-storage-'))
    await mkdir(path.join(folder, 'definitions'))
    await writeFile(path.join(folder, 'definitions', `${CT}.json`), JSON.stringify(definition))
    await writeFile(path.join(folder, 'state.json'), JSON.stringify(state('Wishem')))
    const result = validateModel((await actualRead(folder)).data)
    if (!result.ok) {
      throw new Error('the fixture is not correct')
    }
    first = result.model
    vi.mocked(readModelFolder).mockReset()
    vi.mocked(readModelFolder).mockImplementation(actualRead)
    vi.mocked(fsp.writeFile).mockReset()
    vi.mocked(fsp.writeFile).mockImplementation(actualFs.writeFile)
    vi.mocked(fsp.readdir).mockReset()
    vi.mocked(fsp.readdir).mockImplementation(actualFs.readdir)
    vi.mocked(fsp.rename).mockReset()
    vi.mocked(fsp.rename).mockImplementation(actualFs.rename)
    vi.mocked(fsp.rm).mockReset()
    vi.mocked(fsp.rm).mockImplementation(actualFs.rm)
    vi.mocked(watch).mockReset()
    watchers = []
    vi.mocked(watch).mockImplementation(((target: string, _options: unknown, listener: () => void) => {
      watcher = new FakeWatcher(target, listener)
      watchers.push(watcher)
      return watcher
    }) as unknown as typeof watchType)
  })

  afterEach(async () => {
    gates.splice(0).forEach((release) => {
      release()
    })
    await storage.close()
    if (hub.status === 'running') {
      hub.stop()
    }
    await Promise.all(locked.splice(0).map((target) => chmod(target, 0o755)))
    await rm(folder, { recursive: true, force: true })
  })

  it('calls onIdle after a write and after the read that follows it, and not while a job runs', async () => {
    const events: string[] = []
    start(undefined, {
      onIdle: () => events.push(`idle after ${String(reads())} reads, ${String(renames())} renames`),
    })
    await eventually(() => events.length === 1)
    expect(events[0]).toBe('idle after 1 reads, 0 renames')
    const release = holdNextWrite()
    await setTitle('A')
    await eventually(() => writeCalls() === 1)
    expect(events).toHaveLength(1)
    release()
    await eventually(() => events.length === 2)
    expect(events[1]).toBe('idle after 1 reads, 1 renames')
    const releaseRead = holdNextRead()
    watcher.change()
    await eventually(() => reads() === 2)
    expect(events).toHaveLength(2)
    releaseRead()
    await eventually(() => events.length === 3)
    expect(events[2]).toBe('idle after 2 reads, 1 renames')
  })

  it('calls onIdle after the read of the window of a write job, and not when only the write job ends', async () => {
    let idles = 0
    start(undefined, {
      onIdle: () => {
        idles += 1
      },
    })
    await eventually(() => idles === 1)
    const release = holdWrite(2)
    expect((await client.submit(inputs.removeField({ componentType: CT, field: FLD }))).ok).toBe(true)
    await eventually(() => writtenFiles().length === 1)
    const releaseRead = holdNextRead()
    gates.push(releaseRead)
    watcher.change()
    await eventually(() => reads() === 2)
    release()
    await eventually(() => writtenFiles().length === 2)
    await pause(150)
    expect(idles).toBe(1)
    releaseRead()
    await eventually(() => idles >= 2)
  })

  it('calls onIdle for a write job that ends during close', async () => {
    let idles = 0
    start(undefined, {
      onIdle: () => {
        idles += 1
      },
    })
    await eventually(() => idles === 1)
    const release = holdNextWrite()
    gates.push(release)
    await setTitle('A')
    await eventually(() => writeCalls() === 1)
    const closing = storage.close()
    release()
    await closing
    expect(idles).toBe(2)
  })

  it('keeps an input that arrives during a read, although the read ends with the old file', async () => {
    start()
    await firstRead()
    const release = holdNextRead()
    watcher.change()
    await eventually(() => reads() >= 2)
    await setTitle('New title')
    release()
    await eventually(async () => (await fileTitle()) === 'New title')
    expect(title()).toBe('New title')
    expect(hub.record().map(({ type }) => type)).toEqual(['store/set-field'])
  })

  it('makes a read wait for a write, then reads the new file', async () => {
    start()
    await firstRead()
    const release = holdNextWrite()
    await setTitle('A')
    await eventually(() => writeCalls() === 1)
    const count = reads()
    await writeFile(path.join(folder, 'definitions', `${CT}.json`), JSON.stringify({ ...definition, label: 'Bar' }))
    watcher.change()
    await pause(150)
    expect(reads()).toBe(count)
    release()
    await eventually(() => store().definitions[0]?.label === 'Bar')
    expect(reads()).toBe(count + 1)
    expect(title()).toBe('A')
  })

  it('makes a write wait for a read', async () => {
    start()
    await firstRead()
    const release = holdNextRead()
    watcher.change()
    await eventually(() => reads() >= 2)
    await setTitle('Queued')
    await pause(100)
    expect(writeCalls()).toBe(0)
    release()
    await eventually(async () => (await fileTitle()) === 'Queued')
    expect(writeCalls()).toBe(1)
  })

  it('joins two writes that are requested during a write into one more write, with the newest entities', async () => {
    start()
    await firstRead()
    const release = holdNextWrite()
    await setTitle('A')
    await eventually(() => writeCalls() === 1)
    await setTitle('B')
    await setTitle('C')
    release()
    await eventually(async () => (await fileTitle()) === 'C')
    await pause(150)
    expect(writeCalls()).toBe(2)
    expect(renames()).toBe(2)
  })

  it('prints the problems of a refused replace-model, and sends the same files again after a new save', async () => {
    const apply = vi.fn((_part: Model): Model => {
      throw new InputRefusedError([{ message: 'The store says no', path: ['payload', 'model'] }])
    })
    const refusing: ModelSubsystem<Model> = {
      id: 'store',
      inputs: ['store/replace-model', 'store/set-field'],
      initial: first,
      apply,
    }
    start(createHub({ subsystems: [refusing] }))
    await firstRead()
    await writeFile(path.join(folder, 'state.json'), JSON.stringify(state('Edited')))
    watcher.change()
    await eventually(() => apply.mock.calls.length === 1)
    await eventually(() => lines.includes('wishem: the last correct model stays'))
    expect(lines).toContain('wishem: problem: The store says no')
    watcher.change()
    await eventually(() => apply.mock.calls.length === 2)
    expect(apply.mock.calls[1]?.[0]).toBe(first)
  })

  it('names state.json for a write that fails, removes the temporary file, and writes again for the next change', async () => {
    start()
    await firstRead()
    failNextWrite(new Error('EACCES: permission denied'))
    await setTitle('A')
    await eventually(() => lines.some((line) => line.includes('cannot write state.json')))
    expect(lines).toContain('wishem: cannot write state.json: EACCES: permission denied')
    expect((await readdir(folder)).filter((name) => name.endsWith('.tmp'))).toEqual([])
    expect(await fileTitle()).toBe('Wishem')
    await setTitle('B')
    await eventually(async () => (await fileTitle()) === 'B')
  })

  describe('The file of a definition that two files hold', () => {
    it('writes the changed definition to the first file by name', async () => {
      await rm(path.join(folder, 'definitions', `${CT}.json`))
      for (const name of ['a.json', 'b.json']) {
        await writeFile(path.join(folder, 'definitions', name), JSON.stringify(definition))
      }
      const actualList = actualFs.readdir as (...args: unknown[]) => Promise<string[]>
      vi.mocked(fsp.readdir).mockImplementation((async (target: string, ...rest: unknown[]) => {
        const names = await actualList(target, ...rest)
        return target.endsWith('definitions') ? [...names].sort().reverse() : names
      }) as never)
      start()
      await firstRead()
      const model = { ...store(), definitions: [{ ...definition, label: 'Caption' }] } as unknown as Model
      await client.submit(inputs.replaceModel(model))
      await eventually(() => writtenFiles().length > 0)
      expect(writtenFiles()).toEqual([path.join('definitions', 'a.json')])
    })
  })

  describe('A write request for a store that the writer already checked', () => {
    const bump = () => client.submit({ type: 'counter/bump', payload: {} })
    const startWithCounter = () => {
      start(createHub({ subsystems: [createStore({ model: first }), counter] }))
    }

    it('compares nothing after a write', async () => {
      startWithCounter()
      await firstRead()
      await setTitle('A')
      await eventually(async () => (await fileTitle()) === 'A')
      vi.mocked(isEqual).mockClear()

      expect((await bump()).ok).toBe(true)
      await pause(100)

      expect(isEqual).not.toHaveBeenCalled()
    })

    it.skipIf(rootCannotLock)('compares nothing while the definitions differ from the files', async () => {
      startWithCounter()
      await firstRead()
      await lockDefinitions()
      const model = { definitions: [{ ...definition, label: 'Renamed' }], entities: store().entities }
      expect((await client.submit(inputs.replaceModel(model as Model))).ok).toBe(true)
      await eventually(() => lines.some((line) => line.includes('state.json is not written')))
      vi.mocked(isEqual).mockClear()

      expect((await bump()).ok).toBe(true)
      await pause(100)

      expect(isEqual).not.toHaveBeenCalled()
    })

    it.skipIf(rootCannotLock)(
      'compares no entities when a rewind gives back the entities of the last write',
      async () => {
        start()
        await firstRead()
        await lockDefinitions()
        await setTitle('A')
        await eventually(async () => (await fileTitle()) === 'A')
        expect((await client.submit(hubInputs.rewind(hub.seq))).ok).toBe(true)
        const written = hub.seq
        const model = { definitions: [{ ...definition, label: 'Renamed' }], entities: store().entities }
        expect((await client.submit(inputs.replaceModel(model as Model))).ok).toBe(true)
        await eventually(() => lines.some((line) => line.includes('state.json is not written')))
        vi.mocked(isEqual).mockClear()

        expect((await client.submit(hubInputs.rewind(written))).ok).toBe(true)
        await eventually(() => lines.some((line) => line.includes('are equal to the files in definitions again')))

        const compared = vi.mocked(isEqual).mock.calls.filter(([a]) => {
          const model = a as Model
          return model.definitions.length === 0 && model.entities.length > 0
        })
        expect(compared).toHaveLength(0)
      },
    )

    it('writes again after a failed write when an input leaves the store as it is', async () => {
      startWithCounter()
      await firstRead()
      failNextWrite(new Error('EACCES: permission denied'))
      await setTitle('A')
      await eventually(() => lines.some((line) => line.includes('cannot write state.json')))

      expect((await bump()).ok).toBe(true)

      await eventually(async () => (await fileTitle()) === 'A')
    })
  })

  describe('The write order with a read between two writes', () => {
    const CT2 = 'ct_7a1c2d3e-4b5f-4a6b-8c7d-9e0f1a2b3c4d'
    const FLD2 = 'fld_1d2e3f40-5a6b-4c7d-8e9f-a0b1c2d3e4f5'
    const E2 = 'e_d1e2f3a4-b5c6-4d7e-8f90-a1b2c3d4e5f6'
    const FIRST = 'ct_0c6a3d41-5b2e-4f7a-9d18-3e4b5a6c7d80'
    const flicker = { id: FIRST, label: 'Flicker', fields: [{ id: FLD2, label: 'rate', type: 'string' }] }
    const flickerEntity = { id: E2, enabled: true, components: [comp(E2, FIRST, { [FLD2]: 'fast' })] }
    const ctFile = `definitions/${CT}.json`
    const noInputFromFiles = () => {
      expect(hub.record().filter((input) => input.source === 'files')).toEqual([])
      expect(hub.record().filter((input) => input.type === 'store/replace-model' && input.source !== 'client')).toEqual(
        [],
      )
    }

    const readOnlyChecks = (result: Awaited<ReturnType<typeof actualRead>>) => {
      expect(result.problems).toEqual([])
      expect(validateModel(result.data).ok).toBe(true)
    }

    it('writes state.json before the definition of a removed field, and a read after state.json is correct', async () => {
      start()
      await firstRead()
      const release = holdWrite(2)
      const outcome = await client.submit(inputs.removeField({ componentType: CT, field: FLD }))
      expect(outcome.ok).toBe(true)
      await eventually(() => writtenFiles().length === 1)
      readOnlyChecks(await readAfterEvent())
      const count = reads()
      await pause(250)
      expect(reads()).toBe(count)
      release()
      await storage.close()
      expect(writtenFiles()).toEqual(['state.json', ctFile])
      noInputFromFiles()
      expect(lines.filter(isProblemLine)).toEqual([])
    })

    it('writes state.json before it removes the file of a removed component type, and a read after state.json is correct', async () => {
      const second = { id: CT2, label: 'Card', fields: [{ id: FLD2, label: 'text', type: 'string' }] }
      await writeFile(path.join(folder, 'definitions', `${CT2}.json`), JSON.stringify(second))
      const entities = [
        ...state('Wishem').entities,
        { id: E2, enabled: true, components: [comp(E2, CT2, { [FLD2]: 'x' })] },
      ]
      await writeFile(path.join(folder, 'state.json'), JSON.stringify({ entities }))
      const result = validateModel((await actualRead(folder)).data)
      if (!result.ok) {
        throw new Error('the fixture is not correct')
      }
      first = result.model
      start()
      await firstRead()
      const release = holdRemoval()
      const model = { definitions: [definition], entities: [state('Wishem').entities[0]], assets: [] }
      expect((await client.submit(inputs.replaceModel(model as unknown as Model))).ok).toBe(true)
      await eventually(() => writtenFiles().length === 1)
      await eventually(() => removedFiles().length === 1)
      const read = await readAfterEvent()
      readOnlyChecks(read)
      expect((read.data as { definitions: unknown[] }).definitions).toHaveLength(2)
      release()
      await storage.close()
      expect(writtenFiles()).toEqual(['state.json'])
      expect(removedFiles()).toEqual([`definitions/${CT2}.json`])
      noInputFromFiles()
      expect(lines.filter(isProblemLine)).toEqual([])
    })

    it.each([
      [2, ['definitions/' + FIRST + '.json']],
      [3, ['definitions/' + FIRST + '.json', 'state.json']],
    ])(
      'writes an added type, state.json, and then a removed field: a read before write %i is correct',
      async (n, done) => {
        start()
        await firstRead()
        const release = holdWrite(n)
        const model = {
          definitions: [{ ...definition, fields: [] }, flicker],
          entities: [{ id: E, enabled: true, components: [comp(E, CT)] }, flickerEntity],
          assets: [],
        }
        expect((await client.submit(inputs.replaceModel(model as unknown as Model))).ok).toBe(true)
        await eventually(() => writtenFiles().length === n - 1)
        expect(writtenFiles()).toEqual(done)
        readOnlyChecks(await readAfterEvent())
        release()
        await storage.close()
        expect(writtenFiles()).toEqual([`definitions/${FIRST}.json`, 'state.json', ctFile])
        noInputFromFiles()
        expect(lines.filter(isProblemLine)).toEqual([])
      },
    )

    it('sends no input for a read that gives a new definition file at a different position', async () => {
      start()
      await firstRead()
      const added = { id: FIRST, label: 'Flicker', fields: [] }
      expect((await client.submit(inputs.addComponentType({ componentType: added }))).ok).toBe(true)
      await eventually(() => writtenFiles().length === 1)
      const read = await readAfterEvent()
      expect(read.definitionFiles).toEqual([`definitions/${FIRST}.json`, ctFile])
      await storage.close()
      expect(store().definitions.map(({ id }) => id)).toEqual([CT, FIRST])
      expect(hub.record().map(({ type }) => type)).toEqual(['store/add-component-type'])
      expect(lines.filter(isProblemLine)).toEqual([])
    })

    it('starts a new construct from the folder when the second write of a removal does not happen', async () => {
      start()
      await firstRead()
      const release = holdWrite(2)
      expect((await client.submit(inputs.removeField({ componentType: CT, field: FLD }))).ok).toBe(true)
      await eventually(() => writtenFiles().length === 1)

      const started = await startConstruct({ folder, port: 0, log: () => undefined })
      const model = started.hub.read().store as Model
      expect(model.entities[0]?.components[0]?.fields).toEqual({})
      await started.close()

      release()
      await storage.close()
    })
  })

  it('gives one promise for each call of close', async () => {
    start()
    await firstRead()
    const one = storage.close()
    const two = storage.close()
    expect(two).toBe(one)
    await one
    expect(watcher.close).toHaveBeenCalledOnce()
  })

  it('waits for a read that is running at close, and prints no line for a stopped hub', async () => {
    start()
    await firstRead()
    await writeFile(path.join(folder, 'state.json'), JSON.stringify(state('Hand edit')))
    const release = holdNextRead()
    watcher.change()
    await eventually(() => reads() >= 2)
    hub.stop()
    let closed = false
    const closing = storage.close().then(() => {
      closed = true
    })
    await pause(100)
    expect(closed).toBe(false)
    release()
    await closing
    expect(lines).toEqual([])
  })

  it('writes a pending write before close resolves', async () => {
    start()
    await firstRead()
    const release = holdNextRead()
    watcher.change()
    await eventually(() => reads() >= 2)
    await setTitle('Before close')
    const closing = storage.close()
    release()
    await closing
    expect(await fileTitle()).toBe('Before close')
  })

  it('does not read for a change that is pending at close', async () => {
    start()
    await firstRead()
    const count = reads()
    watcher.change()
    await storage.close()
    await pause(150)
    expect(reads()).toBe(count)
  })

  const startWithErrorHandler = () => {
    const onWatchError = vi.fn()
    hub = createHub({ subsystems: [createStore({ model: first })] })
    storage = attachModelFolderStorage({ folder, hub, first, log: (line) => lines.push(line), onWatchError })
    hub.start()
    storage.watch()
    client = hub.attach({ id: 'client', kind: 'input' })
    return onWatchError
  }

  it('logs a watch error of each watcher and calls onWatchError', () => {
    const onWatchError = startWithErrorHandler()
    expect(watchers.map(({ target }) => target)).toEqual([folder, path.join(folder, 'definitions')])
    const first = new Error('boom')
    const second = new Error('bang')
    watchers[0]?.emit('error', first)
    watchers[1]?.emit('error', second)
    expect(lines).toContain('wishem: the watch failed: boom')
    expect(lines).toContain('wishem: the watch failed: bang')
    expect(onWatchError).toHaveBeenCalledTimes(2)
    expect(onWatchError).toHaveBeenNthCalledWith(1, first)
    expect(onWatchError).toHaveBeenNthCalledWith(2, second)
  })

  it('closes each watcher at close', async () => {
    start()
    await firstRead()
    await storage.close()
    expect(watchers).toHaveLength(2)
    watchers.forEach((made) => {
      expect(made.close).toHaveBeenCalledOnce()
    })
  })

  it.each([
    ['the name definitions', 'definitions'],
    ['no name', null],
    ['an undefined name', undefined],
  ])('attaches the watcher of definitions again for an event of the folder with %s', async (_label, name) => {
    start()
    await firstRead()
    const old = watchers[1]
    watchers[0]?.change('rename', name)
    expect(old.close).toHaveBeenCalledOnce()
    expect(watchers).toHaveLength(3)
    expect(watchers[2]?.target).toBe(path.join(folder, 'definitions'))
    await storage.close()
    expect(old.close).toHaveBeenCalledOnce()
    watchers.forEach((made) => {
      expect(made.close).toHaveBeenCalled()
    })
    expect(watchers[0]?.close).toHaveBeenCalledOnce()
    expect(watchers[2]?.close).toHaveBeenCalledOnce()
  })

  it('does not attach the watcher of definitions again for an event of the folder with another name', async () => {
    start()
    await firstRead()
    watchers[0]?.change('change', 'state.json')
    expect(watchers).toHaveLength(2)
    expect(watchers[1]?.close).not.toHaveBeenCalled()
  })

  it('reports a watch that throws when it is attached again, and throws nothing out of the listener', async () => {
    const onWatchError = startWithErrorHandler()
    await firstRead()
    const failure = new Error('ENOSPC: no space')
    vi.mocked(watch).mockImplementationOnce(() => {
      throw failure
    })
    expect(() => {
      watchers[0]?.change('rename', 'definitions')
    }).not.toThrow()
    expect(watchers[1]?.close).toHaveBeenCalledOnce()
    expect(lines).toContain('wishem: the watch failed: ENOSPC: no space')
    expect(onWatchError).toHaveBeenCalledExactlyOnceWith(failure)
  })

  it('reports a value that is not an Error when the watch throws it again', async () => {
    const onWatchError = startWithErrorHandler()
    await firstRead()
    vi.mocked(watch).mockImplementationOnce(() => {
      // eslint-disable-next-line @typescript-eslint/only-throw-error
      throw 'no space'
    })
    watchers[0]?.change('rename', 'definitions')
    expect(lines).toContain('wishem: the watch failed: no space')
    expect(onWatchError).toHaveBeenCalledOnce()
    expect(onWatchError.mock.calls[0]?.[0]).toBeInstanceOf(Error)
  })

  it('does not attach the watcher of definitions again when the folder is removed', async () => {
    start()
    await firstRead()
    const old = watchers[1]
    await rm(path.join(folder, 'definitions'), { recursive: true })
    watchers[0]?.change('rename', 'definitions')
    expect(old.close).toHaveBeenCalledOnce()
    expect(watchers).toHaveLength(2)
    await storage.close()
    expect(old.close).toHaveBeenCalledOnce()
  })

  it('does not attach the watcher of definitions again for an event after close', async () => {
    start()
    await firstRead()
    await storage.close()
    watchers[0]?.change('rename', 'definitions')
    expect(watchers).toHaveLength(2)
    expect(watchers[1]?.close).toHaveBeenCalledOnce()
  })

  it('joins the changes of one wait into one read', async () => {
    start()
    await firstRead()
    const count = reads()
    watcher.change()
    watcher.change()
    watcher.change()
    await eventually(() => reads() === count + 1)
    expect(reads()).toBe(count + 1)
  })

  it('waits 50 ms after a change before it reads the folder', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      start()
      await vi.advanceTimersByTimeAsync(50)
      await vi.mocked(readModelFolder).mock.results.at(-1)?.value
      await vi.advanceTimersByTimeAsync(0)
      const count = reads()
      watcher.change()
      await vi.advanceTimersByTimeAsync(49)
      expect(reads()).toBe(count)
      await vi.advanceTimersByTimeAsync(1)
      expect(reads()).toBe(count + 1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('logs a read that fails, and keeps running', async () => {
    start()
    await firstRead()
    vi.mocked(readModelFolder).mockRejectedValueOnce(new Error('disk broke'))
    watcher.change()
    await eventually(() => lines.some((line) => line.includes('cannot read the model: Error: disk broke')))
    await writeFile(path.join(folder, 'state.json'), JSON.stringify(state('After failure')))
    watcher.change()
    await eventually(() => title() === 'After failure')
    expect(lines.filter((line) => line.includes('cannot read the model'))).toHaveLength(1)
  })

  it('writes again when an input restores the content that was last read', async () => {
    start()
    await firstRead()
    await setTitle('A')
    await eventually(async () => (await fileTitle()) === 'A')
    await setTitle('Wishem')
    await eventually(async () => (await fileTitle()) === 'Wishem')
  })

  it('prints the warnings of a change that the first quiet read finds', async () => {
    const other = 'ct_7a1c2d3e-4b5f-4a6b-8c7d-9e0f1a2b3c4d'
    await writeFile(path.join(folder, 'definitions', 'other.json'), JSON.stringify({ ...definition, id: other }))
    start()
    await eventually(() => store().definitions.length === 2)
    await pause(100)
    expect(lines.filter((line) => line.includes('warning'))).toHaveLength(1)
  })

  it('prints the warnings for a read of a model that did not change, after a change of the files', async () => {
    const other = 'ct_7a1c2d3e-4b5f-4a6b-8c7d-9e0f1a2b3c4d'
    await writeFile(path.join(folder, 'definitions', 'other.json'), JSON.stringify({ ...definition, id: other }))
    const result = validateModel((await actualRead(folder)).data)
    if (!result.ok) {
      throw new Error('the fixture is not correct')
    }
    first = result.model
    start()
    await firstRead()
    expect(lines.filter((line) => line.includes('warning'))).toHaveLength(0)
    const count = reads()
    watcher.change()
    await eventually(() => reads() > count)
    await eventually(() => lines.filter((line) => line.includes('warning')).length === 1)
    expect(lines.filter((line) => line.includes('warning'))).toHaveLength(1)
  })

  it('does not read a change that waits behind a write when close starts', async () => {
    start()
    await firstRead()
    const release = holdNextWrite()
    await setTitle('A')
    await eventually(() => writeCalls() === 1)
    watcher.change()
    await pause(150)
    const count = reads()
    const closing = storage.close()
    release()
    await closing
    expect(reads()).toBe(count)
  })

  it('writes an input that arrives while close waits for a read', async () => {
    start()
    await firstRead()
    const release = holdNextRead()
    watcher.change()
    await eventually(() => reads() >= 2)
    const closing = storage.close()
    await setTitle('Late')
    release()
    await closing
    expect(await fileTitle()).toBe('Late')
  })

  it('names state.json for a refusal of the entities by the store', async () => {
    const refusing: ModelSubsystem<Model> = {
      id: 'store',
      inputs: ['store/replace-model', 'store/set-field'],
      initial: first,
      apply: () => {
        throw new InputRefusedError([{ message: 'The store says no', path: ['entities', 0] }])
      },
    }
    start(createHub({ subsystems: [refusing] }))
    await firstRead()
    await writeFile(path.join(folder, 'state.json'), JSON.stringify(state('Edited')))
    watcher.change()
    await eventually(() => lines.includes('wishem: the last correct model stays'))
    expect(lines.some((line) => /^wishem: problem in state\.json:\d+:\d+: The store says no$/.test(line))).toBe(true)
  })

  it('follows a change that is made between the first read and the start of the watch', async () => {
    await writeFile(path.join(folder, 'state.json'), JSON.stringify(state('Raced')))
    start()
    await eventually(() => title() === 'Raced')
  })
})
