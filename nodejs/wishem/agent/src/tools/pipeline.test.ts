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
import { InputRefusedError, type ModelSubsystem, type Port } from '@thrashplay/wishem-hub'
import {
  attachPipelines,
  builtInDefinitions,
  FILE_TYPE,
  GENERATE_TYPE,
  PIPELINE_TYPE,
  readPipeline as readState,
  RECONCILER_SOURCE,
  type StageType,
} from '@thrashplay/wishem-image-pipeline'
import { readStageFiles, stagesFolder } from '@thrashplay/wishem-image-pipeline/node'
import { FILE_FIELDS, PIPELINE_FIELDS } from '@thrashplay/wishem-image-pipeline/ids'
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
import { AGENT_ID, AGENT_RUNNER_ID } from '../wishes/ids.js'
import { addAsset } from './assets.js'
import { agentInputs, createWishList, type AgentPart, type ApproveAnswer } from '../wishes/wish-list.js'
import { newId } from './new-id.js'
import {
  addImageAsset,
  addStage,
  keepOutput,
  moveStage,
  readPipeline,
  removeStage,
  runStage,
  selectOutput,
  setReferences,
  setResult,
  setStage,
  stopStage,
} from './pipeline.js'
import { setReferencesSchema } from './schemas.js'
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
const HIDDEN = 'ct_f0000000-5555-4555-8555-555555555555'
const SHADE = 'fld_f0000000-6666-4666-8666-666666666666'
const GENERATE = 'ct_f0000000-7777-4777-8777-777777777777'
const PROMPT = 'fld_f0000000-8888-4888-8888-888888888888'
const DIGEST = 'digest-1'
const WISH = 'wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'
const NOT_APPROVED = 'The designer did not approve the run.'
const RUN_CHANGED = 'The run changed after the question to the designer. Call runStage again to ask again.'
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
// The stage type of a script with the secret `pixellab`.
const generate = userStage(GENERATE, 'Generate', { id: PROMPT, label: 'prompt' })

// A component type with the label of Flip and no key `stage` in its sidecar.
const hidden = userStage(HIDDEN, 'Flip', { id: SHADE, label: 'shade' })

const WORKBENCH_DEFINITIONS = [
  ...builtInDefinitions,
  hidden.definition,
  flip.definition,
  paint.definition,
  generate.definition,
]

const builtInType = async (name: 'File' | 'Generate' | 'Pipeline', componentType: Id): Promise<StageType> => {
  const file = `${name}.script.json`
  const sidecar = parseScriptSidecar(file, JSON.parse(await readFile(join(stagesFolder, file), 'utf8')))
  const stage = sidecar.stage as StageSidecar
  const code = codeHash(await readStageFiles(), name)
  const cost = sidecar.secrets !== undefined
  return { componentType, label: name, builtIn: true, stage, props: sidecar.props, cost, code, offered: true }
}

const STAGE_TYPES: readonly StageType[] = [
  await builtInType('File', FILE_TYPE),
  await builtInType('Pipeline', PIPELINE_TYPE),
  {
    componentType: HIDDEN,
    label: 'Flip',
    builtIn: false,
    stage: {},
    props: { ...hidden.standard, shade: SHADE },
    cost: false,
    code: 'fnv1a64-00000000000000b1',
    offered: false,
  },
  {
    componentType: FLIP,
    label: 'Flip',
    builtIn: false,
    stage: {},
    props: { ...flip.standard, axis: AXIS },
    cost: false,
    code: 'fnv1a64-00000000000000f1',
    offered: true,
  },
  {
    componentType: PAINT,
    label: 'Paint',
    builtIn: false,
    stage: { cost: 0.04 },
    props: { ...paint.standard, color: COLOR },
    cost: true,
    code: 'fnv1a64-00000000000000a1',
    offered: true,
  },
  {
    componentType: GENERATE,
    label: 'Generate',
    builtIn: false,
    stage: { cost: 0.02 },
    props: { ...generate.standard, prompt: PROMPT },
    cost: true,
    code: 'fnv1a64-00000000000000c1',
    offered: true,
  },
  // The stage type Generate of Wishem, after the one of the project with the same label.
  await builtInType('Generate', GENERATE_TYPE),
]

