import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { attachProblemList, createProblems, createStore, storeInputs, validateModel } from '@thrashplay/wishem-core'
import type { Model, ProblemList, ProductProblem } from '@thrashplay/wishem-core'
import { createHub, InputRefusedError } from '@thrashplay/wishem-hub'
import type { Hub, ModelSubsystem, Port } from '@thrashplay/wishem-hub'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { attachModelFolderStorage } from './model-folder-storage.js'
import type { ModelFolderStorage, ModelFolderStorageOptions } from './model-folder-storage.js'
import { readModelFolder } from './read-model-folder.js'
import { cid, comp } from './test/components.js'

vi.mock('./read-model-folder.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./read-model-folder.js')>()
  return { ...actual, readModelFolder: vi.fn(actual.readModelFolder) }
})

const CT = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const CT2 = 'ct_aaaaaaaa-8b47-4d0a-9e51-6c2f7a1b0d34'
const FLD = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const E = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'

const definition = { id: CT, label: 'AppBar', fields: [{ id: FLD, label: 'title', type: 'string' }] }
const stateOf = (title: unknown) => ({
  entities: [{ id: E, enabled: true, components: [comp(E, CT, { [FLD]: title as string })] }],
})
const textOf = (title: unknown) => `${JSON.stringify(stateOf(title), null, 2)}\n`
const MESSAGE = 'The last correct model stays.'

const eventually = async (check: () => boolean, ms = 5000) => {
  await vi.waitFor(
    () => {
      if (!check()) {
        throw new Error('timeout')
      }
    },
    { timeout: ms, interval: 10 },
  )
}

const turn = () => new Promise<void>((resolve) => setImmediate(resolve))

