import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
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
  ASSET_TYPE,
  builtInDefinitions,
  componentMark,
  FILE_TYPE,
  GENERATE_TYPE,
  PALETTE_CHECK_TYPE,
  PIPELINE_TYPE,
  stageTypesOf,
  type PipelineState,
  type StageType,
} from '@thrashplay/wishem-image-pipeline'
import { readStageFiles } from '@thrashplay/wishem-image-pipeline/node'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { madeInWishem, madeOfSlot } from './made.js'

const IMAGE_TYPE = 'ct_00000000-0000-4000-8000-000000000001'
const DRAW_TYPE = 'ct_00000000-0000-4000-8000-000000000002'
const RECOLOUR_TYPE = 'ct_00000000-0000-4000-8000-000000000003'

const identifiers = new Map<string, string>()

/**
 * A valid ID of the store from a kind and a key. One key gives one ID.
 */
const ident = (prefix: 'a' | 'c' | 'e' | 'fld', key: string): string => {
  const name = `${prefix}/${key}`
  if (!identifiers.has(name)) {
    identifiers.set(name, `${prefix}_00000000-0000-4000-8000-${identifiers.size.toString(16).padStart(12, '1')}`)
  }
  return identifiers.get(name) as string
}

const hash = (letter: string) => `sha256-${letter.repeat(64)}`
const item = (image: string): ImageItem => ({ image, notes: { run: 1, number: 1 } })

const standardFields = (prefix: string): ComponentTypeDefinition['fields'] =>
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

const wishedDefinition = (id: Id, label: string): ComponentTypeDefinition => ({
  id,
  label,
  fields: standardFields(id),
})

const IMAGE_DEFINITION: ComponentTypeDefinition = {
  id: IMAGE_TYPE,
  label: 'Image',
  fields: [
    { id: ident('fld', 'bytes'), label: 'bytes', type: 'bytes', accept: ['image/*'] },
    { id: ident('fld', 'width'), label: 'width', type: 'number' },
    { id: ident('fld', 'height'), label: 'height', type: 'number' },
  ],
}

const WORKBENCH_DEFINITIONS: readonly ComponentTypeDefinition[] = [
  ...builtInDefinitions,
  wishedDefinition(DRAW_TYPE, 'Draw'),
  wishedDefinition(RECOLOUR_TYPE, 'Recolour'),
]

const sidecarOf = (type: Id): string =>
  JSON.stringify({
    componentType: type,
    props: Object.fromEntries(standardFields(type).map(({ id, label }) => [label, id])),
    stage: {},
  })