interface Entry {
  readonly status: 'idle' | 'working' | 'failed'
  readonly seq: number
  readonly timeLimit: number
  readonly digest: string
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
      const entry = { status: 'working', seq: input.seq, timeLimit: 20, digest: DIGEST, error: null, event, props }
      return { ...part, [id]: entry as Entry }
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
 * The part `update` of a loaded script set.
 */
const fakeUpdate: ModelSubsystem<{ digest: string }> = {
  id: 'update',
  inputs: [],
  initial: { digest: DIGEST },
  apply: (part) => part,
}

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

const MAGENTA = [255, 0, 255, 255] as const

const blank = (width: number, height: number): Uint8Array =>
  png.encode({ width, height, data: new Uint8Array(Array.from({ length: width * height }, () => MAGENTA).flat()) })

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
  /**
   * The input port of the designer on the page.
   */
  person: Port
  holding: Set<Id>
  failing: Map<Id, string>
  /**
   * The number of pictures of each run of Paint.
   */
  batch: { paint: number }
  /**
   * Holds each copy of bytes of the reconciler until the call of the result.
   */
  holdCopies: () => () => void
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

const start = async (productDefinitions = PRODUCT_DEFINITIONS): Promise<Harness> => {
  const root = await mkdtemp(join(tmpdir(), 'wishem-pipeline-'))
  cleanups.push(() => rm(root, { recursive: true, force: true }))
  await modelFolder(join(root, 'wb'), WORKBENCH_DEFINITIONS)
  await modelFolder(join(root, 'product'), productDefinitions)
  const construct = await startConstruct({
    folder: join(root, 'wb'),
    product: join(root, 'product'),
    port: 0,
    log: () => undefined,
    wrapStore: (store) => [withResults('workbench')(store)],
    wrapProduct: withResults('product'),
    subsystems: [
      fakeTasks,
      fakeUpdate,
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
  const batch = { paint: 1 }
  let copies = Promise.resolve()
  const holdCopies = () => {
    const held = Promise.withResolvers<undefined>()
    copies = held.promise
    const release = () => {
      held.resolve(undefined)
    }
    // Before the close of the reconciler, which waits for its copy.
    cleanups.push(release)
    return release
  }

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
    } else if (component.type === PAINT || component.type === GENERATE || component.type === GENERATE_TYPE) {
      for (let count = 0; count < batch.paint; count += 1) {
        images.push(await putBoth(picture(2, 2, (runs += 1) + 100)))
      }
    } else {
      const { width, height, pick } = entry.props
      const chosen = input.find(({ image }) => image === pick) ?? input.at(0)
      const sized = typeof width === 'number' && typeof height === 'number'
      const result =
        sized ? await putBoth(chosen === undefined ? blank(width, height) : picture(width, height, 7))
        : chosen === undefined ? await putBoth(blank(32, 32))
        : chosen.image
      await bytes.product.put((await read(result)) as Uint8Array)
      images.push(result)
      writes.pushed = result
      const target = component.fields[props.target] as Id
      const held = (current.product as Model).assets
        .flatMap((asset) => asset.components)
        .find(({ id }) => id === target) as Component
      product.push({ type: 'set-field', payload: { component: target, field: BYTES, value: result } })
      for (const [field, value] of [
        [WIDTH, width],
        [HEIGHT, height],
      ] as const) {
        if (sized) {
          product.push({ type: 'set-field', payload: { component: target, field, value: value as number } })
        } else if (Object.hasOwn(held.fields, field)) {
          product.push({ type: 'clear-field', payload: { component: target, field } })
        }
      }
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
      await copies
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
            digest: DIGEST,
            files: (current[PRODUCT_ASSET_FILES_ID] as AssetFilesPart | undefined) ?? {},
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
    // The storage publishes the path of the file after its write job.
    await waitFor(
      reader,
      () => (reader.read()[PRODUCT_ASSET_FILES_ID] as AssetFilesPart | undefined)?.[asset]?.[0],
      WAIT,
    )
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
    person,
    holding,
    failing,
    batch,
    holdCopies,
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
  spent: number
  references: { setting: string; items: Picture[] }[]
  input: Picture[]
  settings: Record<string, unknown>
  output: Picture[]
  runs: Picture[]
}

interface View {
  asset: Id
  entity: Id
  active?: string
  size: { width?: number; height?: number }
  pick?: string
  settled: boolean
  problems: string[]
  result: { component: Id; status: string; error?: string; input: Picture[]; output: Picture[] }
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

/**
 * Runs a stage with the input of a person, not with a tool, and waits for the pipeline.
 */
const runByPerson = async (h: Harness, asset: Id, component: Id) => {
  const outcome = await h.person.submit({ type: SEND_INPUT, payload: { component, name: 'run' } })
  expect(outcome.ok).toBe(true)
  await h.settled(asset)
}

const pipelineIdOf = async (h: Harness, asset: Id): Promise<Id> => (await view(h, asset)).result.component

const imageSize = async (h: Harness, hash: string): Promise<[number, number]> => {
  const { width, height } = png.decode((await h.construct.bytes.product.read(hash)) as Uint8Array)
  return [width, height]
}

const activeOf = async (h: Harness, asset: Id): Promise<string> => (await view(h, asset)).active as string

describe('readPipeline', () => {
  it(
    'An imported image: gives the stage File and the result, and sends no input of the wish',
    async () => {
      const h = await start()
      const { asset, hash } = await h.importImage()
      const pipeline = await view(h, asset)
      expect(names(pipeline)).toEqual(['File'])
      expect(pipeline).toMatchObject({ asset, active: hash, size: {}, settled: true })
      expect(stage(pipeline, 'File').settings).toEqual({ file: hash })
      const item = { label: 'File 1.1', image: hash, width: 4, height: 2, notes: { run: 1, number: 1 } }
      expect(stage(pipeline, 'File').output).toEqual([item])
      expect(stage(pipeline, 'File').runs).toEqual([{ ...item, notes: { ...item.notes, picked: true } }])
      expect(pipeline.result.output).toEqual([{ ...item, label: 'Result 1.1' }])
      expect(pipeline.result.input).toEqual([item])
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
      const result = await readPipeline(h.context, {})
      const { assets } = values(result) as { assets: Record<string, unknown>[] }
      expect(assets).toEqual([
        { asset: one.asset, file: expect.stringContaining('assets/'), size: {}, stages: 1, settled: true, cost: 0 },
        { asset: two.asset, file: expect.stringContaining('assets/'), size: {}, stages: 1, settled: true, cost: 0 },
      ])
      expect(result.ok && result.text?.split('\n')).toHaveLength(3)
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
      ])
      expect(stages.filter((stage) => 'run' in stage)).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'An asset that is not an image: the error names the argument asset, also with wait',
    async () => {
      const h = await start()
      const id = newId('a')
      const tester = h.construct.hub.attach({ id: 'tester', kind: 'input' })
      await tester.submit(
        storeInputs('product').addAsset({ id, components: [{ id: newId('c'), type: SOUND, fields: {} }] }),
      )
      const refused = { ok: false, text: 'asset: The asset has no picture.' }
      expect(await readPipeline(h.context, { asset: id })).toEqual(refused)
      expect(await within(readPipeline(h.context, { asset: id, wait: true }), WAIT)).toEqual(refused)
    },
    TEST_TIMEOUT,
  )

  it.each([
    ['the path of the asset', true, /^assets\/.+\.png$/],
    ['the ID of the asset with no part product-asset-files', false, /^a_/],
  ])(
    'A stage in two pipelines: the problem gives %s',
    async (_case, withFiles, file) => {
      const h = await start()
      const one = await h.importImage(1)
      const two = await h.importImage(2)
      const tester = h.construct.hub.attach({ id: 'tester', kind: 'input' })
      const shared = stage(await view(h, one.asset), 'File').component
      const own = stage(await view(h, two.asset), 'File').component
      const component = await pipelineIdOf(h, two.asset)
      const listed = await tester.submit(
        storeInputs().setField({ component, field: PIPELINE_FIELDS.stages, value: [own, shared] }),
      )
      expect(listed.ok).toBe(true)
      const read = h.context.port.read.bind(h.context.port)
      const port = {
        ...h.context.port,
        read: () => {
          const { [PRODUCT_ASSET_FILES_ID]: _files, ...rest } = read()
          return rest
        },
      }
      const context = withFiles ? h.context : { ...h.context, port }
      const { problems } = values(await readPipeline(context, { asset: two.asset })) as unknown as View
      expect(problems).toHaveLength(1)
      const named = /^The stage File is a stage of the pipeline of (.+) too\.$/.exec(problems[0])?.[1]
      expect(named).toMatch(file)
    },
    TEST_TIMEOUT,
  )
})

describe('readPipeline with wait', () => {
  it(
    'A read after a change: gives the settled pipeline, and the active picture has the new size',
    async () => {
      const h = await start()
      const { asset } = await h.importImage()
      values(await setResult(h.context, { asset, width: 16, height: 16 }))
      const pipeline = values(await within(readPipeline(h.context, { asset, wait: true }), WAIT)) as unknown as View
      expect(pipeline.settled).toBe(true)
      expect(await imageSize(h, pipeline.active as string)).toEqual([16, 16])
      expect(h.sent()).toHaveLength(1)
    },
    TEST_TIMEOUT,
  )

  it.each<[string, number | undefined, number]>([
    ['timeout seconds', 5, 5],
    ['60 seconds with no timeout', undefined, 60],
  ])(
    'A pipeline that does not settle: gives the result after %s',
    async (_case, timeout, seconds) => {
      const h = await start()
      const { asset } = await h.importImage()
      h.holding.add(PIPELINE_TYPE)
      values(await setResult(h.context, { asset, width: 16, height: 16 }))
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      let result: ToolResult | undefined
      const args = { asset, wait: true, ...(timeout === undefined ? {} : { timeout }) }
      const call = readPipeline(h.context, args).then((value) => (result = value))
      await vi.advanceTimersByTimeAsync(seconds * 1000 - 1000)
      expect(result).toBeUndefined()
      await vi.advanceTimersByTimeAsync(2000)
      vi.useRealTimers()
      await within(call, WAIT)
      expect(values(result as ToolResult).settled).toBe(false)
    },
    TEST_TIMEOUT,
  )

  it(
    'A new asset of addAsset: waits for the pipeline that the reconciler makes, and sends no input',
    async () => {
      const h = await start()
      const hash = await h.put('product', picture(4, 2, 6))
      const release = h.holdCopies()
      const components = [{ type: IMAGE, fields: { [BYTES]: hash } }]
      const added = values(await addAsset(h.context, { target: 'product', components }))
      const asset = added.asset as Id
      expect(await readPipeline(h.context, { asset })).toEqual({ ok: false, text: 'asset: The asset has no picture.' })
      let result: ToolResult | undefined
      const call = readPipeline(h.context, { asset, wait: true }).then((value) => (result = value))
      await Promise.resolve()
      expect(result).toBeUndefined()
      release()
      await within(call, WAIT)
      const pipeline = values(result as ToolResult) as unknown as View
      expect(names(pipeline)).toEqual(['File'])
      expect(pipeline.settled).toBe(true)
      expect(h.sent()).toHaveLength(1)
    },
    TEST_TIMEOUT,
  )

  it(
    'ends the wait when the wish session closes',
    async () => {
      const h = await start()
      const { asset } = await h.importImage()
      h.holding.add(PIPELINE_TYPE)
      values(await setResult(h.context, { asset, width: 16, height: 16 }))
      const closed = Promise.withResolvers<undefined>()
      const call = readPipeline({ ...h.context, whenClosed: closed.promise }, { asset, wait: true })
      closed.resolve(undefined)
      expect(await within(call, WAIT)).toEqual({ ok: false, text: 'The wish session is closed.' })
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
      expect(names(pipeline)).toEqual(['File'])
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
    'writes the size of the arguments into the pipeline and the image of the asset',
    async () => {
      const h = await start()
      const result = values(await addImageAsset(h.context, { source: 'empty', width: 16, height: 8 }))
      await h.settled(result.asset as Id)
      expect((await view(h, result.asset as Id)).size).toEqual({ width: 16, height: 8 })
      const made = (h.construct.hub.read().product as Model).assets.find(({ id }) => id === result.asset)
      expect(Object.values(made?.components[0].fields ?? {})).toEqual(expect.arrayContaining([16, 8]))
    },
    TEST_TIMEOUT,
  )

  it.each([
    ['only a width', { width: 8 }, 'width'],
    ['only a height', { height: 8 }, 'height'],
    ['a width of 0', { width: 0, height: 8 }, 'width'],
    ['a height of 1025', { width: 8, height: 1025 }, 'height'],
  ])(
    'refuses %s, names the argument, and the record holds no new input',
    async (_, size, argument) => {
      const h = await start()
      expect(errorOf(await addImageAsset(h.context, { source: 'empty', ...size }))).toBe(
        `${argument}: The size is not from 1 to 1024 pixels.`,
      )
      expect(h.sent()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'names the argument file for a problem of the file when the call gives a size',
    async () => {
      const h = await start()
      const size = { width: 8, height: 8 }
      const file = `sha256-${'a'.repeat(64)}`
      expect(errorOf(await addImageAsset(h.context, { source: 'file', ...size }))).toBe(
        'file: The source file needs a file.',
      )
      expect(errorOf(await addImageAsset(h.context, { source: 'file', width: 8 }))).toBe(
        'file: The source file needs a file.',
      )
      expect(errorOf(await addImageAsset(h.context, { source: 'file', file, ...size }))).toBe(
        `file: No byte storage holds the picture ${file}.`,
      )
      expect(h.sent()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it.each(['empty', 'file'] as const)(
    'names no size argument for a product with no image type, with the source %s',
    async (source) => {
      const h = await start([])
      expect(errorOf(await addImageAsset(h.context, { source, width: 8, height: 8 }))).toBe(
        `${source === 'file' ? 'file' : 'source'}: The product has no image type: a component type with the fields bytes, width, and height.`,
      )
      expect(h.sent()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'adds the type Name with the name when the product has none, and an empty asset has no stage',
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
      expect(names(await view(h, result.asset as Id))).toEqual([])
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
      await withStage(h, asset, 'Flip')
      const before = h.sent().length
      expect(errorOf(await moveStage(h.context, { asset, stage: 'File', position: 9 }))).toBe(
        'position: The position is not from 0 to 1.',
      )
      expect(h.sent()).toHaveLength(before)
    },
    TEST_TIMEOUT,
  )

  it(
    'A step and a setting: adds Flip as the last stage and sets its axis',
    async () => {
      const h = await start()
      const { asset } = await h.importImage()
      const component = await withStage(h, asset, 'Flip')
      const set = values(await setStage(h.context, { asset, stage: 'Flip', settings: { axis: 'vertical' } }))
      expect(set).toMatchObject({ ok: true, seq: expect.any(Number) })
      await h.settled(asset)
      const pipeline = await view(h, asset)
      expect(names(pipeline)).toEqual(['File', 'Flip'])
      expect(stage(pipeline, 'Flip').settings).toEqual({ axis: 'vertical' })
      expect(h.sent()).toMatchObject([
        { type: 'store/add-component', source: WISH, payload: { component: { id: component, type: FLIP } } },
        {
          type: 'store/write-fields',
          source: WISH,
          payload: { writes: [{ type: 'set-field', payload: { field: PIPELINE_FIELDS.stages } }] },
        },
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
    'A stage by its name: setStage changes the stage Flip 2, and not the stage Flip',
    async () => {
      const h = await start()
      const { asset } = await h.importImage()
      await withStage(h, asset, 'Flip')
      await withStage(h, asset, 'Flip')
      values(await setStage(h.context, { asset, stage: 'Flip 2', settings: { axis: 'x' } }))
      await h.settled(asset)
      const pipeline = await view(h, asset)
      expect(stage(pipeline, 'Flip 2').settings).toEqual({ axis: 'x' })
      expect(stage(pipeline, 'Flip').settings).toEqual({ axis: null })
    },
    TEST_TIMEOUT,
  )

  it(
    'addStage takes the offered type of a label that a type with no key stage also has',
    async () => {
      const h = await start()
      const { asset } = await h.importImage()
      await withStage(h, asset, 'Flip')
      expect(stage(await view(h, asset), 'Flip').type).toBe(FLIP)
      const before = h.sent().length
      expect(errorOf(await addStage(h.context, { asset, type: HIDDEN }))).toBe(`type: "${HIDDEN}" is not a stage type.`)
      expect(h.sent()).toHaveLength(before)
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
      'type',
      'type: Pipeline is not a stage type.',
      (h: Harness, asset: Id) => addStage(h.context, { asset, type: 'Pipeline' }),
    ],
    [
      'position',
      'position: The position is not from 0 to 1.',
      (h: Harness, asset: Id) => addStage(h.context, { asset, type: 'Flip', position: 2 }),
    ],
    [
      'stage',
      'stage: The pipeline has no stage "Blur".',
      (h: Harness, asset: Id) => stopStage(h.context, { asset, stage: 'Blur' }),
    ],
    [
      'stage',
      'stage: The pipeline has no stage "Result".',
      (h: Harness, asset: Id) => setStage(h.context, { asset, stage: 'Result', enabled: false }),
    ],
    [
      'name',
      'name: The name Result is the name of the result of the pipeline.',
      (h: Harness, asset: Id) => setStage(h.context, { asset, stage: 'File', name: 'Result' }),
    ],
    [
      'name',
      'name: The name of a stage is empty.',
      (h: Harness, asset: Id) => setStage(h.context, { asset, stage: 'File', name: '  ' }),
    ],
    [
      'settings',
      'settings: The stage type File has no setting "target".',
      (h: Harness, asset: Id) => setStage(h.context, { asset, stage: 'File', settings: { target: 'x' } }),
    ],
    [
      'pictures',
      'pictures: The stage File has no picture "File 9.9".',
      (h: Harness, asset: Id) => selectOutput(h.context, { asset, stage: 'File', pictures: ['File 9.9'] }),
    ],
    [
      'stage',
      'stage: The stage File is not out of date.',
      (h: Harness, asset: Id) => keepOutput(h.context, { asset, stage: 'File' }),
    ],
    [
      'stage',
      'stage: The pipeline has no stage "Blur".',
      (h: Harness, asset: Id) => keepOutput(h.context, { asset, stage: 'Blur' }),
    ],
    [
      'width',
      'width: The size is not from 1 to 1024 pixels.',
      (h: Harness, asset: Id) => setResult(h.context, { asset, width: 16 }),
    ],
    [
      'height',
      'height: The size is not from 1 to 1024 pixels.',
      (h: Harness, asset: Id) => setResult(h.context, { asset, height: 16 }),
    ],
    [
      'width',
      'width: The size is not from 1 to 1024 pixels.',
      (h: Harness, asset: Id) => setResult(h.context, { asset, width: 0, height: 4 }),
    ],
    [
      'height',
      'height: The size is not from 1 to 1024 pixels.',
      (h: Harness, asset: Id) => setResult(h.context, { asset, width: 4, height: 1025 }),
    ],
    [
      'blank',
      'blank: The color of the blank picture is not of the form #rrggbb.',
      (h: Harness, asset: Id) => setResult(h.context, { asset, blank: 'green' }),
    ],
    [
      'pick',
      'pick: The picture File 9.9 is not an input of the result.',
      (h: Harness, asset: Id) => setResult(h.context, { asset, pick: 'File 9.9' }),
    ],
  ])(
    'names the argument %s in the error of a plan: %s',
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
      expect(names(await view(h, asset))).toEqual(['File', 'Flip 2', 'Flip'])
      values(await removeStage(h.context, { asset, stage: 'Flip' }))
      await h.settled(asset)
      expect(names(await view(h, asset))).toEqual(['File', 'Flip 2'])
    },
    TEST_TIMEOUT,
  )

  it(
    'The last stage is removed: the pipeline has no stage, and the picture is the blank picture',
    async () => {
      const h = await start()
      const { asset } = await h.importImage()
      values(await removeStage(h.context, { asset, stage: 'File' }))
      await h.settled(asset)
      const pipeline = await view(h, asset)
      expect(names(pipeline)).toEqual([])
      expect(await h.construct.bytes.product.read(pipeline.active as string)).toEqual(blank(32, 32))
    },
    TEST_TIMEOUT,
  )

  it(
    'stopStage stops the task of the stage, and of the pipeline component with no stage',
    async () => {
      const h = await start()
      const { asset } = await h.importImage()
      const component = await withStage(h, asset, 'Flip')
      const result = await pipelineIdOf(h, asset)
      h.holding.add(FLIP)
      h.holding.add(PIPELINE_TYPE)
      for (const [name, id] of [
        ['Flip', component],
        [undefined, result],
      ] as const) {
        const args = { asset, ...(name === undefined ? {} : { stage: name }) }
        values(await runStage(h.context, { ...args, wait: false }))
        values(await stopStage(h.context, args))
        expect(h.sent().at(-1)).toEqual({ type: TASKS_STOP, payload: { component: id }, source: WISH })
      }
      expect(stage(await view(h, asset), 'Flip').status).toBe('failed')
      expect((await view(h, asset)).result.status).toBe('failed')
    },
    TEST_TIMEOUT,
  )

  it(
    'selectOutput puts the named pictures of the runs into the output',
    async () => {
      const h = await start()
      const { asset } = await h.importImage()
      const component = await withStage(h, asset, 'Paint')
      await runByPerson(h, asset, component)
      await runByPerson(h, asset, component)
      const before = stage(await view(h, asset), 'Paint')
      expect(before.runs.map(({ label }) => label)).toEqual(['Paint 1.1', 'Paint 2.1'])
      values(await selectOutput(h.context, { asset, stage: 'Paint', pictures: ['Paint 1.1'] }))
      await h.settled(asset)
      const picked = { ...before.runs[0], notes: { ...(before.runs[0].notes as object), picked: true } }
      expect(stage(await view(h, asset), 'Paint').output).toEqual([picked])
      expect((await view(h, asset)).active).toBe(before.runs[0].image)
      expect(h.sent().at(-1)).toMatchObject({
        type: 'store/write-fields',
        source: WISH,
        payload: { writes: [{ payload: { component } }, { payload: { component } }] },
      })
    },
    TEST_TIMEOUT,
  )
})

describe('setResult', () => {
  it(
    'The size: one write of the pipeline component, and the active picture has that size',
    async () => {
      const h = await start()
      const { asset } = await h.importImage()
      const component = await pipelineIdOf(h, asset)
      values(await setResult(h.context, { asset, width: 16, height: 16, blank: '#000000' }))
      await h.settled(asset)
      const pipeline = await view(h, asset)
      expect(pipeline.size).toEqual({ width: 16, height: 16 })
      expect(await imageSize(h, pipeline.active as string)).toEqual([16, 16])
      expect(h.sent()).toEqual([
        {
          type: 'store/write-fields',
          source: WISH,
          payload: {
            writes: [
              { type: 'set-field', payload: { component, field: PIPELINE_FIELDS.width, value: 16 } },
              { type: 'set-field', payload: { component, field: PIPELINE_FIELDS.height, value: 16 } },
              { type: 'set-field', payload: { component, field: PIPELINE_FIELDS.blank, value: '#000000' } },
            ],
          },
        },
      ])
    },
    TEST_TIMEOUT,
  )

  it(
    'clears the size with the value null',
    async () => {
      const h = await start()
      const { asset, hash } = await h.importImage()
      values(await setResult(h.context, { asset, width: 16, height: 16 }))
      await h.settled(asset)
      expect(await activeOf(h, asset)).not.toBe(hash)
      values(await setResult(h.context, { asset, width: null, height: null }))
      await h.settled(asset)
      expect((await view(h, asset)).size).toEqual({})
      expect(await activeOf(h, asset)).toBe(hash)
      expect(h.sent().at(-1)?.payload).toMatchObject({ writes: [{ type: 'clear-field' }, { type: 'clear-field' }] })
    },
    TEST_TIMEOUT,
  )

  it.each([
    ['a label', 'Paint 1.3'],
    ['a hash', undefined],
  ])(
    'A pick by %s: pick is the hash of that picture, and null clears it',
    async (_case, label) => {
      const h = await start()
      const { asset } = await h.importImage()
      h.batch.paint = 3
      const component = await withStage(h, asset, 'Paint')
      await runByPerson(h, asset, component)
      const [first, , third] = stage(await view(h, asset), 'Paint').output
      values(await setResult(h.context, { asset, pick: label ?? third.image }))
      await h.settled(asset)
      expect(await view(h, asset)).toMatchObject({ pick: third.image, active: third.image })
      values(await setResult(h.context, { asset, pick: null }))
      await h.settled(asset)
      expect((await view(h, asset)).pick).toBeUndefined()
      expect(await activeOf(h, asset)).toBe(first.image)
    },
    TEST_TIMEOUT,
  )
})

describe('keepOutput', () => {
  it(
    'A stage that costs money: one write of the wish, no run, no question, and the stage is not out of date',
    async () => {
      const h = await start()
      const { asset } = await h.importImage()
      const component = await withStage(h, asset, 'Paint')
      await runByPerson(h, asset, component)
      values(await setStage(h.context, { asset, stage: 'Paint', settings: { color: 'red' } }))
      await h.settled(asset)
      expect(stage(await view(h, asset), 'Paint').outOfDate).toBe(true)
      const before = h.sent().length
      expect(values(await keepOutput(h.context, { asset, stage: 'Paint' }))).toEqual({
        ok: true,
        seq: expect.any(Number),
      })
      expect(h.sent().slice(before)).toMatchObject([
        {
          type: 'store/write-fields',
          source: WISH,
          payload: { writes: [{ type: 'set-field', payload: { component, field: paint.standard.made } }] },
        },
      ])
      expect(h.construct.hub.record().filter(({ type }) => type === 'agent/ask')).toEqual([])
      expect(stage(await view(h, asset), 'Paint').outOfDate).toBe(false)
    },
    TEST_TIMEOUT,
  )

  it(
    'A stage with no output: the error names the argument stage, and the record holds no new input',
    async () => {
      const h = await start()
      const { asset } = await h.importImage()
      await withStage(h, asset, 'Paint')
      const before = h.sent().length
      expect(errorOf(await keepOutput(h.context, { asset, stage: 'Paint' }))).toBe(
        'stage: The stage Paint has no output.',
      )
      expect(h.sent()).toHaveLength(before)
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
      expect(names(after)).toEqual(['File'])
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
      await waitFor(
        page,
        () => (part().action?.kind === 'undo' && part().action?.status === 'done' ? true : undefined),
        WAIT,
      )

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
  /**
   * A settled pipeline with the stages File and Flip. No rule runs a current stage, so a run is only that of the tool.
   */
  const current = async (h: Harness) => {
    const { asset } = await h.importImage()
    const component = await withStage(h, asset, 'Flip')
    return { asset, component }
  }

  it(
    'A run of a stage: waits until the pipeline is settled, and gives it as readPipeline does',
    async () => {
      const h = await start()
      const { asset, component } = await current(h)
      const result = values(await runStage(h.context, { asset, stage: 'Flip' }))
      const pipeline = result.pipeline as View
      expect(pipeline.settled).toBe(true)
      expect(stage(pipeline, 'Flip').runs.map(({ label }) => label)).toEqual(['Flip 1.1', 'Flip 2.1'])
      expect(pipeline).toEqual(await view(h, asset))
      expect(h.sent().at(-1)).toEqual({ type: SEND_INPUT, payload: { component, name: 'run' }, source: WISH })
    },
    TEST_TIMEOUT,
  )

  it(
    'runs the pipeline component with no stage',
    async () => {
      const h = await start()
      const { asset } = await current(h)
      const component = await pipelineIdOf(h, asset)
      const result = values(await runStage(h.context, { asset }))
      expect((result.pipeline as View).settled).toBe(true)
      expect(h.sent().at(-1)).toEqual({ type: SEND_INPUT, payload: { component, name: 'run' }, source: WISH })
    },
    TEST_TIMEOUT,
  )

  it(
    'sends the values, and with wait false gives the result of the input with no wait',
    async () => {
      const h = await start()
      const { asset, component } = await current(h)
      h.holding.add(FLIP)
      const result = values(await runStage(h.context, { asset, stage: 'Flip', values: { add: true }, wait: false }))
      expect(result).toEqual({ ok: true, seq: expect.any(Number) })
      expect(h.sent().at(-1)?.payload).toEqual({ component, name: 'run', values: { add: true } })
      const before = h.sent().length
      expect(errorOf(await runStage(h.context, { asset, stage: 'Flip' }))).toBe('stage: The stage Flip works.')
      expect(h.sent()).toHaveLength(before)
    },
    TEST_TIMEOUT,
  )

  it(
    'A run of a stage that failed: the pipeline is settled, and each stage after it that costs no money ran',
    async () => {
      const h = await start()
      const { asset, hash } = await h.importImage()
      h.failing.set(FLIP, 'The file is not a PNG.')
      await withStage(h, asset, 'Flip')
      expect(stage(await view(h, asset), 'Flip').status).toBe('failed')
      h.failing.delete(FLIP)
      const result = values(await runStage(h.context, { asset, stage: 'Flip' }))
      const pipeline = result.pipeline as View
      expect(pipeline.settled).toBe(true)
      expect(stage(pipeline, 'Flip').outOfDate).toBe(false)
      expect(pipeline.active).toBe(stage(pipeline, 'Flip').output[0].image)
      expect(pipeline.active).not.toBe(hash)
    },
    TEST_TIMEOUT,
  )

  it(
    'A failed run: gives the pipeline with the stage failed and its error',
    async () => {
      const h = await start()
      const { asset } = await current(h)
      h.failing.set(FLIP, 'The file is not a PNG.')
      const result = values(await runStage(h.context, { asset, stage: 'Flip' }))
      expect(stage(result.pipeline as View, 'Flip')).toMatchObject({
        status: 'failed',
        error: 'The file is not a PNG.',
      })
      expect((result.pipeline as View).settled).toBe(true)
    },
    TEST_TIMEOUT,
  )

  it.each<[string, string | undefined, Id, Id]>([
    ['a stage', 'Flip', FLIP, PIPELINE_TYPE],
    ['the pipeline component', undefined, PIPELINE_TYPE, FLIP],
  ])(
    'A failed run of %s: ends the wait while a different component works',
    async (_case, name, failed, working) => {
      const h = await start()
      const { asset } = await current(h)
      h.holding.add(working)
      values(await runStage(h.context, { asset, ...(working === FLIP ? { stage: 'Flip' } : {}), wait: false }))
      h.failing.set(failed, 'The file is not a PNG.')
      const args = { asset, ...(name === undefined ? {} : { stage: name }) }
      const result = values(await within(runStage(h.context, args), WAIT))
      const pipeline = result.pipeline as View
      expect(pipeline.settled).toBe(false)
      const ran = name === undefined ? pipeline.result : stage(pipeline, name)
      expect(ran.status).toBe('failed')
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the pipeline after the time limit of the task and 30 seconds',
    async () => {
      const h = await start()
      const { asset } = await current(h)
      h.holding.add(FLIP)
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      let result: ToolResult | undefined
      const call = runStage(h.context, { asset, stage: 'Flip' }).then((value) => (result = value))
      await vi.advanceTimersByTimeAsync(49_000)
      expect(result).toBeUndefined()
      await vi.advanceTimersByTimeAsync(2000)
      vi.useRealTimers()
      await within(call, WAIT)
      expect(stage(values(result as ToolResult).pipeline as View, 'Flip').status).toBe('working')
    },
    TEST_TIMEOUT,
  )

  describe('with a script that is not loaded yet', () => {
    const NO_SCRIPT = `The component type ${FLIP} has no script.`

    /**
     * A port that refuses each send with the refusal of a missing script until `load` runs. `load` changes the digest.
     */
    const unloaded = (h: Harness) => {
      let digest = 'before'
      let sends = 0
      const refused = Promise.withResolvers<undefined>()
      const { port } = h.context
      const wrapped = {
        ...port,
        read: () => ({ ...port.read(), update: { digest } }),
        submit: async (input: Parameters<Port['submit']>[0]) => {
          if (input.type === SEND_INPUT && digest === 'before') {
            sends += 1
            refused.resolve(undefined)
            return { ok: false, reason: 'invalid', problems: [{ message: NO_SCRIPT }] } as const
          }
          return port.submit(input)
        },
      } as Port
      const load = async () => {
        digest = 'after'
        // An input of the hub wakes the wait.
        await h.person.submit(storeInputs('product').addAsset({ id: newId('a'), components: [] }))
      }
      return { context: { ...h.context, port: wrapped }, refused: refused.promise, load, sends: () => sends }
    }

    it(
      'A run of a stage of a script that loads later: waits for the load, and runs the stage',
      async () => {
        const h = await start()
        const { asset } = await current(h)
        const late = unloaded(h)
        const call = runStage(late.context, { asset, stage: 'Flip' })
        await within(late.refused, WAIT)
        await late.load()
        const result = values(await within(call, WAIT))
        expect((result.pipeline as View).settled).toBe(true)
        expect(late.sends()).toBe(1)
        expect(h.sent().at(-1)?.type).toBe(SEND_INPUT)
      },
      TEST_TIMEOUT,
    )

    it(
      'A run of a stage of a script that does not load: gives the refusal after the limit of the call',
      async () => {
        const h = await start()
        const { asset } = await current(h)
        const late = unloaded(h)
        const result = await within(runStage({ ...late.context, callLimitMs: 200 }, { asset, stage: 'Flip' }), WAIT)
        expect(errorOf(result)).toBe(`stage: ${NO_SCRIPT}`)
      },
      TEST_TIMEOUT,
    )
  })

  it(
    'ends the wait when the wish session closes',
    async () => {
      const h = await start()
      const { asset } = await current(h)
      h.holding.add(FLIP)
      const closed = Promise.withResolvers<undefined>()
      const reader = h.construct.hub.attach({ id: 'closer', kind: 'output' })
      reader.subscribe((event) => {
        if (event.type === 'applied' && event.input.type === SEND_INPUT && event.input.source === WISH) {
          closed.resolve(undefined)
        }
      })
      expect(
        await within(runStage({ ...h.context, whenClosed: closed.promise }, { asset, stage: 'Flip' }), WAIT),
      ).toEqual({
        ok: false,
        text: 'The wish session is closed.',
      })
    },
    TEST_TIMEOUT,
  )
})

describe('runStage asks the designer before a run that costs money', () => {
  /**
   * A settled pipeline with the stages File and Generate, in the running wish of the context.
   */
  const paid = async (h: Harness) => {
    const started = await h.person.submit(agentInputs.wish({ wish: WISH, text: 'generate a ship' }))
    expect(started.ok).toBe(true)
    const { asset } = await h.importImage()
    const component = await withStage(h, asset, 'Generate')
    return { asset, component, args: { asset, stage: 'Generate' } }
  }

  const part = (h: Harness) => h.construct.hub.read()[AGENT_ID] as AgentPart

  const requests = (h: Harness) => part(h).wishes.find((entry) => entry.wish === WISH)?.requests ?? []

  /**
   * Waits until the request of the wish with the index waits, and gives its seq.
   */
  const waiting = async (h: Harness, index = 0): Promise<number> => {
    const reader = h.construct.hub.attach({ id: `asked-${String(index)}`, kind: 'output' })
    const seq = await waitFor(
      reader,
      () => (requests(h)[index]?.status === 'waiting' ? requests(h)[index]?.seq : undefined),
      WAIT,
    )
    reader.close()
    return seq
  }

  const answer = async (h: Harness, seq: number, value: ApproveAnswer, port: Port = h.person) => {
    const outcome = await port.submit(agentInputs.approve({ wish: WISH, seq, answer: value }))
    expect(outcome.ok).toBe(true)
  }

  const inputsOf = (h: Harness, type: string) => h.sent().filter((input) => input.type === type)

  /**
   * The inputs of the question and of the run from the question, in the order of the record.
   */
  const asked = (h: Harness) => {
    const record = h.construct.hub.record()
    return record
      .slice(record.findIndex(({ type }) => type === 'agent/ask'))
      .filter(({ type }) => type === 'agent/ask' || type === 'agent/approve' || type === SEND_INPUT)
      .filter(({ source }) => source !== RECONCILER_SOURCE)
      .map(({ type, source }) => [type, source])
  }

  it(
    'An approval: agent/ask of the wish, agent/approve of the designer, one update/send of the wish, and the task runs',
    async () => {
      const h = await start()
      const { asset, component, args } = await paid(h)
      const call = runStage(h.context, args)
      const seq = await waiting(h)
      expect(inputsOf(h, SEND_INPUT)).toEqual([])
      await answer(h, seq, 'allow')
      const result = values(await within(call, WAIT))
      expect(stage(result.pipeline as View, 'Generate').runs.map(({ label }) => label)).toEqual(['Generate 1.1'])
      expect(asked(h)).toEqual([
        ['agent/ask', WISH],
        ['agent/approve', 'page'],
        [SEND_INPUT, WISH],
      ])
      expect(inputsOf(h, SEND_INPUT)[0].payload).toEqual({ component, name: 'run' })
      const files = h.construct.hub.read()[PRODUCT_ASSET_FILES_ID] as AssetFilesPart | undefined
      expect(inputsOf(h, 'agent/ask')[0].payload).toEqual({
        wish: WISH,
        kind: 'run',
        stage: 'Generate',
        file: files?.[asset]?.[0] ?? asset,
        price: 0.02,
      })
    },
    TEST_TIMEOUT,
  )

  it.each([
    ['the first path of the asset', ['assets/ship.png', 'assets/copy.png']],
    ['the asset ID with no path', []],
  ])(
    'gives as the file %s',
    async (_case, paths) => {
      const h = await start()
      const { asset, args } = await paid(h)
      const read = h.context.port.read.bind(h.context.port)
      const port = { ...h.context.port, read: () => ({ ...read(), [PRODUCT_ASSET_FILES_ID]: { [asset]: paths } }) }
      const call = runStage({ ...h.context, port }, args)
      await answer(h, await waiting(h), 'deny')
      await within(call, WAIT)
      expect(inputsOf(h, 'agent/ask')[0].payload).toMatchObject({ file: paths[0] ?? asset })
    },
    TEST_TIMEOUT,
  )

  it(
    'gives a price of null when the stage type has no cost key',
    async () => {
      const h = await start()
      const { args } = await paid(h)
      const stageTypes = () =>
        STAGE_TYPES.map((type) => (type.componentType === GENERATE ? { ...type, stage: {} } : type))
      const call = runStage({ ...h.context, stageTypes }, args)
      await answer(h, await waiting(h), 'deny')
      await within(call, WAIT)
      expect(inputsOf(h, 'agent/ask')[0].payload).toMatchObject({ price: null })
    },
    TEST_TIMEOUT,
  )

  it.each<[string, (h: Harness, seq: number) => Promise<void>]>([
    ['A refusal', (h, seq) => answer(h, seq, 'deny')],
    [
      'An expiry',
      (h, seq) => answer(h, seq, 'expired', h.construct.hub.attach({ id: AGENT_RUNNER_ID, kind: 'input' })),
    ],
    [
      'A stop',
      async (h) => {
        expect((await h.person.submit(agentInputs.stop(WISH))).ok).toBe(true)
      },
    ],
  ])(
    '%s: gives the error result and sends no update/send',
    async (_case, end) => {
      const h = await start()
      const { args } = await paid(h)
      const call = runStage(h.context, args)
      await end(h, await waiting(h))
      expect(await within(call, WAIT)).toEqual({ ok: false, text: NOT_APPROVED })
      expect(inputsOf(h, SEND_INPUT)).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'asks before each run',
    async () => {
      const h = await start()
      const { args } = await paid(h)
      for (const index of [0, 1]) {
        const call = runStage(h.context, args)
        await answer(h, await waiting(h, index), 'allow')
        values(await within(call, WAIT))
      }
      expect(inputsOf(h, 'agent/ask')).toHaveLength(2)
      expect(inputsOf(h, SEND_INPUT)).toHaveLength(2)
    },
    TEST_TIMEOUT,
  )

  it(
    'asks also with wait false, and then gives the result of the input',
    async () => {
      const h = await start()
      const { args } = await paid(h)
      const call = runStage(h.context, { ...args, wait: false })
      await answer(h, await waiting(h), 'allow')
      expect(await within(call, WAIT)).toEqual({ ok: true, value: { ok: true, seq: expect.any(Number) } })
    },
    TEST_TIMEOUT,
  )

  it.each(['allow', 'deny'] as const)(
    'A call that ends while the question waits gives a pending result, and the next call joins it: %s',
    async (value) => {
      const h = await start()
      const { args } = await paid(h)
      const pending = await within(runStage({ ...h.context, callLimitMs: 100 }, args), WAIT)
      const seq = await waiting(h)
      expect(pending).toEqual({
        ok: true,
        value: { ok: false, pending: true, stage: 'waiting', seq },
        text: 'The designer has not answered yet. Call runStage again with the same input to keep waiting.',
      })
      expect(inputsOf(h, SEND_INPUT)).toEqual([])
      await answer(h, seq, value)
      const result = await within(runStage(h.context, args), WAIT)
      expect(result.ok).toBe(value === 'allow')
      expect(inputsOf(h, 'agent/ask')).toHaveLength(1)
      expect(inputsOf(h, SEND_INPUT)).toHaveLength(value === 'allow' ? 1 : 0)
    },
    TEST_TIMEOUT,
  )

  it(
    'sends one update/send for one approval when two calls wait for it',
    async () => {
      const h = await start()
      const { args } = await paid(h)
      const first = runStage(h.context, args)
      const seq = await waiting(h)
      const second = runStage(h.context, args)
      await answer(h, seq, 'allow')
      const results = await within(Promise.all([first, second]), WAIT)
      expect(results.map((result) => result.ok)).toEqual([true, true])
      expect(inputsOf(h, 'agent/ask')).toHaveLength(1)
      expect(inputsOf(h, SEND_INPUT)).toHaveLength(1)
    },
    TEST_TIMEOUT,
  )

  interface Changed {
    /**
     * The context of each call, which reads the changed state after `apply`.
     */
    context: ToolContext
    apply: () => Promise<void> | void
    /**
     * The arguments of each call after the change.
     */
    args: { asset: Id; stage: string; values?: Record<string, number> }
  }

  type Change = (h: Harness, args: { asset: Id; stage: string }, component: Id) => Changed

  const stageTypesAs = (h: Harness, args: Changed['args'], change: Partial<StageType>): Changed => {
    let changed = false
    const stageTypes = () =>
      STAGE_TYPES.map((type) => (changed && type.componentType === GENERATE ? { ...type, ...change } : type))
    return { context: { ...h.context, stageTypes }, args, apply: () => void (changed = true) }
  }

  const promptChange = async (h: Harness, { asset, stage }: { asset: Id; stage: string }) => {
    values(await setStage(h.context, { asset, stage, settings: { prompt: 'a red ship' } }))
  }

  const CHANGES: [string, Change][] = [
    ['price: the cost of the sidecar', (h, args) => stageTypesAs(h, args, { stage: { cost: 50 } })],
    ['price: no cost in the sidecar', (h, args) => stageTypesAs(h, args, { stage: {} })],
    ['code: the script of the stage type', (h, args) => stageTypesAs(h, args, { code: 'fnv1a64-00000000000000c2' })],
    ['setting: prompt', (h, args) => ({ context: h.context, args, apply: () => promptChange(h, args) })],
    [
      'values of the call',
      (h, args) => ({ context: h.context, args: { ...args, values: { count: 100 } }, apply: () => undefined }),
    ],
    [
      'file: the first path of the asset',
      (h, args) => {
        let path = 'assets/ship.png'
        const read = h.context.port.read.bind(h.context.port)
        const port = {
          ...h.context.port,
          read: () => ({ ...read(), [PRODUCT_ASSET_FILES_ID]: { [args.asset]: [path] } }),
        }
        return { context: { ...h.context, port }, args, apply: () => void (path = 'assets/copy.png') }
      },
    ],
    [
      'input: the bytes of the File stage',
      (h, args) => ({
        context: h.context,
        args,
        apply: async () => {
          const file = stage(await view(h, args.asset), 'File').component
          const value = await h.put('workbench', picture(4, 2, 9))
          const set = await h.person.submit(storeInputs().setField({ component: file, field: FILE_FIELDS.file, value }))
          expect(set.ok).toBe(true)
          await h.settled(args.asset)
        },
      }),
    ],
    [
      'stage: its name, for a call with the component ID',
      (h, args, component) => ({
        context: h.context,
        args: { ...args, stage: component },
        apply: async () => {
          values(await setStage(h.context, { asset: args.asset, stage: component, name: 'Other' }))
        },
      }),
    ],
  ]

  it.each(CHANGES)(
    'A run that changed after the question: %s',
    async (_case, change) => {
      const h = await start()
      const { component, args } = await paid(h)
      const changed = change(h, args, component)
      const first = { asset: args.asset, stage: changed.args.stage }
      const pending = await within(runStage({ ...changed.context, callLimitMs: 100 }, first), WAIT)
      expect(pending).toMatchObject({ value: { pending: true } })
      const seq = await waiting(h)
      await changed.apply()
      await answer(h, seq, 'allow')
      expect(await within(runStage(changed.context, changed.args), WAIT)).toEqual({ ok: false, text: RUN_CHANGED })
      expect(inputsOf(h, SEND_INPUT)).toEqual([])
      const again = runStage(changed.context, changed.args)
      await answer(h, await waiting(h, 1), 'allow')
      values(await within(again, WAIT))
      expect(inputsOf(h, 'agent/ask')).toHaveLength(2)
      expect(inputsOf(h, SEND_INPUT)).toHaveLength(1)
    },
    TEST_TIMEOUT,
  )

  /**
   * The context, which reads no file path of the asset until `publish`.
   */
  const noPath = (h: Harness, asset: Id) => {
    let paths: string[] = []
    const read = h.context.port.read.bind(h.context.port)
    const port = { ...h.context.port, read: () => ({ ...read(), [PRODUCT_ASSET_FILES_ID]: { [asset]: paths } }) }
    return { context: { ...h.context, port }, publish: () => void (paths = ['assets/ship.png']) }
  }

  it(
    'runs the stage when the file path of the asset appears after the question',
    async () => {
      const h = await start()
      const { asset, component, args } = await paid(h)
      const { context, publish } = noPath(h, asset)
      const call = runStage(context, args)
      const seq = await waiting(h)
      publish()
      await answer(h, seq, 'allow')
      values(await within(call, WAIT))
      expect(inputsOf(h, 'agent/ask')).toHaveLength(1)
      expect(inputsOf(h, SEND_INPUT).map(({ payload }) => payload)).toEqual([{ component, name: 'run' }])
    },
    TEST_TIMEOUT,
  )

  it(
    'sends no input when a setting changes and the file path of the asset appears after the question',
    async () => {
      const h = await start()
      const { asset, args } = await paid(h)
      const { context, publish } = noPath(h, asset)
      const call = runStage(context, args)
      const seq = await waiting(h)
      publish()
      await promptChange(h, args)
      await answer(h, seq, 'allow')
      expect(await within(call, WAIT)).toEqual({ ok: false, text: RUN_CHANGED })
      expect(inputsOf(h, SEND_INPUT)).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'sends no input when the stage costs no money after the question',
    async () => {
      const h = await start()
      const { args } = await paid(h)
      const changed = stageTypesAs(h, args, { cost: false })
      const call = runStage(changed.context, args)
      const seq = await waiting(h)
      await changed.apply()
      await answer(h, seq, 'allow')
      expect(await within(call, WAIT)).toEqual({ ok: false, text: RUN_CHANGED })
      expect(inputsOf(h, SEND_INPUT)).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'a change during the wait of one call: gives the error result and sends no update/send',
    async () => {
      const h = await start()
      const { args } = await paid(h)
      const call = runStage(h.context, args)
      const seq = await waiting(h)
      await promptChange(h, args)
      await answer(h, seq, 'allow')
      expect(await within(call, WAIT)).toEqual({ ok: false, text: RUN_CHANGED })
      expect(inputsOf(h, SEND_INPUT)).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the error result to a call that joins the send with other values, and does not change the send',
    async () => {
      const h = await start()
      const { component, args } = await paid(h)
      const sending = Promise.withResolvers<undefined>()
      const release = Promise.withResolvers<undefined>()
      // The first hold of the call is before the question, and the second is before the send.
      let holds = 0
      const holdBeforeSubmit = async () => {
        holds += 1
        if (holds === 2) {
          sending.resolve(undefined)
          await release.promise
        }
      }
      const first = runStage({ ...h.context, holdBeforeSubmit }, args)
      await answer(h, await waiting(h), 'allow')
      await within(sending.promise, WAIT)
      const joined = await within(runStage(h.context, { ...args, values: { count: 100 } }), WAIT)
      expect(joined).toEqual({ ok: false, text: RUN_CHANGED })
      release.resolve(undefined)
      values(await within(first, WAIT))
      expect(inputsOf(h, SEND_INPUT).map(({ payload }) => payload)).toEqual([{ component, name: 'run' }])
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the error result and sends no input when a setting changes while the hold keeps the send of an approved run',
    async () => {
      const h = await start()
      const { args } = await paid(h)
      const holding = Promise.withResolvers<undefined>()
      const release = Promise.withResolvers<undefined>()
      // The first hold of the call is before the question, and the second is before the send.
      let holds = 0
      const holdBeforeSubmit = async () => {
        holds += 1
        if (holds === 2) {
          holding.resolve(undefined)
          await release.promise
        }
      }
      const call = runStage({ ...h.context, holdBeforeSubmit }, args)
      await answer(h, await waiting(h), 'allow')
      await within(holding.promise, WAIT)
      await promptChange(h, args)
      release.resolve(undefined)
      expect(await within(call, WAIT)).toEqual({ ok: false, text: RUN_CHANGED })
      expect(inputsOf(h, SEND_INPUT)).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'does not use a spent approval for another call that waits for it',
    async () => {
      const h = await start()
      const { args } = await paid(h)
      values(await within(runStage({ ...h.context, callLimitMs: 100 }, args), WAIT))
      const seq = await waiting(h)
      const other = runStage(h.context, { ...args, values: { count: 100 } })
      const same = runStage(h.context, args)
      await answer(h, seq, 'allow')
      expect(await within(Promise.all([other, same]), WAIT)).toEqual([
        { ok: false, text: RUN_CHANGED },
        { ok: false, text: RUN_CHANGED },
      ])
      expect(inputsOf(h, SEND_INPUT)).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'runs no stage when another stage has the name of the approved stage',
    async () => {
      const h = await start()
      const { asset, args } = await paid(h)
      await withStage(h, asset, 'Flip')
      const call = runStage(h.context, args)
      const seq = await waiting(h)
      values(await setStage(h.context, { asset, stage: 'Generate', name: 'Old' }))
      values(await setStage(h.context, { asset, stage: 'Flip', name: 'Generate' }))
      await answer(h, seq, 'allow')
      expect(await within(call, WAIT)).toEqual({ ok: false, text: RUN_CHANGED })
      expect(inputsOf(h, SEND_INPUT)).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the refusal of the workbench for a wish that does not run',
    async () => {
      const h = await start()
      const { asset } = await h.importImage()
      await withStage(h, asset, 'Generate')
      expect(await within(runStage(h.context, { asset, stage: 'Generate' }), WAIT)).toEqual({
        ok: false,
        text: 'The workbench refused the request. - Only the running wish can ask for a package.',
      })
      expect(inputsOf(h, SEND_INPUT)).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'ends the wait for the answer when the wish session closes',
    async () => {
      const h = await start()
      const { args } = await paid(h)
      const closed = Promise.withResolvers<undefined>()
      const call = runStage({ ...h.context, whenClosed: closed.promise }, args)
      await waiting(h)
      closed.resolve(undefined)
      expect(await within(call, WAIT)).toEqual({ ok: false, text: 'The wish session is closed.' })
      expect(inputsOf(h, SEND_INPUT)).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it.each(['File', undefined])(
    'asks no question for a stage that costs no money: %s',
    async (name) => {
      const h = await start()
      const { asset } = await paid(h)
      values(await within(runStage(h.context, { asset, ...(name === undefined ? {} : { stage: name }) }), WAIT))
      expect(inputsOf(h, 'agent/ask')).toEqual([])
      expect(inputsOf(h, SEND_INPUT)).toHaveLength(1)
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
      expect(await setResult(context, { asset, width: 2, height: 2 })).toEqual({
        ok: false,
        text: 'The wish session is closed.',
      })
      expect(h.sent()).toEqual([])
    },
    TEST_TIMEOUT,
  )
})

/**
 * An image asset with a `Generate` stage of Wishem, which has the pictures `Generate 1.1` and `Generate 1.2`.
 */
const generated = async (h: Harness, seed: number) => {
  const { asset } = await h.importImage(seed)
  const component = await withStage(h, asset, GENERATE_TYPE)
  await runByPerson(h, asset, component)
  return { asset, component }
}

const referencesOf = async (h: Harness, asset: Id) =>
  (await view(h, asset)).stages.find(({ name }) => name === 'Generate')?.references

const fileOf = (h: Harness, asset: Id): string =>
  (h.construct.hub.read()[PRODUCT_ASSET_FILES_ID] as AssetFilesPart)[asset][0]

const write = (h: Harness, component: Id, name: string, value: FieldValue) =>
  h.person.submit(storeInputs().setField({ component, field: STAGE_TYPES.at(-1)?.props[name] as Id, value }))

describe('the tool setReferences', () => {
  it(
    'Two references: one store/write-fields of the wish, and readPipeline gives the two',
    async () => {
      const h = await start()
      h.batch.paint = 2
      const hero = await generated(h, 1)
      const ship = await generated(h, 2)

      const before = h.sent().length

      const result = await setReferences(h.context, {
        asset: ship.asset,
        stage: 'Generate',
        references: [
          { name: 'hero', asset: hero.asset },
          { name: 'first try', picture: 'Generate 1.2' },
        ],
      })

      expect(values(result)).toEqual({ ok: true, seq: expect.any(Number) })
      expect(
        h
          .sent()
          .slice(before)
          .map(({ type, source }) => [type, source]),
      ).toEqual([['store/write-fields', WISH]])
      const [setting] = (await referencesOf(h, ship.asset)) ?? []
      expect(setting.setting).toBe('references')
      expect(setting.items.map(({ notes, width }) => [notes, width])).toEqual([
        [{ name: 'hero', follows: await pipelineIdOf(h, hero.asset) }, 2],
        [{ name: 'first try', source: 'Generate 1.2' }, 2],
      ])
    },
    TEST_TIMEOUT,
  )

  it(
    'A loop: names references.0.asset and gives the loop, with no new input',
    async () => {
      const h = await start()
      const hero = await generated(h, 1)
      const ship = await generated(h, 2)
      values(
        await setReferences(h.context, {
          asset: ship.asset,
          stage: 'Generate',
          references: [{ name: 'hero', asset: hero.asset }],
        }),
      )
      await h.settled(ship.asset)
      const before = h.sent().length

      const result = await setReferences(h.context, {
        asset: hero.asset,
        stage: 'Generate',
        references: [{ name: 'ship', asset: ship.asset }],
      })

      const [heroFile, shipFile] = [fileOf(h, hero.asset), fileOf(h, ship.asset)]
      expect(errorOf(result)).toBe(
        `references.0.asset: The reference to ${shipFile} makes a loop: ${heroFile} → ${shipFile} → ${heroFile}.`,
      )
      expect(h.sent()).toHaveLength(before)
    },
    TEST_TIMEOUT,
  )

  it(
    'keeps an item whose asset is gone with { name, keep }',
    async () => {
      const h = await start()
      h.batch.paint = 2
      const hero = await generated(h, 1)
      const ship = await generated(h, 2)
      const toShip = (references: Parameters<typeof setReferences>[1]['references']) => ({
        asset: ship.asset,
        stage: 'Generate',
        references,
      })
      values(await setReferences(h.context, toShip([{ name: 'hero', asset: hero.asset }])))
      const [{ items: held }] = (await referencesOf(h, ship.asset)) ?? []
      expect((await h.person.submit(storeInputs('product').removeAsset(hero.asset))).ok).toBe(true)

      const args = toShip([
        { name: 'villain', keep: 'hero' },
        { name: 'first try', picture: 'Generate 1.1' },
      ])
      expect(setReferencesSchema.parse(args)).toEqual(args)
      values(await setReferences(h.context, args))

      const [{ items }] = (await referencesOf(h, ship.asset)) ?? []
      expect(items.map(({ image, notes }) => [image, notes])).toEqual([
        [held[0].image, { ...(held[0].notes as object), name: 'villain' }],
        [expect.any(String), { name: 'first try', source: 'Generate 1.1' }],
      ])
    },
    TEST_TIMEOUT,
  )

  it(
    'names the argument of each problem, and sends no input',
    async () => {
      const h = await start()
      const { asset } = await generated(h, 1)
      const before = h.sent().length
      const refused = async (args: Partial<Parameters<typeof setReferences>[1]>) =>
        errorOf(await setReferences(h.context, { asset, stage: 'Generate', references: [], ...args }))

      expect(
        await refused({
          references: [
            { name: 'a', picture: 'Generate 1.1' },
            { name: 'a', picture: 'Generate 1.1' },
          ],
        }),
      ).toBe('references.1.name: The name "a" is used two times.')
      expect(await refused({ references: [{ name: '', picture: 'Generate 1.1' }] })).toBe(
        'references.0.name: The name of a reference has 1 to 32 characters.',
      )
      expect(await refused({ references: [{ name: 'a', picture: 'Generate 9.9' }] })).toBe(
        'references.0.picture: No stage of the pipeline has the picture "Generate 9.9".',
      )
      expect(await refused({ references: [{ name: 'a' }] })).toBe(
        'references.0: The reference "a" needs one of an asset, a picture, or keep.',
      )
      expect(
        await refused({
          references: [
            { name: 'a', picture: 'Generate 1.1' },
            { name: 'x', keep: 'x' },
          ],
        }),
      ).toBe('references.1.keep: The setting has no reference "x".')
      expect(await refused({ references: [{ name: 'a', asset }] })).toBe(
        'references.0.asset: An asset cannot refer to its own result. Use a picture of this asset.',
      )
      expect(await refused({ stage: 'Paint' })).toBe('stage: The pipeline has no stage "Paint".')
      expect(await refused({ stage: 'File' })).toBe('stage: The stage type File has no reference setting.')
      expect(await refused({ setting: 'prompt' })).toBe(
        'setting: The stage type Generate has no reference setting "prompt".',
      )
      expect(h.sent()).toHaveLength(before)
      values(
        await setReferences(h.context, {
          asset,
          stage: 'Generate',
          references: [{ name: 'a', picture: 'Generate 1.1' }],
        }),
      )
      expect(
        await refused({
          references: [
            { name: 'b', keep: 'a' },
            { name: 'c', keep: 'a' },
          ],
        }),
      ).toBe('references.1.keep: The reference "a" is kept two times.')
    },
    TEST_TIMEOUT,
  )
})

describe('the question of runStage gives the price of a Generate stage', () => {
  /**
   * A call of `runStage` for a `Generate` stage with the settings, held at its question.
   */
  const asking = async (settings: Record<string, FieldValue>, extra: { values?: Record<string, string> } = {}) => {
    const h = await start()
    expect((await h.person.submit(agentInputs.wish({ wish: WISH, text: 'generate a ship' }))).ok).toBe(true)
    const { asset, component } = await generated(h, 1)
    for (const [name, value] of Object.entries(settings)) {
      expect((await write(h, component, name, value)).ok).toBe(true)
    }
    const call = runStage(h.context, { asset, stage: 'Generate', ...extra })
    const reader = h.construct.hub.attach({ id: 'asked', kind: 'output' })
    const request = await waitFor(
      reader,
      () =>
        (reader.read()[AGENT_ID] as AgentPart).wishes
          .find((entry) => entry.wish === WISH)
          ?.requests?.find(({ status }) => status === 'waiting'),
      WAIT,
    )
    const answer = async (value: ApproveAnswer) => {
      const outcome = await h.person.submit(agentInputs.approve({ wish: WISH, seq: request.seq, answer: value }))
      expect(outcome.ok).toBe(true)
    }
    const sends = () => h.sent().filter(({ type }) => type === SEND_INPUT)
    return { h, asset, component, call, request, answer, sends }
  }

  it(
    'An approved run: asks with the estimate, sends the run, and gives the pipeline',
    async () => {
      const { call, request, answer, sends, component } = await asking({ count: 4 })
      expect(request).toMatchObject({ kind: 'run', stage: 'Generate', price: 0.03 })
      await answer('allow')

      const result = values(await within(call, WAIT))

      expect(sends().map(({ payload }) => payload)).toEqual([{ component, name: 'run' }])
      expect(stage(result.pipeline as View, 'Generate').status).toBe('idle')
    },
    TEST_TIMEOUT,
  )

  it.each([
    ['a refine', { count: 4 }, { values: { refine: 'Generate 1.1', instructions: 'longer' } }, 0.32],
    ['a size with no row in the price table', { width: 96, height: 96 }, {}, 'unknown'],
    ['one small picture, at least one cent', {}, {}, 0.01],
  ])(
    'asks with the price of %s',
    async (_, settings, extra, price) => {
      const { call, request, answer } = await asking(settings, extra)

      expect(request).toMatchObject({ price })

      await answer('deny')
      await within(call, WAIT)
    },
    TEST_TIMEOUT,
  )

  it(
    'A refused run: gives the error result, and sends no run',
    async () => {
      const { call, answer, sends } = await asking({})
      await answer('deny')

      expect(await within(call, WAIT)).toEqual({ ok: false, text: NOT_APPROVED })
      expect(sends()).toEqual([])
    },
    TEST_TIMEOUT,
  )
})

describe('readPipeline gives the costs and the references', () => {
  it(
    'gives cost, spent of each stage, the references, and the price of each picture',
    async () => {
      const h = await start()
      const { asset, component } = await generated(h, 1)
      const [picture] = stage(await view(h, asset), 'Generate').runs
      const notes = { run: 1, number: 1, price: 0.08 }
      expect((await write(h, component, 'runs', [{ image: picture.image, notes }])).ok).toBe(true)
      expect((await write(h, component, 'spent', 0.4)).ok).toBe(true)
      values(
        await setReferences(h.context, {
          asset,
          stage: 'Generate',
          references: [{ name: 'try', picture: picture.image }],
        }),
      )

      const read = (await view(h, asset)) as View & { cost: number }

      expect(read.cost).toBe(0.4)
      expect(read.stages.map(({ name, spent }) => [name, spent])).toEqual([
        ['File', 0],
        ['Generate', 0.4],
      ])
      expect(stage(read, 'Generate').runs.map((item) => item.notes)).toEqual([notes])
      expect(stage(read, 'Generate').references).toMatchObject([
        { setting: 'references', items: [{ notes: { name: 'try', source: 'Generate 1.1' } }] },
      ])
    },
    TEST_TIMEOUT,
  )

  it(
    'The total: gives the cost of each line and the total of the project',
    async () => {
      const h = await start()
      const one = await generated(h, 1)
      const two = await generated(h, 2)
      expect((await write(h, one.component, 'spent', 0.4)).ok).toBe(true)
      expect((await write(h, two.component, 'spent', 1.52)).ok).toBe(true)

      const result = await readPipeline(h.context, {})

      const { assets, total } = values(result) as { assets: { cost: number }[]; total: number }
      expect(assets.map(({ cost }) => cost)).toEqual([0.4, 1.52])
      expect(total).toBeCloseTo(1.92, 10)
      expect(result.ok && result.text?.split('\n').map((line) => line.replace(/^a_.* cost: /, 'cost: '))).toEqual([
        'cost: $0.40',
        'cost: $1.52',
        'Total cost: $1.92',
      ])
    },
    TEST_TIMEOUT,
  )
})
