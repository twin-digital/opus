import type { ReactNode } from 'react'
import { ThemeScope } from '@thrashplay/wishem-ui'
import { useSectionTheme } from '../../Section.js'
import {
  COLOR_COMPONENT,
  COLOR_FIELD,
  COLOR_TYPE,
  COUNT_FIELD,
  COUNTER_COMPONENT,
  COUNTER_TYPE,
  SAMPLE_ENTITY,
} from '@thrashplay/wishem-sample-product'
import type { ChangeOutcome } from '../../../components/FieldRow.js'
import { EntityInspector, type InspectedComponent } from '../../../components/EntityInspector.js'
import { EntityList, type EntityListItem } from '../../../components/EntityList.js'
import { RemoveCheck, type RemoveCheckProps } from '../../../components/RemoveCheck.js'
import type { RemovalHolder } from '../../../components/removal.js'
import { Specimen } from '../../Specimen.js'

const noop = () => undefined

const holder = (patch: Partial<RemovalHolder>): RemovalHolder => ({
  store: 'product',
  ownerKind: 'entity',
  owner: 'e_0f1e2d3c-4b5a-4968-8776-655443322110',
  ownerText: 'Link · e_0f1e2d3c',
  component: 'c_8e2a5c71-3b9f-4d2e-9a10-5c6d7e8f9a0b',
  field: 'fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f',
  fieldLabel: 'to',
  ...patch,
})

const keep = (): Promise<ChangeOutcome> => Promise.resolve({ saved: true })

const listItems: EntityListItem[] = [
  { id: SAMPLE_ENTITY, name: 'Counter, Color', shortId: 'e_99969ed3', enabled: true },
  { id: 'e_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d', name: 'No components', shortId: 'e_1a2b3c4d', enabled: true },
]

const menuItems: EntityListItem[] = [
  listItems[0],
  { id: 'e_4a1c9b7e-2d3f-4e5a-8b6c-7d8e9f0a1b2c', name: 'Hero', shortId: 'e_4a1c9b7e', enabled: true },
  listItems[1],
]
const menuActions = { duplicate: noop, remove: noop, addComponent: noop }

/**
 * The entity list with the menu of its second row held open. The scope holds the popup inside the specimen.
 */
const HeldMenu = ({ width, testId }: { width: number; testId: string }) => {
  const theme = useSectionTheme() ?? 'light'
  return (
    <ThemeScope theme={theme} testId={testId}>
      <div className='h-[340px]' style={{ width }}>
        <EntityList
          items={menuItems}
          selected={menuItems[1].id}
          onSelect={noop}
          onCreate={keep}
          actions={menuActions}
          menuOpen={menuItems[1].id}
        />
      </div>
    </ThemeScope>
  )
}

const colorType = {
  id: COLOR_TYPE,
  label: 'Color',
  fields: [{ id: COLOR_FIELD, label: 'color', type: 'string' as const }],
}
const counterType = {
  id: COUNTER_TYPE,
  label: 'Counter',
  fields: [{ id: COUNT_FIELD, label: 'count', type: 'number' as const }],
}
const types = [
  { id: COUNTER_TYPE, label: 'Counter' },
  { id: COLOR_TYPE, label: 'Color' },
]
const groups: InspectedComponent[] = [
  { id: COUNTER_COMPONENT, definition: counterType, enabled: true, values: { [COUNT_FIELD]: 0 } },
  { id: COLOR_COMPONENT, definition: colorType, enabled: true, values: { [COLOR_FIELD]: '#1d4ed8' } },
]
const empty = { id: SAMPLE_ENTITY, name: 'No components', enabled: true, components: [] }

const Row = (props: Partial<Parameters<typeof EntityInspector>[0]>) => (
  <Box>
    <EntityInspector
      entity={empty}
      options={[]}
      types={types}
      onAddComponent={keep}
      onSetEntityEnabled={keep}
      {...props}
    />
  </Box>
)

const Inspector = (props: Partial<Parameters<typeof EntityInspector>[0]>) => (
  <Box>
    <EntityInspector
      entity={{ id: SAMPLE_ENTITY, name: 'Counter, Color', enabled: true, components: groups }}
      options={[]}
      types={types}
      onAddComponent={keep}
      onRemoveEntity={noop}
      onRemoveComponent={noop}
      onSetEntityEnabled={keep}
      onSetComponentEnabled={keep}
      onChange={keep}
      onClear={keep}
      {...props}
    />
  </Box>
)

const Box = ({ children }: { children: ReactNode }) => <div className='bg-surface p-3'>{children}</div>

