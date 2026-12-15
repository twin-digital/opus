import type { RunView } from '@thrashplay/wishem-image-pipeline'
import { Button, Checkbox, Thumbnail } from '@thrashplay/wishem-ui'
import { useEffect, useRef, useState } from 'react'
import { LIST_LIMIT } from './list-limit.js'
import { PictureOrigin } from './PictureOrigin.js'
import { PlanProblem, usePlanAction } from './use-plan-action.js'

export interface PictureSelection {
  /**
   * The pictures of `output`.
   */
  output: RunView['output']
  /**
   * With no input port.
   */
  disabled: boolean
  /**
   * Gets the label, or else the hash, of each picture of the new output. Gives the problem of a refusal.
   */
  onSelect: (pictures: readonly string[]) => Promise<string | undefined>
  /**
   * The first state of one picture, newest first, for the style guide and the tests.
   */
  initial?: { picture: number; state: 'saving' | 'not-saved'; reason?: string }
}

export interface StagePicturesProps {
  /**
   * The pictures of `runs`, oldest first.
   */
  runs: RunView['runs']
  bytesUrl: (hash: string) => string
  /**
   * With no value, no check boxes.
   */
  selection?: PictureSelection
}

type Picture = RunView['runs'][number]

const nameOf = ({ label }: Picture, index: number) => label ?? `Picture ${index + 1}`

const isSame = (one: Picture, other: Picture) => one.image === other.image && one.label === other.label

/**
 * The pictures of a stage, newest first: the first `LIST_LIMIT`, and the button `Show all <count>`. With `selection`,
 * each picture has a check box that puts it in the output.
 */
export const StagePictures = ({ runs, bytesUrl, selection }: StagePicturesProps) => {
  const [all, setAll] = useState(false)
  const initial = selection?.initial
  // The position in `runs` of the picture of the last change.
  const [changed, setChanged] = useState(initial === undefined ? undefined : runs.length - 1 - initial.picture)
  const next = useRef<readonly string[]>([])
  const action = usePlanAction(
    () => (selection === undefined ? Promise.resolve(undefined) : selection.onSelect(next.current)),
    initial === undefined ? undefined
    : initial.state === 'saving' ? { state: 'waiting' }
    : { state: 'refused', reason: initial.reason },
  )
  const list = useRef<HTMLUListElement>(null)
  const refocus = useRef<HTMLElement>(undefined)

  // A disabled box loses the focus. The focus returns to the box when its plan ends.
  useEffect(() => {
    if (!action.pending) {
      refocus.current?.focus()
      refocus.current = undefined
    }
  }, [action.pending])

  if (runs.length === 0) {
    return <p className='text-small text-fg-muted'>No pictures yet.</p>
  }
  const output = selection?.output ?? []
  const isOut = (picture: Picture) => output.some((one) => isSame(one, picture))

  const toggle = (position: number) => {
    next.current = runs
      .filter((picture, index) => isOut(picture) !== (index === position))
      .map(({ image, label }) => label ?? image)
    setChanged(position)
    const active = document.activeElement
    refocus.current = active instanceof HTMLElement && list.current?.contains(active) ? active : undefined
    action.run()
  }

  const newest = runs.map((picture, index) => ({ picture, index })).toReversed()

  return (
    <div className='grid justify-items-start gap-2'>
      <ul ref={list} className='grid gap-2'>
        {(all ? newest : newest.slice(0, LIST_LIMIT)).map(({ picture, index }) => (
          <li
            key={`${index}-${picture.image}`}
            data-picture
            className='flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1'
          >
            <Thumbnail hash={picture.image} bytesUrl={bytesUrl} />
            <span className='min-w-0 text-ui break-words'>{nameOf(picture, index)}</span>
            {selection !== undefined && (
              <Checkbox
                aria-label={`${nameOf(picture, index)} in the output`}
                checked={isOut(picture)}
                disabled={selection.disabled || action.pending}
                onChange={() => {
                  toggle(index)
                }}
              >
                In the output
              </Checkbox>
            )}
            {changed === index && action.pending && (
              <span className='font-mono text-label font-medium text-fg-muted uppercase'>Saving</span>
            )}
            {changed === index && <PlanProblem text={action.error} />}
            <div className='basis-full empty:hidden'>
              <PictureOrigin notes={picture.notes} />
            </div>
          </li>
        ))}
      </ul>
      {!all && runs.length > LIST_LIMIT && (
        <Button
          variant='quiet'
          onClick={() => {
            setAll(true)
          }}
        >
          Show all {runs.length}
        </Button>
      )}
    </div>
  )
}
