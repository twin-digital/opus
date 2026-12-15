import { ThemeScope } from '@thrashplay/wishem-ui'
import { newPropMap, type ComponentTypeDefinition, type Id } from '@thrashplay/wishem-core'
import {
  builtInDefinitions,
  FILE_TYPE,
  type PipelineState,
  type PipelineView,
  type RunView,
  type StageType,
  type StageView,
} from '@thrashplay/wishem-image-pipeline'
import { AddStepMenu, type AddStepMenuProps } from '../../../components/AddStepMenu.js'
import { AssetSize, type AssetSizeProps } from '../../../components/AssetSize.js'
import { ResultPanel, type ResultPanelProps } from '../../../components/ResultPanel.js'
import { StageList, type StageListProps } from '../../../components/StageList.js'
import { useSectionTheme } from '../../Section.js'
import { Specimen } from '../../Specimen.js'
import { RING_HASH, specimenBytesUrl, SPRITE_HASH, WIDE_HASH } from './AssetSpecimens.js'

export const FLIP_TYPE = 'ct_3b1f6c80-2a9d-4e57-8c14-7d0e5a9b2f61'
const SCALE_TYPE = 'ct_9d4e2a17-6b3c-4f08-a5d2-1c8f7e0b4a93'
const RESULT = 'c_result'

const definitions: readonly ComponentTypeDefinition[] = [
  ...builtInDefinitions,
  { id: FLIP_TYPE, label: 'Flip', fields: [] },
  { id: SCALE_TYPE, label: 'Scale', fields: [] },
]

export const stageType = (componentType: Id, builtIn: boolean): StageType => {
  const definition = definitions.find(({ id }) => id === componentType) as ComponentTypeDefinition
  const { props } = newPropMap(definition)
  return { componentType, label: definition.label, builtIn, stage: {}, props, cost: false, code: '', offered: true }
}

export const stateOf = (types: readonly StageType[]): PipelineState => ({
  product: { definitions: [], entities: [], assets: [] },
  workbench: { definitions: [...definitions], entities: [], assets: [] },
  tasks: {},
  digest: '',
  files: {},
  stageTypes: types,
})

const builtInTypes = [stageType(FILE_TYPE, true)]
const state = stateOf([...builtInTypes, stageType(FLIP_TYPE, false), stageType(SCALE_TYPE, false)])

const runView = (component: Id, values: Partial<RunView> = {}): RunView => ({
  component,
  outOfDate: false,
  codeChanged: false,
  status: 'idle',
  input: [],
  output: [],
  runs: [],
  spent: 0,
  ...values,
})

export const pictureOf = (name: string, number: number, image = RING_HASH) => ({
  image,
  label: `${name} 1.${number}`,
  notes: { run: 1, number },
})

export const stageView = (name: string, values: Partial<StageView> = {}): StageView => ({
  ...runView(`c_${name}`),
  type: FLIP_TYPE,
  typeLabel: 'Flip',
  name,
  builtIn: false,
  cost: false,
  enabled: true,
  settings: [],
  references: [],
  output: [pictureOf(name, 1)],
  ...values,
})

export const pipelineOf = (stages: readonly StageView[], result: Partial<RunView> = {}): PipelineView => ({
  asset: 'a_hero',
  target: 'c_image',
  entity: 'e_hero',
  size: { width: 32, height: 32 },
  blank: '#ff00ff',
  result: runView(RESULT, result),
  settled: true,
  stages,
  problems: [],
  cost: 0,
})

const file = stageView('File', { type: FILE_TYPE, typeLabel: 'File', builtIn: true })
const rows = pipelineOf(
  [
    file,
    stageView('Flip'),
    stageView('Flip 2', { status: 'working' }),
    stageView('Flip 3', { outOfDate: true, output: [] }),
    stageView('Flip 4', { status: 'failed', output: [] }),
    stageView('Flip 5', { enabled: false }),
  ],
  { output: [pictureOf('Result', 1)] },
)
const two = pipelineOf([file, stageView('Flip', { outOfDate: true })], { output: [pictureOf('Result', 1)] })

