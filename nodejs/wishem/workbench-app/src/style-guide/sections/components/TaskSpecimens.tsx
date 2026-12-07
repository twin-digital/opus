import { IDLE_TASK, stubViewTools, type TaskView, type ViewTools } from '@thrashplay/wishem-renderer-react'
import { Button, TaskStatus, type TaskStatusProps } from '@thrashplay/wishem-ui'
import { useEffect, useRef } from 'react'
import { Specimen } from '../../Specimen.js'
import { RING_HASH, specimenBytesUrl } from './AssetSpecimens.js'

const PROGRESS = 'Asking the service'
const LONG_PROGRESS = `Asking the service for an image of a slime with a crown, attempt 2 of 3, ${'a'.repeat(60)}`

const idle: TaskView = { ...IDLE_TASK, event: 'generate' }
const working: TaskView = { ...idle, status: 'working' }
const withProgress: TaskView = { ...working, progress: PROGRESS }
const failed: TaskView = { ...idle, status: 'failed', error: 'The service answered 500.' }
const stopped: TaskView = { ...idle, status: 'failed', error: 'The task was stopped.' }
const interrupted: TaskView = { ...idle, status: 'interrupted', error: 'The task was interrupted.' }
const outOfDate: TaskView = { ...idle, outOfDate: true }
const failedOutOfDate: TaskView = { ...failed, error: 'The service answered 404.', outOfDate: true }

const stop: NonNullable<TaskStatusProps['onStop']> = () => Promise.resolve({ ok: true })
const noAnswer: NonNullable<TaskStatusProps['onStop']> = () => new Promise(() => undefined)
const refuse: NonNullable<TaskStatusProps['onStop']> = () =>
  Promise.resolve({ ok: false, reason: 'not-permitted', problems: [] })

const Status = (props: TaskStatusProps) => (
  <div className='p-3'>
    <TaskStatus {...props} />
  </div>
)

/**
 * A working task whose `Stop` is pressed when it appears.
 */
const Pressed = ({ onStop }: Required<Pick<TaskStatusProps, 'onStop'>>) => {
  const holder = useRef<HTMLDivElement>(null)
  useEffect(() => {
    holder.current?.querySelector('button')?.click()
  }, [])
  return (
    <div ref={holder}>
      <Status task={working} onStop={onStop} />
    </div>
  )
}

interface GeneratorProps {
  prompt: string
  image: string
  wishem: ViewTools
}

const Generator = ({ prompt, image, wishem }: GeneratorProps) => (
  <div className='grid justify-items-start gap-2 p-3'>
    <p className='m-0 text-control'>{prompt}</p>
    <img
      alt='The generated image'
      src={wishem.bytesUrl(image)}
      className='size-16 border border-line bg-ground [image-rendering:pixelated]'
    />
    <Button
      onClick={() => {
        void wishem.send('generate')
      }}
    >
      Generate
    </Button>
    {/* eslint-disable-next-line @typescript-eslint/unbound-method -- a tool is a plain function */}
    <TaskStatus task={wishem.task} onStop={wishem.stopTask} />
  </div>
)

const generator = (task: TaskView) => (
  <Generator
    prompt='a slime'
    image={RING_HASH}
    wishem={stubViewTools(undefined, { bytesUrl: specimenBytesUrl }, { task }).tools}
  />
)

/**
 * The status of a task in each state, and a view of a task.
 */
export const TaskSpecimens = () => (
  <div className='grid gap-4'>
    <Specimen label='Task status, idle'>
      <Status task={idle} onStop={stop} />
    </Specimen>
    <Specimen label='Task status, working'>
      <Status task={working} onStop={stop} />
    </Specimen>
    <Specimen label='Task status, working with progress'>
      <Status task={withProgress} onStop={stop} />
    </Specimen>
    <Specimen label='Task status, stopping'>
      <Pressed onStop={noAnswer} />
    </Specimen>
    <Specimen label='Task status, stop refused'>
      <Pressed onStop={refuse} />
    </Specimen>
    <Specimen label='Task status, failed'>
      <Status task={failed} onStop={stop} />
    </Specimen>
    <Specimen label='Task status, stopped'>
      <Status task={stopped} onStop={stop} />
    </Specimen>
    <Specimen label='Task status, interrupted'>
      <Status task={interrupted} onStop={stop} />
    </Specimen>
    <Specimen label='Task status, out of date'>
      <Status task={outOfDate} onStop={stop} />
    </Specimen>
    <Specimen label='Task status, out of date and failed'>
      <Status task={failedOutOfDate} onStop={stop} />
    </Specimen>
    <Specimen label='Task status, no stop'>
      <Status task={withProgress} />
    </Specimen>
    <Specimen label='Task view, working'>{generator(withProgress)}</Specimen>
    <Specimen label='Task view, failed'>{generator(failed)}</Specimen>
    <Specimen label='Task view, out of date'>{generator(outOfDate)}</Specimen>
    <Specimen label='Task view, narrow'>
      <div className='w-80 max-w-full' data-testid='task-view-narrow'>
        {generator({ ...working, progress: LONG_PROGRESS })}
      </div>
    </Specimen>
  </div>
)
