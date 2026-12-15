// The waits: none.
import { isCodeFileName, newPropMap, type ComponentTypeDefinition, type Model } from '@thrashplay/wishem-core'
import { builtInDefinitions, FILE_TYPE, PIPELINE_TYPE, stageTypesOf } from '@thrashplay/wishem-image-pipeline'
import type { PortReader } from '@thrashplay/wishem-renderer-react'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, createElement } from 'react'
import { describe, expect, it } from 'vitest'
import { useRender } from '../test/render.js'
import { fakeStagePort } from '../test/stage.js'
import { PagePartsContext } from './page-parts.js'
import { usePipeline, usePipelineState, useStageTypes } from './use-pipeline.js'

// The files that `readStageFiles` gives the workbench process. jsdom cannot load that module.
const folder = join(import.meta.dirname, '../../../image-pipeline/stages')
const stageFolderFiles = Object.fromEntries(
  readdirSync(folder)
    .filter((file) => isCodeFileName('scripts', file))
    .map((file) => [file, readFileSync(join(folder, file), 'utf8')]),
)
// The stage types of Wishem, in the order of the sidecar file names.
const builtInTypes = stageTypesOf(stageFolderFiles, builtInDefinitions, true)
const FLIP_TYPE = 'ct_flip'
const flip: ComponentTypeDefinition = { id: FLIP_TYPE, label: 'Flip', fields: [] }
const flipSidecar = JSON.stringify({ componentType: FLIP_TYPE, props: newPropMap(flip).props, stage: {} })
const code = { 'scripts/Flip.script.json': flipSidecar, 'scripts/Flip.ts': 'export default {}\n', 'views/A.tsx': '' }

const imageType: ComponentTypeDefinition = {
  id: 'ct_image',
  label: 'Image',
  fields: [
    { id: 'fld_bytes', label: 'bytes', type: 'bytes', accept: ['image/*'] },
    { id: 'fld_width', label: 'width', type: 'number' },
    { id: 'fld_height', label: 'height', type: 'number' },
  ],
}
const product: Model = {
  definitions: [imageType],
  entities: [],
  assets: [
    { id: 'a_hero', enabled: true, components: [{ id: 'c_image', type: 'ct_image', enabled: true, fields: {} }] },
  ],
}

const pipelineDefinition = builtInDefinitions.find(({ id }) => id === PIPELINE_TYPE) as ComponentTypeDefinition
const fieldOf = (label: string) => pipelineDefinition.fields.find((field) => field.label === label)?.id as string
const store: Model = {
  definitions: [...builtInDefinitions, flip],
  entities: [
    {
      id: 'e_hero',
      enabled: true,
      components: [
        {
          id: 'c_result',
          type: PIPELINE_TYPE,
          enabled: true,
          fields: { [fieldOf('name')]: 'Result', [fieldOf('target')]: 'c_image', [fieldOf('width')]: 8 },
        },
      ],
    },
  ],
  assets: [],
}
const parts = { product, store, code, tasks: {}, update: { digest: 'd1' }, 'product-asset-files': {} }

