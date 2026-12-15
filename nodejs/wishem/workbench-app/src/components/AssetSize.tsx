import { Field, TextInput } from '@thrashplay/wishem-ui'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { PlanProblem, usePlanAction } from './use-plan-action.js'

export interface Size {
  width: number | null
  height: number | null
}

export interface AssetSizeProps {
  width?: number
  height?: number
  disabled: boolean
  /**
   * Gets two values, or `null` two times for two empty fields. Gives the problem of a refusal.
   */
  onCommit: (size: Size) => Promise<string | undefined>
  /**
   * The first state, for the style guide and the tests.
   */
  initial?: { width?: string; height?: string; state: 'invalid' | 'saving' | 'not-saved'; reason?: string }
}

interface Draft {
  width?: string
  height?: string
}

export const MAX_SIDE = 1024
export const isSide = (text: string) => /^\d+$/.test(text) && Number(text) >= 1 && Number(text) <= MAX_SIDE

/**
 * The fields `Width` and `Height` in pixels. Enter, or the focus that leaves the two fields, commits them.
 */
export const AssetSize = ({ width, height, disabled, onCommit, initial }: AssetSizeProps) => {
  const [draft, setDraft] = useState<Draft>({ width: initial?.width, height: initial?.height })
  const [invalid, setInvalid] = useState(initial?.state === 'invalid')
  const next = useRef<Size>({ width: null, height: null })
  const action = usePlanAction(
    async () => {
      const problem = await onCommit(next.current)
      if (problem === undefined) {
        setDraft({})
      }
      return problem
    },
    initial?.state === 'saving' ? { state: 'waiting' }
    : initial?.state === 'not-saved' ? { state: 'refused', reason: initial.reason }
    : undefined,
  )
  const problemId = useId()
  const pair = useRef<HTMLDivElement>(null)
  const refocus = useRef<HTMLElement>(undefined)

  // A disabled field loses the focus. The focus returns when the plan ends.
  useEffect(() => {
    if (!action.pending) {
      refocus.current?.focus()
      refocus.current = undefined
    }
  }, [action.pending])

  const saved = { width: width?.toString() ?? '', height: height?.toString() ?? '' }
  const shown = { width: draft.width ?? saved.width, height: draft.height ?? saved.height }

  const commit = () => {
    if (action.pending) {
      return
    }
    const texts = [shown.width.trim(), shown.height.trim()]
    if (texts[0] === saved.width && texts[1] === saved.height) {
      setDraft({})
      setInvalid(false)
      return
    }
    const empty = texts.every((text) => text === '')
    if (!empty && !texts.every(isSide)) {
      setInvalid(true)
      return
    }
    setInvalid(false)
    next.current = empty ? { width: null, height: null } : { width: Number(texts[0]), height: Number(texts[1]) }
    const active = document.activeElement
    refocus.current = active instanceof HTMLElement && pair.current?.contains(active) ? active : undefined
    action.run()
  }

  const input = (label: string, key: keyof Draft) => (
    <div className='w-24'>
      <Field label={label}>
        <TextInput
          inputMode='numeric'
          value={shown[key]}
          disabled={disabled || action.pending}
          invalid={invalid && !isSide(shown[key].trim())}
          aria-describedby={invalid ? problemId : undefined}
          onChange={(event) => {
            const value = event.currentTarget.value
            setDraft((before) => ({ ...before, [key]: value }))
          }}
          onKeyDown={(event: KeyboardEvent) => {
            if (event.key === 'Enter') {
              commit()
            }
          }}
        />
      </Field>
    </div>
  )

  return (
    <div className='grid gap-1'>
      <div
        ref={pair}
        className='flex flex-wrap items-end gap-2'
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            commit()
          }
        }}
      >
        {input('Width', 'width')}
        {input('Height', 'height')}
        <span className='pb-1.5 text-control text-fg-muted'>px</span>
        {action.pending && (
          <span className='pb-1.5 font-mono text-label font-medium text-fg-muted uppercase'>Saving</span>
        )}
      </div>
      {invalid && (
        <p id={problemId} data-shown-error='' className='text-small text-danger-text'>
          From 1 to {MAX_SIDE}
        </p>
      )}
      <PlanProblem text={action.error} />
    </div>
  )
}
