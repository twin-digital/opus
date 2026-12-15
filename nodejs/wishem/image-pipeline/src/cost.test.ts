import type { Component, FieldValue, Id, Model } from '@thrashplay/wishem-core'
import { describe, expect, it } from 'vitest'
import { builtInDefinitions, GENERATE_TYPE, pipelineCost, PIPELINE_TYPE, projectCost, readPipeline } from './index.js'
import {
  createTestHub,
  fieldOf,
  GENERATE_TYPE as OTHER_PAID_TYPE,
  heroIds,
  item,
  picture,
  pipelineComponent,
  shipIds,
  stageComponent,
} from './test/hub.js'

const spentStage = (id: Id, spent?: number, type: Id = GENERATE_TYPE, values: Record<string, FieldValue> = {}) =>
  stageComponent(type, id, { name: `Stage ${id.slice(-2)}`, ...(spent === undefined ? {} : { spent }), ...values })

const result = (ids: typeof shipIds | typeof heroIds, stages: readonly Component[]) =>
  stageComponent(PIPELINE_TYPE, ids.result, {
    name: 'Result',
    target: ids.target,
    stages: stages.map(({ id }) => id),
  })

/**
 * `hero` with the costs 1.5 and 0.02, and `ship` with 0.4.
 */
const project = () => {
  const hero = [spentStage(heroIds.first, 1.5), spentStage(heroIds.second, 0.02, OTHER_PAID_TYPE)]
  const ship = [spentStage(shipIds.first, 0.4), spentStage(shipIds.second)]
  return createTestHub({
    ship: {
      stages: [...ship, result(shipIds, ship)],
      hero: { stages: [...hero, result(heroIds, hero)] },
    },
  })
}

const viewOf = (test: ReturnType<typeof createTestHub>, asset: Id = shipIds.asset) => {
  const view = test.view(asset)
  expect(view).toBeDefined()
  return view as NonNullable<typeof view>
}

describe('the totals of the asset and of the project', () => {
  it('gives the sum of the spent of the stages as the cost of a pipeline', () => {
    const test = project()

    expect(pipelineCost(viewOf(test))).toBe(0.4)
    expect(viewOf(test).cost).toBe(0.4)
    expect(viewOf(test, heroIds.asset).cost).toBeCloseTo(1.52, 10)
  })

  it('gives the sum over each pipeline as the cost of the project', () => {
    expect(projectCost(project().state())).toBeCloseTo(1.92, 10)
  })

  it('counts a pipeline whose asset is gone', async () => {
    const test = project()
    test.hub.start()

    await test.submit({ type: 'product/remove-asset', payload: { asset: heroIds.asset } })

    expect(readPipeline(test.state(), heroIds.asset)).toBeUndefined()
    expect(projectCost(test.state())).toBeCloseTo(1.92, 10)
  })

  it('keeps a total after a removal of a picture', async () => {
    const pictures = [item(picture('p1'))]
    const stages = [spentStage(shipIds.first, 0.4, GENERATE_TYPE, { runs: pictures, output: pictures })]
    const test = createTestHub({ ship: { stages: [...stages, result(shipIds, stages)] } })
    test.hub.start()

    await test.submit({
      type: 'store/write-fields',
      payload: {
        writes: ['runs', 'output'].map((name) => ({
          type: 'set-field',
          payload: { component: shipIds.first, field: fieldOf(GENERATE_TYPE, name), value: [] },
        })),
      },
    })

    expect(viewOf(test).cost).toBe(0.4)
    expect(projectCost(test.state())).toBe(0.4)
  })

  it('gives 0 with no stage that spent money', () => {
    const test = createTestHub({ ship: { stages: [pipelineComponent()] } })
    const empty: Model = { definitions: [...builtInDefinitions], entities: [], assets: [] }

    expect(viewOf(test).cost).toBe(0)
    expect(projectCost({ ...test.state(), workbench: empty })).toBe(0)
  })
})

describe('the references of a view', () => {
  it('gives the items of each reference setting with their notes', () => {
    const references = [{ image: picture('h1'), notes: { name: 'hero', follows: heroIds.result } }]
    const stages = [spentStage(shipIds.first, undefined, GENERATE_TYPE, { references })]
    const test = createTestHub({ ship: { stages: [...stages, result(shipIds, stages)] } })

    expect(viewOf(test).stages[0].references).toEqual([{ setting: 'references', items: references }])
  })

  it('gives no reference setting for a type with none', () => {
    const stages = [spentStage(shipIds.first, undefined, OTHER_PAID_TYPE)]
    const test = createTestHub({ ship: { stages: [...stages, result(shipIds, stages)] } })

    expect(viewOf(test).stages[0].references).toEqual([])
  })
})