const inputs = [pictureOf('Flip', 1), pictureOf('Flip', 2, WIDE_HASH), pictureOf('Flip', 3, SPRITE_HASH)]
const withResult = (result: Partial<RunView>, values: Partial<PipelineView> = {}): PipelineView => ({
  ...pipelineOf([], { input: inputs.slice(0, 1), runs: [pictureOf('Result', 1)], ...result }),
  ...values,
})

const run = () => new Promise<string | undefined>(() => undefined)
const noop = () => undefined

const List = (props: Partial<StageListProps> & { pipeline: PipelineView }) => (
  <div className='w-60'>
    <StageList state={state} selected={undefined} onSelect={noop} run={run} disabled={false} {...props} />
  </div>
)

const Menu = (props: Partial<AddStepMenuProps>) => (
  <div className={`flex justify-end p-3 ${props.open === true ? 'min-h-40 items-start' : ''}`}>
    <AddStepMenu pipeline={two} state={state} onSelect={noop} run={run} disabled={false} {...props} />
  </div>
)

const Result = (props: Partial<ResultPanelProps> & { pipeline: PipelineView }) => (
  <ResultPanel state={state} run={run} disabled={false} bytesUrl={specimenBytesUrl} {...props} />
)

const Fields = (props: Partial<AssetSizeProps>) => (
  <div className='p-3'>
    <AssetSize disabled={false} onCommit={run} {...props} />
  </div>
)

/**
 * The list of the stages with its rows, the menu `Add step`, the panel of the result, and the size fields, each in each
 * state.
 */
export const StageListSpecimens = () => {
  const theme = useSectionTheme() ?? 'light'

  return (
    <ThemeScope theme={theme}>
      <div className='grid gap-5'>
        <Specimen label='Stage row, states'>
          <List pipeline={rows} selected='c_Flip' />
        </Specimen>
        <Specimen label='Stage list, no stage'>
          <List pipeline={pipelineOf([])} />
        </Specimen>
        <Specimen label='Stage list, two stages'>
          <List pipeline={two} />
        </Specimen>
        <Specimen label='Stage list, disabled'>
          <List pipeline={two} disabled />
        </Specimen>
        <Specimen label='Add step menu'>
          <Menu />
        </Specimen>
        <Specimen label='Add step menu, open'>
          <Menu open />
        </Specimen>
        <Specimen label='Add step menu, open, types of Wishem only'>
          <Menu open state={stateOf(builtInTypes)} />
        </Specimen>
        <Specimen label='Add step menu, disabled'>
          <Menu disabled />
        </Specimen>
        <Specimen label='Result panel, no input'>
          <Result pipeline={pipelineOf([], { runs: [] })} />
        </Specimen>
        <Specimen label='Result panel, one input'>
          <Result pipeline={withResult({})} />
        </Specimen>
        <Specimen label='Result panel, three inputs with a pick'>
          <Result pipeline={withResult({ input: inputs }, { pick: WIDE_HASH })} />
        </Specimen>
        <Specimen label='Result panel, working'>
          <Result pipeline={withResult({ status: 'working', progress: 'Cropping' })} />
        </Specimen>
        <Specimen label='Result panel, failed'>
          <Result pipeline={withResult({ status: 'failed', error: 'The picture is not a PNG file.' })} />
        </Specimen>
        <Specimen label='Result panel, color not valid'>
          <Result pipeline={withResult({})} initialBlank='red' />
        </Specimen>
        <Specimen label='Result panel, disabled'>
          <Result pipeline={withResult({ input: inputs })} disabled />
        </Specimen>
        <Specimen label='Asset size, empty'>
          <Fields />
        </Specimen>
        <Specimen label='Asset size, a size'>
          <Fields width={32} height={32} />
        </Specimen>
        <Specimen label='Asset size, not valid'>
          <Fields width={32} height={32} initial={{ width: '0', state: 'invalid' }} />
        </Specimen>
        <Specimen label='Asset size, saving'>
          <Fields width={32} height={32} initial={{ width: '8', height: '8', state: 'saving' }} />
        </Specimen>
        <Specimen label='Asset size, not saved'>
          <Fields
            width={32}
            height={32}
            initial={{ width: '8', height: '8', state: 'not-saved', reason: 'The workbench does not run.' }}
          />
        </Specimen>
        <Specimen label='Asset size, disabled'>
          <Fields width={32} height={32} disabled />
        </Specimen>
      </div>
    </ThemeScope>
  )
}
