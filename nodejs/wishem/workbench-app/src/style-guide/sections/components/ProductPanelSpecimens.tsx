import { useEffect, useRef, type ReactNode } from 'react'
import type { CodePart, FieldDefinition, ImageItem, Model } from '@thrashplay/wishem-core'
import {
  COLOR_COMPONENT,
  COLOR_FIELD,
  COLOR_TYPE,
  COUNT_FIELD,
  COUNTER_COMPONENT,
  COUNTER_TYPE,
  IMAGE_BYTES_FIELD,
  IMAGE_TYPE,
  SAMPLE_ENTITY,
} from '@thrashplay/wishem-sample-product'
import type { AssetOption } from '../../../components/asset-list-field.js'
import { EntityInspector, type InspectedComponent } from '../../../components/EntityInspector.js'
import { EntityList, type EntityListItem } from '../../../components/EntityList.js'
import {
  FieldRow,
  type ChangeOutcome,
  type ComponentListItem,
  type ComponentOptionGroup,
  type ReferenceOption,
} from '../../../components/FieldRow.js'
import { ListFilter } from '../../../components/ListFilter.js'
import { ComponentTypeList } from '../../../components/ComponentTypeList.js'
import { ComponentTypesSection, ProductPanel } from '../../../components/ProductPanel.js'
import type { NewType } from '../../../components/NewTypeForm.js'
import { typeLabelError } from '../../../components/type-edit.js'
import { typeList } from '../../../components/type-list.js'
import { Drive, type DriveSteps } from '../../Drive.js'
import { Forced } from '../../Forced.js'
import { Specimen } from '../../Specimen.js'
import { idleImports, RING_HASH, runOnlyItem, specimenBytesUrl, WIDE_HASH } from './AssetSpecimens.js'
import { colorType, counterType, specimenTypes, SWITCH_TYPE, switchType, TARGET_FIELD } from './specimen-types.js'
import { GENERATOR_ENTITY, workbenchModel, workbenchScope } from './workbench-panel.js'

const field = (id: string, type: FieldDefinition['type']): FieldDefinition => ({ id: `f_${id}`, label: id, type })
const options: ReferenceOption[] = [
  { id: 'e_99969ed3', text: 'Counter, Color · e_99969ed3' },
  { id: 'e_5f0c1d2e', text: 'Switch · e_5f0c1d2e' },
]
const cardOptions: ReferenceOption[] = [
  { id: 'e_1f2a3b4c', text: 'Deck · e_1f2a3b4c' },
  { id: 'e_2a3b4c5d', text: 'Card · e_2a3b4c5d' },
  { id: 'e_3b4c5d6e', text: 'Card · e_3b4c5d6e' },
  { id: 'e_4c5d6e7f', text: 'Card · e_4c5d6e7f' },
]
const cards = ['e_2a3b4c5d', 'e_3b4c5d6e']
const SPRITE_ID = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
const COLOR_COMPONENT_ID = 'c_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const MISSING_ID = 'c_00000000-0000-4000-8000-000000000000'
const SPRITE_TEXT = 'Sprite · c_9d8c7b6a in asset Sprite · a_5f0e1d2c'
const COLOR_COMPONENT_TEXT = 'Color · c_1a2b3c4d in Counter, Color · e_99969ed3'
const componentField: FieldDefinition = { id: 'f_target', label: 'target', type: 'component' }
const componentGroups: ComponentOptionGroup[] = [
  { label: 'Workbench', options: [{ id: COLOR_COMPONENT_ID, text: COLOR_COMPONENT_TEXT }] },
  { label: 'Product', options: [{ id: SPRITE_ID, text: SPRITE_TEXT }] },
]
const validReference = { text: SPRITE_TEXT }
const keep = (): Promise<ChangeOutcome> => Promise.resolve({ saved: true })

