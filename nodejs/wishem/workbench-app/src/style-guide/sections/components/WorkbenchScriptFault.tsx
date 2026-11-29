import { ScriptFaultCallout } from '../../../tools/ScriptFault.js'
import { Specimen } from '../../Specimen.js'

const noop = () => undefined
const FAULT = 'The script AppBar failed at the event changed: boom. Correct the script, then press Resume.'
const COMPONENT = 'AppBar C_5D1F8A3E'

/**
 * The callout of a fault of a workbench script, in the states of the specimens.
 */
export const WorkbenchScriptFault = () => (
  <>
    <Specimen label='Workbench script fault'>
      <ScriptFaultCallout text={FAULT} component={COMPONENT} onResume={noop} />
    </Specimen>
    <Specimen label='Workbench script fault, resuming'>
      <ScriptFaultCallout text={FAULT} component={COMPONENT} busy onResume={noop} />
    </Specimen>
    <Specimen label='Workbench script fault, script process stopped'>
      <ScriptFaultCallout text='The workbench scripts stopped: The workbench script process ended with the exit code 1.' />
    </Specimen>
  </>
)
