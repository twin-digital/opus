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
  PIPELINE_TYPE,
  readPipeline as readState,
  RECONCILER_SOURCE,
  type PipelineView,
  type StageType,
} from '@thrashplay/wishem-image-pipeline'
import {
  attachPipelineHistory,
  readStageFiles,
  stagesFolder,
  type PipelineHistory,
} from '@thrashplay/wishem-image-pipeline/node'
import { PIPELINE_FIELDS } from '@thrashplay/wishem-image-pipeline/ids'
import { propsMark } from '@thrashplay/wishem-image-pipeline/mark'
import { STANDARD_FIELDS, type StandardName } from '@thrashplay/wishem-image-pipeline/stage-types'
import { codeHash, parseScriptSidecar, SEND_INPUT, type PropValue, type StageSidecar } from '@thrashplay/wishem-scripts'
import { png } from '@thrashplay/wishem-scripts/png'
import { afterEach, describe, expect, it } from 'vitest'
import { createScriptedAdapter } from '../adapters/scripted.js'
import { createChangeList } from '../changes/change-list.js'
import { attachAgent } from '../runner/attach.js'
import { toolContext, waitFor } from '../test-support.js'
import { startToolServer } from '../tool-server.js'
import { newWishId } from '../wish-id.js'
import { AGENT_ID } from '../wishes/ids.js'
import { agentInputs, createWishList, type AgentPart } from '../wishes/wish-list.js'
import { newId } from './new-id.js'
import { addStage, readPipeline, selectOutput, setResult } from './pipeline.js'
import {
  collectGarbage,
  listPipelineStates,
  promotePicture,
  removePictures,
  restorePipelineState,
} from './pipeline-history.js'
import type { ToolContext, ToolResult } from './types.js'

const IMAGE = 'ct_aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa'
const BYTES = 'fld_aaaaaaaa-2222-4222-8222-aaaaaaaaaaaa'
const WIDTH = 'fld_aaaaaaaa-3333-4333-8333-aaaaaaaaaaaa'
const HEIGHT = 'fld_aaaaaaaa-4444-4444-8444-aaaaaaaaaaaa'
const FLIP = 'ct_f0000000-1111-4111-8111-111111111111'
const AXIS = 'fld_f0000000-2222-4222-8222-222222222222'
const PAINT = 'ct_f0000000-3333-4333-8333-333333333333'
const COLOR = 'fld_f0000000-4444-4444-8444-444444444444'
const DIGEST = 'digest-1'
const WISH = 'wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'
const TEST_RESULT = 'test/result'
const NO_HASH = `sha256-${'0'.repeat(64)}`

// Expected time of one test: 2 s.
const TEST_TIMEOUT = 60_000
const WAIT = 10_000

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

const builtInType = async (name: 'File' | 'Pipeline', componentType: Id): Promise<StageType> => {
  const file = `${name}.script.json`
  const sidecar = parseScriptSidecar(file, JSON.parse(await readFile(join(stagesFolder, file), 'utf8')))
  const stage = sidecar.stage as StageSidecar
  const code = codeHash(await readStageFiles(), name)
  return { componentType, label: name, builtIn: true, stage, props: sidecar.props, cost: false, code, offered: true }
}

const STAGE_TYPES: readonly StageType[] = [
  await builtInType('File', FILE_TYPE),
  await builtInType('Pipeline', PIPELINE_TYPE),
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
    stage: {},
    props: { ...paint.standard, color: COLOR },
    cost: false,
    code: 'fnv1a64-00000000000000a1',
    offered: true,
  },
]

const typeOf = (componentType: Id): StageType =>
  STAGE_TYPES.find((type) => type.componentType === componentType) as StageType

const componentOf = (model: Model, id: Id): Component | undefined =>
  model.entities.flatMap((entity) => entity.components).find((component) => component.id === id)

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
    return { ...part, [id]: { ...held, status: 'idle', error: null } }
  },
}