const AssetInspector = (props: Partial<Parameters<typeof EntityInspector>[0]>) => (
  <div className='bg-surface p-3'>
    <EntityInspector
      entity={{ id: 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f', name: 'hero', enabled: true, components: [] }}
      asset={{
        hash: RING_HASH,
        bytesUrl: specimenBytesUrl,
        entry: { mediaType: 'image/png', size: 70, width: 2, height: 2 },
        uses: 2,
      }}
      options={[]}
      types={[]}
      onRemoveAsset={() => undefined}
      onSetEntityEnabled={keep}
      {...props}
    />
  </div>
)

const SWITCH_ENTITY = 'e_5f0c1d2e-8b7a-4c63-9d14-2a6e0b3f7c91'
const SWITCH_COMPONENT = 'c_4f7a1c92-6e3b-4d58-9a21-0b8c5d7e3f16'

const imageType = {
  id: IMAGE_TYPE,
  label: 'Image',
  fields: [{ id: IMAGE_BYTES_FIELD, label: 'bytes', type: 'bytes', accept: ['image/png'] }],
} satisfies Model['definitions'][number]

const model: Model = {
  assets: [
    {
      id: 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f',
      enabled: true,
      components: [
        {
          id: 'c_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2e',
          type: IMAGE_TYPE,
          enabled: true,
          fields: { [IMAGE_BYTES_FIELD]: RING_HASH },
        },
      ],
    },
    {
      id: 'a_77aa12bc-3b4a-4c5d-9e8f-7a6b5c4d3e2f',
      enabled: false,
      components: [
        {
          id: 'c_77aa12bc-3b4a-4c5d-9e8f-7a6b5c4d3e2e',
          type: IMAGE_TYPE,
          enabled: true,
          fields: { [IMAGE_BYTES_FIELD]: WIDE_HASH },
        },
      ],
    },
  ],
  definitions: [colorType, counterType, switchType, imageType],
  entities: [
    {
      id: SAMPLE_ENTITY,
      enabled: true,
      components: [
        { id: COUNTER_COMPONENT, type: COUNTER_TYPE, enabled: true, fields: { [COUNT_FIELD]: 0 } },
        { id: COLOR_COMPONENT, type: COLOR_TYPE, enabled: true, fields: { [COLOR_FIELD]: '#1d4ed8' } },
      ],
    },
    {
      id: SWITCH_ENTITY,
      enabled: true,
      components: [
        { id: SWITCH_COMPONENT, type: SWITCH_TYPE, enabled: true, fields: { [TARGET_FIELD]: SAMPLE_ENTITY } },
      ],
    },
  ],
}
const listItems: EntityListItem[] = [
  { id: SAMPLE_ENTITY, name: 'Counter, Color', shortId: 'e_99969ed3', enabled: true },
  { id: SWITCH_ENTITY, name: 'Switch', shortId: 'e_5f0c1d2e', enabled: true },
]
const filterItems: EntityListItem[] = [
  { id: 'e_0f12aa31-0000', name: 'Gold coin', shortId: 'e_0f12aa31', enabled: true },
  { id: 'e_1c33b402-0000', name: 'Door', shortId: 'e_1c33b402', enabled: true },
  { id: 'e_77c0d1e2-0000', name: 'Coin stack', shortId: 'e_77c0d1e2', enabled: true },
  { id: 'e_5a90c7d3-0000', name: 'Key', shortId: 'e_5a90c7d3', enabled: true },
  { id: 'e_9b44e810-0000', name: 'Lucky coin', shortId: 'e_9b44e810', enabled: true },
  { id: 'e_d2e8f655-0000', name: 'Torch', shortId: 'e_d2e8f655', enabled: true },
]
const disabledItems: EntityListItem[] = [{ ...listItems[0], enabled: false }, listItems[1]]
const scriptFaultItems: EntityListItem[] = [{ ...listItems[0], scriptError: true }, listItems[1]]
const scriptWaitItems: EntityListItem[] = [{ ...listItems[0], scriptWaits: true }, listItems[1]]
const problemItems: EntityListItem[] = [
  { ...listItems[0], problem: 'error' },
  { ...listItems[1], problem: 'warning' },
  { id: 'e_8d3b2c10-0000', name: 'Door', shortId: 'e_8d3b2c10', enabled: true, problem: 'error', scriptError: true },
]
const colorWaits = {
  [COLOR_COMPONENT]:
    'The script Color waits for the field fld_22222222-2222-4222-8222-222222222222 of the prop "phase". The component type Color does not have it. The script runs again when the field comes back or when the script changes.',
}
const colorFault = {
  component: COLOR_COMPONENT,
  text: 'The script Color failed at the event time/advance: boom',
}
const SPRITE_TYPE = 'ct_7c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f'
const PAINTER_TYPE = 'ct_5c6d7e8f-9a0b-4c1d-8e2f-3a4b5c6d7e8f'
const IMAGE_FIELD = 'fld_8d2f3e4a-5b6c-4d7e-9f8a-0b1c2d3e4f5a'
const PAINTER_TARGET = 'fld_7d8e9f0a-1b2c-4d3e-9f4a-5b6c7d8e9f0a'
const POSTER_ENTITY = 'e_7f8a9b0c-1d2e-4f3a-9b4c-5d6e7f8a9b0c'
const SPRITE_COMPONENT = 'c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b'
const PAINTER_COMPONENT = 'c_6e7f8a9b-0c1d-4e2f-8a3b-4c5d6e7f8a9b'
const referenceFault = {
  component: PAINTER_COMPONENT,
  text: `The script Painter failed at the event time/advance: The reference "target" is not valid: no component has the ID ${SPRITE_ID}.`,
}
const posterComponents: InspectedComponent[] = [
  {
    id: SPRITE_COMPONENT,
    definition: {
      id: SPRITE_TYPE,
      label: 'Sprite',
      fields: [{ id: IMAGE_FIELD, label: 'image', type: 'bytes', accept: ['image/*'] }],
    },
    enabled: true,
    values: {},
  },
  {
    id: PAINTER_COMPONENT,
    definition: {
      id: PAINTER_TYPE,
      label: 'Painter',
      fields: [
        {
          id: PAINTER_TARGET,
          label: 'target',
          type: 'component',
          requires: [{ name: 'image', type: 'bytes', accept: 'image/*' }],
        },
      ],
    },
    enabled: true,
    values: { [PAINTER_TARGET]: SPRITE_ID },
    targetFields: {
      [PAINTER_TARGET]: {
        groups: [
          { label: 'Product', options: [{ id: SPRITE_COMPONENT, text: 'Sprite · c_8e9f0a1b in Poster · e_7f8a9b0c' }] },
        ],
        reference: {
          text: 'c_9d8c7b6a',
          problem: `The reference is not valid: no component has the ID ${SPRITE_ID}. Select a different component.`,
        },
      },
    },
  },
]
const SECOND_COLOR_COMPONENT = 'c_5e0c2f6a-1d4b-4c8e-9a7f-3b2d1e0f9a8c'
const sampleComponents: InspectedComponent[] = [
  { id: COUNTER_COMPONENT, definition: counterType, enabled: true, values: { [COUNT_FIELD]: 0 } },
  { id: COLOR_COMPONENT, definition: colorType, enabled: true, values: { [COLOR_FIELD]: '#1d4ed8' } },
]
const twoColors: InspectedComponent[] = [
  ...sampleComponents,
  { id: SECOND_COLOR_COMPONENT, definition: colorType, enabled: true, values: { [COLOR_FIELD]: '#b91c1c' } },
]
const assetField = { id: 'fld_9a0b1c2d-3e4f-4a5b-8c6d-7e8f9a0b1c2d', label: 'image', type: 'asset' as const }
const RING_ASSET = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const SECOND_ASSET = 'a_77aa12bc-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const MISSING_ASSET = 'a_00000000-0000-4000-8000-000000000000'
const RING_TEXT = 'Image · a_5f0e1d2c'
const assetGroups = [
  {
    options: [
      { id: RING_ASSET, text: RING_TEXT },
      { id: SECOND_ASSET, text: 'Image, Sound · a_77aa12bc' },
    ],
  },
]
const LONG_ASSET_TEXT = 'Portrait of the old king of the northern ring · a_5f0e1d2c'
const longAssetGroups = [{ options: [{ id: RING_ASSET, text: LONG_ASSET_TEXT }] }]
const THIRD_ASSET = 'a_99bb34de-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const BARE_ASSET = 'a_aa11cc22-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const NOT_SHOWN_ASSET = 'a_bb22dd33-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const HELD_ASSET = 'a_cc33ee44-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const assetListField: FieldDefinition = { id: 'f_outputs', label: 'outputs', type: 'asset-list' }
const listAssets: AssetOption[] = [
  { id: RING_ASSET, text: 'Image, Generation · a_5f0e1d2c', hash: RING_HASH },
  { id: SECOND_ASSET, text: 'Image, Generation · a_77aa12bc', hash: WIDE_HASH },
  { id: THIRD_ASSET, text: 'Image, Generation · a_99bb34de', hash: RING_HASH },
]
const thumbnailAssets: AssetOption[] = [
  { id: BARE_ASSET, text: 'Sound · a_aa11cc22' },
  { id: NOT_SHOWN_ASSET, text: 'Image · a_bb22dd33', hash: RING_HASH, initial: 'not-shown' },
  { id: HELD_ASSET, text: 'Image · a_cc33ee44', hash: RING_HASH, initial: 'held' },
]
const imageListField: FieldDefinition = { id: 'f_images', label: 'images', type: 'image-list' }
const twoImages: ImageItem[] = [
  { image: RING_HASH, candidate: RING_ASSET, notes: {} },
  { image: WIDE_HASH, notes: { dropped: 'fills 40 %', changed: 12 } },
]
const imageListProps = { field: imageListField, assets: listAssets, bytesUrl: specimenBytesUrl }
const assetListProps = { field: assetListField, assets: listAssets, bytesUrl: specimenBytesUrl }
const stageListField: FieldDefinition = { id: 'f_stages', label: 'stages', type: 'component-list' }
const stageItem = (index: number) => {
  const number = String(index + 1).padStart(2, '0')
  return { id: `c_${number}`, text: `File · c_1a2b3c${number} in asset ship · a_5f0e1d2c` }
}
const threeStages = [0, 1, 2].map(stageItem)
const missingStages = [stageItem(0), stageItem(1), { id: MISSING_ID }]
const twelveStages = Array.from({ length: 12 }, (_, index) => stageItem(index))
const stageProps = (items: readonly ComponentListItem[]) => ({
  field: stageListField,
  value: items.map((item) => item.id),
  items,
})
const reject = 'The workbench does not run. Start it, and try again.'
const select = (): void => undefined
const newType: NewType = {
  create: () => Promise.resolve({ ok: true }),
  labelError: (label) => typeLabelError(label, model),
}
const creating: NewType = { ...newType, create: () => new Promise(() => undefined) }
const typesSection = (props: { newType?: NewType; drive?: (steps: DriveSteps) => Promise<void> }) => {
  const section = (
    <div className='w-[288px] max-w-full bg-surface'>
      <ComponentTypesSection list={typeList(model, {})} newType={props.newType} />
    </div>
  )
  return props.drive === undefined ? section : <Drive drive={props.drive}>{section}</Drive>
}

const COIN_TYPE = 'ct_0c01ce00-0000-4000-8000-000000000001'
const SPRITE_LIST_TYPE = 'ct_0c01ce00-0000-4000-8000-000000000002'
const listComponent = (id: string, type: string) => ({ id, type, enabled: true, fields: {} })
const listModel: Model = {
  definitions: [
    { id: COIN_TYPE, label: 'Coin', fields: [] },
    imageType,
    { id: SPRITE_LIST_TYPE, label: 'Sprite', fields: [] },
  ],
  entities: [
    { id: 'e_0c01ce01', enabled: true, components: [listComponent('c_0c01ce01', IMAGE_TYPE)] },
    { id: 'e_0c01ce02', enabled: true, components: [listComponent('c_0c01ce02', IMAGE_TYPE)] },
  ],
  assets: [{ id: 'a_0c01ce03', enabled: true, components: [listComponent('c_0c01ce03', IMAGE_TYPE)] }],
}
const sidecar = (type: string) => JSON.stringify({ componentType: type, props: {} })
const listCode: CodePart = {
  'scripts/Coin.script.json': sidecar(COIN_TYPE),
  'views/Coin.view.json': sidecar(COIN_TYPE),
  'views/Sprite.view.json': sidecar(SPRITE_LIST_TYPE),
}
const looseCode: CodePart = {
  'scripts/Orphan.script.json': sidecar('ct_0c01ce00-0000-4000-8000-0000000000ff'),
  'views/Broken.view.json': '{',
}
// Forces the focus ring on the row of one type, as `Forced` does on a wrapper.
const FocusedRow = ({ type, children }: { type: string; children: ReactNode }) => {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.querySelector(`[data-type-row="${CSS.escape(type)}"]`)?.setAttribute('data-force', 'focus')
  }, [type])
  return <div ref={ref}>{children}</div>
}
const ITEM_LIST_TYPE = 'ct_0c01ce00-0000-4000-8000-000000000004'
const filterList = typeList(
  {
    ...listModel,
    definitions: [listModel.definitions[0], imageType, { id: ITEM_LIST_TYPE, label: 'Item', fields: [] }],
  },
  { 'scripts/Orphan.script.json': looseCode['scripts/Orphan.script.json'] },
)
const typeListSpecimen = (list: ReturnType<typeof typeList>, withNewType = true, initialFilter?: string) => (
  <div className='w-[288px] max-w-full bg-surface'>
    <ComponentTypeList
      rows={list.rows}
      loose={list.loose}
      newType={withNewType ? newType : undefined}
      onOpen={select}
      initialFilter={initialFilter}
    />
  </div>
)