const Check = (props: Partial<RemoveCheckProps>) => (
  <Box>
    <RemoveCheck
      kind='component'
      name='Counter'
      shortId='c_3b9f1d2e'
      impact={{ values: 2, blocking: [], broken: [], cleared: [] }}
      store='product'
      onCancel={noop}
      onRemove={noop}
      onSelectHolder={noop}
      {...props}
    />
  </Box>
)

const broken = [
  holder({ store: 'store', fieldLabel: 'target', ownerText: 'Generator · e_0f1e2d3c' }),
  holder({ store: 'product', fieldLabel: 'next', ownerText: 'Counter, Color · e_99969ed3' }),
]
const blocking = [
  holder({}),
  holder({ owner: 'e_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d', ownerText: 'Chain · e_1a2b3c4d', fieldLabel: 'all' }),
  holder({ ownerKind: 'asset', ownerText: 'iron-ring · a_5f0e1d2c', fieldLabel: 'owner' }),
]
const cleared = [
  holder({ fieldLabel: 'sprite', ownerText: 'Player · e_1a2b3c4d', owner: 'e_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d' }),
  holder({ ownerKind: 'asset', ownerText: 'moon · a_9f8e7d6c', fieldLabel: 'sprite' }),
]
const assetCheck = (patch: Partial<RemoveCheckProps> = {}) => (
  <Check
    kind='asset'
    name='hero'
    shortId='a_5f0e1d2c'
    impact={{ values: 1, blocking: [], broken: [], cleared }}
    {...patch}
  />
)
const longName = 'A very long name of an entity that wraps in a narrow column with no break point at all'

/**
 * The remove check: with values, with a field that it breaks, with a blocking field, while it waits, with a refusal,
 * and in a narrow column.
 */
