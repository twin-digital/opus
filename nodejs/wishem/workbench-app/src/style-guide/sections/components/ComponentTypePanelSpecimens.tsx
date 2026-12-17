import { useState } from 'react'
import {
  ComponentTypePanel,
  type ComponentTypePanelProps,
  type EditOutcome,
  type NewCodeProps,
  type TypeEditProps,
} from '../../../components/ComponentTypePanel.js'
import { ScriptStatusBadge } from '../../../components/ScriptStatusBadge.js'
import type { ScriptInfo, ScriptStatus } from '../../../components/script-status.js'
import { fieldLabelError, typeLabelError } from '../../../components/type-edit.js'
import type { OwnerCount } from '../../../components/type-edit.js'
import { Drive } from '../../Drive.js'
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

const SIDECAR = `{
  "componentType": "ct_specimen"
}
`

const VIEW = `export const ClearColor = () => null
`

const ONE_FILE = [{ path: 'scripts/Color.ts', text: CODE }]
const FILES = [
  ...ONE_FILE,
  { path: 'scripts/Color.script.json', text: SIDECAR },
  { path: 'views/ClearColor.tsx', text: VIEW },
  { path: 'views/ClearColor.view.json', text: SIDECAR },
]

const done = (): Promise<EditOutcome> => Promise.resolve({ ok: true })

/**
 * The edit callbacks of a specimen. `type` is the type that the checks read.
 */
const editOf = (
  type: { label: string; fields: TypeEditProps['fields'] },
  uses: OwnerCount = { entities: 0, assets: 0 },
): NonNullable<TypeEditProps['edit']> => ({
  rename: done,
  remove: done,
  labelError: (label) =>
    typeLabelError(
      label,
      {
        assets: [],
        entities: [],
        definitions: [
          { id: 'ct_specimen', label: type.label, fields: [] },
          { id: 'ct_other', label: 'Enemy', fields: [] },
        ],
      },
      'ct_specimen',
    ),
  uses,
  addField: done,
  renameField: done,
  removeField: done,
  fieldLabelError: (label, self) =>
    fieldLabelError(label, { id: 'ct_specimen', label: type.label, fields: [...type.fields] }, self),
  values: () => ({ entities: 2, assets: 0 }),
})

const colorFields: TypeEditProps['fields'] = [{ id: 'fld_color', label: 'color', type: 'string' }]
const playerFields: TypeEditProps['fields'] = [
  { id: 'fld_x', label: 'x', type: 'number' },
  { id: 'fld_title', label: 'title', type: 'string' },
]
const assetTypes = [
  { id: 'ct_image', label: 'Image' },
  { id: 'ct_sound', label: 'Sound' },
]

