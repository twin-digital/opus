import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  createByteIndex,
  PRODUCT_ASSET_FILES_ID,
  storeInputs,
  TASKS_ID,
  TASKS_STOP,
  type AssetFilesPart,
  type Component,
  type ComponentTypeDefinition,
  type FieldValue,
  type FieldWrite,
  type Id,
  type ImageItem,
  type Model,
} from '@thrashplay/wishem-core'
import { startConstruct, type Construct } from '@thrashplay/wishem-host-nodejs'
import { InputRefusedError, type ModelSubsystem } from '@thrashplay/wishem-hub'
import {
  attachPipelines,
  builtInDefinitions,
  FILE_TYPE,
  readPipeline as readState,
  RECONCILER_SOURCE,
  RESULT_TYPE,
  type StageType,
} from '@thrashplay/wishem-image-pipeline'
import { readStageFiles, stagesFolder } from '@thrashplay/wishem-image-pipeline/node'
import { FILE_FIELDS } from '@thrashplay/wishem-image-pipeline/ids'
import { propsMark } from '@thrashplay/wishem-image-pipeline/mark'
import { STANDARD_FIELDS, type StandardName } from '@thrashplay/wishem-image-pipeline/stage-types'
import { codeHash, parseScriptSidecar, SEND_INPUT, type PropValue, type StageSidecar } from '@thrashplay/wishem-scripts'
import { png } from '@thrashplay/wishem-scripts/png'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createScriptedAdapter } from '../adapters/scripted.js'
import { attachChangeUndo } from '../changes/attach.js'
import { changesInputs, createChangeList, type ChangesPart } from '../changes/change-list.js'
import { CHANGES_ID } from '../changes/ids.js'
import { attachAgent } from '../runner/attach.js'
import { toolContext, waitFor, within } from '../test-support.js'
import { startToolServer, type ToolServer } from '../tool-server.js'
import { newWishId } from '../wish-id.js'
import { AGENT_ID } from '../wishes/ids.js'
import { agentInputs, createWishList, type AgentPart } from '../wishes/wish-list.js'
import { newId } from './new-id.js'
import {
  addImageAsset,
  addStage,
  moveStage,
  readPipeline,
  removeStage,
  runStage,
  selectOutput,
  setAssetSize,
  setStage,
  stopStage,
} from './pipeline.js'
import type { ToolContext, ToolResult } from './types.js'

const IMAGE = 'ct_aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa'
const BYTES = 'fld_aaaaaaaa-2222-4222-8222-aaaaaaaaaaaa'
const WIDTH = 'fld_aaaaaaaa-3333-4333-8333-aaaaaaaaaaaa'
const HEIGHT = 'fld_aaaaaaaa-4444-4444-8444-aaaaaaaaaaaa'
const HOLDER = 'ct_bbbbbbbb-1111-4111-8111-bbbbbbbbbbbb'
const SHEET = 'fld_bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb'
const SOUND = 'ct_eeeeeeee-1111-4111-8111-eeeeeeeeeeee'
const CLIP = 'fld_eeeeeeee-2222-4222-8222-eeeeeeeeeeee'
const FLIP = 'ct_f0000000-1111-4111-8111-111111111111'
const AXIS = 'fld_f0000000-2222-4222-8222-222222222222'
const PAINT = 'ct_f0000000-3333-4333-8333-333333333333'
const COLOR = 'fld_f0000000-4444-4444-8444-444444444444'
const WISH = 'wish-test'
const TEST_RESULT = 'test/result'

const TEST_TIMEOUT = 60_000
const WAIT = 8000

const componentOf = (model: Model, id: Id): Component | undefined =>
  model.entities.flatMap((entity) => entity.components).find((component) => component.id === id)

const PRODUCT_DEFINITIONS: ComponentTypeDefinition[] = [
  {
    id: IMAGE,
    label: 'Image',
    fields: [
      { id: BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] },
      { id: WIDTH, label: 'width', type: 'number' },
      { id: HEIGHT, label: 'height', type: 'number' },
    ],
  },
  { id: HOLDER, label: 'Holder', fields: [{ id: SHEET, label: 'sheet', type: 'asset', requires: IMAGE }] },
  { id: SOUND, label: 'Sound', fields: [{ id: CLIP, label: 'clip', type: 'bytes', accept: ['audio/*'] }] },
]

const userStage = (
  id: Id,
  label: string,
  setting: { id: Id; label: string },
): { definition: ComponentTypeDefinition; standard: Record<StandardName, Id> } => {
  const standard = Object.fromEntries(STANDARD_FIELDS.map(({ name }) => [name, newId('fld')])) as Record<
    StandardName,
    Id
  >
  return {
    standard,
    definition: {
      id,
      label,
      fields: [
        ...STANDARD_FIELDS.map(({ name, type }) => ({ id: standard[name], label: name, type })),
        { id: setting.id, label: setting.label, type: 'string' },
      ],
    },
  }
}

const flip = userStage(FLIP, 'Flip', { id: AXIS, label: 'axis' })
const paint = userStage(PAINT, 'Paint', { id: COLOR, label: 'color' })

const WORKBENCH_DEFINITIONS = [...builtInDefinitions, flip.definition, paint.definition]

