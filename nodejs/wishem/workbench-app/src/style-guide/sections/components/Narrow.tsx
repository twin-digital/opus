import type { ComponentTypeDefinition, ImageItem } from '@thrashplay/wishem-core'
import { COLOR_COMPONENT, COLOR_FIELD, COLOR_TYPE, SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import { AppBar } from '../../../components/AppBar.js'
import { AssetList } from '../../../components/AssetList.js'
import { Button, Callout, Field, Panel, Select, type SelectOption, TextInput } from '@thrashplay/wishem-ui'
import { EntityInspector } from '../../../components/EntityInspector.js'
import { EntityList, type EntityListItem } from '../../../components/EntityList.js'
import { FieldRow } from '../../../components/FieldRow.js'
import { ImportControls } from '../../../components/ImportControls.js'
import { ProductPanel } from '../../../components/ProductPanel.js'
import { RunBar } from '../../../components/RunBar.js'
import { ScriptFaultCallout } from '../../../tools/ScriptFault.js'
import { Specimen } from '../../Specimen.js'
import {
  idleImports,
  longItems,
  longResults,
  RING_HASH,
  specimenBytesUrl,
  specimenItems,
  WIDE_HASH,
} from './AssetSpecimens.js'
import { GENERATOR_ENTITY, workbenchModel, workbenchScope } from './workbench-panel.js'

const noop = () => undefined
const kinds: SelectOption[] = [{ value: 'enemy', label: 'Enemy' }]
const LONG_WORD = 'a'.repeat(60)
const colorType: ComponentTypeDefinition = {
  id: COLOR_TYPE,
  label: 'Color',
  fields: [{ id: COLOR_FIELD, label: 'color', type: 'string' }],
}
const keep = () => Promise.resolve({ saved: true } as const)
const reset = () => Promise.resolve({ reset: true } as const)
const WORKBENCH_FAULT = 'The script AppBar failed at the event changed: boom. Correct the script, then press Resume.'
const narrowImages: ImageItem[] = [
  {
    image: RING_HASH,
    candidate: 'a_5f0e1d2c-0001',
    notes: { prompt: 'a long value that does not fit the column, so it wraps beside the thumbnail' },
  },
  { image: WIDE_HASH, notes: { changed: 12 } },
]
const FAULT = 'The script Color failed at the event time/advance: boom'
const WAIT =
  'The script Color waits for the field fld_22222222-2222-4222-8222-222222222222 of the prop "phase". The component type Color does not have it. The script runs again when the field comes back or when the script changes.'
const waitItems: EntityListItem[] = [
  { id: SAMPLE_ENTITY, name: 'Counter, Color', shortId: 'e_99969ed3', enabled: true, scriptWaits: true },
]

/**
 * The panel with a form and the callout with a long word, each in a box of 260 pixels, and the inspector and the
 * run bar with the fault of a script, and the inspector and the entity list with a waiting script, each in a box of
 * 390 pixels. The product panel with the workbench model shows in a viewport below 768 pixels, where the panel has one
 * column.
 */
export const Narrow = () => (
  <div className='grid items-start gap-4 min-[900px]:grid-cols-2'>
    <Specimen label='Panel, narrow'>
      <div className='w-[260px] p-2' data-testid='panel-narrow'>
        <Panel
          title='A long panel title that does not fit the width'
          footer={
            <>
              <Button variant='quiet'>Reset values</Button>
              <Button>Cancel</Button>
              <Button variant='maker'>Apply changes</Button>
            </>
          }
        >
          <Field label='Name'>
            <TextInput defaultValue='Cave bat' />
          </Field>
          <Field label='Kind'>
            <Select options={kinds} value='enemy' onChange={noop} />
          </Field>
        </Panel>
      </div>
    </Specimen>
    <Specimen label='Inspector, script fault, narrow'>
      <div className='w-[390px]' data-testid='inspector-fault-narrow'>
        <EntityInspector
          entity={{
            id: SAMPLE_ENTITY,
            name: 'Counter, Color',
            enabled: true,
            components: [
              { id: COLOR_COMPONENT, definition: colorType, enabled: true, values: { [COLOR_FIELD]: '#1d4ed8' } },
            ],
          }}
          options={[]}
          types={[{ id: COLOR_TYPE, label: 'Color' }]}
          onChange={keep}
          onClear={keep}
          onSetEntityEnabled={keep}
          onSetComponentEnabled={keep}
          fault={{ component: COLOR_COMPONENT, text: FAULT }}
        />
      </div>
    </Specimen>
    <Specimen label='Inspector, script waits, narrow'>
      <div className='w-[390px]' data-testid='inspector-waits-narrow'>
        <EntityInspector
          entity={{
            id: SAMPLE_ENTITY,
            name: 'Counter, Color',
            enabled: true,
            components: [
              { id: COLOR_COMPONENT, definition: colorType, enabled: true, values: { [COLOR_FIELD]: '#1d4ed8' } },
            ],
          }}
          options={[]}
          types={[{ id: COLOR_TYPE, label: 'Color' }]}
          onChange={keep}
          onClear={keep}
          onSetEntityEnabled={keep}
          onSetComponentEnabled={keep}
          waits={{ [COLOR_COMPONENT]: WAIT }}
        />
      </div>
    </Specimen>
    <Specimen label='Entity list, script waits, narrow'>
      <div className='w-[390px]' data-testid='entity-list-waits-narrow'>
        <EntityList items={waitItems} onSelect={noop} />
      </div>
    </Specimen>
    <Specimen label='Run bar, script fault, narrow'>
      <div className='w-[390px] p-4' data-testid='run-bar-fault-narrow'>
        <RunBar
          state={{
            status: 'Paused',
            enabled: new Set(['stop', 'resume', 'back']),
            readout: { ticks: 3, seconds: '0.15' },
          }}
          alert={`${FAULT}. Correct the script, then press Resume.`}
        />
      </div>
    </Specimen>
    <Specimen label='Run controls, failed reload, narrow'>
      <div className='w-[390px] p-4' data-testid='run-controls-reload-narrow'>
        <RunBar
          state={{
            status: 'Running',
            enabled: new Set(['stop', 'pause']),
            readout: { ticks: 57, seconds: '2.85' },
          }}
          alert="The scripts cannot be loaded again: Count.ts: the code file cannot be loaded: SyntaxError: Unexpected token '}'. The construct runs the earlier code."
        />
      </div>
    </Specimen>
    <Specimen label='Run controls, fault after a reload, narrow'>
      <div className='w-[390px] p-4' data-testid='run-controls-fault-reload-narrow'>
        <RunBar
          state={{
            status: 'Paused',
            enabled: new Set(['stop', 'resume', 'back']),
            readout: { ticks: 3, seconds: '0.15' },
          }}
          alert={`${FAULT}. The construct has the new code. Press Resume to continue.`}
        />
      </div>
    </Specimen>
    <div className='md:hidden'>
      <Specimen label='Product panel, workbench, narrow'>
        <div className='w-[390px] max-w-full' data-testid='product-panel-workbench-narrow'>
          <ProductPanel
            model={workbenchModel}
            scope={workbenchScope}
            source='workbench'
            bytesUrl={specimenBytesUrl}
            imports={{ ...idleImports, note: 'An import adds an asset to the product.' }}
            onSource={noop}
            selected={GENERATOR_ENTITY}
            onSelect={noop}
            onChange={keep}
            onClear={keep}
          />
        </div>
      </Specimen>
    </div>
    <Specimen label='Field row, image list, narrow'>
      <div className='w-[320px]' data-testid='image-list-narrow'>
        <FieldRow
          field={{ id: 'f_images', label: 'images', type: 'image-list' }}
          value={narrowImages}
          assets={[{ id: 'a_5f0e1d2c-0001', text: 'Image, Generation · a_5f0e1d2c', hash: RING_HASH }]}
          bytesUrl={specimenBytesUrl}
          onClear={keep}
        />
      </div>
    </Specimen>
    <Specimen label='Asset list, narrow'>
      <div className='w-[390px] max-w-full' data-testid='asset-list-narrow'>
        <AssetList items={[...specimenItems, ...longItems]} bytesUrl={specimenBytesUrl} />
      </div>
    </Specimen>
    <Specimen label='Import, results, narrow'>
      <div className='w-[390px] max-w-full' data-testid='import-results-narrow'>
        <ImportControls {...idleImports} results={longResults} />
      </div>
    </Specimen>
    <Specimen label='Asset list, empty, narrow'>
      <div className='w-[390px] max-w-full' data-testid='asset-list-empty-narrow'>
        <AssetList items={[]} bytesUrl={specimenBytesUrl} />
      </div>
    </Specimen>
    <Specimen label='App bar, reset title, narrow'>
      <div className='w-[390px]' data-testid='app-bar-reset-narrow'>
        <AppBar title='A title that is much longer than the bar can show' onResetTitle={reset} />
      </div>
    </Specimen>
    <Specimen label='App bar, reset title saving, narrow'>
      <div className='w-[390px]' data-testid='app-bar-reset-saving-narrow'>
        <AppBar title='Wishem' onResetTitle={reset} initialReset={{ state: 'saving' }} />
      </div>
    </Specimen>
    <Specimen label='App bar, reset title not reset, narrow'>
      <div className='w-[390px]' data-testid='app-bar-reset-not-reset-narrow'>
        <AppBar
          title='Wishem'
          onResetTitle={reset}
          initialReset={{ state: 'not-reset', reason: 'A fault of the script AppBar holds the construct.' }}
        />
      </div>
    </Specimen>
    <Specimen label='Workbench script fault, narrow'>
      <div className='w-[390px]' data-testid='workbench-fault-narrow'>
        <ScriptFaultCallout text={WORKBENCH_FAULT} component='AppBar C_5D1F8A3E' onResume={noop} />
      </div>
    </Specimen>
    <Specimen label='Workbench script fault, resuming, narrow'>
      <div className='w-[390px]' data-testid='workbench-fault-resuming-narrow'>
        <ScriptFaultCallout text={WORKBENCH_FAULT} component='AppBar C_5D1F8A3E' busy onResume={noop} />
      </div>
    </Specimen>
    <Specimen label='Workbench script fault, script process stopped, narrow'>
      <div className='w-[390px]' data-testid='workbench-fault-stopped-narrow'>
        <ScriptFaultCallout text='The workbench scripts stopped: The workbench script process ended with the exit code 1.' />
      </div>
    </Specimen>
    <Specimen label='Callout, narrow'>
      <div className='w-[260px] p-2' data-testid='callout-narrow'>
        <Callout variant='warning' title='Check this.'>
          {LONG_WORD}
        </Callout>
      </div>
    </Specimen>
  </div>
)
