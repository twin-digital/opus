import type { Model } from '@thrashplay/wishem-core'
import { UPDATE_RESUME, type UpdatePart } from '@thrashplay/wishem-update'
import { sendInput, type InputPort, type PortReader } from '@thrashplay/wishem-renderer-react'
import { useRef, useState, type ReactNode } from 'react'
import { Button } from '../components/Button.js'
import { Callout } from '../components/Callout.js'
import { shortId } from '../components/entity-name.js'
import { outcomeText } from '../outcome-text.js'
import { faultLine } from './script-fault.js'
import { usePart } from './use-part.js'

export interface ScriptFaultProps {
  port: PortReader
  /** With no value, `Resume` is disabled. */
  input: InputPort | undefined
}

/** The script of a fault of the script process. */
const WORKBENCH_SCRIPTS = 'workbench scripts'

const componentName = (model: Model | undefined, id: string): string => {
  const type = model?.entities.flatMap(({ components }) => components).find((component) => component.id === id)?.type
  const label = model?.definitions.find((definition) => definition.id === type)?.label
  return `${label === undefined ? '' : `${label} `}${shortId(id).toUpperCase()}`
}

/** The callout of a fault of a workbench script. It draws nothing when the part `update` holds no fault. */
export const ScriptFault = ({ port, input }: ScriptFaultProps): ReactNode => {
  const update = usePart(port, 'update') as UpdatePart | undefined
  const model = usePart(port, 'store') as Model | undefined
  const [busy, setBusy] = useState(false)
  const [line, setLine] = useState<string>()
  const busyRef = useRef(false)
  const fault = update?.fault

  if (!update || !fault) {
    return null
  }

  const stopped = fault.script === WORKBENCH_SCRIPTS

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
    <div role='alert' className='border-b border-line px-4 py-3'>
      <Callout variant='danger' title='Script error'>
        <div className='grid gap-2'>
          <p>{stopped ? `The workbench scripts stopped: ${fault.message}` : faultLine(fault, update)}</p>
          {!stopped && (
            <div className='flex flex-wrap items-center gap-3'>
              <span className='font-mono text-label font-medium text-fg-muted uppercase'>
                {componentName(model, fault.component)}
              </span>
              <Button variant='neutral' loading={busy} disabled={input === undefined} onClick={resume}>
                Resume
              </Button>
            </div>
          )}
          {line !== undefined && <p className='text-ui text-danger-text'>{line}</p>}
        </div>
      </Callout>
    </div>
  )
}