const builtInType = async (name: 'File' | 'Result', componentType: Id): Promise<StageType> => {
  const file = `${name}.script.json`
  const sidecar = parseScriptSidecar(file, JSON.parse(await readFile(join(stagesFolder, file), 'utf8')))
  const stage = sidecar.stage as StageSidecar
  const code = codeHash(await readStageFiles(), name)
  return { componentType, label: name, builtIn: true, stage, props: sidecar.props, cost: false, code }
}

const STAGE_TYPES: readonly StageType[] = [
  await builtInType('File', FILE_TYPE),
  await builtInType('Result', RESULT_TYPE),
  {
    componentType: FLIP,
    label: 'Flip',
    builtIn: false,
    stage: {},
    props: { ...flip.standard, axis: AXIS },
    cost: false,
    code: 'fnv1a64-00000000000000f1',
  },
  {
    componentType: PAINT,
    label: 'Paint',
    builtIn: false,
    stage: { cost: 0.04 },
    props: { ...paint.standard, color: COLOR },
    cost: true,
    code: 'fnv1a64-00000000000000a1',
  },
]

interface Entry {
  readonly status: 'idle' | 'working' | 'failed'
  readonly seq: number
  readonly timeLimit: number
  readonly error: string | null
  readonly props: Readonly<Record<string, PropValue>>
  readonly event: { readonly type: string; readonly values: Readonly<Record<string, PropValue>> }
}

interface ResultPayload {
  readonly component: Id
  readonly workbench: readonly FieldWrite[]
  readonly product: readonly FieldWrite[]
  readonly error?: string
}

/**
 * The part `tasks` of the fake task runner.
 */
const fakeTasks: ModelSubsystem<Readonly<Record<Id, Entry>>> = {
  id: TASKS_ID,
  inputs: [SEND_INPUT, TEST_RESULT, TASKS_STOP],
  initial: {},
  apply: (part, input, context) => {
    const payload = input.payload as { component: Id; name?: string; values?: Entry['event']['values']; error?: string }
    const id = payload.component
    const held = part[id] as Entry | undefined
    if (input.type === SEND_INPUT) {
      const component = componentOf(context.read().store as Model, id) as Component
      const props = Object.fromEntries(
        Object.entries(typeOf(component.type).props).flatMap(([name, field]) =>
          Object.hasOwn(component.fields, field) ? [[name, component.fields[field] as PropValue]] : [],
        ),
      )
      const event = { type: payload.name as string, values: payload.values ?? {} }
      return { ...part, [id]: { status: 'working', seq: input.seq, timeLimit: 20, error: null, event, props } }
    }
    if (held?.status !== 'working') {
      throw new InputRefusedError([{ message: `The component ${id} has no working task.` }])
    }
    const error = input.type === TASKS_STOP ? 'The task was stopped.' : (payload.error ?? null)
    return { ...part, [id]: { ...held, status: error === null ? 'idle' : 'failed', error } }
  },
}

const typeOf = (componentType: Id): StageType =>
  STAGE_TYPES.find((type) => type.componentType === componentType) as StageType

/**
 * The store also applies the writes of a result of the fake task runner, as the update subsystem does.
 */
const withResults =
  (part: 'workbench' | 'product') =>
  (store: ModelSubsystem<Model>): ModelSubsystem<Model> => ({
    ...store,
    inputs: [...store.inputs, TEST_RESULT],
    apply: (model, input, context) => {
      if (input.type !== TEST_RESULT) {
        return store.apply(model, input, context)
      }
      const writes = (input.payload as ResultPayload)[part]
      if (writes.length === 0) {
        return model
      }
      const { type, payload } = storeInputs(store.id).writeFields({ writes })
      return store.apply(model, { ...input, type, payload }, context)
    },
  })

const picture = (width: number, height: number, seed: number): Uint8Array =>
  png.encode({
    width,
    height,
    data: new Uint8Array(
      Array.from({ length: width * height }, (_, at) => [at % width, Math.floor(at / width), seed, 255]).flat(),
    ),
  })

interface Harness {
  construct: Construct
  context: ToolContext
  /**
   * The inputs that the wish sent.
   */
  sent: () => { type: string; payload: unknown; source: string }[]
  /**
   * Waits until the pipeline of the asset is settled.
   */
  settled: (asset: Id) => Promise<void>
  /**
   * A product asset as the import of the page makes it, with its settled pipeline.
   */
  importImage: (seed?: number) => Promise<{ asset: Id; hash: string }>
  put: (target: 'workbench' | 'product', data: Uint8Array) => Promise<string>
  holding: Set<Id>
  failing: Map<Id, string>
  toolServer: () => Promise<ToolServer>
}

let cleanups: (() => unknown)[] = []

afterEach(async () => {
  vi.useRealTimers()
  for (const cleanup of cleanups.reverse()) {
    await cleanup()
  }
  cleanups = []
})

const modelFolder = async (folder: string, definitions: readonly ComponentTypeDefinition[]) => {
  await mkdir(join(folder, 'definitions'), { recursive: true })
  for (const definition of definitions) {
    await writeFile(join(folder, 'definitions', `${definition.id}.json`), JSON.stringify(definition))
  }
  await writeFile(join(folder, 'state.json'), JSON.stringify({ entities: [] }))
}

