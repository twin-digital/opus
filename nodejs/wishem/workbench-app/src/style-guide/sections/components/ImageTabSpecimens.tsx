import type { PipelineView } from '@thrashplay/wishem-image-pipeline'
import { Tabs } from '@thrashplay/wishem-ui'
import { useEffect, useRef, useState } from 'react'
import { ImageTabHead, type ImageTabHeadProps } from '../../../components/ImageTabHead.js'
import { ImageTabPanel, type ImageTabPanelProps } from '../../../components/ImageTabPanel.js'
import { tabItems } from '../../../workbench-tabs.js'
import { Specimen } from '../../Specimen.js'
import { RING_HASH, specimenBytesUrl } from './AssetSpecimens.js'
import { FLIP_TYPE, pipelineOf, stageType, stageView, stateOf } from './StageListSpecimens.js'

const flip = stageType(FLIP_TYPE, false)
const state = stateOf([flip])
const file = stageView('File', { typeLabel: 'File' })
const two = pipelineOf([file, stageView('Flip', { outOfDate: true })])
const three = pipelineOf([file, stageView('Flip'), stageView('Flip 2', { status: 'working' })])
const problem: PipelineView = { ...two, problems: ['The stage type Flip has no field "spent" of the type number.'] }

const run = () => new Promise<string | undefined>(() => undefined)
const noop = () => undefined

const Panel = ({ width, ...props }: Partial<ImageTabPanelProps> & { width: 'w-[760px]' | 'w-[320px]' }) => (
  <div className={`flex max-w-full flex-col ${width}`}>
    <ImageTabPanel
      pipeline={two}
      state={state}
      stageTypes={[flip]}
      selected={undefined}
      onSelect={noop}
      run={run}
      disabled={false}
      bytesUrl={specimenBytesUrl}
      renderView={() => undefined}
      renderSetting={() => null}
      viewFields={() => []}
      {...props}
    />
  </div>
)

const Head = (props: Partial<ImageTabHeadProps>) => (
  <ImageTabHead
    label='hero'
    id='a_3f9c21d0-1111-4222-8333-444444444444'
    hash={RING_HASH}
    bytesUrl={specimenBytesUrl}
    entry={{ mediaType: 'image/png', size: 790, width: 32, height: 32 }}
    uses={2}
    {...props}
  />
)

const images = [
  { id: 'hero', label: 'hero' },
  { id: 'ship', label: 'ship' },
]

/**
 * The tab list of the left column with two open images. `focus` draws the focus on a close button.
 */
const ImageTabs = ({ start, focus, width = '' }: { start: string; focus?: string; width?: string }) => {
  const [selected, setSelected] = useState(start)
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (focus !== undefined) {
      root.current?.querySelector(`[aria-label="${focus}"]`)?.setAttribute('data-force', 'focus')
    }
  }, [focus])
  return (
    <div ref={root} className={`max-w-full p-3 ${width}`}>
      <Tabs
        label='Workbench'
        more='More'
        items={tabItems([], images, noop)}
        selected={selected}
        onSelect={setSelected}
      />
    </div>
  )
}

/**
 * The panel and the head of an image tab, and the image tab of the tab list, each in each state.
 */
export const ImageTabSpecimens = () => (
  <>
    <Specimen label='Image tab panel, reading'>
      <Panel width='w-[760px]' pipeline={undefined} />
    </Specimen>
    <Specimen label='Image tab panel, two stages'>
      <Panel width='w-[760px]' />
    </Specimen>
    <Specimen label='Image tab panel, three stages'>
      <Panel width='w-[760px]' pipeline={three} />
    </Specimen>
    <Specimen label='Image tab panel, problem of the pipeline'>
      <Panel width='w-[760px]' pipeline={problem} />
    </Specimen>
    <Specimen label='Image tab panel, disabled'>
      <Panel width='w-[760px]' disabled />
    </Specimen>
    <Specimen label='Image tab panel, narrow (320 px)'>
      <Panel width='w-[320px]' />
    </Specimen>
    <Specimen label='Image tab head'>
      <Head />
    </Specimen>
    <Specimen label='Image tab head, no picture'>
      <Head hash={undefined} entry={undefined} uses={0} />
    </Specimen>
    <Specimen label='Image tab head, enlarged view'>
      <Head initialEnlarged />
    </Specimen>
    <Specimen label='Image tab, not selected'>
      <ImageTabs start='game' />
    </Specimen>
    <Specimen label='Image tab, selected'>
      <ImageTabs start='hero' />
    </Specimen>
    <Specimen label='Image tab, focus on Close'>
      <ImageTabs start='hero' focus='Close hero' />
    </Specimen>
    <Specimen label='Image tab, in the menu More'>
      <ImageTabs start='game' width='w-[320px]' />
    </Specimen>
  </>
)
