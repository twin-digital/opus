import { ThemeScope } from '@thrashplay/wishem-ui'
import { ConfirmDialog, type ConfirmDialogProps } from '../../../components/ConfirmDialog.js'
import { EarlierStates, type EarlierStatesProps } from '../../../components/EarlierStates.js'
import { PictureMenu, type PictureMenuProps } from '../../../components/PictureMenu.js'
import { StagePictures } from '../../../components/StagePictures.js'
import type { ListedState } from '../../../tools/use-pipeline-states.js'
import { useSectionTheme } from '../../Section.js'
import { Specimen } from '../../Specimen.js'
import { RING_HASH, specimenBytesUrl, SPRITE_HASH, WIDE_HASH } from './AssetSpecimens.js'
import { pictureOf } from './StageListSpecimens.js'

const never = () => new Promise<string | undefined>(() => undefined)
const noop = () => undefined

const stateAt = (key: string, hash: string, at: string, extra: Partial<ListedState> = {}): ListedState => ({
  key,
  at: new Date(at).toISOString(),
  active: hash,
  size: { width: 32, height: 32 },
  entity: 'e_hero',
  pipeline: { component: 'c_result', fields: {} },
  stages: [],
  current: false,
  changes: [],
  ...extra,
})

const current = stateAt('now', RING_HASH, '2026-12-14T09:05:00', { current: true })
const flipAdded = stateAt('flip', WIDE_HASH, '2026-12-13T13:47:00', { changes: ['Flip added'] })
const older = stateAt('older', SPRITE_HASH, '2026-12-12T18:20:00', { changes: ['prompt of Generate'] })
const gone = stateAt('gone', SPRITE_HASH, '2026-12-11T10:00:00', { missing: true })
const ready = { status: 'ready', states: [current, flipAdded, older] } as const

const Panel = ({
  width = 'w-[480px]',
  ...props
}: Partial<EarlierStatesProps> & { width?: 'w-[480px]' | 'w-[320px]' }) => (
  <div className={`max-w-full ${width}`}>
    <EarlierStates
      read={ready}
      bytesUrl={specimenBytesUrl}
      disabled={false}
      onRestore={never}
      onRetry={noop}
      onCollect={noop}
      {...props}
    />
  </div>
)

const Menu = ({ open, ...props }: Partial<PictureMenuProps>) => (
  <div className={`flex flex-wrap items-start gap-2 p-3 ${open === true ? 'min-h-32' : ''}`}>
    <PictureMenu name='Generate 1.2' disabled={false} onPromote={never} onRemove={noop} open={open} {...props} />
  </div>
)

const Dialog = (props: Partial<ConfirmDialogProps>) => (
  <div className='p-3'>
    <ConfirmDialog
      title='Confirm'
      message='Remove Generate 1.2? A restore of an earlier state can need it.'
      confirm={{ label: 'Remove', run: never }}
      onClose={noop}
      inline
      {...props}
    />
  </div>
)

const runs = [
  { ...pictureOf('Generate', 1), notes: { run: 1, number: 1 } },
  { ...pictureOf('Generate', 2, WIDE_HASH), notes: { run: 1, number: 2, picked: true } },
  pictureOf('Generate', 3, SPRITE_HASH),
]

/**
 * The panel `Earlier states`, the menu of a picture, the confirm dialog, and the badge `Picked`, each in each state.
 */
export const HistorySpecimens = () => {
  const theme = useSectionTheme() ?? 'light'

  return (
    <ThemeScope theme={theme}>
      <div className='grid gap-5'>
        <Specimen label='Earlier states, loading'>
          <Panel read={{ status: 'loading' }} />
        </Specimen>
        <Specimen label='Earlier states, ready'>
          <Panel />
        </Specimen>
        <Specimen label='Earlier states, empty'>
          <Panel read={{ status: 'ready', states: [current] }} />
        </Specimen>
        <Specimen label='Earlier states, error'>
          <Panel read={{ status: 'error' }} />
        </Specimen>
        <Specimen label='Earlier states, bytes missing'>
          <Panel read={{ status: 'ready', states: [current, flipAdded, gone] }} />
        </Specimen>
        <Specimen label='Earlier states, restoring'>
          <Panel initial={{ state: 'restoring', row: 0 }} />
        </Specimen>
        <Specimen label='Earlier states, not restored'>
          <Panel initial={{ state: 'not-restored', row: 1, reason: 'A stage works. Try again after the run.' }} />
        </Specimen>
        <Specimen label='Earlier states, disabled'>
          <Panel disabled />
        </Specimen>
        <Specimen label='Earlier states, narrow (320 px)'>
          <Panel width='w-[320px]' />
        </Specimen>
        <Specimen label='Picture menu'>
          <Menu />
        </Specimen>
        <Specimen label='Picture menu, open'>
          <Menu open />
        </Specimen>
        <Specimen label='Picture menu, Remove disabled'>
          <Menu open removeReason='In the output' />
        </Specimen>
        <Specimen label='Picture menu, a reference uses it'>
          <Menu open removeReason='A reference uses it' />
        </Specimen>
        <Specimen label='Picture menu, promoting'>
          <Menu initial={{ state: 'promoting' }} />
        </Specimen>
        <Specimen label='Picture menu, not saved'>
          <Menu initial={{ state: 'not-saved', reason: 'The workbench failed to apply the change.' }} />
        </Specimen>
        <Specimen label='Confirm dialog, removal of a picked picture'>
          <Dialog title='Remove a picture' />
        </Specimen>
        <Specimen label='Confirm dialog, garbage collect with a count'>
          <Dialog title='Collect garbage' message='Remove 23 pictures that nothing uses?' />
        </Specimen>
        <Specimen label='Confirm dialog, nothing to remove'>
          <Dialog title='Collect garbage' message='Nothing to remove.' confirm={undefined} />
        </Specimen>
        <Specimen label='Confirm dialog, working'>
          <Dialog initial={{ state: 'working' }} />
        </Specimen>
        <Specimen label='Confirm dialog, failed'>
          <Dialog initial={{ state: 'failed', reason: 'The picture Generate 1.2 is in the output.' }} />
        </Specimen>
        <Specimen label='Pictures with the badge Picked and a menu'>
          <div className='p-3'>
            <StagePictures
              runs={runs}
              bytesUrl={specimenBytesUrl}
              selection={{ output: [runs[0]], disabled: false, onSelect: never }}
              menu={{
                disabled: false,
                referenced: () => false,
                kept: () => false,
                onPromote: never,
                onRemove: never,
              }}
            />
          </div>
        </Specimen>
      </div>
    </ThemeScope>
  )
}
