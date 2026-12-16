import {
  createStore,
  newPropMap,
  type Component,
  type ComponentTypeDefinition,
  type FieldValue,
  type Id,
  type ImageItem,
  type Model,
} from '@thrashplay/wishem-core'
import type { StageSidecar } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import {
  actions,
  ASSET_TYPE,
  builtInDefinitions,
  FILE_TYPE,
  GENERATE_TYPE,
  PIPELINE_TYPE,
  readPipeline,
  referenceLoop,
  type PipelineState,
  type Plan,
  type ReferenceArg,
  type StageType,
} from './index.js'

const uuid = (n: number) => `00000000-0000-4000-8000-${n.toString().padStart(12, '0')}`
const IMAGE_TYPE = `ct_${uuid(1)}`
const SOUND_TYPE = `ct_${uuid(2)}`

const HERO = `a_${uuid(10)}`
const SHIP = `a_${uuid(11)}`
const ROCK = `a_${uuid(12)}`
const BOOM = `a_${uuid(13)}`

const image = (letter: string) => `sha256-${letter.repeat(64)}`
const item = (hash: string, run = 1, number = 1): ImageItem => ({ image: hash, notes: { run, number } })

const IMAGE: ComponentTypeDefinition = {
  id: IMAGE_TYPE,
  label: 'Image',
  fields: [
    { id: `fld_${uuid(100)}`, label: 'bytes', type: 'bytes', accept: ['image/*'] },
    { id: `fld_${uuid(101)}`, label: 'width', type: 'number' },
    { id: `fld_${uuid(102)}`, label: 'height', type: 'number' },
  ],
}
const SOUND: ComponentTypeDefinition = { id: SOUND_TYPE, label: 'Sound', fields: [] }

const stageType = (componentType: Id, stage: StageSidecar, cost = false): StageType => {
  const definition = builtInDefinitions.find(({ id }) => id === componentType) as ComponentTypeDefinition
  const { props } = newPropMap(definition)
  return {
    componentType,
    label: definition.label,
    builtIn: true,
    stage,
    props,
    cost,
    code: `fnv1a64-${componentType}`,
    offered: true,
  }
}

const stageTypes: readonly StageType[] = [
  stageType(FILE_TYPE, {}),
  stageType(PIPELINE_TYPE, { state: ['pushed'] }),
  stageType(GENERATE_TYPE, { action: 'Generate', references: ['references'] }, true),
  stageType(ASSET_TYPE, { references: ['asset'] }),
]

const typeOf = (componentType: Id) => stageTypes.find((type) => type.componentType === componentType) as StageType

const stageComponent = (type: Id, id: Id, values: Readonly<Record<string, FieldValue>>): Component => ({
  id,
  type,
  enabled: true,
  fields: Object.fromEntries(Object.entries(values).map(([name, value]) => [typeOf(type).props[name], value])),
})

/**
 * The component IDs of the pipeline of the asset with the number `n`.
 */
const idsOf = (n: number) => ({
  entity: `e_${uuid(200 + n)}`,
  target: `c_${uuid(300 + n)}`,
  first: `c_${uuid(400 + n)}`,
  second: `c_${uuid(500 + n)}`,
  result: `c_${uuid(600 + n)}`,
})

const hero = idsOf(1)
const ship = idsOf(2)
const rock = idsOf(3)

interface Pipeline {
  readonly asset: Id
  readonly ids: ReturnType<typeof idsOf>
  readonly stages: readonly Component[]
  readonly output?: readonly ImageItem[]
}

/**
 * The state of real stores with a pipeline for each asset, and `apply` for a plan.
 */
