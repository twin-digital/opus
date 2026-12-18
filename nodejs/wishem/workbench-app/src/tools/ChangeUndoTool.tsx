import { changesInputs, type ChangesPart } from '@thrashplay/wishem-agent/changes/change-list'
import type { StepLimit } from '@thrashplay/wishem-agent/changes/classes'
import { agentInputs, type AgentPart } from '@thrashplay/wishem-agent/wishes'
import { sendInput, type InputPort } from '@thrashplay/wishem-renderer-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { UndoBar, type UndoBarProps } from '../components/UndoBar.js'
import { outcomeText } from '../outcome-text.js'
import type { PagePort } from './page-port.js'
import { useUndoKeys, type UndoKey } from './undo-keys.js'
import { usePart } from './use-part.js'

const LIMIT_TEXT: Record<StepLimit, string> = {
  start: 'Undo stops at the start of the run.',
  packages: 'Undo stops at a change of the packages.',
  result: 'Undo stops at the result of a script or a task.',
  wish: 'Undo stops at a wish.',
  record: 'The record no longer holds the change before.',
  group: 'A change is in progress.',
}

/**
 * The input of the press that waits for its result.
 */
interface Own {
  key: UndoKey
  seq: number
  label: string
  wish: boolean
  button: boolean
}

/**
 * The bar of undo and redo. It reads the parts `changes` and `agent`, sends `changes/undo`, `changes/redo`, or
 * `agent/undo` for a wish step, and presses the buttons for the keys Ctrl+Z, Ctrl+Shift+Z, and Ctrl+Y. It keeps the
 * state of the page only: the send in flight, the input of the press, and the line. It draws nothing when the port
 * reads no part `changes`.
 */
export const ChangeUndoTool = ({ port, input }: { port: PagePort; input: InputPort | undefined }) => {
  const part = usePart(port, 'changes') as ChangesPart | undefined
  const agent = usePart(port, 'agent') as AgentPart | undefined
  const [sending, setSending] = useState<UndoKey>()
  const [own, setOwn] = useState<Own>()
  const [line, setLine] = useState<UndoBarProps['line']>()
  const [focus, setFocus] = useState<UndoKey>()
  const busyRef = useRef(false)
  const wrap = useRef<HTMLDivElement>(null)

  // The result of the press of this page.
  const result =
    own === undefined ? undefined
    : own.wish ? agent?.undo
    : part?.action
  if (own !== undefined && result?.seq === own.seq && result.status !== 'pending') {
    setOwn(undefined)
    if (result.status === 'done') {
      setLine({ text: `${own.key === 'undo' ? 'Undone' : 'Redone'}: ${own.label}.`, tone: 'done' })
      setFocus(own.button ? own.key : undefined)
    } else {
      const fallback = own.key === 'undo' ? 'The undo is refused.' : 'The redo is refused.'
      setLine({
        text: `${own.key === 'undo' ? 'Not undone.' : 'Not redone.'} ${result.problem ?? fallback}`,
        tone: 'refused',
      })
    }
  }

  // After a done press, the focus stays on the pressed button when it is enabled, else it goes to the section.
  useLayoutEffect(() => {
    if (focus !== undefined) {
      setFocus(undefined)
      const section = wrap.current?.querySelector('section')
      const button = section?.querySelectorAll('button')[focus === 'undo' ? 0 : 1]
      const target = button && !button.disabled ? button : section
      target?.focus()
    }
  }, [focus])

  const last = part?.last
  const next = part?.next
  const running = agent?.wishes.some((entry) => entry.status === 'running' || entry.status === 'stopping') === true
  const disabledReason =
    input === undefined ? 'Not connected.'
    : running ? 'A wish runs.'
    : undefined
  const busy = sending ?? own?.key

  const press = async (key: UndoKey, button: boolean) => {
    const step = key === 'undo' ? last : next
    if (busyRef.current || busy !== undefined || step === undefined || disabledReason !== undefined) {
      return
    }
    const wish = key === 'undo' && last?.kind === 'wish'
    const message =
      key === 'redo' ? changesInputs.redo(step.seq)
      : wish ? agentInputs.undo({ wish: last.wish })
      : changesInputs.undo(step.seq)
    busyRef.current = true
    setSending(key)
    setLine(undefined)
    const outcome = await sendInput(input, message)
    busyRef.current = false
    setSending(undefined)
    if (outcome.ok) {
      setOwn({ key, seq: outcome.seq, label: step.label, wish, button })
    } else {
      setLine({
        text: `${key === 'undo' ? 'Not undone.' : 'Not redone.'} ${outcomeText(outcome, 'the changes')}`,
        tone: 'refused',
      })
    }
  }

  useUndoKeys((key) => {
    void press(key, false)
  })

  if (part === undefined) {
    return null
  }

  return (
    <div ref={wrap} className='contents'>
      <UndoBar
        undo={last?.label}
        lastSeq={last?.seq}
        redo={next?.label}
        note={part.limit === undefined ? undefined : LIMIT_TEXT[part.limit]}
        disabledReason={disabledReason}
        busy={busy}
        line={line}
        onUndo={() => {
          void press('undo', true)
        }}
        onRedo={() => {
          void press('redo', true)
        }}
      />
    </div>
  )
}
