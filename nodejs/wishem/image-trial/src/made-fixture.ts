import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  createStore,
  type Component,
  type ComponentTypeDefinition,
  type FieldValue,
  type Id,
  type ImageItem,
  type Model,
} from '@thrashplay/wishem-core'
import type { SessionLine } from '@thrashplay/wishem-host-nodejs/session-log'
import { createHub } from '@thrashplay/wishem-hub'
import {
  builtInDefinitions,
  componentMark,
  FILE_TYPE,
  GENERATE_TYPE,
  PIPELINE_TYPE,
  stageTypesOf,
  type PipelineState,
  type StageType,
} from '@thrashplay/wishem-image-pipeline'
import { readStageFiles } from '@thrashplay/wishem-image-pipeline/node'
import { beforeAll, expect } from 'vitest'
import { madeOfSlot } from './made.js'

export const IMAGE_TYPE = 'ct_00000000-0000-4000-8000-000000000001'
export const DRAW_TYPE = 'ct_00000000-0000-4000-8000-000000000002'
export const RECOLOUR_TYPE = 'ct_00000000-0000-4000-8000-000000000003'

export const identifiers = new Map<string, string>()

/**
 * A valid ID of the store from a kind and a key. One key gives one ID.
 */
export const ident = (prefix: 'a' | 'c' | 'e' | 'fld', key: string): string => {
  const name = `${prefix}/${key}`
  if (!identifiers.has(name)) {
    identifiers.set(name, `${prefix}_00000000-0000-4000-8000-${identifiers.size.toString(16).padStart(12, '1')}`)
  }
  return identifiers.get(name) as string
}

export const hash = (letter: string) => `sha256-${letter.repeat(64)}`
export const item = (image: string): ImageItem => ({ image, notes: { run: 1, number: 1 } })

export const standardFields = (prefix: string): ComponentTypeDefinition['fields'] =>
  (
    [
      ['name', 'string'],
      ['input', 'image-list'],
      ['output', 'image-list'],
      ['runs', 'image-list'],
      ['run', 'number'],
      ['made', 'string'],
      ['taken', 'image-list'],
      ['problem', 'string'],
      ['spent', 'number'],
    ] as const
  ).map(([label, type]) => ({ id: ident('fld', `${prefix}-${label}`), label, type }))

export const wishedDefinition = (id: Id, label: string): ComponentTypeDefinition => ({
  id,
  label,
  fields: standardFields(id),
})

export const IMAGE_DEFINITION: ComponentTypeDefinition = {
  id: IMAGE_TYPE,
  label: 'Image',
  fields: [
    { id: ident('fld', 'bytes'), label: 'bytes', type: 'bytes', accept: ['image/*'] },
    { id: ident('fld', 'width'), label: 'width', type: 'number' },
    { id: ident('fld', 'height'), label: 'height', type: 'number' },
  ],
}

export const WORKBENCH_DEFINITIONS: readonly ComponentTypeDefinition[] = [
  ...builtInDefinitions,
  wishedDefinition(DRAW_TYPE, 'Draw'),
  wishedDefinition(RECOLOUR_TYPE, 'Recolour'),
]

export const sidecarOf = (type: Id): string =>
  JSON.stringify({
    componentType: type,
    props: Object.fromEntries(standardFields(type).map(({ id, label }) => [label, id])),
    stage: {},
  })

export const WISHED_FILES: Record<string, string> = {
  'Draw.script.json': sidecarOf(DRAW_TYPE),
  'Draw.ts': 'export default {}',
  'Recolour.script.json': sidecarOf(RECOLOUR_TYPE),
  'Recolour.ts': 'export default {}',
}

let stageTypes: readonly StageType[]

beforeAll(async () => {
  stageTypes = [
    ...stageTypesOf(await readStageFiles(), WORKBENCH_DEFINITIONS, true),
    ...stageTypesOf(WISHED_FILES, WORKBENCH_DEFINITIONS, false),
  ]
})

export const typeOf = (type: Id): StageType =>
  stageTypes.find(({ componentType }) => componentType === type) as StageType

export interface Spec {
  type: Id
  /**
   * The values by prop name.
   */
  values?: Record<string, FieldValue>
  enabled?: boolean
  /**
   * The hashes of the output. The input is the output of the stage before.
   */
  output?: readonly string[]
}

export interface Built {
  components: Component[]
  /**
   * The output of the pipeline.
   */
  output: readonly ImageItem[]
}

/**
 * The components of a pipeline whose stages are current: each input is the output of the stage before.
 */