const world = (pipelines: readonly Pipeline[]) => {
  const product: Model = {
    definitions: [IMAGE, SOUND],
    entities: [],
    assets: [
      ...pipelines.map(({ asset, ids }) => ({
        id: asset,
        enabled: true,
        components: [{ id: ids.target, type: IMAGE_TYPE, enabled: true, fields: {} }],
      })),
      {
        id: BOOM,
        enabled: true,
        components: [{ id: `c_${uuid(22)}`, type: SOUND_TYPE, enabled: true, fields: {} }],
      },
    ],
  }
  const workbench: Model = {
    definitions: [...builtInDefinitions],
    entities: pipelines.map(({ ids, stages, output }) => ({
      id: ids.entity,
      enabled: true,
      components: [
        ...stages,
        stageComponent(PIPELINE_TYPE, ids.result, {
          name: 'Result',
          target: ids.target,
          stages: stages.map(({ id }) => id),
          ...(output === undefined ? {} : { output }),
        }),
      ],
    })),
    assets: [],
  }
  const store = createStore({ model: workbench })
  let part = store.initial
  const state = (): PipelineState => ({
    product,
    workbench: part,
    tasks: {},
    digest: 'd1',
    files: { [HERO]: ['assets/hero.png'], [SHIP]: ['assets/ship.png'], [ROCK]: ['assets/rock.png'] },
    stageTypes,
  })
  const apply = (plan: Plan) => {
    expect(plan).toMatchObject({ ok: true })
    for (const input of (plan as Extract<Plan, { ok: true }>).inputs) {
      part = store.apply(
        part,
        { ...input, seq: 1, source: 'test' } as Parameters<typeof store.apply>[1],
        {} as Parameters<typeof store.apply>[2],
      )
    }
  }
  return { state, apply }
}

const generate = (id: Id, values: Readonly<Record<string, FieldValue>> = {}) =>
  stageComponent(GENERATE_TYPE, id, { name: 'Generate', ...values })

const HERO_RESULT = image('1')
const HERO_A = image('2')
const HERO_B = image('3')
const HERO_C = image('4')
const SHIP_RESULT = image('5')

/**
 * `hero` has the stage `Generate` with the runs 1.1, 1.2, and 3.1, and the output of run 3.
 */
const heroPipeline = (references: readonly ImageItem[] = []): Pipeline => ({
  asset: HERO,
  ids: hero,
  stages: [
    generate(hero.first, {
      runs: [item(HERO_A), item(HERO_B, 1, 2), item(HERO_C, 3, 1)],
      output: [item(HERO_C, 3, 1), item(HERO_A)],
      ...(references.length === 0 ? {} : { references }),
    }),
  ],
  output: [item(HERO_RESULT)],
})

const shipPipeline = (references: readonly ImageItem[] = []): Pipeline => ({
  asset: SHIP,
  ids: ship,
  stages: [generate(ship.first, references.length === 0 ? {} : { references })],
  output: [item(SHIP_RESULT)],
})

const follows = (hash: string, name: string, component: Id): ImageItem => ({
  image: hash,
  notes: { name, follows: component },
})

const two = () => world([heroPipeline(), shipPipeline()])

const set = (state: PipelineState, references: readonly ReferenceArg[], asset: Id = HERO, stage = 'Generate') =>
  actions.setReferences(state, { asset, stage, references }, () => `c_${uuid(900)}`)

const refusal = (problem: string) => ({ ok: false, problem })

const referencesOf = (state: PipelineState, asset: Id = HERO, stage = 'Generate') =>
  readPipeline(state, asset)
    ?.stages.find(({ name }) => name === stage)
    ?.references.find(({ setting }) => setting === 'references')?.items