export const StructureSpecimens = () => (
  <div className='grid gap-4'>
    <Specimen label='Entity list, menu open'>
      <HeldMenu width={288} testId='entity-list-menu-open' />
    </Specimen>
    <Specimen label='Entity list, menu open, narrow'>
      <HeldMenu width={390} testId='entity-list-menu-narrow' />
    </Specimen>
    <Specimen label='Entity list, item highlighted'>
      <HeldMenu width={288} testId='entity-list-menu-highlighted' />
    </Specimen>
    <Specimen label='Entity list, header'>
      <div className='w-[288px]'>
        <EntityList items={listItems} onSelect={noop} onCreate={keep} />
      </div>
    </Specimen>
    <Specimen label='Entity list, zero state'>
      <div className='w-[288px]'>
        <EntityList items={[]} onSelect={noop} onCreate={keep} />
      </div>
    </Specimen>
    <Specimen label='Entity list, no input port'>
      <div className='w-[288px]'>
        <EntityList items={listItems} onSelect={noop} />
      </div>
    </Specimen>
    <Specimen label='Entity list, creating'>
      <div className='w-[288px]'>
        <EntityList items={listItems} onSelect={noop} onCreate={keep} initialCreate={{ state: 'waiting' }} />
      </div>
    </Specimen>
    <Specimen label='Entity list, refused'>
      <div className='w-[288px]'>
        <EntityList
          items={listItems}
          onSelect={noop}
          onCreate={keep}
          initialCreate={{ state: 'refused', reason: 'The entity "e_99969ed3" exists already.' }}
        />
      </div>
    </Specimen>
    <Specimen label='Entity list, rename empty'>
      <div className='w-[288px]'>
        <EntityList
          items={listItems}
          onSelect={noop}
          onCreate={keep}
          onRename={keep}
          initialRename={{ entity: listItems[0].id, state: 'edit', draft: '' }}
        />
      </div>
    </Specimen>
    <Specimen label='Entity list, rename with name'>
      <div className='w-[288px]'>
        <EntityList
          items={listItems}
          onSelect={noop}
          onCreate={keep}
          onRename={keep}
          initialRename={{ entity: listItems[0].id, state: 'edit', draft: 'Gold coin' }}
        />
      </div>
    </Specimen>
    <Specimen label='Entity list, rename saving'>
      <div className='w-[288px]'>
        <EntityList
          items={listItems}
          onSelect={noop}
          onCreate={keep}
          onRename={keep}
          initialRename={{ entity: listItems[0].id, state: 'saving', draft: 'Gold coin' }}
        />
      </div>
    </Specimen>
    <Specimen label='Entity list, rename refused'>
      <div className='w-[288px]'>
        <EntityList
          items={listItems}
          onSelect={noop}
          onCreate={keep}
          onRename={keep}
          initialRename={{
            entity: listItems[0].id,
            state: 'not-saved',
            draft: 'Gold coin',
            reason: 'The name is not saved. The store refuses the change.',
          }}
        />
      </div>
    </Specimen>
    <Specimen label='Entity list, rename narrow'>
      <div className='w-[390px]'>
        <EntityList
          items={listItems}
          onSelect={noop}
          onCreate={keep}
          onRename={keep}
          initialRename={{
            entity: listItems[0].id,
            state: 'not-saved',
            draft: 'Gold coin',
            reason:
              'The name is not saved. The store refuses the change, and the reason is long enough to wrap in the box.',
          }}
        />
      </div>
    </Specimen>
    <Specimen label='Add component, with types'>
      <Row />
    </Specimen>
    <Specimen label='Add component, with no type'>
      <Row types={[]} />
    </Specimen>
    <Specimen label='Add component, no input port'>
      <Row onAddComponent={undefined} />
    </Specimen>
    <Specimen label='Add component, waiting'>
      <Row initialAdd={{ state: 'waiting' }} />
    </Specimen>
    <Specimen label='Add component, refused'>
      <Row initialAdd={{ state: 'refused', reason: 'The model has no component type "ct_00000000".' }} />
    </Specimen>
    <Specimen label='Inspector, remove buttons'>
      <Inspector />
    </Specimen>
    <Specimen label='Inspector, remove buttons, waiting'>
      <Inspector removing={COLOR_COMPONENT} />
    </Specimen>
    <Specimen label='Inspector, remove buttons, refused'>
      <Inspector
        removeError={{ target: COLOR_COMPONENT, text: 'The component is not removed. The store refuses the change.' }}
      />
    </Specimen>
    <Specimen label='Inspector, remove buttons, no input port'>
      <Inspector onRemoveEntity={undefined} onRemoveComponent={undefined} />
    </Specimen>
    <Specimen label='Inspector, check of a component'>
      <Inspector
        componentCheck={{
          component: COUNTER_COMPONENT,
          node: (
            <RemoveCheck
              kind='component'
              name='Counter'
              shortId='c_3b9f1d2e'
              impact={{ values: 1, blocking: [], broken: [], cleared: [] }}
              store='product'
              onCancel={noop}
              onRemove={noop}
              onSelectHolder={noop}
            />
          ),
        }}
      />
    </Specimen>
    <Specimen label='Inspector, two groups, narrow'>
      <div className='w-[390px] bg-surface' data-testid='inspector-structure-narrow'>
        <EntityInspector
          entity={{ id: SAMPLE_ENTITY, name: 'Counter, Color', enabled: true, components: groups }}
          options={[]}
          types={types}
          onAddComponent={keep}
          onRemoveEntity={noop}
          onRemoveComponent={noop}
          onSetEntityEnabled={keep}
          onSetComponentEnabled={keep}
          onChange={keep}
          onClear={keep}
        />
      </div>
    </Specimen>
    <Specimen label='Remove check, values'>
      <Check />
    </Specimen>
    <Specimen label='Remove check, a field that it breaks'>
      <Check impact={{ values: 1, blocking: [], broken, cleared: [] }} />
    </Specimen>
    <Specimen label='Remove check, a blocking field'>
      <Check
        kind='entity'
        name='Counter, Color'
        shortId='e_99969ed3'
        impact={{ values: 2, blocking, broken: [], cleared: [] }}
      />
    </Specimen>
    <Specimen label='Remove check, removing'>
      <Check removing />
    </Specimen>
    <Specimen label='Remove check, refused'>
      <Check error='No entity has the ID "e_00000000-0000-4000-8000-000000000000"' />
    </Specimen>
    <Specimen label='Remove check, asset, no use'>
      {assetCheck({ impact: { values: 1, blocking: [], broken: [], cleared: [] } })}
    </Specimen>
    <Specimen label='Remove check, asset, two uses'>{assetCheck()}</Specimen>
    <Specimen label='Remove check, asset, a field that it breaks'>
      {assetCheck({ impact: { values: 1, blocking: [], broken, cleared } })}
    </Specimen>
    <Specimen label='Remove check, asset, removing'>{assetCheck({ removing: true })}</Specimen>
    <Specimen label='Remove check, asset, refused'>
      {assetCheck({ error: 'The asset is not removed. No asset has the ID "a_00000000".' })}
    </Specimen>
    <Specimen label='Remove check, narrow'>
      <div className='w-[390px]' data-testid='remove-check-narrow'>
        <Check
          kind='entity'
          name={longName}
          shortId='e_99969ed3'
          impact={{
            values: 2,
            blocking: [
              holder({ ownerText: `${longName} · e_1a2b3c4d`, fieldLabel: 'reference-field-with-a-long-label' }),
            ],
            broken,
            cleared: [],
          }}
        />
      </div>
    </Specimen>
  </div>
)