describe('the problems of the model folder storage with real files', () => {
  let folder: string
  let lines: string[]
  let calls: (readonly ProductProblem[])[]
  let idles: number
  let hub: Hub
  let storage: ModelFolderStorage
  let client: Port
  let list: ProblemList | undefined
  const inputs = storeInputs()
  const stateFile = () => path.join(folder, 'state.json')
  const definitionFile = (name = `${CT}.json`) => path.join(folder, 'definitions', name)
  const store = () => hub.read().store as Model
  const setTitle = (value: string) => client.submit(inputs.setField({ component: cid(E, CT), field: FLD, value }))
  const last = () => calls.at(-1)

  const start = async (
    options: {
      apply?: boolean
      extra?: Partial<ModelFolderStorageOptions>
      subsystems?: ModelSubsystem[]
      on?: boolean
    } = {},
  ) => {
    const { apply = false, extra = {}, subsystems, on = true } = options
    const read = validateModel((await readModelFolder(folder)).data)
    if (!read.ok) {
      throw new Error('the fixture is not correct')
    }
    hub = createHub({ subsystems: subsystems ?? [createStore({ model: read.model }), createProblems()] })
    list = apply ? attachProblemList(hub) : undefined
    storage = attachModelFolderStorage({
      folder,
      hub,
      first: read.model,
      log: (line) => lines.push(line),
      onIdle: () => {
        idles += 1
      },
      ...(on ?
        {
          onProblems: (rows: readonly ProductProblem[]) => {
            calls.push(rows)
            void list?.set('model', rows)
          },
        }
      : {}),
      ...extra,
    })
    hub.start()
    storage.watch()
    client = hub.attach({ id: 'client', kind: 'input' })
  }

  beforeEach(() => {
    lines = []
    calls = []
    idles = 0
    list = undefined
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'wishem-problems-'))
    fs.mkdirSync(path.join(folder, 'definitions'))
    fs.writeFileSync(definitionFile(), JSON.stringify(definition))
    fs.writeFileSync(stateFile(), textOf('Wishem'))
  })

  afterEach(async () => {
    await storage.close()
    if (hub.status === 'running') {
      hub.stop()
    }
    fs.rmSync(folder, { recursive: true, force: true })
  })

  it('gives an error with the line and the message row for a state.json that is not JSON', async () => {
    await start()
    fs.writeFileSync(stateFile(), '{\n  "entities": [\n    { "id": "a" }\n    { "id": "b" }\n  ]\n}\n')
    await eventually(() => calls.length === 1)
    expect(last()).toStrictEqual([
      {
        severity: 'error',
        message: 'the text is not valid JSON',
        source: 'model',
        file: 'state.json',
        line: 4,
        column: 5,
      },
      { severity: 'message', message: MESSAGE, source: 'model' },
    ])
  })

  it('gives an error for a state.json that does not exist', async () => {
    await start()
    fs.rmSync(stateFile())
    await eventually(() => calls.length === 1)
    expect(last()).toStrictEqual([
      { severity: 'error', message: 'the file does not exist', source: 'model', file: 'state.json' },
      { severity: 'message', message: MESSAGE, source: 'model' },
    ])
  })

  it('gives the error code and no path for a file that cannot be read', async () => {
    await start()
    fs.rmSync(stateFile())
    fs.mkdirSync(stateFile())
    await eventually(() => (last()?.[0]?.message ?? '').startsWith('the file cannot be read'))
    expect(last()?.[0]).toStrictEqual({
      severity: 'error',
      message: 'the file cannot be read (EISDIR)',
      source: 'model',
      file: 'state.json',
    })
    expect(JSON.stringify(calls)).not.toContain(folder)
  })

  it('gives one row for each problem of the check, with the line and the thing', async () => {
    await start()
    const text = textOf(42)
    fs.writeFileSync(stateFile(), text)
    await eventually(() => calls.length === 1)
    const line = text.split('\n').findIndex((row) => row.includes('42')) + 1
    expect(last()).toHaveLength(2)
    expect(last()?.[0]).toMatchObject({
      severity: 'error',
      source: 'model',
      file: 'state.json',
      line,
      thing: { kind: 'field', entity: E, field: FLD, label: 'Entity e_c0d5e6f1 · AppBar · title' },
    })
    expect(last()?.[1]).toStrictEqual({ severity: 'message', message: MESSAGE, source: 'model' })
  })

  it('gives the terminal line of a problem of the check the line and the column of its row', async () => {
    await start()
    const text = textOf(42)
    fs.writeFileSync(stateFile(), text)
    await eventually(() => calls.length === 1)
    const row = last()?.[0]
    const line = text.split('\n').findIndex((entry) => entry.includes('42')) + 1
    expect(row?.line).toBe(line)
    expect(row?.column).toBeGreaterThan(1)
    const problem = lines.find((entry) => entry.startsWith('wishem: problem in '))
    expect(problem).toBe(`wishem: problem in state.json:${String(line)}:${String(row?.column)}: ${row?.message ?? ''}`)
  })

  it('gives the error of a definition file with its relative file and its thing', async () => {
    await start()
    fs.writeFileSync(
      definitionFile(),
      JSON.stringify({ ...definition, fields: [{ id: FLD, label: 'title', type: 'money' }] }, null, 2),
    )
    await eventually(() => calls.length === 1)
    expect(last()?.[0]).toMatchObject({
      severity: 'error',
      file: `definitions/${CT}.json`,
      thing: { kind: 'component-type', componentType: CT, field: FLD, label: 'AppBar · title' },
    })
    expect(last()?.[0]?.line).toBeGreaterThan(1)
  })

  it('gives each problem of a refusal of the store, and the message row', async () => {
    const read = validateModel((await readModelFolder(folder)).data)
    if (!read.ok) {
      throw new Error('the fixture is not correct')
    }
    const refusing: ModelSubsystem<Model> = {
      id: 'store',
      inputs: ['store/replace-model', 'store/set-field'],
      initial: { ...read.model, entities: [] },
      apply: () => {
        throw new InputRefusedError([
          { message: 'The store says no', path: ['entities', 0] },
          { message: 'The payload has no "model" key', path: ['payload', 'model'] },
        ])
      },
    }
    await start({ subsystems: [refusing] })
    fs.writeFileSync(stateFile(), textOf('Edited'))
    await eventually(() => calls.length === 1)
    expect(last()).toMatchObject([
      { severity: 'error', message: 'The store says no', file: 'state.json', thing: { kind: 'entity', entity: E } },
      { severity: 'error', message: 'The payload has no "model" key' },
      { severity: 'message', message: MESSAGE },
    ])
    expect(last()?.[0]?.line).toBeGreaterThan(1)
    expect(last()?.[1]).not.toHaveProperty('thing')
  })

  it('gives a warning with no line printed on the quiet read of the first start', async () => {
    fs.writeFileSync(definitionFile('b.json'), JSON.stringify({ id: CT2, label: 'AppBar', fields: [] }))
    await start()
    await eventually(() => calls.length === 1)
    expect(last()).toHaveLength(1)
    expect(last()?.[0]).toMatchObject({ severity: 'warning', source: 'model', file: `definitions/${CT}.json` })
    expect(lines.some((line) => line.includes('warning'))).toBe(false)
  })

  it('gives an empty list when the files are correct again', async () => {
    await start()
    fs.writeFileSync(stateFile(), '{')
    await eventually(() => calls.length === 1)
    fs.writeFileSync(stateFile(), textOf('Fixed'))
    await eventually(() => calls.length === 2)
    expect(last()).toEqual([])
  })

  it('gives no call for a list that is equal to the last list', async () => {
    await start()
    fs.writeFileSync(stateFile(), '{ "entities" 1 }')
    await eventually(() => calls.length === 1)
    fs.writeFileSync(stateFile(), '{ "entities" 2 }')
    await eventually(() => lines.filter((line) => line === 'wishem: the last correct model stays').length === 2)
    expect(calls).toHaveLength(1)
  })

  it('gives no call for a correct model with no warning', async () => {
    await start()
    fs.writeFileSync(stateFile(), textOf('Same text, new bytes'))
    await eventually(() => store().entities[0]?.components[0]?.fields[FLD] === 'Same text, new bytes')
    expect(calls).toEqual([])
  })

  it('gives no call for a read that a write job overlapped', async () => {
    let release: (() => void) | undefined
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    const holding = { on: false, reached: false }
    await start({
      extra: {
        holdWrite: (paths) => {
          if (!holding.on || !paths.includes(`definitions/${CT}.json`)) {
            return Promise.resolve()
          }
          holding.reached = true
          return held
        },
      },
    })
    holding.on = true
    await client.submit(inputs.removeField({ componentType: CT, field: FLD }))
    const reads = () => vi.mocked(readModelFolder).mock.calls.length
    await eventually(() => holding.reached)
    const before = reads()
    fs.writeFileSync(definitionFile('b.json'), '{')
    await eventually(() => reads() >= before + 2)
    await turn()
    expect(calls).toEqual([])
    release?.()
    await eventually(() => calls.length === 1)
    expect(last()?.[0]).toMatchObject({ severity: 'error', file: 'definitions/b.json' })
  })

  it('gives the lines of log that it gives with no onProblems', async () => {
    const run = async (on: boolean) => {
      lines = []
      calls = []
      fs.writeFileSync(stateFile(), textOf('Wishem'))
      fs.writeFileSync(definitionFile(), JSON.stringify(definition))
      await start({ on })
      fs.writeFileSync(stateFile(), '{ "entities" 1 }')
      await eventually(() => lines.includes('wishem: the last correct model stays'))
      fs.writeFileSync(definitionFile(), JSON.stringify({ ...definition, fields: [] }))
      await eventually(() => lines.filter((line) => line.startsWith('wishem: problem')).length >= 2)
      await storage.close()
      hub.stop()
      return lines
    }
    const without = await run(false)
    const withRows = await run(true)
    expect(calls.length).toBeGreaterThan(0)
    expect(withRows).toEqual(without)
  })

  it('starts no write and no read for a problems/set that the hub applies', async () => {
    await start({ apply: true })
    await setTitle('Control')
    await eventually(() => idles > 0)
    const before = idles
    const reads = vi.mocked(readModelFolder).mock.calls.length
    await list?.set('model', [{ severity: 'error', message: 'x', source: 'model' }])
    expect(hub.read().problems).toEqual({ model: [{ severity: 'error', message: 'x', source: 'model' }] })
    await storage.close()
    expect(idles).toBe(before)
    expect(vi.mocked(readModelFolder).mock.calls.length).toBe(reads)
  })

  it('prints the edit line one time when a hand edit stops a save and then a file has a fault', async () => {
    const run = async (on: boolean) => {
      lines = []
      calls = []
      fs.writeFileSync(stateFile(), textOf('Wishem'))
      fs.writeFileSync(definitionFile(), JSON.stringify(definition))
      let faulted = false
      await start({
        apply: on,
        on,
        extra: {
          holdWrite: (paths) => {
            if (!faulted && paths.includes('state.json')) {
              faulted = true
              fs.writeFileSync(stateFile(), '{')
            }
            return Promise.resolve()
          },
        },
      })
      await setTitle('Agent')
      await eventually(() => lines.some((line) => line.startsWith('wishem: saves wait')))
      if (on) {
        await eventually(
          () => hub.read().problems !== undefined && Object.keys(hub.read().problems as object).length > 0,
        )
      }
      await storage.close()
      hub.stop()
      return lines
    }
    const without = await run(false)
    const withRows = await run(true)
    const edit = 'wishem: a file of the model folder was edited by hand at the same time, so the edit stays'
    expect(without.filter((line) => line === edit)).toHaveLength(1)
    expect(withRows.filter((line) => line === edit)).toHaveLength(1)
    expect(withRows).toEqual(without)
    expect(last()?.at(-1)).toStrictEqual({
      severity: 'message',
      message: `${MESSAGE} Saves wait until state.json is fixed.`,
      source: 'model',
    })
  })
})
