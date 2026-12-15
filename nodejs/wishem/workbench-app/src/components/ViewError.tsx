import { Callout } from '@thrashplay/wishem-ui'
import { WORKBENCH_ATTRIBUTE } from './stage-scope.js'

export interface ViewErrorProps {
  /**
   * The file name of the view, for example `Note.tsx`.
   */
  file: string
  message: string
}

const MAX_MESSAGE = 300

const firstLine = (message: string): string => {
  const line = message.split('\n', 1)[0] ?? ''
  return line.length > MAX_MESSAGE ? `${line.slice(0, MAX_MESSAGE)}…` : line
}

/**
 * Shows that one view cannot be drawn: the file of the view and the first line of the message.
 * It has no live region and no control. The outer element is a workbench island, so the error keeps the look of the
 * workbench inside the picture.
 */
export const ViewError = ({ file, message }: ViewErrorProps) => {
  const title = `The view ${file} cannot be drawn.`
  return (
    <div role='group' aria-label={title} {...{ [WORKBENCH_ATTRIBUTE]: '' }}>
      <div className='mx-4 my-2'>
        <Callout variant='danger' title={title}>
          <div className='font-mono text-sm'>{firstLine(message)}</div>
        </Callout>
      </div>
    </div>
  )
}
