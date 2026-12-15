import type { RunView } from '@thrashplay/wishem-image-pipeline'
import { Badge, Button, Checkbox, Thumbnail } from '@thrashplay/wishem-ui'
import { useEffect, useRef, useState } from 'react'
import { ConfirmDialog } from './ConfirmDialog.js'
import { LIST_LIMIT } from './list-limit.js'
import { PictureMenu } from './PictureMenu.js'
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

export interface PictureActions {
  /**
   * With no input port.
   */
  disabled: boolean
  /**
   * Why no picture can be removed now, for example while the earlier states are not read.
   */
  waiting?: string
  /**
   * True when a reference of a pipeline of the project holds the picture.
   */
  referenced: (image: string) => boolean
  /**
   * True when a state of the history of the asset names the picture.
   */
  kept: (image: string) => boolean
  /**
   * Makes the picture of the label its own asset. Gives the problem of a refusal.
   */
  onPromote: (label: string) => Promise<string | undefined>
  /**
   * Removes the picture of the label. A picked picture and a picture of a state need `force`. Gives the problem of a
   * refusal.
   */
  onRemove: (label: string, force: boolean) => Promise<string | undefined>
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
  /**
   * With no value, no menu of a picture.
   */
  menu?: PictureActions
}

type Picture = RunView['runs'][number]

const nameOf = ({ label }: Picture, index: number) => label ?? `Picture ${index + 1}`

const isSame = (one: Picture, other: Picture) => one.image === other.image && one.label === other.label

/**
 * The pictures of a stage, newest first: the first `LIST_LIMIT`, and the button `Show all <count>`. A picture with the
 * note `picked` has the badge `Picked`. With `selection`, each picture has a check box that puts it in the output. With
 * `menu`, each picture has the menu `Make its own asset` and `Remove`. `Remove` of a picked picture or of a picture of
 * a state asks first. After a removal, the focus goes to the menu button of the picture that takes its place.
 */
export const StagePictures = ({ runs, bytesUrl, selection, menu }: StagePicturesProps) => {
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
  const [removed, setRemoved] = useState<string>()
  const removing = useRef({ label: '', force: false })
  const [asking, setAsking] = useState<string>()
  const runsRef = useRef(runs)
  runsRef.current = runs
  // The position of the removed picture in the list, and the runs before the removal.
  const place = useRef<{ position: number; before: StagePicturesProps['runs'] } | undefined>(undefined)
  const removal = usePlanAction(async () => {
    const problem = await menu?.onRemove(removing.current.label, removing.current.force)
    if (problem === undefined) {
      focusNext(true)
    }
    return problem
  })
  const finished = useRef(false)

  function focusNext(done = false) {
    finished.current ||= done
    const at = place.current
    if (!finished.current || at === undefined || at.before === runsRef.current) {
      return
    }
    finished.current = false
    place.current = undefined
    const buttons = list.current?.querySelectorAll<HTMLElement>('[data-picture-menu] button') ?? []
    buttons[Math.min(at.position, buttons.length - 1)]?.focus()
  }

  useEffect(() => {
    focusNext()
  })

  const remove = (label: string, force: boolean, position: number) => {
    removing.current = { label, force }
    place.current = { position, before: runsRef.current }
    finished.current = false
    setRemoved(label)
    removal.run()
  }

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
  const shown = all ? newest : newest.slice(0, LIST_LIMIT)
  const removable = (picture: Picture) =>
    menu?.waiting ??
    (isOut(picture) ? 'In the output'
    : menu?.referenced(picture.image) === true ? 'A reference uses it'
    : undefined)

  return (
    <div className='grid justify-items-start gap-2'>
      <ul ref={list} className='grid gap-2'>
        {shown.map(({ picture, index }, position) => (
          <li
            key={`${index}-${picture.image}`}
            data-picture
            className='flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1'
          >
            <Thumbnail hash={picture.image} bytesUrl={bytesUrl} />
            <span className='min-w-0 text-ui break-words'>{nameOf(picture, index)}</span>
            {picture.notes.picked === true && <Badge variant='accent'>Picked</Badge>}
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
            {menu !== undefined && (
              <PictureMenu
                name={nameOf(picture, index)}
                disabled={menu.disabled || removal.pending}
                removeReason={removable(picture)}
                onPromote={() => menu.onPromote(picture.label ?? picture.image)}
                onRemove={() => {
                  const label = picture.label ?? picture.image
                  if (picture.notes.picked === true || menu.kept(picture.image)) {
                    place.current = { position, before: runsRef.current }
                    finished.current = false
                    setAsking(label)
                  } else {
                    remove(label, false, position)
                  }
                }}
              />
            )}
            {removed === (picture.label ?? picture.image) && <PlanProblem text={removal.error} />}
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
      {asking !== undefined && menu !== undefined && (
        <ConfirmDialog
          title='Remove a picture'
          message={`Remove ${asking}? A restore of an earlier state can need it.`}
          confirm={{
            label: 'Remove',
            run: async () => {
              const problem = await menu.onRemove(asking, true)
              if (problem === undefined) {
                focusNext(true)
              }
              return problem
            },
          }}
          onClose={() => {
            setAsking(undefined)
          }}
        />
      )}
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