export const pipelineOf = (target: Id, specs: readonly Spec[], asset: string): Built => {
  const components: Component[] = []
  let feed: readonly ImageItem[] = []
  const stageIds: Id[] = []
  const make = (type: Id, id: Id, values: Record<string, FieldValue>, enabled: boolean): Component => {
    const { props } = typeOf(type)
    const component: Component = {
      id,
      type,
      enabled,
      fields: Object.fromEntries(Object.entries(values).map(([name, value]) => [props[name], value])),
    }
    return {
      ...component,
      fields: { ...component.fields, [props.made]: componentMark(component, typeOf(type)) },
    }
  }
  for (const [index, spec] of specs.entries()) {
    const id = ident('c', `${asset}-stage-${String(index)}`)
    const enabled = spec.enabled ?? true
    const output = (spec.output ?? []).map(item)
    components.push(make(spec.type, id, { name: 'Stage', input: enabled ? feed : [], output, ...spec.values }, enabled))
    stageIds.push(id)
    if (enabled) {
      feed = output
    }
  }
  components.push(
    make(
      PIPELINE_TYPE,
      ident('c', `${asset}-result`),
      { name: 'Result', target, stages: stageIds, input: feed, output: feed },
      true,
    ),
  )
  return { components, output: feed }
}

export interface Slot {
  asset: Id
  specs: readonly Spec[]
  /**
   * The picture of the asset. Default: the output of the pipeline.
   */
  bytes?: string
}

export const stateOf = (
  slots: readonly Slot[],
  tasks: unknown = {},
): { state: PipelineState; frozen: Map<Id, string> } => {
  const frozen = new Map<Id, string>()
  const built = slots.map(({ asset, bytes, specs }) => {
    const pipeline = pipelineOf(ident('c', asset), specs, asset)
    frozen.set(asset, bytes ?? pipeline.output.at(0)?.image ?? hash('0'))
    return { asset, pipeline }
  })
  return {
    state: {
      product: {
        definitions: [IMAGE_DEFINITION],
        entities: [],
        assets: built.map(({ asset }) => ({
          id: asset,
          enabled: true,
          components: [{ id: ident('c', asset), type: IMAGE_TYPE, enabled: true, fields: {} }],
        })),
      },
      workbench: {
        definitions: [...WORKBENCH_DEFINITIONS],
        entities: built.map(({ asset, pipeline }) => ({
          id: ident('e', asset),
          enabled: true,
          components: pipeline.components,
        })),
        assets: [],
      },
      tasks,
      digest: '',
      files: {},
      stageTypes,
    },
    frozen,
  }
}

export const at = '2026-12-16T00:00:00.000Z'
export const imageCall = (picture: string): SessionLine => ({
  kind: 'image-call',
  wish: 'w',
  tool: 'put-image',
  hash: picture,
  at,
})
export const importOf = (seq: number, picture: string): SessionLine[] => [
  { kind: 'import', seq, asset: 'a', at },
  { kind: 'picture', seq, store: 'product', asset: 'a', hash: picture, by: 'page', at },
]

export const A = ident('a', 'ship')
export const B = ident('a', 'rock')

export const GEN = (output: string[], references: ImageItem[] = []): Spec => ({
  type: GENERATE_TYPE,
  output,
  values: { references },
})

export const verdict = (slots: readonly Slot[], lines: readonly SessionLine[] = [], tasks: unknown = {}, asset = A) => {
  const { state, frozen } = stateOf(slots, tasks)
  return madeOfSlot(state, lines, asset, frozen.get(asset) as string)
}

export const writeModel = async (folder: string, model: Model, definitions: readonly ComponentTypeDefinition[]) => {
  await mkdir(join(folder, 'definitions'), { recursive: true })
  await writeFile(join(folder, 'state.json'), JSON.stringify({ entities: model.entities, assets: model.assets }))
  await Promise.all(
    definitions.map((definition, index) =>
      writeFile(join(folder, 'definitions', `${String(index).padStart(3, '0')}.json`), JSON.stringify(definition)),
    ),
  )
}

/**
 * The state of a real hub with two stores, after the inputs that write the pictures of the Generate stages.
 */
export const stateOfHubSlots = async (slots: readonly Slot[]): Promise<PipelineState> => {
  const { state } = stateOf(
    slots.map((slot) => ({ ...slot, specs: slot.specs.map((spec) => ({ ...spec, output: [] })) })),
  )
  const hub = createHub({
    subsystems: [createStore({ model: state.workbench }), createStore({ id: 'product', model: state.product })],
  })
  hub.start()
  const port = hub.attach({ id: 'test', kind: 'input' })
  const reader = hub.attach({ id: 'reader', kind: 'output' })
  const result = await port.submit({
    type: 'store/write-fields',
    payload: {
      writes: stateOf(slots).state.workbench.entities.flatMap(({ components }) =>
        components.flatMap(({ id, fields }) =>
          Object.entries(fields).map(([field, value]) => ({
            type: 'set-field',
            payload: { component: id, field, value },
          })),
        ),
      ),
    },
  })
  expect(result.ok).toBe(true)
  return { ...state, workbench: reader.read().store as Model, product: reader.read().product as Model }
}

export const stateOfHub = (slot: Slot): Promise<PipelineState> => stateOfHubSlots([slot])

/**
 * Writes a copy whose slot `ship` is the result of a Generate stage that made `png`.
 * With `edited`, a stage `Recolour` that comes after Generate makes `png`.
 */