const start = async (): Promise<Harness> => {
  const root = await mkdtemp(join(tmpdir(), 'wishem-pipeline-'))
  cleanups.push(() => rm(root, { recursive: true, force: true }))
  await modelFolder(join(root, 'wb'), WORKBENCH_DEFINITIONS)
  await modelFolder(join(root, 'product'), PRODUCT_DEFINITIONS)
  const construct = await startConstruct({
    folder: join(root, 'wb'),
    product: join(root, 'product'),
    port: 0,
    log: () => undefined,
    wrapStore: (store) => [withResults('workbench')(store)],
    wrapProduct: withResults('product'),
    subsystems: [
      fakeTasks,
      createWishList(),
      createChangeList(),
      createByteIndex({ id: 'unused-bytes' }),
      { id: 'constructs', inputs: ['constructs/start'], initial: {}, apply: (part: unknown) => part },
    ] as ModelSubsystem[],
  })
  cleanups.push(() => construct.close())
  const { hub } = construct
  const bytes = { workbench: construct.bytes.store, product: construct.bytes.product }
  const holding = new Set<Id>()
  const failing = new Map<Id, string>()

  const runnerPort = hub.attach({ id: 'runner', kind: 'input' })

  const putBoth = async (data: Uint8Array): Promise<string> => {
    let hash = ''
    for (const storage of [bytes.workbench, bytes.product]) {
      const result = await storage.put(data)
      if (!result.ok) {
        throw new Error(result.reason)
      }
      hash = result.hash
    }
    return hash
  }

  const read = async (hash: string) => (await bytes.workbench.read(hash)) ?? (await bytes.product.read(hash))

  let runs = 0
  const answer = async (id: Id) => {
    const current = hub.read()
    const component = componentOf(current.store as Model, id) as Component
    const entry = (current[TASKS_ID] as Record<Id, Entry>)[id]
    const error = failing.get(component.type)
    const none: FieldWrite[] = []
    if (error !== undefined) {
      await runnerPort.submit({
        type: TEST_RESULT,
        payload: { component: id, workbench: none, product: none, error },
      })
      return
    }
    const type = typeOf(component.type)
    const { props } = type
    const input = (entry.props.input ?? []) as readonly ImageItem[]
    const previous = (component.fields[props.runs] ?? []) as readonly ImageItem[]
    const run = Number(component.fields[props.run] ?? 0) + 1
    const images: string[] = []
    const writes: Record<string, FieldValue> = {}
    const product: FieldWrite[] = []
    if (component.type === FILE_TYPE) {
      if (typeof entry.props.file === 'string') {
        images.push(entry.props.file)
      }
    } else if (component.type === FLIP) {
      for (const { image } of input) {
        const source = png.decode((await read(image)) as Uint8Array)
        const flipped = png.encode({ ...source, data: source.data.slice().reverse() })
        images.push(await putBoth(flipped))
      }
    } else if (component.type === PAINT) {
      images.push(await putBoth(picture(2, 2, (runs += 1) + 100)))
    } else {
      const size = typeof entry.event.values.size === 'string' ? entry.event.values.size : ''
      const [width, height] = size === '' ? [32, 32] : size.split('x').map(Number)
      const source = input.at(0)?.image
      const result =
        size === '' && source !== undefined ?
          source
        : await putBoth(picture(width, height, source === undefined ? 255 : 7))
      const held = await read(result)
      await bytes.product.put(held as Uint8Array)
      images.push(result)
      writes.pushed = result
      writes.sized = size
      product.push({
        type: 'set-field',
        payload: { component: component.fields[props.target] as Id, field: BYTES, value: result },
      })
    }
    const output: ImageItem[] = images.map((image, index) => ({ image, notes: { run, number: index + 1 } }))
    Object.assign(writes, {
      output,
      runs: [...previous, ...output],
      run,
      made: propsMark(entry.props, type),
    })
    const payload: ResultPayload = {
      component: id,
      workbench: Object.entries(writes).map(([name, value]) => ({
        type: 'set-field',
        payload: { component: id, field: props[name], value },
      })),
      product,
    }
    const outcome = await runnerPort.submit({ type: TEST_RESULT, payload })
    if (!outcome.ok && outcome.reason !== 'not-running') {
      console.error(outcome.problems)
    }
  }

  const watcher = hub.attach({ id: 'runner-reader', kind: 'output' })
  const answering = new Set<Promise<void>>()
  watcher.subscribe((event) => {
    if (event.type === 'applied' && event.input.type === SEND_INPUT) {
      const id = (event.input.payload as { component: Id }).component
      const component = componentOf(hub.read().store as Model, id) as Component
      if (!holding.has(component.type)) {
        const done: Promise<void> = answer(id).finally(() => answering.delete(done))
        answering.add(done)
      }
    }
  })
  cleanups.push(async () => {
    await Promise.all(answering)
  })

  const reconciler = attachPipelines({
    reader: hub.attach({ id: 'reconciler-reader', kind: 'output' }),
    input: hub.attach({ id: RECONCILER_SOURCE, kind: 'input' }),
    stageTypes: () => STAGE_TYPES,
    copyBytes: async (hash) => {
      await bytes.workbench.put((await read(hash)) as Uint8Array)
    },
    newId: (kind) =>
      newId(({ asset: 'a', entity: 'e', component: 'c', componentType: 'ct', field: 'fld' } as const)[kind]),
    log: () => undefined,
  })
  cleanups.push(async () => {
    reconciler.close()
    await reconciler.idle()
  })

  const context: ToolContext = {
    ...toolContext(hub),
    port: hub.attach({ id: WISH, kind: 'input' }),
    wish: WISH,
    bytes,
    byteIndexes: { workbench: 'bytes', product: 'product-bytes' },
    stageTypes: () => STAGE_TYPES,
  }
  const reader = hub.attach({ id: 'test-reader', kind: 'output' })

  const settled = async (asset: Id) => {
    await waitFor(
      reader,
      () => {
        const current = reader.read()
        const view = readState(
          {
            product: current.product as Model,
            workbench: current.store as Model,
            tasks: current[TASKS_ID],
            stageTypes: STAGE_TYPES,
          },
          asset,
        )
        return view?.settled === true ? true : undefined
      },
      WAIT,
    )
  }

  const put: Harness['put'] = async (target, data) => {
    const result = await bytes[target].put(data)
    if (!result.ok) {
      throw new Error(result.reason)
    }
    return result.hash
  }

  const person = hub.attach({ id: 'page', kind: 'input' })
  const importImage: Harness['importImage'] = async (seed = 1) => {
    const hash = await put('product', picture(4, 2, seed))
    const asset = newId('a')
    const added = await person.submit(
      storeInputs('product').addAsset({
        id: asset,
        components: [{ id: newId('c'), type: IMAGE, fields: { [BYTES]: hash } }],
      }),
    )
    expect(added.ok).toBe(true)
    await settled(asset)
    return { asset, hash }
  }

  const toolServer = async () => {
    const server = await startToolServer({ hub, folders: {}, bytes, stageTypes: () => STAGE_TYPES })
    cleanups.push(() => server.close())
    return server
  }

  return {
    construct,
    context,
    sent: () =>
      hub
        .record()
        .filter((input) => input.source === WISH)
        .map(({ type, payload, source }) => ({ type, payload, source })),
    settled,
    importImage,
    put,
    holding,
    failing,
    toolServer,
  }
}

