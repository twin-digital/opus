import type { ComponentTypeDefinition, Entity, Model } from '@thrashplay/wishem-core'
import { collectViews } from '@thrashplay/wishem-renderer-react'
import { describe, expect, it } from 'vitest'
import { comp } from './test/components.js'
import { workbenchTabs } from './workbench-tabs.js'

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
    expect(tabs).toEqual({ bar: [], tools: [{ id: 'e_mirror', label: 'Mirror' }] })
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
    expect(tabs).toEqual({ bar: ['e_bar'], tools: [{ id: 'e_tool', label: 'Tool' }] })
  })

  it('keeps the entity in bar for a project view of the AppBar type', () => {
    const project = tableOf({ Banner: sidecar(APP_BAR) })
    const tabs = workbenchTabs(new Map([...views, ...project]), modelOf(entity('e_bar', APP_BAR)), builtIn)
    expect(tabs).toEqual({ bar: ['e_bar'], tools: [] })
  })

  it('gives no tab and no bar to a disabled entity or a disabled component', () => {
    const off = entity('e_off', PANEL, { fld_name: 'Off' }, false)
    const component: Entity = {
      id: 'e_comp',
      enabled: true,
      components: [{ ...comp('e_comp', APP_BAR, {}), enabled: false }],
    }
    expect(workbenchTabs(views, modelOf(off, component), builtIn)).toEqual({ bar: [], tools: [] })
  })
})
