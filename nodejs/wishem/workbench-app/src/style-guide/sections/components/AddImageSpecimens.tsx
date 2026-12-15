import { ThemeScope } from '@thrashplay/wishem-ui'
import { AddImageMenu, type AddImageMenuProps } from '../../../components/AddImageMenu.js'
import { NewImageDialog, type NewImageDialogProps } from '../../../components/NewImageDialog.js'
import { useSectionTheme } from '../../Section.js'
import { Specimen } from '../../Specimen.js'
import { stateOf } from './StageListSpecimens.js'

const noop = () => undefined
const run = () => Promise.resolve(undefined)
const state = stateOf([])

const Menu = (props: Partial<AddImageMenuProps>) => (
  <div className={`flex justify-end p-3 ${props.open === true ? 'min-h-32 items-start' : ''}`}>
    <AddImageMenu onFile={noop} onNew={noop} onGenerate={noop} disabled={false} {...props} />
  </div>
)

const Dialog = (props: Partial<NewImageDialogProps>) => (
  <div className='p-3'>
    <NewImageDialog state={state} run={run} onCreated={noop} onClose={noop} inline {...props} />
  </div>
)

/**
 * The menu `Add image` and the dialog `New image asset` in each state.
 */
export const AddImageSpecimens = () => {
  const theme = useSectionTheme() ?? 'light'

  return (
    <ThemeScope theme={theme}>
      <div className='grid gap-5'>
        <Specimen label='Add image menu'>
          <Menu />
        </Specimen>
        <Specimen label='Add image menu, open'>
          <Menu open />
        </Specimen>
        <Specimen label='Add image menu, disabled'>
          <Menu disabled />
        </Specimen>
        <Specimen label='New image dialog, empty'>
          <Dialog />
        </Specimen>
        <Specimen label='New image dialog, with values'>
          <Dialog initial={{ name: 'block', width: '16', height: '16' }} />
        </Specimen>
        <Specimen label='New image dialog, size not valid'>
          <Dialog initial={{ width: '2048', height: '16', state: 'invalid' }} />
        </Specimen>
        <Specimen label='New image dialog, creating'>
          <Dialog initial={{ name: 'block', state: 'creating' }} />
        </Specimen>
        <Specimen label='New image dialog, failed'>
          <Dialog initial={{ name: 'block', state: 'failed', reason: 'The workbench failed to apply the change.' }} />
        </Specimen>
      </div>
    </ThemeScope>
  )
}
