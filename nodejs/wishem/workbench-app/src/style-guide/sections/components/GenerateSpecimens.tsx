import { actions, GENERATE_TYPE, type Plan } from '@thrashplay/wishem-image-pipeline'
import { IDLE_TASK, stubViewTools } from '@thrashplay/wishem-renderer-react'
import { ThemeScope } from '@thrashplay/wishem-ui'
import type { ComponentType } from 'react'
import { CostLine } from '../../../components/CostLine.js'
import { FieldRow } from '../../../components/FieldRow.js'
import { PictureOrigin } from '../../../components/PictureOrigin.js'
import { ReferenceList, type ReferenceListProps } from '../../../components/ReferenceList.js'
import { ReferencePicker, type ReferencePickerProps } from '../../../components/ReferencePicker.js'
import { StagePanel } from '../../../components/StagePanel.js'
import { collectAppViews } from '../../../views.js'
import { useSectionTheme } from '../../Section.js'
import { Specimen } from '../../Specimen.js'
import { RING_HASH, specimenBytesUrl, SPRITE_HASH, WIDE_HASH } from './AssetSpecimens.js'
import {
  fixed,
  follows,
  generateStage,
  referenceState,
  shipPipeline,
  type ReferenceStateOptions,
} from './reference-state.js'

const HASHES = [RING_HASH, WIDE_HASH, SPRITE_HASH]
const hashOf = (digit: number) => HASHES[digit % HASHES.length]

const noop = () => undefined
const run = (_plan: Plan) => new Promise<string | undefined>(() => undefined)

const hero = follows('hero', 'c_hero_result', RING_HASH)
const first = fixed('first try', 'Generate 1.2', WIDE_HASH)
const four = [1, 2, 3, 4].map((number) => fixed(`picture ${number}`, `Generate 1.${number}`, hashOf(number)))

const List = ({ items = [], ...props }: Partial<ReferenceListProps> & { items?: ReferenceStateOptions['items'] }) => {
  const state = referenceState({ items, hashOf })
  return (
    <div className='p-3'>
      <ReferenceList
        state={state}
        pipeline={shipPipeline(state)}
        stage={generateStage(state)}
        setting='references'
        run={run}
        disabled={false}
        bytesUrl={specimenBytesUrl}
        {...props}
      />
    </div>
  )
}

const Picker = (props: Pick<ReferencePickerProps, 'title' | 'options' | 'empty'>) => (
  <div className='p-3'>
    <ReferencePicker bytesUrl={specimenBytesUrl} onPick={noop} onClose={noop} inline {...props} />
  </div>
)

const ASSETS = { title: 'Add an image asset', empty: 'No other image asset.' }
const LOOP = actions.setReferences(
  referenceState({ loop: true }),
  { asset: 'a_ship', stage: 'c_generate', references: [{ name: 'hero', asset: 'a_hero' }] },
  () => 'c_new',
)

const generateEntry = collectAppViews().get(GENERATE_TYPE)
const GenerateView = generateEntry?.view as ComponentType<Record<string, unknown>> | undefined
const viewFields = () => Object.values(generateEntry?.props ?? {})

/**
 * The row of the setting that the view does not map.
 */
const serviceRow = (field: string) => (
  <FieldRow
    field={{ id: field, label: 'service', type: 'string' }}
    value='https://api.pixellab.ai/v2'
    onChange={() => Promise.resolve({ saved: true })}
  />
)

const picture = (number: number) => ({ image: hashOf(number), notes: { run: 1, number } })
const pictures = [picture(1), picture(2)]

/**
 * The view of Generate with the tools of a stub.
 */
const View = ({
  working = false,
  ...props
}: Record<string, unknown> & { working?: boolean; initial?: { refine: string[]; instructions: string } }) => {
  const stub = stubViewTools(
    undefined,
    { bytesUrl: (hash) => (typeof hash === 'string' ? specimenBytesUrl(hash) : undefined) },
    { task: working ? { ...IDLE_TASK, status: 'working' } : IDLE_TASK },
  )
  return GenerateView === undefined ? null : (
      <GenerateView name='Generate' prompt='a small red ship, side view' wishem={stub.tools} {...props} />
    )
}

const Framed = (props: Parameters<typeof View>[0]) => (
  <div className='p-3'>
    <View {...props} />
  </div>
)

const NoKey = () => {
  const state = referenceState({ hashOf })
  return (
    <StagePanel
      pipeline={shipPipeline(state)}
      stage={generateStage(state)}
      state={state}
      run={run}
      disabled={false}
      bytesUrl={specimenBytesUrl}
      renderView={() => <View output={pictures} runs={pictures} />}
      renderSetting={(_component, field) => serviceRow(field)}
      viewFields={viewFields}
      secretNames={[]}
    />
  )
}

