import { Splitter } from '@thrashplay/wishem-ui'
import { Forced } from '../../Forced.js'
import { Specimen } from '../../Specimen.js'

const noop = () => undefined

/**
 * The vertical and the horizontal splitter, and the hover and focus states.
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
  </div>
)
