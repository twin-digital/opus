import type { ComponentTypeDefinition, Entity, Model } from '@thrashplay/wishem-core'
import { FILE_TYPE, PIPELINE_TYPE } from '@thrashplay/wishem-image-pipeline'
import { collectViews } from '@thrashplay/wishem-renderer-react'
import { describe, expect, it } from 'vitest'
import { comp } from './test/components.js'
import { tabItems, workbenchTabs } from './workbench-tabs.js'

const APP_BAR = 'ct_appbar'
const PANEL = 'ct_panel'
const HOLDER = 'ct_holder'
const NO_VIEW = 'ct_plain'

const definitions: ComponentTypeDefinition[] = [
  { id: APP_BAR, label: 'AppBar', fields: [{ id: 'fld_title', label: 'title', type: 'string' }] },
  {
    id: PANEL,
    label: 'Generator',
    fields: [{ id: 'fld_name', label: 'Name', type: 'string' }],
  },
  { id: HOLDER, label: 'Holder', fields: [{ id: 'fld_child', label: 'child', type: 'reference' }] },
  { id: NO_VIEW, label: 'Plain', fields: [] },
]

const sidecar = (componentType: string, props: Record<string, string> = {}) => ({
  kind: 'react',
  componentType,
  props,
})
const View = () => null

const tableOf = (entries: Record<string, ReturnType<typeof sidecar>>) =>
  collectViews(
    Object.fromEntries(
      Object.entries(entries).map(([name, value]) => [`./views/${name}.view.json`, { default: value }]),
    ),
    Object.fromEntries(Object.keys(entries).map((name) => [`./views/${name}.tsx`, { default: View }])),
  )

const views = tableOf({
  AppBar: sidecar(APP_BAR),
  Generator: sidecar(PANEL),
  Holder: sidecar(HOLDER, { child: 'fld_child' }),
})

const builtIn = new Set([APP_BAR])

const entity = (id: string, type: string, fields: Record<string, string> = {}, enabled = true): Entity => ({
  id,
  enabled,
  components: [comp(id, type, fields)],
})

const modelOf = (...entities: Entity[]): Model => ({ definitions, entities, assets: [] })

describe('workbenchTabs', () => {
  it('gives a tool tab with the name of the entity', () => {
    const tabs = workbenchTabs(views, modelOf(entity('e_mirror', PANEL, { fld_name: 'Mirror' })), builtIn)
    expect(tabs).toEqual({ bar: [], tools: [{ id: 'e_mirror', label: 'Mirror' }], images: [] })
  })

  it('gives the label of the first drawn component type to a tool with no name', () => {
    const tool: Entity = {
      id: 'e_noname',
      enabled: true,
      components: [comp('e_noname', NO_VIEW, {}), comp('e_noname', PANEL, {})],
    }
    expect(workbenchTabs(views, modelOf(tool), builtIn).tools).toEqual([{ id: 'e_noname', label: 'Generator' }])
  })

  it('gives the tabs in the order of the entities, and no tab to an entity with no view', () => {
    const tabs = workbenchTabs(
      views,
      modelOf(
        entity('e_b', PANEL, { fld_name: 'B' }),
        entity('e_plain', NO_VIEW),
        entity('e_a', PANEL, { fld_name: 'A' }),
      ),
      builtIn,
    )
    expect(tabs.tools.map((tool) => tool.label)).toEqual(['B', 'A'])
  })

  it('gives no tab to a held entity', () => {
    const tabs = workbenchTabs(
      views,
      modelOf(entity('e_holder', HOLDER, { fld_child: 'e_child' }), entity('e_child', PANEL, { fld_name: 'Preview' })),
      builtIn,
    )
    expect(tabs.tools.map((tool) => tool.id)).toEqual(['e_holder'])
  })

  it('puts an entity with a drawn component of a built-in type in bar, with no tab', () => {
    const bar: Entity = {
      id: 'e_bar',
      enabled: true,
      components: [comp('e_bar', PANEL, { fld_name: 'Bar' }), comp('e_bar', APP_BAR, {})],
    }
    const tabs = workbenchTabs(views, modelOf(bar, entity('e_tool', PANEL, { fld_name: 'Tool' })), builtIn)
    expect(tabs).toEqual({ bar: ['e_bar'], tools: [{ id: 'e_tool', label: 'Tool' }], images: [] })
  })

  it('keeps the entity in bar for a project view of the AppBar type', () => {
    const project = tableOf({ Banner: sidecar(APP_BAR) })
    const tabs = workbenchTabs(new Map([...views, ...project]), modelOf(entity('e_bar', APP_BAR)), builtIn)
    expect(tabs).toEqual({ bar: ['e_bar'], tools: [], images: [] })
  })

  it('gives no tab and no bar to a disabled entity or a disabled component', () => {
    const off = entity('e_off', PANEL, { fld_name: 'Off' }, false)
    const component: Entity = {
      id: 'e_comp',
      enabled: true,
      components: [{ ...comp('e_comp', APP_BAR, {}), enabled: false }],
    }
    expect(workbenchTabs(views, modelOf(off, component), builtIn)).toEqual({ bar: [], tools: [], images: [] })
  })
})