const base: ComponentTypePanelProps = {
  label: 'Color',
  target: 'product',
  fields: colorFields,
  assetTypes,
  edit: editOf({ label: 'Color', fields: colorFields }),
  info: color,
  entityCount: 1,
  secrets: [],
  storedSecrets: { status: 'ready', names: [] },
  onSaveKey: () => Promise.resolve({ ok: true }),
  files: ONE_FILE,
  file: undefined,
  onFile: noop,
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
export const Panel = ({ noEdit = false, ...props }: Partial<ComponentTypePanelProps> & { noEdit?: boolean }) => {
  const [tab, setTab] = useState<'wish' | 'code'>(props.tab ?? 'wish')
  const [file, setFile] = useState(props.file)
  const { edit: _edit, ...rest } = { ...base, ...props }
  const edit = props.edit ?? base.edit
  return (
    <ComponentTypePanel
      {...rest}
      {...(!noEdit && edit !== undefined && { edit })}
      file={file}
      onFile={setFile}
      tab={tab}
      onTab={setTab}
    />
  )
}

const player = {
  label: 'Player',
  fields: playerFields,
  entityCount: 0,
  info: { status: 'none', views: [], secrets: [] },
} as const

/**
 * The panel of `Player` with two fields, driven to a state of its fields.
 */
const PlayerPanel = ({
  drive,
  edit,
  noEdit,
}: {
  drive?: (steps: Parameters<Parameters<typeof Drive>[0]['drive']>[0]) => Promise<void>
  edit?: NonNullable<TypeEditProps['edit']>
  noEdit?: boolean
}) => {
  const panel = (
    <Panel
      label={player.label}
      fields={player.fields}
      info={player.info}
      entityCount={player.entityCount}
      box={{ key: 0, draft: '' }}
      edit={edit ?? editOf(player)}
      {...(noEdit === true && { noEdit })}
    />
  )
  return drive === undefined ? panel : <Drive drive={drive}>{panel}</Drive>
}

const MARKS = ['error', 'warning', 'message'] as const

const playerScript = [
  { path: 'scripts/Player.ts', text: 'export default {}\n' },
  { path: 'scripts/Player.script.json', text: SIDECAR },
]

const playerView = [
  { path: 'views/Player.tsx', text: 'export const Player = () => null\n' },
  { path: 'views/Player.view.json', text: SIDECAR },
]
const missingOf = { sidecar: 'views/Player.view.json', labels: ['score', 'lives'] }
const viewInfo: ScriptInfo = { status: 'none', views: [{ name: 'Player', kind: 'view' }], secrets: [] }

const newCodeOf = (extra: Partial<NewCodeProps> = {}): NewCodeProps => ({
  script: true,
  view: true,
  adding: false,
  onNew: noop,
  onName: noop,
  onCreate: noop,
  onCancel: noop,
  onAdd: noop,
  ...extra,
})

/**
 * The panel of `Player` on the tab `Code`, with the controls of new code. The question takes a name and closes.
 */
const NewCodePanel = ({ newCode, ...props }: Partial<ComponentTypePanelProps> & { newCode: NewCodeProps }) => {
  const { question: first, ...rest } = newCode
  const [question, setQuestion] = useState(first)
  return (
    <Panel
      label={player.label}
      fields={player.fields}
      info={player.info}
      entityCount={player.entityCount}
      box={{ key: 0, draft: '' }}
      tab='code'
      files={[]}
      {...props}
      newCode={{
        ...rest,
        ...(question !== undefined && { question }),
        onName: (name) => {
          setQuestion((current) => current && { kind: current.kind, name })
        },
        onCancel: () => {
          setQuestion(undefined)
        },
      }}
    />
  )
}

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
    <Specimen label='Code, marked line'>
      <div className='grid gap-4' data-testid='ctp-code-marked'>
        {MARKS.map((severity) => (
          <Panel
            key={severity}
            tab='code'
            codeMark={severity === 'error' ? 'error' : undefined}
            markedLine={{
              line: 7,
              scroll: false,
              severity,
              message: `The ${severity} of the script Color in the handler.`,
            }}
          />
        ))}
      </div>
    </Specimen>
    <Specimen label='Code, line not in the file'>
      <div data-testid='ctp-code-gone'>
        <Panel
          tab='code'
          markedLine={{ line: 40, scroll: false, severity: 'error', message: 'The script Color failed.' }}
        />
      </div>
    </Specimen>
    <Specimen label='Code, files of a type'>
      <div data-testid='ctp-code-files'>
        <Panel tab='code' files={FILES} codeMark='warning' />
      </div>
    </Specimen>
    <Specimen label='Component type panel, no script'>
      <div data-testid='ctp-none'>
        <Panel label='Sprite' fields={[]} files={[]} info={sprite} entityCount={0} box={{ key: 0, draft: '' }} />
      </div>
    </Specimen>
    <Specimen label='New code, no file'>
      <div data-testid='ctp-new-none'>
        <NewCodePanel newCode={newCodeOf()} />
      </div>
    </Specimen>
    <Specimen label='New code, no view'>
      <div data-testid='ctp-new-no-view'>
        <NewCodePanel
          newCode={newCodeOf({ script: false, status: 'Made scripts/Player.ts.' })}
          files={playerScript}
          file='scripts/Player.ts'
          info={{ status: 'hand-written', codePath: 'scripts/Player.ts', views: [], secrets: [] }}
        />
      </div>
    </Specimen>
    <Specimen label='New code, name in use'>
      <div data-testid='ctp-new-used'>
        <NewCodePanel
          newCode={newCodeOf({
            question: {
              kind: 'script',
              name: 'HealthBar',
              error: 'The name HealthBar is in use in the scripts folder.',
            },
          })}
        />
      </div>
    </Specimen>
    <Specimen label='New code, making'>
      <div data-testid='ctp-new-making'>
        <NewCodePanel newCode={newCodeOf({ making: 'script' })} />
      </div>
    </Specimen>
    <Specimen label='New code, not made'>
      <div data-testid='ctp-new-not-made'>
        <NewCodePanel newCode={newCodeOf({ status: 'Not made. The workbench did not answer.' })} />
      </div>
    </Specimen>
    <Specimen label='Prop map, missing fields'>
      <div data-testid='ctp-props-missing'>
        <NewCodePanel
          newCode={newCodeOf({ script: false, view: false, missing: missingOf })}
          files={playerView}
          file='views/Player.tsx'
          info={viewInfo}
        />
      </div>
    </Specimen>
    <Specimen label='Prop map, adding'>
      <div data-testid='ctp-props-adding'>
        <NewCodePanel
          newCode={newCodeOf({ script: false, view: false, missing: missingOf, adding: true })}
          files={playerView}
          file='views/Player.tsx'
          info={viewInfo}
        />
      </div>
    </Specimen>
    <Specimen label='Prop map, not added'>
      <div data-testid='ctp-props-not-added'>
        <NewCodePanel
          newCode={newCodeOf({
            script: false,
            view: false,
            missing: missingOf,
            status: 'Not added. The workbench did not answer.',
          })}
          files={playerView}
          file='views/Player.tsx'
          info={viewInfo}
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
        <Panel disabledReason='Not connected' />
      </div>
    </Specimen>
    <Specimen label='Component type panel, gone'>
      <div data-testid='ctp-gone'>
        <Panel gone />
      </div>
    </Specimen>
    <Specimen label='Component type panel, fields'>
      <div data-testid='ctp-fields'>
        <PlayerPanel />
      </div>
    </Specimen>
    <Specimen label='Component type panel, add field'>
      <div data-testid='ctp-add'>
        <PlayerPanel
          drive={async ({ press }) => {
            await press('Add field')
          }}
        />
      </div>
    </Specimen>
    <Specimen label='Component type panel, add bytes field'>
      <div data-testid='ctp-add-bytes'>
        <PlayerPanel
          drive={async ({ press, type, choose }) => {
            await press('Add field')
            await type('Label', 'picture')
            await choose('Type', 'bytes')
          }}
        />
      </div>
    </Specimen>
    <Specimen label='Component type panel, add asset field'>
      <div data-testid='ctp-add-asset'>
        <PlayerPanel
          drive={async ({ press, type, choose }) => {
            await press('Add field')
            await type('Label', 'sprite')
            await choose('Type', 'asset')
          }}
        />
      </div>
    </Specimen>
    <Specimen label='Component type panel, add field error'>
      <div data-testid='ctp-add-error'>
        <PlayerPanel
          drive={async ({ press, type }) => {
            await press('Add field')
            await type('Label', 'x')
            await press('Add')
          }}
        />
      </div>
    </Specimen>
    <Specimen label='Component type panel, rename field'>
      <div data-testid='ctp-rename-field'>
        <PlayerPanel
          drive={async ({ press }) => {
            await press('Rename field title')
          }}
        />
      </div>
    </Specimen>
    <Specimen label='Component type panel, remove field check'>
      <div data-testid='ctp-remove-field'>
        <PlayerPanel
          drive={async ({ press }) => {
            await press('Remove field x')
          }}
        />
      </div>
    </Specimen>
    <Specimen label='Component type panel, rename type'>
      <div data-testid='ctp-rename-type'>
        <PlayerPanel
          drive={async ({ press }) => {
            await press('Rename')
          }}
        />
      </div>
    </Specimen>
    <Specimen label='Component type panel, remove type check'>
      <div data-testid='ctp-remove-type'>
        <PlayerPanel
          drive={async ({ press }) => {
            await press('Remove component type')
          }}
        />
      </div>
    </Specimen>
    <Specimen label='Component type panel, remove type refused'>
      <div data-testid='ctp-remove-type-refused'>
        <PlayerPanel
          edit={editOf(player, { entities: 2, assets: 0 })}
          drive={async ({ press }) => {
            await press('Remove component type')
          }}
        />
      </div>
    </Specimen>
    <Specimen label='Component type panel, saving'>
      <div data-testid='ctp-saving'>
        <PlayerPanel
          edit={{ ...editOf(player), addField: () => new Promise<EditOutcome>(() => undefined) }}
          drive={async ({ press, type }) => {
            await press('Add field')
            await type('Label', 'z')
            await press('Add')
          }}
        />
      </div>
    </Specimen>
    <Specimen label='Component type panel, edit disabled'>
      <div data-testid='ctp-edit-disabled'>
        <PlayerPanel noEdit />
      </div>
    </Specimen>
    <Specimen label='Component type panel, narrow'>
      <div className='w-[320px]' data-testid='ctp-narrow'>
        <Panel />
      </div>
    </Specimen>
  </div>
)