describe('the hooks of the pipeline', () => {
  const view = useRender()

  const drawHook = <T>(port: PortReader | undefined, hook: () => T) => {
    const seen: T[] = []
    const Probe = () => {
      seen.push(hook())
      return null
    }
    const draw = () => {
      view.draw(createElement(PagePartsContext, { value: port }, createElement(Probe)))
    }
    draw()
    return { last: () => seen.at(-1) as T, draw }
  }

  it('gives the stage types of Wishem with the code hash of the workbench process, then those of the part code', () => {
    const types = drawHook(fakeStagePort(parts), useStageTypes).last()
    expect(new Set(builtInTypes.map(({ componentType }) => componentType))).toEqual(
      new Set(builtInDefinitions.map(({ id }) => id)),
    )
    expect(types.map(({ label, builtIn }) => [label, builtIn])).toEqual([
      ...builtInTypes.map(({ label }) => [label, true]),
      ['Flip', false],
    ])
    expect(types.slice(0, builtInTypes.length)).toStrictEqual(stageTypesOf(stageFolderFiles, store.definitions, true))
    expect(types.map(({ componentType }) => componentType)).toEqual([
      ...builtInTypes.map(({ componentType }) => componentType),
      FLIP_TYPE,
    ])
  })

  it('leaves out a type of the part code that has the ID of a type of Wishem', () => {
    const copy = JSON.stringify({ componentType: FILE_TYPE, props: {}, stage: {} })
    const port = fakeStagePort({ ...parts, code: { 'scripts/Copy.script.json': copy, 'scripts/Copy.ts': '' } })
    const types = drawHook(port, useStageTypes).last()
    expect(types.map(({ label }) => label)).toEqual(builtInTypes.map(({ label }) => label))
  })

  it('gives no stage type with no port', () => {
    expect(drawHook(undefined, useStageTypes).last()).toEqual([])
  })

  it('gives the pipeline of the asset from the parts of the page', () => {
    const pipeline = drawHook(fakeStagePort(parts), () => usePipeline('a_hero')).last()
    expect(pipeline).toMatchObject({ asset: 'a_hero', entity: 'e_hero', size: { width: 8 }, stages: [] })
    expect(pipeline?.result.component).toBe('c_result')
  })

  it('gives no pipeline with no asset, with no port, and before the parts', () => {
    expect(drawHook(fakeStagePort(parts), () => usePipeline(undefined)).last()).toBeUndefined()
    expect(drawHook(undefined, () => usePipeline('a_hero')).last()).toBeUndefined()
    expect(drawHook(fakeStagePort({}), () => usePipeline('a_hero')).last()).toBeUndefined()
  })

  it('gives the state that the actions use, the same value while no part changed, and none before the parts', () => {
    const port = fakeStagePort(parts)
    const drawn = drawHook(port, usePipelineState)
    const first = drawn.last()
    expect(first).toEqual({
      product,
      workbench: store,
      tasks: {},
      digest: 'd1',
      files: {},
      stageTypes: expect.arrayContaining([expect.objectContaining({ componentType: FLIP_TYPE })]) as unknown,
    })
    drawn.draw()
    expect(drawn.last()).toBe(first)
    expect(drawHook(fakeStagePort({}), usePipelineState).last()).toBeUndefined()
  })

  it('gives the same values again when no input value changed', () => {
    const port = fakeStagePort(parts)
    const drawn = drawHook(port, () => ({ pipeline: usePipeline('a_hero'), types: useStageTypes() }))
    const first = drawn.last()
    drawn.draw()
    act(() => {
      port.set({ ...parts, run: {}, update: { digest: 'd1' } })
    })
    drawn.draw()
    expect(drawn.last().pipeline).toBe(first.pipeline)
    expect(drawn.last().types).toBe(first.types)
  })

  it.each([
    ['tasks', { c_result: { status: 'working' } }],
    ['update', { digest: 'd2' }],
    ['product-asset-files', { a_hero: ['hero.png'] }],
    ['store', { ...store }],
    ['product', { ...product }],
  ])('gives a new pipeline when the part %s changes', (key, value) => {
    const port = fakeStagePort(parts)
    const drawn = drawHook(port, () => usePipeline('a_hero'))
    const first = drawn.last()
    act(() => {
      port.set({ ...parts, [key]: value })
    })
    expect(drawn.last()).not.toBe(first)
  })

  it('gives new stage types when the part code changes', () => {
    const port = fakeStagePort(parts)
    const drawn = drawHook(port, useStageTypes)
    const first = drawn.last()
    act(() => {
      port.set({ ...parts, code: { ...code, 'scripts/Flip.ts': 'export default { a: 1 }\n' } })
    })
    expect(drawn.last()).not.toBe(first)
    expect(drawn.last().at(-1)?.code).not.toBe(first.at(-1)?.code)
  })
})
