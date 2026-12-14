import type { Id } from '@thrashplay/wishem-core'
import { actions, type NewId, type PipelineState, type Plan } from '@thrashplay/wishem-image-pipeline'
import { Button, Field, TextInput } from '@thrashplay/wishem-ui'
import { useEffect, useId, useRef, useState } from 'react'
import { newId } from '../tools/new-id.js'
import { isSide, MAX_SIDE } from './AssetSize.js'
import { PlanProblem, usePlanAction } from './use-plan-action.js'

interface Values {
  name: string
  width: string
  height: string
}

export interface NewImageDialogProps {
  state: PipelineState
  /**
   * Runs the plan and gives the problem of a refusal.
   */
  run: (plan: Plan) => Promise<string | undefined>
  /**
   * Gets the ID of the new asset.
   */
  onCreated: (asset: Id) => void
  onClose: () => void
  /**
   * Draws the dialog in the flow of the page and not as a modal, for the style guide.
   */
  inline?: boolean
  /**
   * The first state, for the style guide and the tests.
   */
  initial?: Partial<Values> & { state?: 'invalid' | 'creating' | 'failed'; reason?: string }
}

const PREFIXES = { asset: 'a', entity: 'e', component: 'c', componentType: 'ct', field: 'fld' } as const
const newAssetId: NewId = (kind) => newId(PREFIXES[kind])

/**
 * The dialog `New image asset`. `Create` runs the plan of `newImageAsset` with the source `empty`.
 */
export const NewImageDialog = ({ state, run, onCreated, onClose, inline, initial }: NewImageDialogProps) => {
  const [values, setValues] = useState<Values>({
    name: initial?.name ?? '',
    width: initial?.width ?? '',
    height: initial?.height ?? '',
  })
  const [invalid, setInvalid] = useState(initial?.state === 'invalid')
  const dialog = useRef<HTMLDialogElement>(null)
  const problemId = useId()

  useEffect(() => {
    if (!inline && dialog.current?.open === false) {
      dialog.current.showModal()
    }
  }, [inline])

  const sides = [values.width.trim(), values.height.trim()]
  const sized = sides.some((text) => text !== '')

  const create = usePlanAction(
    async () => {
      const plan = actions.newImageAsset(
        state,
        { source: 'empty', name: values.name, ...(sized && { width: Number(sides[0]), height: Number(sides[1]) }) },
        newAssetId,
      )
      const problem = await run(plan)
      if (problem === undefined && plan.ok) {
        onCreated(plan.made.asset)
        onClose()
      }
      return problem
    },
    initial?.state === 'creating' ? { state: 'waiting' }
    : initial?.state === 'failed' ? { state: 'refused', reason: initial.reason }
    : undefined,
  )

  const submit = () => {
    const valid = !sized || sides.every(isSide)
    setInvalid(!valid)
    if (valid) {
      create.run()
    }
  }

  const input = (label: string, key: keyof Values) => (
    <Field label={label}>
      <TextInput
        inputMode={key === 'name' ? undefined : 'numeric'}
        value={values[key]}
        disabled={create.pending}
        invalid={key !== 'name' && invalid && !isSide(values[key].trim())}
        aria-describedby={key !== 'name' && invalid ? problemId : undefined}
        onChange={(event) => {
          const value = event.currentTarget.value
          setValues((before) => ({ ...before, [key]: value }))
        }}
      />
    </Field>
  )

  return (
    <dialog
      ref={dialog}
      open={inline}
      aria-label='New image asset'
      className={`w-full max-w-full rounded-md border border-line bg-surface p-4 text-fg min-[720px]:max-w-sm ${
        inline ? 'static m-0' : 'm-auto shadow-md backdrop:bg-night/60'
      }`}
      onCancel={(event) => {
        event.preventDefault()
        if (!create.pending) {
          onClose()
        }
      }}
      onClose={() => {
        // A browser can close the dialog with no cancelable event, for example at a second Escape.
        if (create.pending) {
          dialog.current?.showModal()
        } else {
          onClose()
        }
      }}
    >
      <form
        className='grid gap-3'
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <p className='text-control font-semibold'>New image asset</p>
        {input('Name', 'name')}
        <div className='flex flex-wrap items-end gap-2'>
          <div className='w-24'>{input('Width', 'width')}</div>
          <div className='w-24'>{input('Height', 'height')}</div>
          <span className='pb-1.5 text-control text-fg-muted'>px</span>
        </div>
        {invalid && (
          <p id={problemId} data-shown-error='' className='text-small text-danger-text'>
            From 1 to {MAX_SIDE}
          </p>
        )}
        <PlanProblem text={create.error} />
        <div className='flex flex-wrap justify-end gap-2'>
          <Button variant='quiet' disabled={create.pending} onClick={onClose}>
            Cancel
          </Button>
          <Button type='submit' variant='maker' disabled={create.pending}>
            Create
          </Button>
        </div>
      </form>
    </dialog>
  )
}