describe('setReferences writes a reference setting', () => {
  it('follows the pipeline component of an asset, in one input and with no copy', () => {
    const { state, apply } = two()
    const plan = set(state(), [{ name: 'ship', asset: SHIP }])

    expect(plan).toMatchObject({ ok: true, copy: [] })
    expect((plan as Extract<Plan, { ok: true }>).inputs.map(({ type }) => type)).toEqual(['store/write-fields'])
    apply(plan)
    expect(referencesOf(state())).toEqual([follows(SHIP_RESULT, 'ship', ship.result)])
  })

  it('follows a stage of an asset with the first picture of its output', () => {
    const { state, apply } = two()
    apply(set(state(), [{ name: 'raw', asset: HERO, stage: 'Generate' }], SHIP))

    expect(referencesOf(state(), SHIP)).toEqual([follows(HERO_C, 'raw', hero.first)])
  })

  it.each([
    ['its label', 'Generate 1.2'],
    ['its hash', HERO_B],
  ])('keeps a picture of an earlier run by %s', (_, picture) => {
    const { state, apply } = two()
    apply(set(state(), [{ name: 'first try', picture }]))

    expect(referencesOf(state())).toEqual([{ image: HERO_B, notes: { name: 'first try', source: 'Generate 1.2' } }])
  })

  it('writes the first reference setting with no argument setting, and writes the named setting', () => {
    const { state } = two()

    const named = actions.setReferences(
      state(),
      { asset: HERO, stage: hero.first, setting: 'references', references: [] },
      () => '',
    )

    expect(named).toEqual(set(state(), []))
  })

  it('keeps the picture of an item whose followed component has no output', () => {
    const empty: Pipeline = { asset: ROCK, ids: rock, stages: [] }
    const { state, apply } = world([heroPipeline([follows(image('9'), 'rock', rock.result)]), empty])

    apply(set(state(), [{ name: 'stone', asset: ROCK }]))

    expect(referencesOf(state())).toEqual([follows(image('9'), 'stone', rock.result)])
  })
})

describe('the refusals of setReferences', () => {
  it('refuses a stage type with no reference setting', () => {
    const file = stageComponent(FILE_TYPE, hero.second, { name: 'File' })
    const { state } = world([{ asset: HERO, ids: hero, stages: [file] }])

    expect(set(state(), [], HERO, 'File')).toEqual(refusal('The stage type File has no reference setting.'))
  })

  it('refuses a setting that is not a reference setting', () => {
    const { state } = two()

    expect(
      actions.setReferences(state(), { asset: HERO, stage: 'Generate', setting: 'prompt', references: [] }, () => ''),
    ).toEqual(refusal('The stage type Generate has no reference setting "prompt".'))
  })

  it('refuses a stage that the pipeline does not have', () => {
    const { state } = two()

    expect(set(state(), [], HERO, 'Paint')).toEqual(refusal('The pipeline has no stage "Paint".'))
  })

  it.each([
    [
      'two references with one name',
      [
        { name: 'hero', asset: SHIP },
        { name: 'hero', picture: 'Generate 1.2' },
      ],
      'The name "hero" is used two times.',
    ],
    ['an empty name', [{ name: ' ', asset: SHIP }], 'The name of a reference has 1 to 32 characters.'],
    [
      'a name of 33 characters',
      [{ name: 'n'.repeat(33), asset: SHIP }],
      'The name of a reference has 1 to 32 characters.',
    ],
    [
      'an item with an asset and a picture',
      [{ name: 'x', asset: SHIP, picture: 'Generate 1.2' }],
      'The reference "x" needs one of an asset, a picture, or keep.',
    ],
    ['an item with none of the three', [{ name: 'x' }], 'The reference "x" needs one of an asset, a picture, or keep.'],
    [
      'an item with keep and an asset',
      [{ name: 'x', asset: SHIP, keep: 'old' }],
      'The reference "x" needs one of an asset, a picture, or keep.',
    ],
    [
      'an item with keep and a picture',
      [{ name: 'x', picture: 'Generate 1.2', keep: 'old' }],
      'The reference "x" needs one of an asset, a picture, or keep.',
    ],
    [
      'a keep with a stage',
      [{ name: 'x', keep: 'old', stage: 'Generate' }],
      'The reference "x" has a stage and no asset.',
    ],
    ['a keep that names no item', [{ name: 'x', keep: 'gone' }], 'The setting has no reference "gone".'],
    [
      'a stage with a picture',
      [{ name: 'x', picture: 'Generate 1.2', stage: 'Generate' }],
      'The reference "x" has a stage and no asset.',
    ],
    ['an asset that is not an image asset', [{ name: 'x', asset: BOOM }], `"${BOOM}" is not an image asset.`],
    [
      'a stage that the other pipeline does not have',
      [{ name: 'x', asset: SHIP, stage: 'Paint' }],
      'The pipeline of assets/ship.png has no stage "Paint".',
    ],
    [
      'the asset of the pipeline with no stage',
      [{ name: 'x', asset: HERO }],
      'An asset cannot refer to its own result. Use a picture of this asset.',
    ],
    [
      'a picture that no stage holds',
      [{ name: 'x', picture: 'Generate 9.9' }],
      'No stage of the pipeline has the picture "Generate 9.9".',
    ],
    [
      'a followed stage with no picture and no earlier item',
      [{ name: 'x', asset: SHIP, stage: 'Generate' }],
      'The reference to assets/ship.png has no picture yet.',
    ],
  ])('refuses %s with no input', (_, references, problem) => {
    const { state } = two()

    expect(set(state(), references)).toEqual(refusal(problem))
  })
})