export const writeCopy = async (copy: string, png: Buffer, edited = false): Promise<string> => {
  const frozen = `sha256-${createHash('sha256').update(png).digest('hex')}`
  const real = await stateOfHub({
    asset: A,
    specs: edited ? [GEN([hash('3')]), { type: RECOLOUR_TYPE, output: [frozen] }] : [GEN([frozen])],
    bytes: frozen,
  })
  await writeModel(join(copy, 'product', 'model'), real.product, real.product.definitions)
  await writeModel(join(copy, 'workbench', 'model'), real.workbench, real.workbench.definitions)
  await mkdir(join(copy, 'product', 'model', 'assets'), { recursive: true })
  await writeFile(join(copy, 'product', 'model', 'assets', 'ship.png'), png)
  await writeFile(
    join(copy, 'product', 'model', 'asset-files.json'),
    JSON.stringify({
      files: [{ path: 'assets/ship.png', asset: A, component: ident('c', A), field: ident('fld', 'bytes') }],
    }),
  )
  await mkdir(join(copy, 'workbench', 'scripts'), { recursive: true })
  for (const [name, text] of Object.entries(WISHED_FILES)) {
    await writeFile(join(copy, 'workbench', 'scripts', name), text)
  }
  return frozen
}

export const NO_FLOOR = { tile: 8, columns: 0, rows: 0, patch: { column: 0, row: 0, size: 0 }, tiles: {}, layout: [] }

export interface CopySlot {
  name: string
  /**
   * The result is a placeholder from a File stage.
   */
  placeholder?: boolean
  png: Buffer
  /**
   * The raw pictures of the Generate stage, in the order of its runs. Each has a byte file in the workbench model folder.
   */
  raws?: Buffer[]
  width: number
  height: number
}

/**
 * Writes a copy whose slots are each the result of a Generate stage and a stage `Recolour` that changes its pixels. The
 * manifest names the slots.
 */
/**
 * The animation of two frames `enemy-a` and `enemy-a-2` that loops, for the tests of the gate files.
 */
export const ENEMY_A_ANIMATIONS = [{ name: 'enemy-a', frames: ['enemy-a', 'enemy-a-2'], loop: true, frameTicks: null }]

export const writePipelineCopy = async (
  copy: string,
  slots: readonly CopySlot[],
  layout: { animations?: readonly unknown[]; floor?: unknown } = {},
): Promise<void> => {
  const hashOf = (bytes: Uint8Array | string) => `sha256-${createHash('sha256').update(bytes).digest('hex')}`
  const entries = slots.map((slot) => ({ ...slot, asset: ident('a', slot.name), frozen: hashOf(slot.png) }))
  const real = await stateOfHubSlots(
    entries.map(({ asset, name, frozen, placeholder, raws }) => ({
      asset,
      bytes: frozen,
      specs:
        placeholder ?
          [{ type: FILE_TYPE, output: [frozen], values: { file: frozen } }]
        : [
            raws === undefined || raws.length === 0 ?
              GEN([hashOf(`generated-${name}`)])
            : {
                ...GEN([hashOf(raws[0])]),
                values: { references: [], runs: raws.map((raw) => item(hashOf(raw))) },
              },
            { type: RECOLOUR_TYPE, output: [frozen] },
          ],
    })),
  )
  await writeModel(join(copy, 'product', 'model'), real.product, real.product.definitions)
  await writeModel(join(copy, 'workbench', 'model'), real.workbench, real.workbench.definitions)
  await mkdir(join(copy, 'product', 'model', 'assets'), { recursive: true })
  await Promise.all(
    entries.map(({ name, png }) => writeFile(join(copy, 'product', 'model', 'assets', `${name}.png`), png)),
  )
  await mkdir(join(copy, 'workbench', 'model', 'bytes'), { recursive: true })
  await Promise.all(
    entries.flatMap(({ raws }) =>
      (raws ?? []).map((raw) => writeFile(join(copy, 'workbench', 'model', 'bytes', `${hashOf(raw)}.png`), raw)),
    ),
  )
  await writeFile(
    join(copy, 'product', 'model', 'asset-files.json'),
    JSON.stringify({
      files: entries.map(({ name, asset }) => ({
        path: `assets/${name}.png`,
        asset,
        component: ident('c', asset),
        field: ident('fld', 'bytes'),
      })),
    }),
  )
  await writeFile(
    join(copy, 'asset-slots.json'),
    JSON.stringify({
      slots: slots.map(({ name, width, height }) => ({ name, width, height, description: '' })),
      animations: layout.animations ?? [],
      floor: layout.floor ?? NO_FLOOR,
    }),
  )
  await mkdir(join(copy, 'workbench', 'scripts'), { recursive: true })
  for (const [name, text] of Object.entries(WISHED_FILES)) {
    await writeFile(join(copy, 'workbench', 'scripts', name), text)
  }
}