const fakeUpdate: ModelSubsystem<{ digest: string }> = {
  id: 'update',
  inputs: [],
  initial: { digest: DIGEST },
  apply: (part) => part,
}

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
  history: PipelineHistory
  folder: string
  sent: () => { type: string; payload: unknown; source: string }[]
  /**
   * Makes `sent` give only the inputs of the wish after this call.
   */
  mark: () => void
  /**
   * Waits until the pipeline of the asset is settled and the history wrote its state.
   */
  settled: (asset: Id) => Promise<void>
  /**
   * Waits until the pipeline is settled and the view of it agrees with the check.
   */
  until: (asset: Id, done: (view: PipelineView) => boolean) => Promise<void>
  importImage: (seed?: number) => Promise<{ asset: Id; hash: string }>
  /**
   * Runs a stage with the input of a person, and waits for the pipeline.
   */
  run: (asset: Id, component: Id) => Promise<void>
  /**
   * The number of pictures of each run of Paint.
   */
  batch: { paint: number }
  /**
   * Closes the history, and gives a new one that reads the file of the folder.
   */
  reattach: () => Promise<PipelineHistory>
  closeHistory: () => Promise<void>
}

let cleanups: (() => unknown)[] = []

afterEach(async () => {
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
  const root = await mkdtemp(join(tmpdir(), 'wishem-pipeline-history-'))
  cleanups.push(() => rm(root, { recursive: true, force: true }))
  await modelFolder(join(root, 'wb'), [...builtInDefinitions, flip.definition, paint.definition])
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
  const batch = { paint: 1 }
  const runnerPort = hub.attach({ id: 'runner', kind: 'input' })
  const folder = join(root, 'wb')

  const read = async (hash: string) => (await bytes.workbench.read(hash)) ?? (await bytes.product.read(hash))
  const keep = async (target: 'workbench' | 'product', data: Uint8Array): Promise<string> => {
    const result = await bytes[target].put(data)
    if (!result.ok) {
      throw new Error(result.reason)
    }
    return result.hash
  }

  let runs = 0
  const answer = async (id: Id) => {
    const current = hub.read()
    const component = componentOf(current.store as Model, id) as Component
    const entry = (current[TASKS_ID] as Record<Id, Entry>)[id]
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
        images.push(await keep('workbench', png.encode({ ...source, data: source.data.slice().reverse() })))
      }
    } else if (component.type === PAINT) {
      // The pictures of Paint stay in the workbench byte storage only.
      for (let count = 0; count < batch.paint; count += 1) {
        images.push(await keep('workbench', picture(2, 2, (runs += 1) + 100)))
      }
    } else {
      const { width, height, pick } = entry.props
      const chosen = input.find(({ image }) => image === pick) ?? input.at(0)
      const sized = typeof width === 'number' && typeof height === 'number'
      const result =
        sized ? await keep('workbench', chosen === undefined ? blank(width, height) : picture(width, height, 7))
        : chosen === undefined ? await keep('workbench', blank(32, 32))
        : chosen.image
      await bytes.product.put((await read(result)) as Uint8Array)
      images.push(result)
      writes.pushed = result
      const target = component.fields[props.target] as Id
      const held = (current.product as Model).assets
        .flatMap((asset) => asset.components)
        .find(({ id: held }) => held === target) as Component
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
    Object.assign(writes, { output, runs: [...previous, ...output], run, made: propsMark(entry.props, type) })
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
      const done: Promise<void> = answer(id).finally(() => answering.delete(done))
      answering.add(done)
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

  let attached = 0
  const attach = () =>
    attachPipelineHistory({
      reader: hub.attach({ id: `history-${String((attached += 1))}`, kind: 'output' }),
      folder,
      stageTypes: () => STAGE_TYPES,
      ensure: (hash) => bytes.workbench.ensure(hash),
      log: () => undefined,
    })
  let history = attach()
  const closeHistory = async () => {
    history.close()
    await history.idle()
  }
  cleanups.push(closeHistory)

  const context: ToolContext = {
    ...toolContext(hub),
    port: hub.attach({ id: WISH, kind: 'input' }),
    wish: WISH,
    bytes,
    byteIndexes: { workbench: 'bytes', product: 'product-bytes' },
    stageTypes: () => STAGE_TYPES,
    history,
  }
  const reader = hub.attach({ id: 'test-reader', kind: 'output' })

  const until = async (asset: Id, done: (view: NonNullable<ReturnType<typeof readState>>) => boolean) => {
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
        return view !== undefined && view.settled && done(view) ? true : undefined
      },
      WAIT,
    )
    await history.idle()
  }
  const settled = (asset: Id) => until(asset, () => true)

  const person = hub.attach({ id: 'page', kind: 'input' })
  const importImage: Harness['importImage'] = async (seed = 1) => {
    const hash = await keep('product', picture(4, 2, seed))
    const asset = newId('a')
    const added = await person.submit(
      storeInputs('product').addAsset({
        id: asset,
        components: [{ id: newId('c'), type: IMAGE, fields: { [BYTES]: hash } }],
      }),
    )
    expect(added.ok).toBe(true)
    await settled(asset)
    await waitFor(
      reader,
      () => (reader.read()[PRODUCT_ASSET_FILES_ID] as AssetFilesPart | undefined)?.[asset]?.[0],
      WAIT,
    )
    return { asset, hash }
  }

  let marked = 0
  const ofWish = () =>
    hub
      .record()
      .filter((input) => input.source === WISH)
      .map(({ type, payload, source }) => ({ type, payload, source }))
  const harness: Harness = {
    construct,
    context,
    folder,
    get history() {
      return history
    },
    sent: () => ofWish().slice(marked),
    mark: () => {
      marked = ofWish().length
    },
    settled,
    until,
    importImage,
    run: async (asset, component) => {
      const outcome = await person.submit({ type: SEND_INPUT, payload: { component, name: 'run' } })
      expect(outcome.ok).toBe(true)
      await settled(asset)
    },
    batch,
    closeHistory,
    reattach: async () => {
      await closeHistory()
      history = attach()
      cleanups.push(closeHistory)
      Object.assign(context, { history })
      await history.idle()
      return history
    },
  }
  return harness
}