describe('setReferences keeps an item of the setting', () => {
  const GONE = image('9')
  const EARLIER = image('8')
  const earlier: ImageItem = { image: EARLIER, notes: { name: 'first try', source: 'Generate 2 1.1' } }
  const gone = follows(GONE, 'hero', rock.result)

  /**
   * The stage `Generate` of `hero` holds an item whose asset is gone, and a picture of a stage that is removed.
   */
  const kept = () => {
    const second = generate(hero.second, { name: 'Generate 2', runs: [item(EARLIER)] })
    const first = generate(hero.first, { references: [gone, earlier] })
    const test = world([{ asset: HERO, ids: hero, stages: [first, second] }, shipPipeline()])
    test.apply(actions.removeStage(test.state(), { asset: HERO, stage: hero.second }, () => ''))
    return test
  }

  it('keeps each item with its picture and its notes, beside a new item', () => {
    const { state, apply } = kept()

    const plan = set(state(), [
      { name: 'hero', keep: 'hero' },
      { name: 'old', keep: 'first try' },
      { name: 'ship', asset: SHIP },
    ])

    expect(plan).toMatchObject({ ok: true, copy: [] })
    apply(plan)
    expect(referencesOf(state())).toEqual([
      gone,
      { image: EARLIER, notes: { name: 'old', source: 'Generate 2 1.1' } },
      follows(SHIP_RESULT, 'ship', ship.result),
    ])
  })

  it('gives an item a new name, and keeps the other notes', () => {
    const { state, apply } = kept()

    apply(set(state(), [{ name: 'villain', keep: 'hero' }]))

    expect(referencesOf(state())).toEqual([follows(GONE, 'villain', rock.result)])
  })

  it('refuses one kept item two times', () => {
    expect(
      set(kept().state(), [
        { name: 'a', keep: 'hero' },
        { name: 'b', keep: 'hero' },
      ]),
    ).toEqual(refusal('The reference "hero" is kept two times.'))
  })

  it('keeps the item of a loop from a hand edit', () => {
    const item = follows(SHIP_RESULT, 'ship', ship.result)
    const { state } = world([heroPipeline([item]), shipPipeline([follows(HERO_RESULT, 'hero', hero.result)])])

    expect(set(state(), [{ name: 'ship', keep: 'ship' }])).toMatchObject({ ok: true })
  })
})

describe('a loop of references is refused', () => {
  it('refuses a loop of two assets, with the files of the loop', () => {
    const { state } = world([heroPipeline(), shipPipeline([follows(HERO_RESULT, 'hero', hero.result)])])

    expect(set(state(), [{ name: 'ship', asset: SHIP }])).toEqual(
      refusal('The reference to assets/ship.png makes a loop: assets/hero.png → assets/ship.png → assets/hero.png.'),
    )
  })

  it('refuses a reference to a stage after this stage', () => {
    const stages = [generate(hero.first), generate(hero.second, { name: 'Generate 2', output: [item(HERO_A)] })]
    const { state } = world([{ asset: HERO, ids: hero, stages }])

    expect(set(state(), [{ name: 'later', asset: HERO, stage: 'Generate 2' }])).toEqual(
      refusal('The reference to assets/hero.png makes a loop: assets/hero.png → assets/hero.png.'),
    )
  })

  it('allows a reference to a stage before this stage', () => {
    const stages = [generate(hero.first, { output: [item(HERO_A)] }), generate(hero.second, { name: 'Generate 2' })]
    const { state } = world([{ asset: HERO, ids: hero, stages }])

    expect(set(state(), [{ name: 'raw', asset: HERO, stage: 'Generate' }], HERO, 'Generate 2')).toMatchObject({
      ok: true,
    })
  })

  it('gives the loop through three assets, and no loop for a chain', () => {
    const { state } = world([
      heroPipeline(),
      shipPipeline([follows(HERO_RESULT, 'hero', hero.result)]),
      {
        asset: ROCK,
        ids: rock,
        stages: [generate(rock.first, { references: [follows(SHIP_RESULT, 's', ship.result)] })],
      },
    ])

    expect(referenceLoop(state(), hero.first, rock.result)).toEqual([HERO, ROCK, SHIP, HERO])
    expect(referenceLoop(state(), rock.first, hero.result)).toBeUndefined()
  })
})

