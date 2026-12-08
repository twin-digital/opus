import type { Model } from '@thrashplay/wishem-core'
import { UPDATE_RESUME, type UpdatePart } from '@thrashplay/wishem-update'
import { sendInput, type InputPort, type PortReader } from '@thrashplay/wishem-renderer-react'
import { useRef, useState, type ReactNode } from 'react'
import { Button, Callout } from '@thrashplay/wishem-ui'
import { shortId } from '../components/entity-name.js'
import { outcomeText } from '../outcome-text.js'
import { faultLine } from './script-fault.js'
import { usePart } from './use-part.js'

export interface ScriptFaultProps {
  port: PortReader
  /**
   * With no value, `Resume` is disabled.
   */
  input: InputPort | undefined
}

/**
 * The script of a fault of the script process.
 */
const WORKBENCH_SCRIPTS = 'workbench scripts'

const componentName = (model: Model | undefined, id: string): string => {
  const type = model?.entities.flatMap(({ components }) => components).find((component) => component.id === id)?.type
  const label = model?.definitions.find((definition) => definition.id === type)?.label
  return `${label === undefined ? '' : `${label} `}${shortId(id).toUpperCase()}`
}

export interface ScriptFaultCalloutProps {
  /**
   * The line of the fault.
   */
  text: string
  /**
   * The name of the component.
   */
  component?: string
  /**
   * Shows the loading state of `Resume`.
   */
  busy?: boolean
  /**
   * A line under the button.
   */
  line?: string
  /**
   * With no value, the callout has no button.
   */
  onResume?: () => void
}

/**
 * The callout of a fault of a workbench script, with no state.
 */
export const ScriptFaultCallout = ({ text, component, busy = false, line, onResume }: ScriptFaultCalloutProps) => (
  <div role='alert' className='border-b border-line px-4 py-3'>
    <Callout variant='danger' title='Script error'>
      <div className='grid gap-2'>
        <p>{text}</p>
        {onResume && (
          <div className='flex flex-wrap items-center gap-3'>
            {component !== undefined && (
              <span className='font-mono text-label font-medium text-fg-muted uppercase'>{component}</span>
            )}
            <Button variant='neutral' loading={busy} onClick={onResume}>
              Resume
            </Button>
          </div>
        )}
        {line !== undefined && <p className='text-ui text-danger-text'>{line}</p>}
      </div>
    </Callout>
  </div>
)

/**
 * The callout of a fault of a workbench script. It draws nothing when the part `update` holds no fault.
 */
export const ScriptFault = ({ port, input }: ScriptFaultProps): ReactNode => {
  const update = usePart(port, 'update') as UpdatePart | undefined
  const model = usePart(port, 'store') as Model | undefined
  const [busy, setBusy] = useState(false)
  const [line, setLine] = useState<string>()
  const busyRef = useRef(false)
  const fault = update?.fault
  const stopped = fault?.script === WORKBENCH_SCRIPTS

  if (!update || !fault) {
    return null
  }

  const resume = () => {
    if (busyRef.current) {
      return
    }
    busyRef.current = true
    setBusy(true)
    setLine(undefined)
    void sendInput(input, { type: UPDATE_RESUME }).then((outcome) => {
      busyRef.current = false
      setBusy(false)
      if (!outcome.ok) {
        setLine(outcomeText(outcome, 'the workbench'))
      }
    })
  }

  return (
    <ScriptFaultCallout
      text={stopped ? `The workbench scripts stopped: ${fault.message}` : faultLine(fault, update)}
      component={componentName(model, fault.component)}
      busy={busy}
      line={line}
      onResume={stopped ? undefined : resume}
    />
  )
}
