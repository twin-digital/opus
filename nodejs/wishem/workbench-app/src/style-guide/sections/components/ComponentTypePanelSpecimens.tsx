import { useState } from 'react'
import { ComponentTypePanel, type ComponentTypePanelProps } from '../../../components/ComponentTypePanel.js'
import { RemoveTypeControl, type RemoveTypeControlProps } from '../../../components/RemoveTypeControl.js'
import { ScriptStatusBadge } from '../../../components/ScriptStatusBadge.js'
import type { ScriptInfo, ScriptStatus } from '../../../components/script-status.js'
import { Specimen } from '../../Specimen.js'

const noop = () => undefined

const WISH = 'Change the color at each tick: blue, red, green, then yellow.'

const CODE = `import type { Handlers } from './Color.script.gen.js'

/** The colors of the sample entity, in the order of the ticks. */
const COLORS = ['#1d4ed8', '#b91c1c', '#15803d', '#a16207']

export default {
  'time/advance': (_props, { event }) => ({ color: COLORS[event.ticks % COLORS.length] }),
} satisfies Handlers
`

export const color: ScriptInfo = {
  status: 'from-wish',
  codePath: 'scripts/Color.ts',
  code: CODE,
  views: [{ name: 'ClearColor', kind: 'react' }],
  secrets: [],
  stored: { text: WISH, by: 'designer' },
}

const base: ComponentTypePanelProps = {
  label: 'Color',
  target: 'product',
  fields: [{ id: 'fld_color', label: 'color', type: 'string', count: { entities: 1, assets: 0 } }],
  typeLabels: ['Player', 'Sprite'],
  types: [
    { id: 'ct_color', label: 'Color' },
    { id: 'ct_image', label: 'Image' },
  ],
  typeCount: { entities: 1, assets: 0 },
  edit: {
    onAddField: () => Promise.resolve({ saved: true }),
    onRename: () => Promise.resolve({ saved: true }),
    onRemoveField: () => Promise.resolve({ saved: true }),
    onRemoveType: () => Promise.resolve({ saved: true }),
  },
  info: color,
  entityCount: 1,
  secrets: [],
  storedSecrets: { status: 'ready', names: [] },
  onSaveKey: () => Promise.resolve({ ok: true }),
  tab: 'wish',
  onTab: noop,
  box: { key: 0, draft: WISH },
  working: false,
  gone: false,
  onSend: noop,
  onStop: noop,
  onBack: noop,
}

const STATUSES: readonly ScriptStatus[] = ['none', 'from-wish', 'hand-written', 'error']

/**
 * The panel with its own tab, so the tabs work in the specimen.
 */
export const Panel = (props: Partial<ComponentTypePanelProps>) => {
  const [tab, setTab] = useState<'wish' | 'code'>(props.tab ?? 'wish')
  return <ComponentTypePanel {...base} {...props} tab={tab} onTab={setTab} />
}

const FIELDS = [
  { id: 'fld_x', label: 'x', type: 'number', count: { entities: 2, assets: 0 } },
  { id: 'fld_title', label: 'title', type: 'string', count: { entities: 0, assets: 0 } },
]

const REFUSAL = 'The workbench failed to apply the change.'

const Remove = (props: Partial<RemoveTypeControlProps>) => (
  <div className='w-[288px] max-w-full bg-surface px-4 py-3'>
    <RemoveTypeControl
      label='Player'
      count={{ entities: 0, assets: 0 }}
      disabled={false}
      onRemove={() => Promise.resolve({ saved: true })}
      {...props}
    />
  </div>
)

const sprite: ScriptInfo = { status: 'none', views: [{ name: 'Sprite', kind: 'react' }], secrets: [] }

/**
 * The script status badge and the component type panel in each state.
 */
export const ComponentTypePanelSpecimens = () => (
  <div className='grid gap-4'>
    <Specimen label='Script status'>
      <div className='flex flex-wrap items-center gap-3 bg-surface p-4' data-testid='script-status'>
        {STATUSES.map((status) => (
          <ScriptStatusBadge key={status} status={status} />
        ))}
      </div>
    </Specimen>
    <Specimen label='Component type panel, wish'>
      <div data-testid='ctp-wish'>
        <Panel />
      </div>
    </Specimen>
    <Specimen label='Component type panel, wish of the agent'>
      <div data-testid='ctp-agent'>
        <Panel info={{ ...color, stored: { text: WISH, by: 'agent' } }} />
      </div>
    </Specimen>
    <Specimen label='Component type panel, code'>
      <div data-testid='ctp-code'>
        <Panel tab='code' />
      </div>
    </Specimen>
    <Specimen label='Component type panel, no script'>
      <div data-testid='ctp-none'>
        <Panel
          label='Sprite'
          fields={[]}
          info={sprite}
          entityCount={0}
          typeCount={{ entities: 0, assets: 0 }}
          box={{ key: 0, draft: '' }}
        />
      </div>
    </Specimen>
    <Specimen label='Component type panel, error'>
      <div data-testid='ctp-error'>
        <Panel
          info={{ ...color, status: 'error' }}
          faultText='The script Color failed at the event time/advance: Error: boom'
        />
      </div>
    </Specimen>
    <Specimen label='Component type panel, working'>
      <div data-testid='ctp-working'>
        <Panel working />
      </div>
    </Specimen>
    <Specimen label='Component type panel, another wish runs'>
      <div data-testid='ctp-other'>
        <Panel disabledReason='A wish runs.' />
      </div>
    </Specimen>
    <Specimen label='Component type panel, not sent'>
      <div data-testid='ctp-not-sent'>
        <Panel sendLine='Not sent. The connection ended before an answer.' />
      </div>
    </Specimen>
    <Specimen label='Component type panel, disabled'>
      <div data-testid='ctp-disabled'>
        <Panel disabledReason='Not connected' edit={undefined} />
      </div>
    </Specimen>
    <Specimen label='Component type panel, gone'>
      <div data-testid='ctp-gone'>
        <Panel gone />
      </div>
    </Specimen>
    <Specimen label='Component type panel, narrow'>
      <div className='w-[320px]' data-testid='ctp-narrow'>
        <Panel />
      </div>
    </Specimen>
    <Specimen label='Remove component type, used'>
      <Remove count={{ entities: 2, assets: 1 }} initial={{}} />
    </Specimen>
    <Specimen label='Remove component type, check'>
      <Remove initial={{}} />
    </Specimen>
    <Specimen label='Remove component type, removing'>
      <Remove initial={{ removing: true }} />
    </Specimen>
    <Specimen label='Remove component type, refused'>
      <Remove initial={{ error: REFUSAL }} />
    </Specimen>
    <Specimen label='Component type panel, fields'>
      <div data-testid='ctp-fields'>
        <Panel label='Player' fields={FIELDS} typeCount={{ entities: 2, assets: 0 }} entityCount={2} />
      </div>
    </Specimen>
    <Specimen label='Component type panel, no fields'>
      <div data-testid='ctp-no-fields'>
        <Panel label='Sprite' fields={[]} info={sprite} entityCount={0} typeCount={{ entities: 0, assets: 0 }} />
      </div>
    </Specimen>
    <Specimen label='Component type panel, disabled controls'>
      <div data-testid='ctp-disabled-controls'>
        <Panel label='Player' fields={FIELDS} edit={undefined} />
      </div>
    </Specimen>
    <Specimen label='Component type panel, fields, narrow'>
      <div className='w-[320px]' data-testid='ctp-fields-narrow'>
        <Panel label='Player' fields={FIELDS} />
      </div>
    </Specimen>
  </div>
)
