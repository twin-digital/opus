import type { AgentPart } from '@thrashplay/wishem-agent/wishes'
import { changesInputs, type ChangesPart } from '@thrashplay/wishem-agent/changes/change-list'
import { sendInput, type InputPort } from '@thrashplay/wishem-renderer-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { UndoBar } from '../components/UndoBar.js'
import { outcomeText } from '../outcome-text.js'
import type { PagePort } from './page-port.js'
import { usePart } from './use-part.js'

/**
 * The bar of the undo of the last change. It reads the parts `changes` and `agent`, sends `changes/undo`, and keeps
 * the state of the page only: the send in flight, the input of the undo, and the refusal line. It draws nothing
 * when the port reads no part `changes`.
 */
export const ChangeUndoTool = ({ port, input }: { port: PagePort; input: InputPort | undefined }) => {
  const part = usePart(port, 'changes') as ChangesPart | undefined
  const agent = usePart(port, 'agent') as AgentPart | undefined
  const [sending, setSending] = useState(false)
  const [own, setOwn] = useState<number>()
  const [line, setLine] = useState<string>()
  const [focus, setFocus] = useState(false)
  const busyRef = useRef(false)
  const wrap = useRef<HTMLDivElement>(null)

  // The result of the undo of this page.
  const result = part?.undo !== undefined && part.undo.seq === own ? part.undo : undefined
  if (result !== undefined && result.status !== 'pending') {
    setOwn(undefined)
    if (result.status === 'done') {
      setLine(undefined)
      setFocus(true)
    } else {
      setLine(`Not undone. ${result.problem ?? 'The undo is refused.'}`)
    }
  }

  // After a done undo, the focus stays on the button when it is enabled, else it goes to the section.
  useLayoutEffect(() => {
    if (focus) {
      setFocus(false)
      const section = wrap.current?.querySelector('section')
      const button = section?.querySelector('button')
      const target = button && !button.disabled ? button : section
      target?.focus()
    }
  }, [focus])

  if (part === undefined) {
    return null
  }

  const last = part.last
  const running = agent?.wishes.some((entry) => entry.status === 'running' || entry.status === 'stopping') === true
  const disabledReason =
    input === undefined ? 'Not connected.'
    : running ? 'A wish runs.'
    : undefined
  const busy = sending || own !== undefined

  const undo = async () => {
    if (busyRef.current || last === undefined) {
      return
    }
    busyRef.current = true
    setSending(true)
    setLine(undefined)
    const outcome = await sendInput(input, changesInputs.undo(last.seq))
    busyRef.current = false
    setSending(false)
    if (outcome.ok) {
      setOwn(outcome.seq)
    } else {
      setLine(`Not undone. ${outcomeText(outcome, 'the changes')}`)
    }
  }

  return (
    <div ref={wrap} className='contents'>
      <UndoBar
        items={last?.items}
        disabledReason={disabledReason}
        busy={busy}
        line={line}
        onUndo={() => {
          void undo()
        }}
      />
    </div>
  )
}