const values = (result: ToolResult): Record<string, unknown> => {
  if (!result.ok) {
    throw new Error(result.text)
  }
  return result.value
}

const errorOf = (result: ToolResult): string => (result.ok ? 'no error' : result.text)

interface Picture {
  label?: string
  image: string
  width?: number
  height?: number
  notes: unknown
}

interface Stage {
  component: Id
  type: Id
  name: string
  enabled: boolean
  outOfDate: boolean
  typeLabel: string
  cost: boolean
  price?: number
  codeChanged: boolean
  status: string
  error?: string
  settings: Record<string, unknown>
  output: Picture[]
  runs: Picture[]
}

interface View {
  asset: Id
  entity: Id
  active?: string
  size: { width?: number; height?: number }
  settled: boolean
  stages: Stage[]
}

const view = async (h: Harness, asset: Id): Promise<View> =>
  values(await readPipeline(h.context, { asset })) as unknown as View

const names = (pipeline: View): string[] => pipeline.stages.map((stage) => stage.name)

const stage = (pipeline: View, name: string): Stage => pipeline.stages.find((item) => item.name === name) as Stage

/**
 * Adds a stage of the type and waits for the pipeline.
 */
const withStage = async (h: Harness, asset: Id, type: string) => {
  const added = values(await addStage(h.context, { asset, type }))
  await h.settled(asset)
  return added.component as Id
}