const values = (result: ToolResult): Record<string, unknown> => {
  if (!result.ok) {
    throw new Error(result.text)
  }
  return result.value
}

const errorOf = (result: ToolResult): string => (result.ok ? 'no error' : result.text)

interface Listed {
  key: string
  current: boolean
  active?: string
  missing?: true
  changes: string[]
}

interface Picture {
  label?: string
  image: string
  notes: Record<string, unknown>
}

interface View {
  asset: Id
  active?: string
  size: { width?: number; height?: number }
  stages: { component: Id; name: string; runs: Picture[]; output: Picture[] }[]
}

const view = async (h: Harness, asset: Id): Promise<View> =>
  values(await readPipeline(h.context, { asset })) as unknown as View

const names = (pipeline: View): string[] => pipeline.stages.map((stage) => stage.name)

const states = async (h: Harness, asset: Id): Promise<Listed[]> =>
  (values(await listPipelineStates(h.context, { asset })) as { states: Listed[] }).states

/**
 * An image asset with a Flip stage and a size: three states, newest first.
 */
const withThreeStates = async (h: Harness) => {
  const { asset, hash } = await h.importImage()
  expect((await addStage(h.context, { asset, type: 'Flip' })).ok).toBe(true)
  await h.settled(asset)
  expect((await setResult(h.context, { asset, width: 3, height: 3 })).ok).toBe(true)
  await h.settled(asset)
  return { asset, hash }
}

interface Painted {
  asset: Id
  paint: Id
  /**
   * A picture that is picked.
   */
  picked: string
  /**
   * Two pictures that nothing needs: never active, not in the output, in no state. The garbage can hold more pictures.
   */
  spare: string[]
  /**
   * The picture of the output.
   */
  last: string
}

const paintOf = async (h: Harness, asset: Id) => {
  const stage = (await view(h, asset)).stages.find((item) => item.name === 'Paint')
  return {
    runs: stage?.runs ?? [],
    output: (stage?.output ?? []).map(({ label }) => label as string),
  }
}

const labelsOf = async (h: Harness, asset: Id): Promise<string[]> =>
  (await paintOf(h, asset)).runs.map(({ label }) => label as string)

/**
 * A Paint stage with a run of three pictures, then a run of one. The history holds only the state now.
 */
