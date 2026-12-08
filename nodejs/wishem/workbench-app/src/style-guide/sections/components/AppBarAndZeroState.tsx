import { AppBar, type RenameOutcome, type ResetOutcome } from '../../../components/AppBar.js'
import { ZeroState } from '@thrashplay/wishem-ui'
import { WorkbenchModelCallout } from '../../../components/WorkbenchModelCallout.js'
import { Forced } from '../../Forced.js'
import { Specimen } from '../../Specimen.js'

const accept = (): Promise<RenameOutcome> => Promise.resolve({ saved: true })
const reset = (): Promise<ResetOutcome> => Promise.resolve({ reset: true })

/**
 * The app bar, the zero state, and the zero state of a workbench with no product.
 */
export const AppBarAndZeroState = () => (
  <>
    <Specimen label='App bar'>
      <AppBar title='Wishem' />
    </Specimen>
    <Specimen label='App bar, long title'>
      <div className='w-[260px]'>
        <AppBar title='A title that is much longer than the bar can show' />
      </div>
    </Specimen>
    <Specimen label='App bar, edit'>
      <AppBar title='Wishem' onRename={accept} initial={{ state: 'edit', draft: 'Wishem studio' }} />
    </Specimen>
    <Specimen label='App bar, saving'>
      <AppBar title='Wishem' onRename={accept} initial={{ state: 'saving', draft: 'Wishem studio' }} />
    </Specimen>
    <Specimen label='App bar, not saved'>
      <AppBar
        title='Wishem'
        onRename={accept}
        initial={{
          state: 'not-saved',
          draft: 'Offline',
          reason: 'The workbench does not run. Start it, and try again.',
        }}
      />
    </Specimen>
    <Specimen label='App bar, reset title'>
      <AppBar title='Wishem' onRename={accept} onResetTitle={reset} />
    </Specimen>
    <Specimen label='App bar, reset title, hover'>
      <Forced state='hover'>
        <AppBar title='Wishem' onRename={accept} onResetTitle={reset} />
      </Forced>
    </Specimen>
    <Specimen label='App bar, reset title, pressed'>
      <Forced state='active'>
        <AppBar title='Wishem' onRename={accept} onResetTitle={reset} />
      </Forced>
    </Specimen>
    <Specimen label='App bar, reset title saving'>
      <AppBar title='Wishem' onRename={accept} onResetTitle={reset} initialReset={{ state: 'saving' }} />
    </Specimen>
    <Specimen label='App bar, reset title not reset'>
      <AppBar
        title='Wishem'
        onRename={accept}
        onResetTitle={reset}
        initialReset={{ state: 'not-reset', reason: 'A fault of the script AppBar holds the construct.' }}
      />
    </Specimen>
    <Specimen label='Zero state'>
      <div className='h-[150px]'>
        <ZeroState label='Workbench' message='Nothing to show yet.' />
      </div>
    </Specimen>
    <Specimen label='Zero state, no product'>
      <div className='p-4'>
        <WorkbenchModelCallout />
      </div>
      <div className='h-[150px]'>
        <ZeroState label='Workbench' message='Nothing to show yet.' />
      </div>
    </Specimen>
  </>
)