/**
 * The entity list, the field row, the inspector, and the product panel.
 */
export const ProductPanelSpecimens = () => (
  <>
    <Specimen label='Entity list'>
      <div className='w-[288px]'>
        <EntityList items={listItems} onSelect={select} onCreate={keep} />
      </div>
    </Specimen>
    <Specimen label='Entity list, selected'>
      <div className='w-[288px]'>
        <EntityList items={listItems} selected={SWITCH_ENTITY} onSelect={select} onCreate={keep} />
      </div>
    </Specimen>
    <Specimen label='Entity list, empty'>
      <div className='w-[288px]'>
        <EntityList items={[]} onSelect={select} onCreate={keep} />
      </div>
    </Specimen>
    <Specimen label='Entity list, disabled entity'>
      <div className='w-[288px]'>
        <EntityList items={disabledItems} onSelect={select} onCreate={keep} />
      </div>
    </Specimen>
    <Specimen label='Entity list, script fault'>
      <div className='w-[288px]'>
        <EntityList items={scriptFaultItems} onSelect={select} onCreate={keep} />
      </div>
    </Specimen>
    <Specimen label='Entity list, problem marks'>
      <div className='w-[288px]'>
        <EntityList items={problemItems} onSelect={select} onCreate={keep} />
      </div>
    </Specimen>
    <Specimen label='Entity list, script waits'>
      <div className='w-[288px]'>
        <EntityList items={scriptWaitItems} onSelect={select} onCreate={keep} />
      </div>
    </Specimen>
    <Specimen label='Entity list, filter'>
      <div className='w-[288px]'>
        <EntityList
          items={filterItems}
          selected='e_1c33b402-0000'
          onSelect={select}
          onCreate={keep}
          initialFilter='coin'
        />
      </div>
    </Specimen>
    <Specimen label='Entity list, filter, no match'>
      <div className='w-[288px]'>
        <EntityList items={filterItems} onSelect={select} onCreate={keep} initialFilter='zzz' />
      </div>
    </Specimen>
    <Specimen label='List filter, empty'>
      <div className='w-[288px]'>
        <ListFilter label='Filter entities' value='' onChange={select} status='' />
      </div>
    </Specimen>
    <Specimen label='List filter, text'>
      <div className='w-[288px]'>
        <Forced state='focus' testId='list-filter-focus'>
          <ListFilter label='Filter entities' value='coin' onChange={select} status='3 of 30 entities shown' />
        </Forced>
      </div>
    </Specimen>
    <Specimen label='Field row, string'>
      <FieldRow field={field('color', 'string')} value='#1d4ed8' onChange={keep} onClear={keep} />
    </Specimen>
    <Specimen label='Field row, string, many lines'>
      <FieldRow field={field('notes', 'string')} value={'#####\n#...#\n#.@.#\n#####'} onChange={keep} onClear={keep} />
    </Specimen>
    <Specimen label='Field row, number'>
      <FieldRow field={field('count', 'number')} value={0} onChange={keep} onClear={keep} />
    </Specimen>
    <Specimen label='Field row, boolean'>
      <FieldRow field={field('on', 'boolean')} value onChange={keep} onClear={keep} />
    </Specimen>
    <Specimen label='Field row, reference'>
      <FieldRow
        field={field('target', 'reference')}
        value='e_5f0c1d2e'
        options={options}
        onChange={keep}
        onClear={keep}
      />
    </Specimen>
    <Specimen label='Field row, no value'>
      <FieldRow field={field('label', 'string')} value={undefined} onChange={keep} onClear={keep} />
    </Specimen>
    <Specimen label='Field row, saving'>
      <FieldRow
        field={field('count', 'number')}
        value={0}
        onChange={keep}
        onClear={keep}
        initial={{ state: 'saving', draft: '7' }}
      />
    </Specimen>
    <Specimen label='Field row, not saved'>
      <FieldRow
        field={field('color', 'string')}
        value='#1d4ed8'
        onChange={keep}
        onClear={keep}
        initial={{
          state: 'not-saved',
          draft: '#b91c1c',
          reason: 'The workbench does not run. Start it, and try again.',
        }}
      />
    </Specimen>
    <Specimen label='Field row, not saved, focus left'>
      <FieldRow
        field={field('count', 'number')}
        value={0}
        onChange={keep}
        onClear={keep}
        initial={{ state: 'not-saved', refused: 'abc', reason: 'Type a number.' }}
      />
    </Specimen>
    <Specimen label='Field row, not cleared'>
      <FieldRow
        field={field('count', 'number')}
        value={0}
        onChange={keep}
        onClear={keep}
        initial={{ state: 'not-cleared', reason: 'The workbench does not run. Start it, and try again.' }}
      />
    </Specimen>
    <Specimen label='Field row, live value, number'>
      <FieldRow
        field={field('count', 'number')}
        value={7}
        saved={{ value: 0 }}
        onChange={keep}
        onClear={keep}
        onKeepLive={keep}
      />
    </Specimen>
    <Specimen label='Field row, live value, string'>
      <FieldRow
        field={field('color', 'string')}
        value='#b91c1c'
        saved={{ value: '#1d4ed8' }}
        onChange={keep}
        onClear={keep}
        onKeepLive={keep}
      />
    </Specimen>
    <Specimen label='Field row, live value, boolean'>
      <FieldRow
        field={field('on', 'boolean')}
        value={false}
        saved={{ value: true }}
        onChange={keep}
        onClear={keep}
        onKeepLive={keep}
      />
    </Specimen>
    <Specimen label='Field row, live value, reference list'>
      <FieldRow
        field={{ id: 'f_cards', label: 'Cards', type: 'reference-list' }}
        value={cards}
        saved={{ value: ['e_2a3b4c5d'] }}
        options={cardOptions}
        onKeepLive={keep}
      />
    </Specimen>
    <Specimen label='Field row, live value, keep waits'>
      <FieldRow
        field={field('count', 'number')}
        value={7}
        saved={{ value: 0 }}
        onChange={keep}
        onClear={keep}
        onKeepLive={keep}
        initial={{ state: 'saving' }}
      />
    </Specimen>
    <Specimen label='Field row, live value, keep refused'>
      <FieldRow
        field={field('count', 'number')}
        value={7}
        saved={{ value: 0 }}
        onChange={keep}
        onClear={keep}
        onKeepLive={keep}
        initial={{ state: 'not-saved', reason: 'The workbench does not run. Start it, and try again.' }}
      />
    </Specimen>
    <Specimen label='Field row, disabled'>
      <FieldRow field={field('color', 'string')} value='#1d4ed8' />
    </Specimen>
    <Specimen label='Field row, reference list'>
      <FieldRow
        field={{ id: 'f_cards', label: 'Cards', type: 'reference-list' }}
        value={cards}
        options={cardOptions}
        onListChange={keep}
        onClear={keep}
      />
    </Specimen>
    <Specimen label='Field row, reference list, empty'>
      <FieldRow
        field={{ id: 'f_cards', label: 'Cards', type: 'reference-list' }}
        value={[]}
        options={cardOptions}
        onListChange={keep}
        onClear={keep}
      />
    </Specimen>
    <Specimen label='Field row, reference list, saving'>
      <FieldRow
        field={{ id: 'f_cards', label: 'Cards', type: 'reference-list' }}
        value={cards}
        options={cardOptions}
        onListChange={keep}
        onClear={keep}
        initial={{ state: 'saving' }}
      />
    </Specimen>
    <Specimen label='Field row, reference list, not saved'>
      <FieldRow
        field={{ id: 'f_cards', label: 'Cards', type: 'reference-list' }}
        value={cards}
        options={cardOptions}
        onListChange={keep}
        onClear={keep}
        initial={{ state: 'not-saved', reason: 'The workbench does not run. Start it, and try again.' }}
      />
    </Specimen>
    <Specimen label='Field row, reference list, disabled'>
      <FieldRow field={{ id: 'f_cards', label: 'Cards', type: 'reference-list' }} value={cards} options={cardOptions} />
    </Specimen>
    <Specimen label='Field row, component list'>
      <FieldRow {...stageProps(threeStages)} />
    </Specimen>
    <Specimen label='Field row, component list, empty'>
      <FieldRow {...stageProps([])} />
    </Specimen>
    <Specimen label='Field row, component list, not found'>
      <FieldRow {...stageProps(missingStages)} />
    </Specimen>
    <Specimen label='Field row, component list, twelve items'>
      <FieldRow {...stageProps(twelveStages)} />
    </Specimen>
    <Specimen label='Field row, component list, twelve items, all shown'>
      <FieldRow {...stageProps(twelveStages)} initialShowAll />
    </Specimen>
    <Specimen label='Field row, component list, narrow'>
      <div className='w-[390px] max-w-full' data-testid='component-list-narrow'>
        <FieldRow {...stageProps(missingStages)} />
      </div>
    </Specimen>
    <Specimen label='Field row, component'>
      <FieldRow
        field={componentField}
        value={SPRITE_ID}
        groups={componentGroups}
        reference={validReference}
        onChange={keep}
        onClear={keep}
      />
    </Specimen>
    <Specimen label='Field row, component, no value'>
      <FieldRow field={componentField} value={undefined} groups={componentGroups} onChange={keep} onClear={keep} />
    </Specimen>
    <Specimen label='Field row, component, not valid'>
      <FieldRow
        field={componentField}
        value={MISSING_ID}
        groups={componentGroups}
        reference={{
          text: 'c_00000000',
          problem: `The reference is not valid: no component has the ID ${MISSING_ID}. Select a different component.`,
        }}
        onChange={keep}
        onClear={keep}
      />
    </Specimen>
    <Specimen label='Field row, component, requirement not met'>
      <FieldRow
        field={componentField}
        value={COLOR_COMPONENT_ID}
        groups={[componentGroups[1]]}
        reference={{
          text: COLOR_COMPONENT_TEXT,
          problem:
            'The reference is not valid: Color · c_1a2b3c4d has no field "image" of the type "bytes" that accepts "image/*". Select a different component.',
        }}
        onChange={keep}
        onClear={keep}
      />
    </Specimen>
    <Specimen label='Field row, component, saving'>
      <FieldRow
        field={componentField}
        value={COLOR_COMPONENT_ID}
        groups={componentGroups}
        reference={{ text: COLOR_COMPONENT_TEXT }}
        onChange={keep}
        onClear={keep}
        initial={{ state: 'saving', draft: SPRITE_ID }}
      />
    </Specimen>
    <Specimen label='Field row, component, not saved'>
      <FieldRow
        field={componentField}
        value={COLOR_COMPONENT_ID}
        groups={componentGroups}
        reference={{ text: COLOR_COMPONENT_TEXT }}
        onChange={keep}
        onClear={keep}
        initial={{ state: 'not-saved', reason: 'The workbench does not run. Start it, and try again.' }}
      />
    </Specimen>
    <Specimen label='Field row, component, no input port'>
      <FieldRow field={componentField} value={SPRITE_ID} groups={componentGroups} reference={validReference} />
    </Specimen>
    <Specimen label='Field row, asset'>
      <FieldRow
        field={assetField}
        value={RING_ASSET}
        groups={assetGroups}
        reference={{ text: RING_TEXT }}
        onChange={keep}
        onClear={keep}
      />
    </Specimen>
    <Specimen label='Field row, asset, long name'>
      <div className='w-96 max-w-full'>
        <FieldRow
          field={assetField}
          value={RING_ASSET}
          groups={longAssetGroups}
          reference={{ text: LONG_ASSET_TEXT }}
          onChange={keep}
          onClear={keep}
        />
      </div>
    </Specimen>
    <Specimen label='Field row, asset, no value'>
      <FieldRow field={assetField} value={undefined} groups={assetGroups} onChange={keep} onClear={keep} />
    </Specimen>
    <Specimen label='Field row, asset, not an option'>
      <FieldRow
        field={assetField}
        value={MISSING_ASSET}
        groups={assetGroups}
        reference={{ text: 'a_00000000' }}
        onChange={keep}
        onClear={keep}
      />
    </Specimen>
    <Specimen label='Field row, asset, not saved'>
      <FieldRow
        field={assetField}
        value={RING_ASSET}
        groups={assetGroups}
        reference={{ text: RING_TEXT }}
        onChange={keep}
        onClear={keep}
        initial={{ state: 'not-saved', reason: reject }}
      />
    </Specimen>
    <Specimen label='Field row, asset list'>
      <FieldRow {...assetListProps} value={[RING_ASSET, SECOND_ASSET]} onListChange={keep} onClear={keep} />
    </Specimen>
    <Specimen label='Field row, asset list, saving'>
      <FieldRow
        {...assetListProps}
        value={[RING_ASSET, SECOND_ASSET]}
        onListChange={keep}
        onClear={keep}
        initial={{ state: 'saving' }}
      />
    </Specimen>
    <Specimen label='Field row, asset list, not saved'>
      <FieldRow
        {...assetListProps}
        value={[RING_ASSET, SECOND_ASSET]}
        onListChange={keep}
        onClear={keep}
        initial={{ state: 'not-saved', reason: reject }}
      />
    </Specimen>
    <Specimen label='Field row, asset list, disabled'>
      <FieldRow {...assetListProps} value={[RING_ASSET, SECOND_ASSET]} />
    </Specimen>
    <Specimen label='Field row, asset list, empty'>
      <FieldRow {...assetListProps} value={[]} onListChange={keep} onClear={keep} />
    </Specimen>
    <Specimen label='Field row, asset list, no value'>
      <FieldRow {...assetListProps} value={undefined} onListChange={keep} onClear={keep} />
    </Specimen>
    <Specimen label='Field row, asset list, thumbnail states'>
      <FieldRow
        {...assetListProps}
        assets={thumbnailAssets}
        value={[BARE_ASSET, NOT_SHOWN_ASSET, HELD_ASSET]}
        onListChange={keep}
        onClear={keep}
      />
    </Specimen>
    <Specimen label='Field row, image list'>
      <FieldRow {...imageListProps} value={twoImages} onClear={keep} />
    </Specimen>
    <Specimen label='Field row, image list, clearing'>
      <FieldRow {...imageListProps} value={twoImages} onClear={keep} initial={{ state: 'saving' }} />
    </Specimen>
    <Specimen label='Field row, image list, not cleared'>
      <FieldRow
        {...imageListProps}
        value={twoImages}
        onClear={keep}
        initial={{ state: 'not-cleared', reason: reject }}
      />
    </Specimen>
    <Specimen label='Field row, image list, disabled'>
      <FieldRow {...imageListProps} value={twoImages} />
    </Specimen>
    <Specimen label='Field row, image list, empty'>
      <FieldRow {...imageListProps} value={[]} onClear={keep} />
    </Specimen>
    <Specimen label='Field row, image list, no value'>
      <FieldRow {...imageListProps} value={undefined} onClear={keep} />
    </Specimen>
    <Specimen label='Field row, image list, image states'>
      <FieldRow
        {...imageListProps}
        value={[
          { image: RING_HASH, candidate: RING_ASSET, notes: {} },
          { image: WIDE_HASH, notes: {} },
        ]}
        imageStates={{ [RING_HASH]: 'not-shown', [WIDE_HASH]: 'held' }}
        onClear={keep}
      />
    </Specimen>
    <Specimen label='Inspector, nothing selected'>
      <EntityInspector options={options} types={specimenTypes} />
    </Specimen>
    <Specimen label='Inspector, an entity'>
      <EntityInspector
        entity={{ id: SAMPLE_ENTITY, name: 'Counter, Color', enabled: true, components: sampleComponents }}
        options={options}
        types={specimenTypes}
        onChange={keep}
        onClear={keep}
        onSetEntityEnabled={keep}
        onSetComponentEnabled={keep}
        onAddComponent={keep}
        onRemoveEntity={select}
        onRemoveComponent={select}
      />
    </Specimen>
    <Specimen label='Inspector, marked field'>
      <EntityInspector
        entity={{ id: SAMPLE_ENTITY, name: 'Counter, Color', enabled: true, components: sampleComponents }}
        options={options}
        types={specimenTypes}
        mark={{ component: COUNTER_COMPONENT, field: COUNT_FIELD, severity: 'error', n: 0 }}
      />
    </Specimen>
    <Specimen label='Inspector, type button'>
      <EntityInspector
        entity={{ id: SAMPLE_ENTITY, name: 'Counter, Color', enabled: true, components: sampleComponents }}
        options={options}
        types={specimenTypes}
        onOpenType={select}
      />
    </Specimen>
    <Specimen label='Inspector, type button, hover'>
      <Forced state='hover' testId='type-button-hover'>
        <EntityInspector
          entity={{ id: SAMPLE_ENTITY, name: 'Counter, Color', enabled: true, components: sampleComponents }}
          options={options}
          types={specimenTypes}
          onOpenType={select}
        />
      </Forced>
    </Specimen>
    <Specimen label='Inspector, type button, focus'>
      <Forced state='focus' testId='type-button-focus'>
        <EntityInspector
          entity={{ id: SAMPLE_ENTITY, name: 'Counter, Color', enabled: true, components: sampleComponents }}
          options={options}
          types={specimenTypes}
          onOpenType={select}
        />
      </Forced>
    </Specimen>
    <Specimen label='Inspector, two components of one type'>
      <EntityInspector
        entity={{ id: SAMPLE_ENTITY, name: 'Counter, Color, Color', enabled: true, components: twoColors }}
        options={options}
        types={specimenTypes}
        onChange={keep}
        onClear={keep}
        onSetEntityEnabled={keep}
        onSetComponentEnabled={keep}
        onAddComponent={keep}
        onRemoveEntity={select}
        onRemoveComponent={select}
      />
    </Specimen>
    <Specimen label='Inspector, disabled component'>
      <EntityInspector
        entity={{
          id: SAMPLE_ENTITY,
          name: 'Counter, Color',
          enabled: true,
          components: [sampleComponents[0], { ...sampleComponents[1], enabled: false }],
        }}
        options={options}
        types={specimenTypes}
        onChange={keep}
        onClear={keep}
        onSetEntityEnabled={keep}
        onSetComponentEnabled={keep}
        onAddComponent={keep}
        onRemoveEntity={select}
        onRemoveComponent={select}
      />
    </Specimen>
    <Specimen label='Inspector, script fault'>
      <EntityInspector
        entity={{ id: SAMPLE_ENTITY, name: 'Counter, Color', enabled: true, components: sampleComponents }}
        options={options}
        types={specimenTypes}
        onChange={keep}
        onClear={keep}
        onSetEntityEnabled={keep}
        onSetComponentEnabled={keep}
        onAddComponent={keep}
        onRemoveEntity={select}
        onRemoveComponent={select}
        fault={colorFault}
      />
    </Specimen>
    <Specimen label='Inspector, script waits'>
      <EntityInspector
        entity={{ id: SAMPLE_ENTITY, name: 'Counter, Color', enabled: true, components: sampleComponents }}
        options={options}
        types={specimenTypes}
        onChange={keep}
        onClear={keep}
        onSetEntityEnabled={keep}
        onSetComponentEnabled={keep}
        onAddComponent={keep}
        onRemoveEntity={select}
        onRemoveComponent={select}
        waits={colorWaits}
      />
    </Specimen>
    <Specimen label='Inspector, reference fault'>
      <EntityInspector
        entity={{ id: POSTER_ENTITY, name: 'Sprite, Painter', enabled: true, components: posterComponents }}
        options={options}
        types={specimenTypes}
        onChange={keep}
        onClear={keep}
        onSetEntityEnabled={keep}
        onSetComponentEnabled={keep}
        onAddComponent={keep}
        onRemoveEntity={select}
        onRemoveComponent={select}
        fault={referenceFault}
      />
    </Specimen>
    <Specimen label='Inspector, flag saving'>
      <EntityInspector
        entity={{ id: SAMPLE_ENTITY, name: 'Counter, Color', enabled: true, components: sampleComponents }}
        options={options}
        types={specimenTypes}
        onChange={keep}
        onClear={keep}
        onSetEntityEnabled={keep}
        onSetComponentEnabled={keep}
        onAddComponent={keep}
        onRemoveEntity={select}
        onRemoveComponent={select}
        initialFlag={{ state: 'saving' }}
      />
    </Specimen>
    <Specimen label='Inspector, flag not saved'>
      <EntityInspector
        entity={{ id: SAMPLE_ENTITY, name: 'Counter, Color', enabled: true, components: sampleComponents }}
        options={options}
        types={specimenTypes}
        onChange={keep}
        onClear={keep}
        onSetEntityEnabled={keep}
        onSetComponentEnabled={keep}
        onAddComponent={keep}
        onRemoveEntity={select}
        onRemoveComponent={select}
        initialFlag={{ state: 'not-saved', reason: reject }}
      />
    </Specimen>
    <Specimen label='Component types'>{typesSection({ newType })}</Specimen>
    <Specimen label='Component types, new type form'>
      {typesSection({
        newType,
        drive: async ({ press }) => {
          await press('New component type')
        },
      })}
    </Specimen>
    <Specimen label='Component types, label error'>
      {typesSection({
        newType,
        drive: async ({ press, type }) => {
          await press('New component type')
          await type('Label', 'Color')
          await press('Create')
        },
      })}
    </Specimen>
    <Specimen label='Component types, creating'>
      {typesSection({
        newType: creating,
        drive: async ({ press, type }) => {
          await press('New component type')
          await type('Label', 'Player')
          await press('Create')
        },
      })}
    </Specimen>
    <Specimen label='Component types, disabled'>{typesSection({})}</Specimen>
    <Specimen label='Component type list, no type'>{typeListSpecimen({ rows: [], loose: [] })}</Specimen>
    <Specimen label='Component type list'>
      <FocusedRow type={IMAGE_TYPE}>{typeListSpecimen(typeList(listModel, listCode))}</FocusedRow>
    </Specimen>
    <Specimen label='Component type list, no component type'>
      {typeListSpecimen(typeList({ ...listModel, definitions: listModel.definitions.slice(0, 2) }, looseCode))}
    </Specimen>
    <Specimen label='Component type list, filter'>
      {typeListSpecimen({ rows: filterList.rows, loose: [] }, true, 'co')}
    </Specimen>
    <Specimen label='Component type list, filter, no match'>{typeListSpecimen(filterList, true, 'zzz')}</Specimen>
    <Specimen label='Product panel'>
      <div className='w-[720px] max-w-full'>
        <ProductPanel
          model={model}
          scope={[{ store: 'product', model }]}
          source='product'
          bytesUrl={specimenBytesUrl}
          imports={idleImports}
          onSource={select}
          selected={SAMPLE_ENTITY}
          onSelect={select}
          onChange={keep}
          onClear={keep}
          newType={newType}
        />
      </div>
    </Specimen>
    <Specimen label='Product panel, running'>
      <div className='w-[720px] max-w-full'>
        <ProductPanel
          model={model}
          scope={[{ store: 'product', model }]}
          source='product'
          bytesUrl={specimenBytesUrl}
          imports={idleImports}
          onSource={select}
          selected={SAMPLE_ENTITY}
          onSelect={select}
          onChange={keep}
          onClear={keep}
          run='running'
          liveAssets={[runOnlyItem]}
          live={{ [COUNTER_COMPONENT]: { [COUNT_FIELD]: 7 } }}
          onKeepLive={keep}
        />
      </div>
    </Specimen>
    <Specimen label='Product panel, paused'>
      <div className='w-[720px] max-w-full'>
        <ProductPanel
          model={model}
          scope={[{ store: 'product', model }]}
          source='product'
          bytesUrl={specimenBytesUrl}
          imports={idleImports}
          onSource={select}
          selected={SAMPLE_ENTITY}
          onSelect={select}
          onChange={keep}
          onClear={keep}
          run='paused'
          live={{ [COUNTER_COMPONENT]: { [COUNT_FIELD]: 7 } }}
          onKeepLive={keep}
        />
      </div>
    </Specimen>
    <Specimen label='Product panel, asset selected'>
      <div className='w-[720px] max-w-full'>
        <ProductPanel
          model={model}
          scope={[{ store: 'product', model }]}
          source='product'
          bytesUrl={specimenBytesUrl}
          imports={idleImports}
          onSource={select}
          onSelect={select}
          selectedAsset={model.assets[0].id}
          onSelectAsset={select}
          assetEntry={{ mediaType: 'image/png', size: 70, width: 2, height: 2 }}
          onChange={keep}
          onClear={keep}
        />
      </div>
    </Specimen>
    <Specimen label='Inspector, asset, Remove asset'>
      <AssetInspector />
    </Specimen>
    <Specimen label='Inspector, asset, Remove asset, loading'>
      <AssetInspector removing='asset' />
    </Specimen>
    <Specimen label='Inspector, asset, Remove asset, disabled'>
      <AssetInspector onRemoveAsset={undefined} />
    </Specimen>
    <Specimen label='Product panel, workbench'>
      <div className='w-[720px] max-w-full'>
        <ProductPanel
          model={workbenchModel}
          scope={workbenchScope}
          source='workbench'
          bytesUrl={specimenBytesUrl}
          imports={{ ...idleImports, note: 'An import adds an asset to the product.' }}
          onSource={select}
          selected={GENERATOR_ENTITY}
          onSelect={select}
          onChange={keep}
          onClear={keep}
        />
      </div>
    </Specimen>
    <Specimen label='Product panel, model not correct'>
      <div className='w-[720px] max-w-full' data-testid='product-panel-model-not-correct'>
        <ProductPanel
          model={model}
          scope={[{ store: 'product', model }]}
          source='product'
          bytesUrl={specimenBytesUrl}
          imports={idleImports}
          onSource={select}
          onSelect={select}
          notCorrect
          onShowProblems={() => undefined}
        />
      </div>
    </Specimen>
  </>
)