const FLIP = 'ct_flip'

/**
 * A pipeline entity: a stage of the given type and the pipeline component.
 */
const pipeline = (id: string, stageType: string, enabled = true): Entity => ({
  id,
  enabled: true,
  components: [comp(`${id}_stage`, stageType, {}), { ...comp(`${id}_result`, PIPELINE_TYPE, {}), enabled }],
})

describe('workbenchTabs with a pipeline entity', () => {
  const stageViews = tableOf({ Flip: sidecar(FLIP), File: sidecar(FILE_TYPE), Generator: sidecar(PANEL) })
  const types = new Set([FILE_TYPE])
  const model = (...entities: Entity[]): Model => ({
    definitions: [
      ...definitions,
      { id: FLIP, label: 'Flip', fields: [] },
      { id: FILE_TYPE, label: 'File', fields: [] },
      { id: PIPELINE_TYPE, label: 'Pipeline', fields: [] },
    ],
    entities,
    assets: [],
  })

  it('gives no tool tab to a pipeline entity with a stage view of the project', () => {
    const tabs = workbenchTabs(stageViews, model(pipeline('e_hero', FLIP), entity('e_tool', PANEL)), types)
    expect(tabs.tools.map(({ id }) => id)).toEqual(['e_tool'])
  })

  it('gives no place in the app bar line to a pipeline entity with a built-in view', () => {
    expect(workbenchTabs(stageViews, model(pipeline('e_hero', FILE_TYPE)), types)).toEqual({
      bar: [],
      tools: [],
      images: [],
    })
  })

  it('takes an entity whose pipeline component is disabled as a tool', () => {
    const tabs = workbenchTabs(stageViews, model(pipeline('e_hero', FLIP, false)), types)
    expect(tabs.tools.map(({ id }) => id)).toEqual(['e_hero'])
  })
})

describe('workbenchTabs with open images', () => {
  const product: Model = {
    definitions: [{ id: PANEL, label: 'Generator', fields: [{ id: 'fld_name', label: 'Name', type: 'string' }] }],
    entities: [],
    assets: [
      { id: 'a_ship', enabled: true, components: [comp('a_ship', PANEL, { fld_name: 'ship' })] },
      { id: 'a_hero', enabled: true, components: [] },
    ],
  }
  const open = (...assets: string[]) => ({ images: assets.map((asset) => ({ asset })), product, files: {} })

  it('gives one image tab for each open asset, in the order of the record, with the label of the asset', () => {
    const tabs = workbenchTabs(views, modelOf(), builtIn, {
      ...open('a_hero', 'a_ship'),
      files: { a_hero: ['assets/hero.png'] },
    })
    expect(tabs.images).toEqual([
      { id: 'a_hero', label: 'hero' },
      { id: 'a_ship', label: 'ship' },
    ])
  })

  it('gives no tab to an asset that the model does not have', () => {
    expect(workbenchTabs(views, modelOf(), builtIn, open('a_gone', 'a_ship')).images).toEqual([
      { id: 'a_ship', label: 'ship' },
    ])
  })

  it('gives no tab while the product has no model', () => {
    expect(workbenchTabs(views, modelOf(), builtIn, { ...open('a_ship'), product: undefined }).images).toEqual([])
  })
})

describe('tabItems', () => {
  const images = [
    { id: 'a_ship', label: 'ship' },
    { id: 'a_hero', label: 'hero' },
  ]

  it('puts Game, the tools, the images, Packages, and Settings in this order', () => {
    const items = tabItems([{ id: 'e_mirror', label: 'Mirror' }], images, () => undefined)
    expect(items.map(({ label }) => label)).toEqual(['Game', 'Mirror', 'ship', 'hero', 'Packages', 'Settings'])
  })

  it('keeps Game, Packages, and Settings, and lets the menu More take a tool or an image', () => {
    const items = tabItems([{ id: 'e_mirror', label: 'Mirror' }], images, () => undefined)
    expect(items.map((item) => item.keep === true)).toEqual([true, false, false, false, true, true])
  })

  it('gives each image tab alone a button Close with the name of the asset', () => {
    const closed: string[] = []
    const items = tabItems([{ id: 'e_mirror', label: 'Mirror' }], images, (id) => closed.push(id))
    expect(items.map((item) => item.close?.label)).toEqual([
      undefined,
      undefined,
      'Close ship',
      'Close hero',
      undefined,
      undefined,
    ])
    items[3]?.close?.onClose()
    expect(closed).toEqual(['a_hero'])
  })
})
