import type { PipelineState, RunView, StageView } from '@thrashplay/wishem-image-pipeline'
import { Button } from '@thrashplay/wishem-ui'
import type { ReactNode } from 'react'
import { FieldRow } from '../../../components/FieldRow.js'
import { StagePanel, type StagePanelProps } from '../../../components/StagePanel.js'
import { StagePictures, type StagePicturesProps } from '../../../components/StagePictures.js'
import { ViewError } from '../../../components/ViewError.js'
import { Specimen } from '../../Specimen.js'
import { RING_HASH, specimenBytesUrl, SPRITE_HASH, WIDE_HASH } from './AssetSpecimens.js'
import { FLIP_TYPE, pictureOf, pipelineOf, stageType, stageView, stateOf } from './StageListSpecimens.js'

const flip = stageType(FLIP_TYPE, false)
const state = stateOf([flip])
const paidState: PipelineState = stateOf([{ ...flip, cost: true, stage: { cost: 0.02, action: 'Generate' } }])

const run = () => new Promise<string | undefined>(() => undefined)
const never = () => new Promise<never>(() => undefined)
const hashes = [RING_HASH, WIDE_HASH, SPRITE_HASH]
const picturesOf = (count: number) =>
  Array.from({ length: count }, (_, index) => pictureOf('Flip', index + 1, hashes[index % hashes.length]))
const three = picturesOf(3)

const axis = (
  <div className='p-2' data-specimen-view=''>
    <Button>Flip vertically</Button>
  </div>
)

const rows: Record<string, ReactNode> = {
  fld_factor: <FieldRow field={{ id: 'fld_factor', label: 'factor', type: 'number' }} value={2} onChange={never} />,
  fld_axis: <FieldRow field={{ id: 'fld_axis', label: 'axis', type: 'string' }} value='x' onChange={never} />,
}

const settings: StageView['settings'] = [
  { field: 'fld_factor', name: 'factor', type: 'number', value: 2 },
  { field: 'fld_axis', name: 'axis', type: 'string', value: 'x' },
]

const Stage = ({ values = {}, ...props }: Partial<StagePanelProps> & { values?: Partial<StageView & RunView> }) => {
  const stage = stageView('Flip', { output: three.slice(0, 1), runs: three.slice(0, 1), ...values })
  return (
    <StagePanel
      pipeline={pipelineOf([stage])}
      stage={stage}
      state={stage.cost ? paidState : state}
      run={run}
      disabled={false}
      bytesUrl={specimenBytesUrl}
      renderView={() => undefined}
      renderSetting={(_component, field) => rows[field]}
      viewFields={() => []}
      {...props}
    />
  )
}

const Pictures = (props: Partial<StagePicturesProps> & Pick<StagePicturesProps, 'runs'>) => (
  <div className='p-3'>
    <StagePictures bytesUrl={specimenBytesUrl} {...props} />
  </div>
)

const selection = (output: RunView['output']) => ({ output, disabled: false, onSelect: run })

/**
 * The panel of a stage and its pictures, each in each state.
 */
export const StagePanelSpecimens = () => (
  <>
    <Specimen label='Stage panel, with a view'>
      <Stage renderView={() => axis} />
    </Specimen>
    <Specimen label='Stage panel, a view and a setting row'>
      <Stage values={{ settings }} renderView={() => axis} viewFields={() => ['fld_axis']} />
    </Specimen>
    <Specimen label='Stage panel, setting rows'>
      <Stage values={{ settings }} />
    </Specimen>
    <Specimen label='Stage panel, zero state'>
      <Stage />
    </Specimen>
    <Specimen label='Stage panel, working with progress'>
      <Stage values={{ status: 'working', progress: '1 of 1' }} />
    </Specimen>
    <Specimen label='Stage panel, costs money'>
      <Stage values={{ cost: true, price: 0.02, outOfDate: true, output: [], runs: [] }} />
    </Specimen>
    <Specimen label='Stage panel, failed'>
      <Stage values={{ status: 'failed', error: 'The picture is not a PNG file.' }} />
    </Specimen>
    <Specimen label='Stage panel, stopped'>
      <Stage values={{ status: 'interrupted' }} />
    </Specimen>
    <Specimen label='Stage panel, problem'>
      <Stage values={{ problem: '2 pictures failed.' }} />
    </Specimen>
    <Specimen label='Stage panel, stage type changed'>
      <Stage values={{ cost: true, price: 0.02, outOfDate: true, codeChanged: true }} />
    </Specimen>
    <Specimen label='Stage panel, view error'>
      <Stage renderView={() => <ViewError file='Flip.tsx' message='The axis is not known.' />} />
    </Specimen>
    <Specimen label='Stage pictures, empty'>
      <Pictures runs={[]} />
    </Specimen>
    <Specimen label='Stage pictures, one picture'>
      <Pictures runs={three.slice(0, 1)} selection={selection(three.slice(0, 1))} />
    </Specimen>
    <Specimen label='Stage pictures, twelve pictures'>
      <Pictures runs={picturesOf(12)} selection={selection(picturesOf(1))} />
    </Specimen>
    <Specimen label='Stage pictures, all in the output'>
      <Pictures runs={three} selection={selection(three)} />
    </Specimen>
    <Specimen label='Stage pictures, none in the output'>
      <Pictures runs={three} selection={selection([])} />
    </Specimen>
    <Specimen label='Stage pictures, saving'>
      <Pictures runs={three} selection={{ ...selection(three), initial: { picture: 0, state: 'saving' } }} />
    </Specimen>
    <Specimen label='Stage pictures, not saved'>
      <Pictures
        runs={three}
        selection={{
          ...selection(three),
          initial: { picture: 0, state: 'not-saved', reason: 'The workbench does not run.' },
        }}
      />
    </Specimen>
  </>
)
