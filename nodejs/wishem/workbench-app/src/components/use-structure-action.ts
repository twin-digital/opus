import { useEffect, useRef, useState } from 'react'
import type { ChangeOutcome } from './FieldRow.js'

export const FAILED = 'The workbench failed to apply the change.'

/**
 * The first state of a structure button, for the style guide.
 */
export interface InitialAction {
  state: 'waiting' | 'refused'
  reason?: string
}

export interface StructureAction {
  /**
   * `true` while the input waits.
   */
  pending: boolean
  /**
   * The alert line of the last refusal, with its reason, or `undefined`.
   */
  error: string | undefined
  /**
   * Sends the input. A call while the input waits sends nothing.
   */
  run: () => void
}

/**
 * The state of a structure button: pending while its input waits, and the alert text after a refusal.
 * `failure` is the first sentence of the alert, for example `The entity is not created.`
 */
export const useStructureAction = (
  failure: string,
  send: (() => Promise<ChangeOutcome>) | undefined,
  initial?: InitialAction,
): StructureAction => {
  const [pending, setPending] = useState(initial?.state === 'waiting')
  const [error, setError] = useState<string | undefined>(
    initial?.state === 'refused' ? `${failure} ${initial.reason ?? ''}`.trim() : undefined,
  )
  const mounted = useRef(true)
  const waiting = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const run = () => {
    if (!send || waiting.current) {
      return
    }
    waiting.current = true
    setError(undefined)
    setPending(true)
    const done = (reason?: string) => {
      waiting.current = false
      if (mounted.current) {
        setError(reason === undefined ? undefined : `${failure} ${reason}`)
        setPending(false)
      }
    }
    let sent: Promise<ChangeOutcome>
    try {
      sent = send()
    } catch (thrown) {
      console.error(thrown)
      done(FAILED)
      return
    }
    void sent.then(
      (outcome) => {
        done(outcome.saved ? undefined : outcome.reason)
      },
      (thrown: unknown) => {
        console.error(thrown)
        done(FAILED)
      },
    )
  }

  return { pending, error, run }
}
