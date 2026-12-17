import { Splitter } from '@thrashplay/wishem-ui'
import { LargerStageButton } from '../../../components/LargerStageButton.js'
import { StageControls } from '../../../components/StageControls.js'
import { Dock, type DockTab } from '../../../components/Dock.js'
import { ProblemCounts } from '../../../components/ProblemCounts.js'
import { Forced } from '../../Forced.js'
import { Specimen } from '../../Specimen.js'

const noop = () => undefined

const dockTabs: DockTab[] = [
  { id: 'wishes', label: 'Wishes', panel: <p className='text-ui text-fg-muted'>No wishes yet.</p> },
  {
    id: 'problems',
    label: 'Problems',
    after: <ProblemCounts errors={1} warnings={0} />,
    panel: <p className='text-ui text-fg-muted'>One problem.</p>,
  },
]

const dockOf = (extra: { folded?: boolean; height?: number }) => (
  <Dock
    tabs={dockTabs}
    selected='wishes'
    onSelect={noop}
    folded={extra.folded ?? false}
    onFold={noop}
    {...(extra.height === undefined ? {} : { height: extra.height })}
  />
)

/**
 * The vertical and the horizontal splitter with the hover and focus states, and the folded, the set height, and the handle of the dock.
 */
export const LayoutSpecimens = () => (
  <div className='grid items-start gap-4 min-[900px]:grid-cols-2'>
    <Specimen label='Splitter, vertical'>
      <div className='flex h-24 items-stretch p-3' data-testid='splitter-vertical'>
        <div className='flex-1 rounded-sm bg-surface' />
        <Splitter
          label='Panel width'
          orientation='vertical'
          value={400}
          min={320}
          max={900}
          onChange={noop}
          onReset={noop}
        />
        <div className='flex-1 rounded-sm bg-surface' />
      </div>
    </Specimen>
    <Specimen label='Splitter, horizontal'>
      <div className='grid gap-0 p-3' data-testid='splitter-horizontal'>
        <div className='h-10 rounded-sm bg-surface' />
        <Splitter
          label='Dock height'
          orientation='horizontal'
          value={300}
          min={160}
          max={600}
          onChange={noop}
          onReset={noop}
        />
        <div className='h-10 rounded-sm bg-surface' />
      </div>
    </Specimen>
    <Specimen label='Splitter, hover'>
      <Forced state='hover' testId='splitter-hover'>
        <div className='flex h-24 items-stretch p-3'>
          <div className='flex-1 rounded-sm bg-surface' />
          <Splitter
            label='Panel width'
            orientation='vertical'
            value={400}
            min={320}
            max={900}
            onChange={noop}
            onReset={noop}
          />
          <div className='flex-1 rounded-sm bg-surface' />
        </div>
      </Forced>
    </Specimen>
    <Specimen label='Splitter, focus'>
      <Forced state='focus' testId='splitter-focus'>
        <div className='grid gap-0 p-3'>
          <div className='h-10 rounded-sm bg-surface' />
          <Splitter
            label='Dock height'
            orientation='horizontal'
            value={300}
            min={160}
            max={600}
            onChange={noop}
            onReset={noop}
          />
          <div className='h-10 rounded-sm bg-surface' />
        </div>
      </Forced>
    </Specimen>
    <Specimen label='Dock, folded'>{dockOf({ folded: true })}</Specimen>
    <Specimen label='Dock, set height'>{dockOf({ height: 200 })}</Specimen>
    <Specimen label='Dock handle'>
      <div data-testid='dock-handle'>
        <div className='h-10 bg-surface' />
        <Splitter
          label='Dock height'
          orientation='horizontal'
          direction={-1}
          value={200}
          min={120}
          max={630}
          onChange={noop}
          onReset={noop}
        />
        {dockOf({ height: 160 })}
      </div>
    </Specimen>
    <Specimen label='Run area handle'>
      <div data-testid='run-area-handle' className='flex h-24 items-stretch'>
        <div className='flex-1 bg-surface' />
        <Splitter
          label='Panel width'
          orientation='vertical'
          value={400}
          min={320}
          max={900}
          onChange={noop}
          onReset={noop}
        />
        <div className='flex flex-1 flex-col border-l border-line p-4'>
          <LargerStageButton pressed={false} onPress={noop} />
        </div>
      </div>
    </Specimen>
    <Specimen label='Larger stage, pressed'>
      <div data-testid='larger-stage-pressed' className='flex flex-col p-4'>
        <LargerStageButton pressed onPress={noop} />
      </div>
    </Specimen>
    <Specimen label='Stage controls'>
      <div data-testid='stage-controls' className='flex flex-col p-4'>
        <StageControls larger={{ pressed: false, onPress: noop }} outline onOutline={noop} />
      </div>
    </Specimen>
    <Specimen label='Stage controls, outline off'>
      <div data-testid='stage-controls-outline-off' className='flex w-72 flex-col p-4'>
        <StageControls outline={false} onOutline={noop} />
      </div>
    </Specimen>
  </div>
)
