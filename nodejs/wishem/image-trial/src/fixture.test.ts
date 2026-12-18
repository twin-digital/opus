import { beforeAll, describe, expect, it } from 'vitest'
import { nameOf } from '@thrashplay/wishem-core'
import type { AssetFilesPart, Component, Id } from '@thrashplay/wishem-core'
import {
  actions,
  builtInDefinitions,
  FILE_FIELDS,
  FILE_TYPE,
  imageType,
  stageTypesOf,
} from '@thrashplay/wishem-image-pipeline'
import type { NewId, PipelineState } from '@thrashplay/wishem-image-pipeline'
import { readStageFiles } from '@thrashplay/wishem-image-pipeline/node'
import { projectFolder, readAssetSlots } from '@thrashplay/wishem-trial-game'
import { assetOfSlot, readCopy } from './made.js'

const IMAGE = 'ct_2835dcbe-2648-4881-90d5-75a8893d41c2'
const BYTES = 'fld_88820135-b958-4773-8066-73a2691fafa5'

const ids = (): NewId => {
  let number = 0
  return (kind) => `${kind}_${String(number++)}`
}

let state: PipelineState
let files: AssetFilesPart
let slots: string[]

beforeAll(async () => {
  const read = await readCopy(projectFolder)
  if (read === undefined) {
    throw new Error('The project of trial-game is not readable.')
  }
  const workbench = {
    ...read.state.workbench,
    definitions: [...read.state.workbench.definitions, ...builtInDefinitions],
  }
  const stageTypes = stageTypesOf(await readStageFiles(), workbench.definitions, true)
  state = { ...read.state, workbench, stageTypes }
  files = read.files
  slots = (await readAssetSlots()).slots.map((slot) => slot.name)
})

describe('The fixture of trial-game', () => {
  it('has the type Image as its image type', () => {
    expect(imageType(state.product)?.id).toBe(IMAGE)
  })

  it('takes a new image asset with no change of a type', () => {
    const plan = actions.newImageAsset(state, { source: 'empty' }, ids())
    expect(plan).toMatchObject({ ok: true })
  })

  it('gives each slot one asset whose name is the name of the slot', () => {
    for (const slot of slots) {
      const asset = assetOfSlot(files, slot)
      const found = state.product.assets.find(({ id }) => id === asset)
      expect(found, slot).toBeDefined()
      expect(nameOf(found as NonNullable<typeof found>, state.product.definitions), slot).toBe(slot)
      const named = state.product.assets.filter((candidate) => nameOf(candidate, state.product.definitions) === slot)
      expect(
        named.map(({ id }) => id),
        slot,
      ).toEqual([asset])
    }
  })

  it('gives each slot asset a pipeline with one File stage of its placeholder, and no write to a definition', () => {
    for (const slot of slots) {
      const asset = assetOfSlot(files, slot) as Id
      const plan = actions.adopt(state, asset, ids())
      expect(plan.ok, slot).toBe(true)
      if (!plan.ok) {
        continue
      }
      expect(
        plan.inputs.map(({ type }) => type),
        slot,
      ).toEqual(['store/add-entity'])
      const entity = (plan.inputs[0]?.payload as { entity: { components: Component[] } }).entity
      const stages = entity.components.filter(({ type }) => type === FILE_TYPE)
      expect(stages, slot).toHaveLength(1)
      const placeholder = state.product.assets
        .find(({ id }) => id === asset)
        ?.components.find(({ type }) => type === IMAGE)?.fields[BYTES]
      expect(placeholder, slot).toEqual(expect.stringMatching(/^sha256-/))
      expect(stages[0]?.fields[FILE_FIELDS.file], slot).toBe(placeholder)
    }
  })
})