describe('newImageAsset with the source generate', () => {
  it('makes a pipeline with one Generate stage and no copy', () => {
    const { state, apply } = two()
    let number = 0
    const plan = actions.newImageAsset(state(), { source: 'generate' }, (kind) => {
      number += 1
      return `${{ asset: 'a', entity: 'e', component: 'c', componentType: 'ct', field: 'fld' }[kind]}_${uuid(700 + number)}`
    })

    expect(plan).toMatchObject({ ok: true, copy: [] })
    const inputs = (plan as Extract<Plan, { ok: true }>).inputs
    expect(inputs.map(({ type }) => type)).toEqual(['store/add-entity', 'product/add-asset'])
    apply({ ...(plan as Extract<Plan, { ok: true }>), inputs: inputs.slice(0, 1) })
    const added = state().workbench.entities.at(-1)
    const [stage, result] = added?.components ?? []
    expect(stage).toEqual(generate(stage.id))
    expect(result.fields[typeOf(PIPELINE_TYPE).props.stages]).toEqual([stage.id])
  })
})

describe('setReferences of the stage type Asset', () => {
  const asset = stageComponent(ASSET_TYPE, ship.first, { name: 'Asset' })
  const banner = (): ReturnType<typeof world> => world([heroPipeline(), { asset: SHIP, ids: ship, stages: [asset] }])
  const setAsset = (state: PipelineState, references: readonly ReferenceArg[]) => set(state, references, SHIP, 'Asset')

  it('follows the pipeline component of the other asset', () => {
    const { state, apply } = banner()

    apply(setAsset(state(), [{ name: 'hero', asset: HERO }]))

    const items = readPipeline(state(), SHIP)?.stages[0].references
    expect(items).toEqual([{ setting: 'asset', items: [follows(HERO_RESULT, 'hero', hero.result)] }])
  })

  it.each([
    [
      'a second item',
      [
        { name: 'hero', asset: HERO },
        { name: 'raw', asset: HERO, stage: 'Generate' },
      ],
      'The stage type Asset takes one reference.',
    ],
    [
      'an item of the kind of a picture',
      [{ name: 'own', picture: 'Generate 1.1' }],
      'The stage type Asset takes no picture of this asset.',
    ],
  ])('refuses %s', (_, references, problem) => {
    expect(setAsset(banner().state(), references)).toEqual(refusal(problem))
  })

  it('keeps its item with a new name', () => {
    const { state, apply } = banner()
    apply(setAsset(state(), [{ name: 'hero', asset: HERO }]))

    apply(setAsset(state(), [{ name: 'main', keep: 'hero' }]))

    const items = readPipeline(state(), SHIP)?.stages[0].references
    expect(items).toEqual([{ setting: 'asset', items: [follows(HERO_RESULT, 'main', hero.result)] }])
  })

  it('refuses a loop', () => {
    const { state, apply } = banner()
    apply(setAsset(state(), [{ name: 'hero', asset: HERO }]))

    expect(set(state(), [{ name: 'banner', asset: SHIP }])).toEqual(
      refusal('The reference to assets/ship.png makes a loop: assets/hero.png → assets/ship.png → assets/hero.png.'),
    )
  })
})