const withPaint = async (h: Harness): Promise<Painted> => {
  const { asset } = await h.importImage()
  const added = values(await addStage(h.context, { asset, type: 'Paint' }))
  await h.settled(asset)
  h.batch.paint = 3
  await h.run(asset, added.component as Id)
  const [picked, ...spare] = (await paintOf(h, asset)).output
  expect(spare).toHaveLength(2)
  // The reconciler marks the active picture as picked, with no run of the stage.
  await h.until(asset, ({ stages }) => {
    const found = stages.find(({ name }) => name === 'Paint')
    return found?.runs.find(({ label }) => label === picked)?.notes.picked === true
  })
  h.batch.paint = 1
  await h.run(asset, added.component as Id)
  await h.closeHistory()
  await rm(join(h.folder, '.wishem', 'pipeline-history.json'), { force: true })
  await h.reattach()
  const [last] = (await paintOf(h, asset)).output
  return { asset, paint: added.component as Id, picked, spare, last }
}

describe('listPipelineStates', () => {
  it(
    'gives the states of the asset, newest first, with the current one and the changes',
    async () => {
      const h = await start()
      const { asset } = await withThreeStates(h)
      h.mark()
      const listed = await states(h, asset)
      expect(listed).toHaveLength(3)
      expect(listed.map((state) => state.current)).toEqual([true, false, false])
      expect(listed[0].active).toBe((await view(h, asset)).active)
      expect(listed[1].changes).toContain('Flip added')
      expect(h.sent()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'gives an error that names the argument asset for an asset with no picture',
    async () => {
      const h = await start()
      expect(errorOf(await listPipelineStates(h.context, { asset: 'a_none' }))).toBe('asset: The asset has no picture.')
    },
    TEST_TIMEOUT,
  )

  it(
    'gives an error when the tool context has no history',
    async () => {
      const h = await start()
      const { asset } = await h.importImage()
      const { history: _history, ...rest } = h.context
      expect(errorOf(await listPipelineStates(rest, { asset }))).toBe('The workbench keeps no history of the states.')
    },
    TEST_TIMEOUT,
  )
})

describe('restorePipelineState', () => {
  it(
    'A restore by the agent: the picture, the stages, and the size are those of the state, and each input has the source of the wish',
    async () => {
      const h = await start()
      const { asset, hash } = await withThreeStates(h)
      const before = await view(h, asset)
      h.mark()
      expect(names(before)).toEqual(['File', 'Flip'])
      expect(before.size).toEqual({ width: 3, height: 3 })
      const listed = await states(h, asset)
      const second = listed[1]
      const third = listed[2]
      expect(second.active).not.toBe(before.active)
      const result = await restorePipelineState(h.context, { asset, state: third.key })
      expect(values(result)).toMatchObject({ ok: true, seq: expect.any(Number) })
      await h.settled(asset)
      const after = await view(h, asset)
      expect(after.active).toBe(hash)
      expect(names(after)).toEqual(['File'])
      expect(after.size).toEqual({})
      const sent = h.sent()
      expect(sent.length).toBeGreaterThan(1)
      expect(sent.every((input) => input.source === WISH)).toBe(true)
      expect(sent[0]).toMatchObject({
        type: 'store/set-field',
        payload: { field: PIPELINE_FIELDS.hold, value: true },
      })
      expect(sent.at(-1)?.type).toBe('store/write-fields')
      const restored = await restorePipelineState(h.context, { asset, state: second.key })
      expect(restored.ok).toBe(true)
      await h.settled(asset)
      const again = await view(h, asset)
      expect(again.active).toBe(second.active)
      expect(names(again)).toEqual(['File', 'Flip'])
      expect(again.size).toEqual({})
    },
    TEST_TIMEOUT,
  )

  it(
    'A key that is not in the list: the error names the argument state and sends no input',
    async () => {
      const h = await start()
      const { asset } = await withThreeStates(h)
      h.mark()
      expect(errorOf(await restorePipelineState(h.context, { asset, state: 'fnv1a64-0000000000000000' }))).toBe(
        'state: This key is not a state of the asset. Call listPipelineStates.',
      )
      expect(h.sent()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'The current state: the error names the argument state and sends no input',
    async () => {
      const h = await start()
      const { asset } = await withThreeStates(h)
      const [current] = await states(h, asset)
      h.mark()
      expect(errorOf(await restorePipelineState(h.context, { asset, state: current.key }))).toBe(
        'state: This state is the state now.',
      )
      expect(h.sent()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'A state with missing bytes: the error names the argument state and sends no input',
    async () => {
      const h = await start()
      const { asset } = await withThreeStates(h)
      const [newest, older] = h.history.list(asset)
      await h.closeHistory()
      const file = join(h.folder, '.wishem', 'pipeline-history.json')
      const stored = JSON.parse(await readFile(file, 'utf8')) as { assets: Record<Id, unknown[]> }
      stored.assets[asset] = [newest, { ...older, key: 'fnv1a64-0000000000000bad', active: NO_HASH }]
      await writeFile(file, JSON.stringify(stored))
      await h.reattach()
      const listed = await states(h, asset)
      const gone = listed.find((state) => state.key === 'fnv1a64-0000000000000bad')
      expect(gone?.missing).toBe(true)
      h.mark()
      expect(errorOf(await restorePipelineState(h.context, { asset, state: gone?.key as string }))).toBe(
        'state: The bytes of this state are missing.',
      )
      expect(h.sent()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'The host of the tools ensures the bytes in both storages, and an error names the hash when no storage has them',
    async () => {
      const h = await start()
      const { asset } = await withThreeStates(h)
      const third = (await states(h, asset))[2]
      const { workbench, product } = h.context.bytes
      const calls: string[] = []
      const spy = (name: string, storage: typeof workbench, found: boolean) =>
        ({
          ...storage,
          ensure: async (hash: string) => {
            calls.push(`${name}:${hash}`)
            return found ? await storage?.ensure?.(hash) : undefined
          },
        }) as typeof workbench
      const both = {
        ...h.context,
        bytes: { workbench: spy('workbench', workbench, true), product: spy('product', product, true) },
      }
      expect((await restorePipelineState(both, { asset, state: third.key })).ok).toBe(true)
      await h.settled(asset)
      expect(calls.some((call) => call.startsWith('workbench:'))).toBe(true)
      expect(calls.some((call) => call.startsWith('product:'))).toBe(true)

      calls.length = 0
      const none = {
        ...h.context,
        bytes: { workbench: spy('workbench', workbench, false), product: spy('product', product, false) },
      }
      const second = (await states(h, asset))[1]
      h.mark()
      expect(errorOf(await restorePipelineState(none, { asset, state: second.key }))).toMatch(
        /^state: No byte storage has bytes for sha256-[0-9a-f]{64}\.$/,
      )
      expect(calls.length).toBeGreaterThan(0)
      expect(h.sent()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'gives an error when the tool context has no history',
    async () => {
      const h = await start()
      const { asset } = await h.importImage()
      const { history: _history, ...rest } = h.context
      expect(errorOf(await restorePipelineState(rest, { asset, state: 'fnv1a64-0000000000000000' }))).toBe(
        'The workbench keeps no history of the states.',
      )
    },
    TEST_TIMEOUT,
  )
})

/**
 * Runs a wish of the agent with the calls, waits for it, and sends a plain `agent/undo`.
 */
const wishAndUndo = async (h: Harness, calls: { tool: string; arguments: Record<string, unknown> }[]) => {
  const { hub } = h.construct
  const server = await startToolServer({
    hub,
    folders: {},
    bytes: { workbench: h.construct.bytes.store, product: h.construct.bytes.product },
    stageTypes: () => STAGE_TYPES,
    history: h.history,
  })
  cleanups.push(() => server.close())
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
  expect((await page.submit(agentInputs.wish({ wish, text: 'go back' }))).ok).toBe(true)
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

describe('the undo of a restore', () => {
  it(
    'The undo of the wish: the pipeline and the picture are those from before the wish',
    async () => {
      const h = await start()
      const { asset } = await withThreeStates(h)
      const before = await view(h, asset)
      const target = (await states(h, asset))[2]
      const { wish, undo } = await wishAndUndo(h, [
        { tool: 'restorePipelineState', arguments: { asset, state: target.key } },
      ])
      await h.settled(asset)
      const restored = await view(h, asset)
      expect(names(restored)).toEqual(['File'])
      expect(restored.active).toBe(target.active)
      expect(await undo()).toMatchObject({ status: 'done', wish })
      await h.settled(asset)
      const after = await view(h, asset)
      expect(names(after)).toEqual(names(before))
      expect(after.size).toEqual(before.size)
      expect(after.active).toBe(before.active)
    },
    TEST_TIMEOUT,
  )
})

describe('collectGarbage', () => {
  it(
    'A dry run: gives the count and the labels, removed false, and sends no input',
    async () => {
      const h = await start()
      const { asset, spare } = await withPaint(h)
      h.mark()
      const result = values(await collectGarbage(h.context, { asset }))
      expect(result).toEqual({
        count: expect.any(Number),
        pictures: expect.arrayContaining(spare.map((label) => ({ stage: 'Paint', label }))),
        entities: 0,
        removed: false,
      })
      expect(result.count).toBe((result.pictures as unknown[]).length)
      expect(values(await collectGarbage(h.context, {}))).toMatchObject({ count: result.count, removed: false })
      expect(values(await collectGarbage(h.context, { asset, confirm: false }))).toMatchObject({ removed: false })
      expect(h.sent()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'A confirmed collect: removes the pictures with one input of the wish, and gives the seq',
    async () => {
      const h = await start()
      const { asset, spare } = await withPaint(h)
      const before = await labelsOf(h, asset)
      const planned = values(await collectGarbage(h.context, { asset })) as {
        count: number
        pictures: { label: string }[]
      }
      h.mark()
      const result = values(await collectGarbage(h.context, { asset, confirm: true }))
      expect(result).toEqual({ count: planned.count, entities: 0, removed: true, seq: expect.any(Number) })
      const gone = planned.pictures.map(({ label }) => label)
      expect(gone).toEqual(expect.arrayContaining(spare))
      expect(await labelsOf(h, asset)).toEqual(before.filter((label) => !gone.includes(label)))
      const sent = h.sent()
      expect(sent).toHaveLength(1)
      expect(sent[0]).toMatchObject({ type: 'store/write-fields', source: WISH })
      expect(values(await collectGarbage(h.context, { asset }))).toMatchObject({ count: 0, removed: false })
    },
    TEST_TIMEOUT,
  )

  it(
    'A confirmed collect with nothing to remove: sends no input',
    async () => {
      const h = await start()
      const { asset } = await h.importImage()
      h.mark()
      expect(values(await collectGarbage(h.context, { asset, confirm: true }))).toMatchObject({
        count: 0,
        removed: false,
      })
      expect(h.sent()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'An asset with no picture: the error names the argument asset',
    async () => {
      const h = await start()
      expect(errorOf(await collectGarbage(h.context, { asset: 'a_none', confirm: true }))).toBe(
        'asset: The asset has no picture.',
      )
    },
    TEST_TIMEOUT,
  )
})

describe('removePictures', () => {
  it(
    'A picked picture with no force: the error names pictures.0, and no input is sent',
    async () => {
      const h = await start()
      const { asset, picked, spare } = await withPaint(h)
      h.mark()
      expect(errorOf(await removePictures(h.context, { asset, stage: 'Paint', pictures: [picked] }))).toBe(
        `pictures.0: The picture ${picked} is picked. Give force to remove it.`,
      )
      expect(errorOf(await removePictures(h.context, { asset, stage: 'Paint', pictures: [spare[0], picked] }))).toBe(
        `pictures.1: The picture ${picked} is picked. Give force to remove it.`,
      )
      expect(h.sent()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'A picture that is not in the stage: the error names pictures.0',
    async () => {
      const h = await start()
      const { asset } = await withPaint(h)
      expect(errorOf(await removePictures(h.context, { asset, stage: 'Paint', pictures: ['Paint 99.9'] }))).toBe(
        'pictures.0: The stage Paint has no picture "Paint 99.9".',
      )
    },
    TEST_TIMEOUT,
  )

  it(
    'A picture of the output: the error names pictures.0',
    async () => {
      const h = await start()
      const { asset, last } = await withPaint(h)
      expect(errorOf(await removePictures(h.context, { asset, stage: 'Paint', pictures: [last] }))).toBe(
        `pictures.0: The picture ${last} is in the output.`,
      )
    },
    TEST_TIMEOUT,
  )

  it(
    'A picture that nothing needs, and a picked picture with force: one input of the wish removes each',
    async () => {
      const h = await start()
      const { asset, picked, spare } = await withPaint(h)
      const before = await labelsOf(h, asset)
      h.mark()
      const removed = values(await removePictures(h.context, { asset, stage: 'Paint', pictures: [spare[0]] }))
      expect(removed).toMatchObject({ ok: true, seq: expect.any(Number) })
      const forced = await removePictures(h.context, { asset, stage: 'Paint', pictures: [picked], force: true })
      expect(forced.ok).toBe(true)
      expect(await labelsOf(h, asset)).toEqual(before.filter((label) => label !== spare[0] && label !== picked))
      expect(h.sent().map(({ type, source }) => [type, source])).toEqual([
        ['store/write-fields', WISH],
        ['store/write-fields', WISH],
      ])
    },
    TEST_TIMEOUT,
  )
})

describe('promotePicture', () => {
  it(
    'Makes an image asset of the picture, with the bytes in the product byte storage',
    async () => {
      const h = await start()
      const { asset, spare } = await withPaint(h)
      const stage = (await view(h, asset)).stages.find((item) => item.name === 'Paint')
      const hash = stage?.runs.find(({ label }) => label === spare[0])?.image as string
      expect(await h.construct.bytes.product.read(hash)).toBeUndefined()
      h.mark()
      const result = values(
        await promotePicture(h.context, { asset, stage: 'Paint', picture: spare[0], name: 'Spare' }),
      )
      expect(result).toMatchObject({ ok: true, asset: expect.any(String) })
      await h.settled(result.asset as Id)
      const product = h.construct.hub.read().product as Model
      expect(product.assets).toHaveLength(2)
      const made = product.assets.find((item) => item.id === result.asset)
      expect(made?.components[0].fields[BYTES]).toBe(hash)
      expect(await h.construct.bytes.product.read(hash)).toBeDefined()
      expect(h.sent().length).toBeGreaterThan(0)
      expect(h.sent().every((input) => input.source === WISH)).toBe(true)
    },
    TEST_TIMEOUT,
  )

  it(
    'A picture that the stage does not have: the error names the argument picture',
    async () => {
      const h = await start()
      const { asset } = await withPaint(h)
      h.mark()
      expect(errorOf(await promotePicture(h.context, { asset, stage: 'Paint', picture: 'Paint 99.9' }))).toBe(
        'picture: The stage Paint has no picture "Paint 99.9".',
      )
      expect(h.sent()).toEqual([])
    },
    TEST_TIMEOUT,
  )
})

describe('A history that is not loaded', () => {
  const slow = (h: Harness) => {
    const calls: string[] = []
    let open: () => void = () => undefined
    const gate = new Promise<void>((resolve) => {
      open = resolve
    })
    const history: PipelineHistory = {
      ...h.history,
      ready: () => gate,
      hashes: (held) => {
        calls.push(held)
        return h.history.hashes(held)
      },
    }
    return { context: { ...h.context, history }, calls, open }
  }

  it(
    'collectGarbage reads the hashes after the history is loaded',
    async () => {
      const h = await start()
      const { asset } = await withPaint(h)
      const slowed = slow(h)
      const pending = collectGarbage(slowed.context, { asset })
      expect(slowed.calls).toEqual([])
      slowed.open()
      expect((await pending).ok).toBe(true)
      expect(slowed.calls.length).toBeGreaterThan(0)
    },
    TEST_TIMEOUT,
  )

  it(
    'removePictures reads the hashes after the history is loaded',
    async () => {
      const h = await start()
      const { asset, spare } = await withPaint(h)
      const slowed = slow(h)
      const pending = removePictures(slowed.context, { asset, stage: 'Paint', pictures: [spare[0]] })
      expect(slowed.calls).toEqual([])
      slowed.open()
      expect((await pending).ok).toBe(true)
      expect(slowed.calls.length).toBeGreaterThan(0)
    },
    TEST_TIMEOUT,
  )
})

describe('selectOutput and the picked note', () => {
  it(
    'A picture that selectOutput picks is not garbage',
    async () => {
      const h = await start()
      const { asset, spare } = await withPaint(h)
      expect(values(await collectGarbage(h.context, { asset })).pictures).toEqual(
        expect.arrayContaining(spare.map((label) => ({ stage: 'Paint', label }))),
      )
      const picked = await selectOutput(h.context, { asset, stage: 'Paint', pictures: [spare[0]] })
      expect(picked.ok).toBe(true)
      await h.settled(asset)
      const dry = values(await collectGarbage(h.context, { asset })) as { pictures: { label: string }[] }
      expect(dry.pictures.map(({ label }) => label)).not.toContain(spare[0])
    },
    TEST_TIMEOUT,
  )
})