describe('readPipeline', () => {
  it(
    'An imported image: gives the stages File and Result, and sends no input of the wish',
    async () => {
      const h = await start()
      const { asset, hash } = await h.importImage()
      const pipeline = await view(h, asset)
      expect(names(pipeline)).toEqual(['File', 'Result'])
      expect(pipeline).toMatchObject({ asset, active: hash, size: {}, settled: true })
      expect(stage(pipeline, 'File').settings).toEqual({ file: hash })
      expect(stage(pipeline, 'Result').settings).toMatchObject({ pick: null })
      const item = { label: 'File 1.1', image: hash, width: 4, height: 2, notes: { run: 1, number: 1 } }
      expect(stage(pipeline, 'File').output).toEqual([item])
      expect(stage(pipeline, 'File').runs).toEqual([item])
      expect(h.sent()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'The list: gives one line for each image asset, and none for a sound asset',
    async () => {
      const h = await start()
      const one = await h.importImage(1)
      const two = await h.importImage(2)
      const tester = h.construct.hub.attach({ id: 'tester', kind: 'input' })
      const sound = await tester.submit(
        storeInputs('product').addAsset({ id: newId('a'), components: [{ id: newId('c'), type: SOUND, fields: {} }] }),
      )
      expect(sound.ok).toBe(true)
      // The asset files have their paths after the write job of the storage.
      const written = () => h.construct.hub.read()[PRODUCT_ASSET_FILES_ID] as AssetFilesPart
      await waitFor(tester, () => (one.asset in written() && two.asset in written() ? true : undefined), WAIT)
      const result = await readPipeline(h.context, {})
      const { assets } = values(result) as { assets: Record<string, unknown>[] }
      expect(assets).toEqual([
        { asset: one.asset, file: expect.stringContaining('assets/'), size: {}, stages: 2, settled: true },
        { asset: two.asset, file: expect.stringContaining('assets/'), size: {}, stages: 2, settled: true },
      ])
      expect(result.ok && result.text?.split('\n')).toHaveLength(2)
      expect(h.sent()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the cost, the price, and codeChanged of each stage, and no kind run',
    async () => {
      const h = await start()
      const { asset } = await h.importImage(1)
      await addStage(h.context, { asset, type: PAINT })
      await h.settled(asset)
      const { stages } = await view(h, asset)
      expect(stages.map((stage) => [stage.typeLabel, stage.cost, stage.price, stage.codeChanged])).toEqual([
        ['File', false, undefined, false],
        ['Paint', true, 0.04, false],
        ['Result', false, undefined, false],
      ])
      expect(stages.filter((stage) => 'run' in stage)).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'An asset that is not an image: the error names the argument asset',
    async () => {
      const h = await start()
      const id = newId('a')
      const tester = h.construct.hub.attach({ id: 'tester', kind: 'input' })
      await tester.submit(
        storeInputs('product').addAsset({ id, components: [{ id: newId('c'), type: SOUND, fields: {} }] }),
      )
      expect(await readPipeline(h.context, { asset: id })).toEqual({
        ok: false,
        text: 'asset: The asset has no picture.',
      })
    },
    TEST_TIMEOUT,
  )
})

describe('addImageAsset', () => {
  it.each(['workbench', 'product'] as const)(
    'From a picture of putImage in the %s byte storage: makes the asset and the pipeline',
    async (target) => {
      const h = await start()
      const hash = await h.put(target, picture(4, 2, 3))
      const result = values(await addImageAsset(h.context, { source: 'file', file: hash }))
      const asset = result.asset as Id
      await h.settled(asset)
      const pipeline = await view(h, asset)
      expect(pipeline).toMatchObject({ entity: result.pipeline, active: hash })
      expect(names(pipeline)).toEqual(['File', 'Result'])
      expect(h.sent()).toMatchObject([
        { type: 'store/add-entity', source: WISH, payload: { entity: { id: result.pipeline } } },
        { type: 'product/add-asset', source: WISH, payload: { asset: { id: asset } } },
      ])
      expect(await h.construct.bytes.store.read(hash)).toBeDefined()
    },
    TEST_TIMEOUT,
  )

  it(
    'A file with no bytes: the error names the argument file, and the record holds no new input',
    async () => {
      const h = await start()
      const file = `sha256-${'a'.repeat(64)}`
      expect(errorOf(await addImageAsset(h.context, { source: 'file', file }))).toBe(
        `file: No byte storage holds the picture ${file}.`,
      )
      expect(h.sent()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a file with the source empty, and a source file with no file',
    async () => {
      const h = await start()
      const file = await h.put('workbench', picture(1, 1, 1))
      expect(errorOf(await addImageAsset(h.context, { source: 'empty', file }))).toBe(
        'file: The argument file is only for the source "file".',
      )
      expect(errorOf(await addImageAsset(h.context, { source: 'file' }))).toBe('file: The source file needs a file.')
      expect(h.sent()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'adds the type Name with the name when the product has none',
    async () => {
      const h = await start()
      const result = values(await addImageAsset(h.context, { source: 'empty', name: 'hero' }))
      await h.settled(result.asset as Id)
      expect(h.sent().map(({ type }) => type)).toEqual([
        'store/add-entity',
        'product/add-asset',
        'product/set-asset-name',
      ])
      const product = h.construct.hub.read().product as Model
      expect(product.definitions.map(({ label }) => label)).toContain('Name')
      expect(names(await view(h, result.asset as Id))).toEqual(['Result'])
    },
    TEST_TIMEOUT,
  )
})

describe('the tools of the stages', () => {
  it(
    'A problem of the plan: the error names the argument position, and the record holds no new input',
    async () => {
      const h = await start()
      const { asset } = await h.importImage()
      expect(errorOf(await moveStage(h.context, { asset, stage: 'File', position: 9 }))).toBe(
        'position: The result stage is always the last stage.',
      )
      expect(h.sent()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'A step and a setting: adds Flip before the result stage and sets its axis',
    async () => {
      const h = await start()
      const { asset } = await h.importImage()
      const component = await withStage(h, asset, 'Flip')
      const set = values(await setStage(h.context, { asset, stage: 'Flip', settings: { axis: 'vertical' } }))
      expect(set).toMatchObject({ ok: true, seq: expect.any(Number) })
      await h.settled(asset)
      const pipeline = await view(h, asset)
      expect(names(pipeline)).toEqual(['File', 'Flip', 'Result'])
      expect(stage(pipeline, 'Flip').settings).toEqual({ axis: 'vertical' })
      expect(h.sent()).toMatchObject([
        { type: 'store/add-component', source: WISH, payload: { component: { id: component, type: FLIP } } },
        {
          type: 'store/write-fields',
          source: WISH,
          payload: { writes: [{ type: 'set-field', payload: { component, field: AXIS, value: 'vertical' } }] },
        },
      ])
    },
    TEST_TIMEOUT,
  )

  it(
    'takes the ID of a stage type, and the component ID of a stage, and clears a setting with null',
    async () => {
      const h = await start()
      const { asset } = await h.importImage()
      const component = await withStage(h, asset, FLIP)
      values(await setStage(h.context, { asset, stage: component, name: 'Turn', settings: { axis: 'x' } }))
      values(await setStage(h.context, { asset, stage: component, settings: { axis: null } }))
      await h.settled(asset)
      expect(stage(await view(h, asset), 'Turn').settings).toEqual({ axis: null })
    },
    TEST_TIMEOUT,
  )

  it(
    'The result stage: removeStage refuses it, and the record holds no new input',
    async () => {
      const h = await start()
      const { asset } = await h.importImage()
      expect(await removeStage(h.context, { asset, stage: 'Result' })).toEqual({
        ok: false,
        text: 'stage: The result stage cannot be removed.',
      })
      expect(h.sent()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it.each([
    [
      'type',
      'type: "Blur" is not a stage type.',
      (h: Harness, asset: Id) => addStage(h.context, { asset, type: 'Blur' }),
    ],
    [
      'stage',
      'stage: The pipeline has no stage "Blur".',
      (h: Harness, asset: Id) => stopStage(h.context, { asset, stage: 'Blur' }),
    ],
    [
      'enabled',
      'enabled: The result stage cannot be turned off.',
      (h: Harness, asset: Id) => setStage(h.context, { asset, stage: 'Result', enabled: false }),
    ],
    [
      'name',
      'name: The pipeline has a stage with the name "Result".',
      (h: Harness, asset: Id) => setStage(h.context, { asset, stage: 'File', name: 'Result' }),
    ],
    [
      'settings',
      'settings: The stage type File has no setting "axis".',
      (h: Harness, asset: Id) => setStage(h.context, { asset, stage: 'File', settings: { axis: 'x' } }),
    ],
    [
      'pictures',
      'pictures: The stage File has no picture "File 9.9".',
      (h: Harness, asset: Id) => selectOutput(h.context, { asset, stage: 'File', pictures: ['File 9.9'] }),
    ],
    [
      'width',
      'width: The size of the asset is not from 1 to 1024 pixels.',
      (h: Harness, asset: Id) => setAssetSize(h.context, { asset, width: 0, height: 4 }),
    ],
    [
      'height',
      'height: The size of the asset is not from 1 to 1024 pixels.',
      (h: Harness, asset: Id) => setAssetSize(h.context, { asset, width: 4 }),
    ],
  ])(
    'names the argument %s in the error of a plan',
    async (_argument, text, call) => {
      const h = await start()
      const { asset } = await h.importImage()
      expect(errorOf(await call(h, asset))).toBe(text)
      expect(h.sent()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'moveStage and removeStage change the order of the stages',
    async () => {
      const h = await start()
      const { asset } = await h.importImage()
      await withStage(h, asset, 'Flip')
      await withStage(h, asset, 'Flip')
      values(await moveStage(h.context, { asset, stage: 'Flip 2', position: 1 }))
      await h.settled(asset)
      expect(names(await view(h, asset))).toEqual(['File', 'Flip 2', 'Flip', 'Result'])
      values(await removeStage(h.context, { asset, stage: 'Flip' }))
      await h.settled(asset)
      expect(names(await view(h, asset))).toEqual(['File', 'Flip 2', 'Result'])
    },
    TEST_TIMEOUT,
  )

  it(
    'setStage refuses the target of the result stage, and the other asset keeps its picture',
    async () => {
      const h = await start()
      const one = await h.importImage(1)
      const two = await h.importImage(2)
      const assets = (h.construct.hub.read().product as Model).assets
      const target = assets.find(({ id }) => id === two.asset)?.components[0].id as Id
      for (const value of [target, null]) {
        const args = { asset: one.asset, stage: 'Result', settings: { target: value } }
        expect(errorOf(await setStage(h.context, args))).toContain('The stage type Result has no setting "target".')
      }
      expect(h.sent()).toEqual([])
      await h.settled(two.asset)
      expect((await view(h, two.asset)).active).toBe(two.hash)
    },
    TEST_TIMEOUT,
  )

  it(
    'stopStage stops the task of the stage',
    async () => {
      const h = await start()
      const { asset } = await h.importImage()
      h.holding.add(PAINT)
      const component = values(await addStage(h.context, { asset, type: 'Paint' })).component as Id
      values(await runStage(h.context, { asset, stage: 'Paint', wait: false }))
      values(await stopStage(h.context, { asset, stage: 'Paint' }))
      expect(h.sent().at(-1)).toEqual({ type: TASKS_STOP, payload: { component }, source: WISH })
      expect(stage(await view(h, asset), 'Paint').status).toBe('failed')
    },
    TEST_TIMEOUT,
  )

  it(
    'selectOutput puts the named pictures of the runs into the output',
    async () => {
      const h = await start()
      const { asset } = await h.importImage()
      const component = await withStage(h, asset, 'Paint')
      values(await runStage(h.context, { asset, stage: 'Paint' }))
      values(await runStage(h.context, { asset, stage: 'Paint' }))
      const before = stage(await view(h, asset), 'Paint')
      expect(before.runs.map(({ label }) => label)).toEqual(['Paint 1.1', 'Paint 2.1'])
      values(await selectOutput(h.context, { asset, stage: 'Paint', pictures: ['Paint 1.1'] }))
      await h.settled(asset)
      expect(stage(await view(h, asset), 'Paint').output).toEqual([before.runs[0]])
      expect((await view(h, asset)).active).toBe(before.runs[0].image)
      expect(h.sent().at(-1)).toMatchObject({ type: 'store/set-field', source: WISH, payload: { component } })
    },
    TEST_TIMEOUT,
  )

  it(
    'The size of the asset: the active picture has the size after the pipeline is settled',
    async () => {
      const h = await start()
      const { asset } = await h.importImage()
      values(await setAssetSize(h.context, { asset, width: 16, height: 16 }))
      await h.settled(asset)
      const pipeline = await view(h, asset)
      expect(pipeline.size).toEqual({ width: 16, height: 16 })
      const active = png.decode((await h.construct.bytes.product.read(pipeline.active as string)) as Uint8Array)
      expect([active.width, active.height]).toEqual([16, 16])
      expect(h.sent()).toMatchObject([
        {
          type: 'product/write-fields',
          source: WISH,
          payload: {
            writes: [
              { type: 'set-field', payload: { field: WIDTH, value: 16 } },
              { type: 'set-field', payload: { field: HEIGHT, value: 16 } },
            ],
          },
        },
      ])
    },
    TEST_TIMEOUT,
  )
})

/**
 * Runs a wish of the agent with the calls, waits for it, and sends a plain `agent/undo`. Gives the wish and the undo.
 */
const wishAndUndo = async (h: Harness, calls: { tool: string; arguments: Record<string, unknown> }[]) => {
  const { hub } = h.construct
  const server = await h.toolServer()
  const runner = attachAgent({
    hub,
    tools: server,
    adapter: createScriptedAdapter({ calls, reply: 'ok' }),
    log: () => undefined,
  })
  cleanups.push(() => runner.close())
  const page = hub.attach({ id: 'wish-page', kind: 'input' })
  const part = () => hub.read()[AGENT_ID] as AgentPart
  const wish = newWishId()
  expect((await page.submit(agentInputs.wish({ wish, text: 'change it' }))).ok).toBe(true)
  await waitFor(page, () => (part().wishes.at(-1)?.status === 'done' ? true : undefined), WAIT)
  return {
    wish,
    undo: async () => {
      expect((await page.submit(agentInputs.undo({ includeLater: [] }))).ok).toBe(true)
      return waitFor(
        page,
        () => (part().undo !== undefined && part().undo?.status !== 'pending' ? part().undo : undefined),
        WAIT,
      )
    },
  }
}

describe('the undo of a wish with the tools of the pipeline', () => {
  it(
    'removes the asset and the pipeline of addImageAsset',
    async () => {
      const h = await start()
      const file = await h.put('workbench', picture(4, 2, 5))
      const { wish, undo } = await wishAndUndo(h, [{ tool: 'addImageAsset', arguments: { source: 'file', file } }])
      const model = () => h.construct.hub.read()
      const asset = (model().product as Model).assets[0].id
      await h.settled(asset)
      expect(await undo()).toMatchObject({ status: 'done', wish })
      expect((model().product as Model).assets).toEqual([])
      expect((model().store as Model).entities).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'removes the asset of an addAsset call with a product picture, and its pipeline',
    async () => {
      const h = await start()
      const hash = await h.put('product', picture(4, 2, 6))
      const components = [{ type: IMAGE, fields: { [BYTES]: hash } }]
      const { wish, undo } = await wishAndUndo(h, [{ tool: 'addAsset', arguments: { target: 'product', components } }])
      const model = () => h.construct.hub.read()
      const asset = (model().product as Model).assets[0].id
      await h.settled(asset)
      expect(await undo()).toMatchObject({ status: 'done', wish })
      expect((model().product as Model).assets).toEqual([])
      expect((model().store as Model).entities).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'The undo of the wish: restores the stages and the picture with a plain undo',
    async () => {
      const h = await start()
      const { asset, hash } = await h.importImage()
      const { wish, undo } = await wishAndUndo(h, [{ tool: 'addStage', arguments: { asset, type: 'Flip' } }])
      await h.settled(asset)
      expect((await view(h, asset)).active).not.toBe(hash)
      expect(await undo()).toMatchObject({ status: 'done', wish })
      await h.settled(asset)
      const after = await view(h, asset)
      expect(names(after)).toEqual(['File', 'Result'])
      expect(after.active).toBe(hash)
    },
    TEST_TIMEOUT,
  )
})

describe('the undo of the last change with the reconciler', () => {
  it(
    'restores the change of the person, and the reconciler sends its inputs again',
    async () => {
      const h = await start()
      const { hub } = h.construct
      const changes = attachChangeUndo({ hub, log: () => undefined })
      cleanups.push(() => changes.close())
      const { asset } = await h.importImage()
      const file = stage(await view(h, asset), 'File').component
      const first = await h.put('workbench', picture(4, 2, 9))
      const second = await h.put('workbench', picture(4, 2, 11))
      const page = hub.attach({ id: 'page-0123456789abcdef-input', kind: 'input' })
      const setFile = (value: string) =>
        page.submit(storeInputs().setField({ component: file, field: FILE_FIELDS.file, value }))
      // The hub applies both before the reconciler checks, so the state between them has an open rule.
      const sent = await Promise.all([setFile(first), setFile(second)])
      const [between, last] = sent.map((outcome) => (outcome.ok ? outcome.seq : 0))
      expect(last).toBe(between + 1)
      await h.settled(asset)
      expect((await view(h, asset)).active).toBe(second)

      const part = () => hub.read()[CHANGES_ID] as ChangesPart
      await waitFor(page, () => (part().last?.seq === last ? true : undefined), WAIT)
      expect(part().last).toMatchObject({ seq: last, first: last })
      expect((await page.submit(changesInputs.undo(last))).ok).toBe(true)
      await waitFor(page, () => (part().undo?.status === 'done' ? true : undefined), WAIT)

      await h.settled(asset)
      const after = await view(h, asset)
      expect(stage(after, 'File').settings.file).toBe(first)
      expect(after.active).toBe(first)
      const record = hub.record()
      const rewound = record.findIndex((input) => input.type === 'hub/rewind')
      expect(record[rewound].payload).toMatchObject({ seq: between })
      expect(
        record
          .slice(rewound)
          .filter((input) => input.source === RECONCILER_SOURCE)
          .map((input) => input.type),
      ).toContain('update/send')
    },
    TEST_TIMEOUT,
  )
})

describe('runStage', () => {
  it(
    'A run of a manual stage: waits until the pipeline is settled and each automatic stage after it ran',
    async () => {
      const h = await start()
      const { asset } = await h.importImage()
      const component = await withStage(h, asset, 'Paint')
      expect(stage(await view(h, asset), 'Paint').outOfDate).toBe(true)
      const result = values(await runStage(h.context, { asset, stage: 'Paint' }))
      const pipeline = result.pipeline as View
      expect(pipeline.settled).toBe(true)
      expect(stage(pipeline, 'Paint').outOfDate).toBe(false)
      expect(pipeline.active).toBe(stage(pipeline, 'Paint').output[0].image)
      expect(pipeline).toEqual(await view(h, asset))
      expect(h.sent().at(-1)).toEqual({ type: SEND_INPUT, payload: { component, name: 'run' }, source: WISH })
    },
    TEST_TIMEOUT,
  )

  it(
    'sends the values, and with wait false gives the result of the input with no wait',
    async () => {
      const h = await start()
      const { asset } = await h.importImage()
      const component = await withStage(h, asset, 'Paint')
      h.holding.add(PAINT)
      const result = values(await runStage(h.context, { asset, stage: 'Paint', values: { add: true }, wait: false }))
      expect(result).toEqual({ ok: true, seq: expect.any(Number) })
      expect(h.sent().at(-1)?.payload).toEqual({ component, name: 'run', values: { add: true } })
      expect(errorOf(await runStage(h.context, { asset, stage: 'Paint' }))).toBe('stage: The stage Paint works.')
      expect(h.sent()).toHaveLength(2)
    },
    TEST_TIMEOUT,
  )

  it(
    'A failed run: gives the pipeline with the stage failed and its error',
    async () => {
      const h = await start()
      const { asset } = await h.importImage()
      await withStage(h, asset, 'Paint')
      h.failing.set(PAINT, 'The file is not a PNG.')
      const result = values(await runStage(h.context, { asset, stage: 'Paint' }))
      expect(stage(result.pipeline as View, 'Paint')).toMatchObject({
        status: 'failed',
        error: 'The file is not a PNG.',
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'A failed run: ends the wait while a different stage works',
    async () => {
      const h = await start()
      const { asset } = await h.importImage()
      h.holding.add(FLIP)
      values(await addStage(h.context, { asset, type: 'Flip' }))
      values(await addStage(h.context, { asset, type: 'Paint' }))
      h.failing.set(PAINT, 'The file is not a PNG.')
      const result = values(await within(runStage(h.context, { asset, stage: 'Paint' }), WAIT))
      const pipeline = result.pipeline as View
      expect(pipeline.settled).toBe(false)
      expect(stage(pipeline, 'Flip').status).toBe('working')
      expect(stage(pipeline, 'Paint').status).toBe('failed')
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the pipeline after the time limit of the task and 30 seconds',
    async () => {
      const h = await start()
      const { asset } = await h.importImage()
      await withStage(h, asset, 'Paint')
      h.holding.add(PAINT)
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      let result: ToolResult | undefined
      const call = runStage(h.context, { asset, stage: 'Paint' }).then((value) => (result = value))
      await vi.advanceTimersByTimeAsync(49_000)
      expect(result).toBeUndefined()
      await vi.advanceTimersByTimeAsync(2000)
      vi.useRealTimers()
      await within(call, WAIT)
      expect(stage(values(result as ToolResult).pipeline as View, 'Paint').status).toBe('working')
    },
    TEST_TIMEOUT,
  )

  it(
    'ends the wait when the wish session closes',
    async () => {
      const h = await start()
      const { asset } = await h.importImage()
      await withStage(h, asset, 'Paint')
      h.holding.add(PAINT)
      const closed = Promise.withResolvers<undefined>()
      const reader = h.construct.hub.attach({ id: 'closer', kind: 'output' })
      reader.subscribe((event) => {
        if (event.type === 'applied' && event.input.type === SEND_INPUT && event.input.source === WISH) {
          closed.resolve(undefined)
        }
      })
      expect(
        await within(runStage({ ...h.context, whenClosed: closed.promise }, { asset, stage: 'Paint' }), WAIT),
      ).toEqual({
        ok: false,
        text: 'The wish session is closed.',
      })
    },
    TEST_TIMEOUT,
  )
})

describe('the tools of a closed session', () => {
  it(
    'send no input',
    async () => {
      const h = await start()
      const { asset } = await h.importImage()
      const context = { ...h.context, isOpen: () => false }
      expect(await setAssetSize(context, { asset, width: 2, height: 2 })).toEqual({
        ok: false,
        text: 'The wish session is closed.',
      })
      expect(h.sent()).toEqual([])
    },
    TEST_TIMEOUT,
  )
})
