import type { Component, FieldValue, Id, ImageItem } from '@thrashplay/wishem-core'
import { describe, expect, it } from 'vitest'
import { garbagePlan } from './garbage.js'
import { PIPELINE_TYPE } from './ids.js'
import type { PipelineState } from './read.js'
import {
  createTestHub,
  FLIP_TYPE,
  GENERATE_TYPE,
  heroIds,
  OVERLAY_TYPE,
  picture,
  pipelineComponent,
  shipIds,
  stageComponent,
  uid,
} from './test/hub.js'

const { first, second, result } = shipIds

const numbered = (name: string, run: number, number: number, notes: Record<string, string | number | boolean> = {}) =>
  ({ image: picture(name), notes: { run, number, ...notes } }) satisfies ImageItem

const plain = (name: string, number: number, notes?: Record<string, string | number | boolean>) =>
  numbered(name, 1, number, notes)

const none = () => new Set<string>()

interface Shape {
  readonly generate: readonly ImageItem[]
  readonly values?: Readonly<Record<string, Readonly<Record<string, FieldValue>>>>
  readonly hero?: Component[]
}

/**
 * The state of the asset `ship` with the stages `Generate` and `Flip`, with the pictures of `generate` in runs of `Generate`.
 */
const stateOf = ({ generate, values = {}, hero }: Shape): PipelineState => {
  const test = createTestHub({
    ship: {
      stages: [
        stageComponent(GENERATE_TYPE, first, { name: 'Generate', runs: generate, ...values.generate }),
        stageComponent(FLIP_TYPE, second, { name: 'Flip', ...values.flip }),
        pipelineComponent({ stages: [first, second], ...values.result }),
      ],
      ...(hero === undefined ? {} : { hero: { stages: hero, bytes: picture('hero') } }),
    },
  })
  test.hub.start()
  return test.state()
}

const heroStages = (images: readonly string[]): Component[] => [
  stageComponent(OVERLAY_TYPE, heroIds.first, { name: 'Overlay', overlay: images.map((name) => numbered(name, 1, 1)) }),
  stageComponent(PIPELINE_TYPE, heroIds.result, { name: 'Result', target: heroIds.target, stages: [heroIds.first] }),
]

const labelsOf = (state: PipelineState, kept: (asset: Id) => ReadonlySet<string> = none, asset?: Id) =>
  garbagePlan(state, kept, asset).pictures.map(({ label }) => label)

describe('garbagePlan keeps each picture that something needs', () => {
  it('gives each picture that no rule keeps, with its asset, stage, label, and hash', () => {
    const state = stateOf({ generate: [plain('a', 1), plain('b', 2)] })

    expect(garbagePlan(state, none)).toEqual({
      pictures: [
        { asset: shipIds.asset, stage: first, label: 'Generate 1.1', image: picture('a') },
        { asset: shipIds.asset, stage: first, label: 'Generate 1.2', image: picture('b') },
      ],
      entities: [],
    })
  })

  it('keeps one picture for each rule and gives the three that no rule keeps', () => {
    const generate = [
      plain('stage-output', 1),
      plain('next-input', 2),
      plain('next-output', 3),
      plain('result-input', 4),
      plain('result-output', 5),
      plain('result-runs', 6),
      plain('picked', 7, { picked: true }),
      plain('reference', 8),
      plain('state', 9),
      plain('junk 1', 10),
      plain('junk 2', 11),
      plain('junk 3', 12),
      plain('input of stage', 13),
    ]
    const state = stateOf({
      generate,
      values: {
        generate: { output: [plain('stage-output', 1)], input: [plain('input of stage', 13)] },
        flip: { input: [plain('next-input', 2)], output: [plain('next-output', 3)] },
        result: {
          input: [plain('result-input', 4)],
          output: [plain('result-output', 5)],
          runs: [plain('result-runs', 6)],
        },
      },
      hero: heroStages(['reference']),
    })

    expect(labelsOf(state, () => new Set([picture('state')]))).toEqual([
      'Generate 1.10',
      'Generate 1.11',
      'Generate 1.12',
    ])
  })

  it('keeps a picture of a state of its own asset only', () => {
    const state = stateOf({ generate: [plain('a', 1), plain('b', 2)] })
    const kept = (asset: Id) => new Set(asset === shipIds.asset ? [picture('a')] : [picture('b')])

    expect(labelsOf(state, kept)).toEqual(['Generate 1.2'])
  })

  it('keeps each picture of a chain of refines', () => {
    const state = stateOf({
      generate: [
        numbered('r1.4', 1, 4),
        numbered('r2.1', 2, 1, { from: 'Generate 1.4' }),
        numbered('r3.1', 3, 1, { picked: true, from: 'Generate 2.1' }),
        numbered('junk', 3, 2),
      ],
    })

    expect(labelsOf(state)).toEqual(['Generate 3.2'])
  })

  it('keeps each picture that a list of refined pictures names', () => {
    const state = stateOf({
      generate: [
        numbered('a', 1, 1),
        numbered('b', 1, 2),
        numbered('c', 2, 1, { picked: true, from: 'Generate 1.1, Generate 1.2' }),
      ],
    })

    expect(labelsOf(state)).toEqual([])
  })

  it('keeps the picture of a refine that nothing needs no more than other pictures', () => {
    const state = stateOf({ generate: [numbered('a', 1, 1), numbered('b', 2, 1, { from: 'Generate 1.1' })] })

    expect(labelsOf(state)).toEqual(['Generate 1.1', 'Generate 2.1'])
  })

  it('gives the plan of one asset only', () => {
    const state = stateOf({
      generate: [plain('a', 1)],
      hero: [
        stageComponent(GENERATE_TYPE, heroIds.first, { name: 'Generate', runs: [plain('h', 1)] }),
        stageComponent(PIPELINE_TYPE, heroIds.result, {
          name: 'Result',
          target: heroIds.target,
          stages: [heroIds.first],
        }),
      ],
    })

    expect(garbagePlan(state, none).pictures.map(({ asset }) => asset)).toEqual([heroIds.asset, shipIds.asset])
    expect(garbagePlan(state, none, shipIds.asset).pictures.map(({ asset }) => asset)).toEqual([shipIds.asset])
  })

  it('gives each pipeline entity whose asset is gone, for the project only', () => {
    const state = stateOf({ generate: [] })
    const gone: Id = uid('e', 77)
    const lost: PipelineState = {
      ...state,
      workbench: {
        ...state.workbench,
        entities: [
          ...state.workbench.entities,
          {
            id: gone,
            enabled: true,
            components: [stageComponent(PIPELINE_TYPE, uid('c', 78), { name: 'Result', target: uid('c', 79) })],
          },
        ],
      },
    }

    expect(garbagePlan(lost, none).entities).toEqual([gone])
    expect(garbagePlan(lost, none, shipIds.asset).entities).toEqual([])
    expect(garbagePlan(state, none).entities).toEqual([])
  })

  it('uses the hash as the label of a picture with no label', () => {
    const state = stateOf({ generate: [{ image: picture('x'), notes: {} }] })

    expect(labelsOf(state)).toEqual([picture('x')])
  })
})