/**
 * The parts of the stage Generate, each in each state.
 */
export const GenerateSpecimens = () => {
  const theme = useSectionTheme() ?? 'light'

  return (
    <ThemeScope theme={theme}>
      <div className='grid gap-5'>
        <Specimen label='Reference list, empty'>
          <List />
        </Specimen>
        <Specimen label='Reference list, two kinds'>
          <List items={[hero, first]} />
        </Specimen>
        <Specimen label='Reference list, name not unique'>
          <List
            items={[hero, first]}
            initial={{
              state: 'not-saved',
              reason: 'The name "hero" is used two times.',
              row: 'first try',
              draft: 'hero',
            }}
          />
        </Specimen>
        <Specimen label='Reference list, asset gone'>
          <List items={[follows('old', 'c_gone', SPRITE_HASH)]} />
        </Specimen>
        <Specimen label='Reference list, four references'>
          <List items={four} />
        </Specimen>
        <Specimen label='Reference list, saving'>
          <List items={[hero]} initial={{ state: 'saving' }} />
        </Specimen>
        <Specimen label='Reference list, not saved'>
          <List items={[hero]} initial={{ state: 'not-saved', reason: 'The workbench does not run.' }} />
        </Specimen>
        <Specimen label='Reference list, disabled'>
          <List items={[hero, first]} disabled />
        </Specimen>
        <Specimen label='Reference picker, image assets'>
          <Picker {...ASSETS} options={[{ id: 'a_hero', name: 'hero', hash: RING_HASH }]} />
        </Specimen>
        <Specimen label='Reference picker, pictures of this pipeline'>
          <Picker
            title='Add a picture of this asset'
            empty='No pictures of this asset yet.'
            options={[
              { id: 'Generate 1.1', name: 'Generate 1.1', group: 'Generate', hash: RING_HASH },
              { id: 'Flip 1.1', name: 'Flip 1.1', group: 'Flip', hash: WIDE_HASH },
            ]}
          />
        </Specimen>
        <Specimen label='Reference picker, no other asset'>
          <Picker {...ASSETS} options={[]} />
        </Specimen>
        <Specimen label='Reference picker, a loop'>
          <Picker
            {...ASSETS}
            options={[{ id: 'a_hero', name: 'hero', hash: RING_HASH, reason: LOOP.ok ? '' : LOOP.problem }]}
          />
        </Specimen>
        <Specimen label='Picture origin, prompt only'>
          <div className='p-3'>
            <PictureOrigin notes={{ prompt: 'a small red ship' }} />
          </div>
        </Specimen>
        <Specimen label='Picture origin, all'>
          <div className='p-3'>
            <PictureOrigin notes={{ prompt: 'longer wings', from: 'Generate 1.2', references: 'hero', price: 0.08 }} />
          </div>
        </Specimen>
        <Specimen label='Picture origin, no note'>
          <div className='p-3'>
            <PictureOrigin notes={{}} />
          </div>
        </Specimen>
        <Specimen label='Cost line, zero'>
          <div className='p-3'>
            <CostLine label='Cost' cost={0} />
          </div>
        </Specimen>
        <Specimen label='Cost line, a value'>
          <div className='p-3'>
            <CostLine label='Cost of all images:' cost={1.92} />
          </div>
        </Specimen>
        <Specimen label='Cost line, no pipeline that costs money'>
          <div className='p-3'>
            <CostLine label='Cost' cost={undefined} />
          </div>
        </Specimen>
        <Specimen label='Generate view, empty prompt'>
          <Framed prompt='' />
        </Specimen>
        <Specimen label='Generate view, ready with a price'>
          <Framed count={4} />
        </Specimen>
        <Specimen label='Generate view, price not known'>
          <Framed width={96} height={96} />
        </Specimen>
        <Specimen label='Generate view, no key'>
          <NoKey />
        </Specimen>
        <Specimen label='Generate view, working'>
          <Framed working output={pictures} runs={pictures} />
        </Specimen>
        <Specimen label='Generate view, refine with a selection'>
          <Framed
            output={pictures}
            runs={pictures}
            initial={{ refine: ['Generate 1.1'], instructions: 'longer wings' }}
          />
        </Specimen>
        <Specimen label='Generate view, refine with no selection'>
          <Framed output={pictures} runs={pictures} />
        </Specimen>
      </div>
    </ThemeScope>
  )
}