const WISHED_FILES: Record<string, string> = {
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

const typeOf = (type: Id): StageType => stageTypes.find(({ componentType }) => componentType === type) as StageType

interface Spec {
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

interface Built {
  components: Component[]
  /**
   * The output of the pipeline.
   */
  output: readonly ImageItem[]
}

/**
 * The components of a pipeline whose stages are current: each input is the output of the stage before.
 */
const pipelineOf = (target: Id, specs: readonly Spec[], asset: string): Built => {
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

interface Slot {
  asset: Id
  specs: readonly Spec[]
  /**
   * The picture of the asset. Default: the output of the pipeline.
   */
  bytes?: string
}

const stateOf = (slots: readonly Slot[], tasks: unknown = {}): { state: PipelineState; frozen: Map<Id, string> } => {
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

const at = '2026-12-16T00:00:00.000Z'
const imageCall = (picture: string): SessionLine => ({
  kind: 'image-call',
  wish: 'w',
  tool: 'put-image',
  hash: picture,
  at,
})
const importOf = (seq: number, picture: string): SessionLine[] => [
  { kind: 'import', seq, asset: 'a', at },
  { kind: 'picture', seq, store: 'product', asset: 'a', hash: picture, by: 'page', at },
]

const A = ident('a', 'ship')
const B = ident('a', 'rock')

const GEN = (output: string[], references: ImageItem[] = []): Spec => ({
  type: GENERATE_TYPE,
  output,
  values: { references },
})

const verdict = (slots: readonly Slot[], lines: readonly SessionLine[] = [], tasks: unknown = {}, asset = A) => {
  const { state, frozen } = stateOf(slots, tasks)
  return madeOfSlot(state, lines, asset, frozen.get(asset) as string)
}

describe('madeOfSlot', () => {
  it('passes a Generate result', () => {
    expect(verdict([{ asset: A, specs: [GEN([hash('1')])] }])).toBe('ok')
  })

  it('fails a placeholder of a File stage with "from a file"', () => {
    expect(
      verdict([{ asset: A, specs: [{ type: FILE_TYPE, output: [hash('1')], values: { file: hash('1') } }] }]),
    ).toBe('from a file')
  })

  it('fails a wished stage that draws with an empty input with "drawn by code"', () => {
    expect(verdict([{ asset: A, specs: [{ type: DRAW_TYPE, output: [hash('1')] }] }])).toBe('drawn by code')
  })

  it('passes Generate, a wished stage that changes the pixels, and a Palette check', () => {
    const specs: Spec[] = [
      GEN([hash('1')]),
      { type: RECOLOUR_TYPE, output: [hash('2')] },
      { type: PALETTE_CHECK_TYPE, output: [hash('2')] },
    ]
    expect(verdict([{ asset: A, specs }])).toBe('ok')
  })

  it('ignores a disabled stage that draws', () => {
    const specs: Spec[] = [GEN([hash('1')]), { type: DRAW_TYPE, output: [hash('9')], enabled: false }]
    expect(verdict([{ asset: A, specs }])).toBe('ok')
  })

  it('fails with "not the result of a pipeline" for an asset with no pipeline', () => {
    expect(verdict([{ asset: A, specs: [GEN([hash('1')])] }], [], {}, B)).toBe('not the result of a pipeline')
  })

  it('fails when the frozen picture is not the result of the pipeline', () => {
    expect(verdict([{ asset: A, specs: [GEN([hash('1')])], bytes: hash('7') }])).toBe('not the result of a pipeline')
  })

  it('fails a pipeline that is not settled', () => {
    const tasks = { [ident('c', `${A}-result`)]: { status: 'working' } }
    expect(verdict([{ asset: A, specs: [GEN([hash('1')])] }], [], tasks)).toBe('not the result of a pipeline')
  })

  it('fails when no stage gives a picture', () => {
    expect(verdict([{ asset: A, specs: [GEN([])] }])).toBe('not the result of a pipeline')
  })

  describe('an Asset stage', () => {
    const follow = (asset: Id): Spec => ({
      type: ASSET_TYPE,
      output: [hash('1')],
      values: { asset: [{ image: hash('1'), notes: { follows: ident('c', `${asset}-result`) } }] },
    })

    it('passes when the followed pipeline passes', () => {
      const slots = [
        { asset: A, specs: [GEN([hash('1')])] },
        { asset: B, specs: [follow(A)] },
      ]
      expect(verdict(slots, [], {}, B)).toBe('ok')
    })

    it('gives the outcome of the followed pipeline', () => {
      const slots = [
        { asset: A, specs: [{ type: FILE_TYPE, output: [hash('1')] }] },
        { asset: B, specs: [follow(A)] },
      ]
      expect(verdict(slots, [], {}, B)).toBe('from a file')
    })

    it('fails a loop', () => {
      const slots = [
        { asset: A, specs: [follow(B)] },
        { asset: B, specs: [follow(A)] },
      ]
      expect(verdict(slots, [], {}, A)).toBe('not the result of a pipeline')
    })

    it('fails an item that follows nothing', () => {
      const specs: Spec[] = [{ type: ASSET_TYPE, output: [hash('1')] }]
      expect(verdict([{ asset: A, specs }])).toBe('not the result of a pipeline')
    })
  })

  describe('the session logs', () => {
    const specs: Spec[] = [GEN([hash('1')], [item(hash('5'))]), { type: RECOLOUR_TYPE, output: [hash('2')] }]
    const slots = [{ asset: A, specs }]

    it.each([
      ['an image-call of the frozen picture', [imageCall(hash('2'))]],
      ['an image-call of a picture of the path', [imageCall(hash('1'))]],
      ['an image-call of a reference of Generate', [imageCall(hash('5'))]],
      ['an import of the frozen picture', importOf(3, hash('2'))],
      ['an import of a picture of the path', importOf(3, hash('1'))],
      ['an import of a reference of Generate', importOf(3, hash('5'))],
    ])('give "from outside the pipeline" for %s', (_name, lines) => {
      expect(verdict(slots, lines)).toBe('from outside the pipeline')
    })

    it('give no fail for the hash of an unrelated picture', () => {
      expect(verdict(slots, [imageCall(hash('8')), ...importOf(4, hash('9'))])).toBe('ok')
    })

    it('give no fail for a picture line that no import line holds', () => {
      const lines: SessionLine[] = [{ ...importOf(5, hash('2'))[1] }]
      expect(verdict(slots, lines)).toBe('ok')
    })

    it('give the file outcome before the outside outcome', () => {
      const file: Slot[] = [{ asset: A, specs: [{ type: FILE_TYPE, output: [hash('1')] }] }]
      expect(verdict(file, [imageCall(hash('1'))])).toBe('from a file')
    })
  })
})

describe('madeInWishem', () => {
  const folders: string[] = []

  afterEach(async () => {
    await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })))
  })

  const writeModel = async (folder: string, model: Model, definitions: readonly ComponentTypeDefinition[]) => {
    await mkdir(join(folder, 'definitions'), { recursive: true })
    await writeFile(join(folder, 'state.json'), JSON.stringify({ entities: model.entities, assets: model.assets }))
    await Promise.all(
      definitions.map((definition, index) =>
        writeFile(join(folder, 'definitions', `${String(index).padStart(3, '0')}.json`), JSON.stringify(definition)),
      ),
    )
  }

  /**
   * The state of a real hub with two stores, after the inputs that write the pictures of a Generate stage.
   */
  const stateOfHub = async (slot: Slot): Promise<PipelineState> => {
    const { state } = stateOf([{ ...slot, specs: slot.specs.map((spec) => ({ ...spec, output: [] })) }])
    const hub = createHub({
      subsystems: [createStore({ model: state.workbench }), createStore({ id: 'product', model: state.product })],
    })
    hub.start()
    const port = hub.attach({ id: 'test', kind: 'input' })
    const reader = hub.attach({ id: 'reader', kind: 'output' })
    const result = await port.submit({
      type: 'store/write-fields',
      payload: {
        writes: stateOf([slot]).state.workbench.entities.flatMap(({ components }) =>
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

  it('reads the copy and gives the outcome of each slot', async () => {
    const slot: Slot = { asset: A, specs: [GEN([hash('1')])], bytes: hash('1') }
    const copy = await mkdtemp(join(tmpdir(), 'made-'))
    folders.push(copy)
    const png = Buffer.from('pretend-png')
    const frozen = `sha256-${createHash('sha256').update(png).digest('hex')}`
    // The result of the pipeline is the frozen file.
    const real = await stateOfHub({ asset: A, specs: [GEN([frozen])], bytes: frozen })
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

    expect((await madeInWishem(copy, ['ship'])).get('ship')).toBe('ok')

    await mkdir(join(copy, '.wishem', 'sessions'), { recursive: true })
    await writeFile(
      join(copy, '.wishem', 'sessions', 's.jsonl'),
      `${JSON.stringify({ kind: 'session-start', session: 's', at, version: 1 })}\n${JSON.stringify(imageCall(frozen))}\n`,
    )
    expect((await madeInWishem(copy, ['ship'])).get('ship')).toBe('from outside the pipeline')
  })

  it('gives "not the result of a pipeline" for a slot with no asset', async () => {
    const copy = await mkdtemp(join(tmpdir(), 'made-'))
    folders.push(copy)
    const { state } = stateOf([{ asset: A, specs: [GEN([hash('1')])] }])
    await writeModel(join(copy, 'product', 'model'), state.product, state.product.definitions)
    await writeModel(join(copy, 'workbench', 'model'), state.workbench, state.workbench.definitions)
    await mkdir(join(copy, 'product', 'model', 'assets'), { recursive: true })
    await writeFile(join(copy, 'product', 'model', 'assets', 'ship.png'), 'x')
    expect((await madeInWishem(copy, ['ship'])).get('ship')).toBe('not the result of a pipeline')
  })
})
