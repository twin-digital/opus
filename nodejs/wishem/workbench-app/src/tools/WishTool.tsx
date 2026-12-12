import {
  agentInputs,
  lastTurns,
  type AgentPart,
  type ApproveAnswer,
  type WishEntry,
} from '@thrashplay/wishem-agent/wishes'
import { sendInput, type InputPort } from '@thrashplay/wishem-renderer-react'
import { useRef, useState } from 'react'
import { WishDock } from '../components/WishDock.js'
import { outcomeText } from '../outcome-text.js'
import { useNarrowDock } from '../use-narrow-dock.js'
import type { PagePort } from './page-port.js'
import { usePart } from './use-part.js'
import { questionWaits } from './use-question-waiting.js'

export interface WishToolProps {
  port: PagePort
  /**
   * With no value, the prompt box is disabled.
   */
  input: InputPort | undefined
  /**
   * Each selected entity, as `<source>:<id>`.
   */
  selection: readonly string[]
}

interface Check {
  wish: string
  items: readonly string[]
  laterSeqs: readonly number[]
}

const NO_PART: AgentPart = { wishes: [], used: [] }

const isRunning = (entry: WishEntry): boolean => entry.status === 'running' || entry.status === 'stopping'

/**
 * The wish dock of the page. It reads the part `agent`, sends the wishes, the stops, and the undos, and keeps the
 * state of the page only: the send in flight, the refusal lines, the undo check, and the prompt box.
 */
export const WishTool = ({ port, input, selection }: WishToolProps) => {
  const part = (usePart(port, 'agent') as AgentPart | undefined) ?? NO_PART
  const narrow = useNarrowDock()
  const [sending, setSending] = useState<string>()
  const [sendLine, setSendLine] = useState<string>()
  const [undoSending, setUndoSending] = useState(false)
  const [undoLine, setUndoLine] = useState<string>()
  const [ownUndo, setOwnUndo] = useState<number>()
  const [check, setCheck] = useState<Check>()
  const [answering, setAnswering] = useState<{ seq: number; answer: 'allow' | 'deny' }>()
  const [approveLine, setApproveLine] = useState<{ seq: number; text: string }>()
  const [box, setBox] = useState({ key: 0, draft: '' })
  const busy = useRef({ send: false, undo: false, approve: false })

  const running = part.wishes.find(isRunning)
  const sentInPart = sending !== undefined && part.wishes.some((entry) => entry.wish === sending)
  const inFlight = sending !== undefined && !sentInPart ? sending : undefined
  const working = inFlight !== undefined || running !== undefined
  const target = part.wishes.findLast((entry) => entry.changes >= 1 && entry.undone === undefined)
  const undoPending = part.undo?.status === 'pending'
  const canUndo = target !== undefined && !working && !undoSending && !undoPending

  // The send ends when the part holds its entry.
  if (sentInPart) {
    setSending(undefined)
  }

  // The result of an undo of this page: open the check, show the problem, or close the check.
  const result = part.undo !== undefined && part.undo.seq === ownUndo ? part.undo : undefined
  if (result !== undefined && result.status !== 'pending') {
    setOwnUndo(undefined)
    if (result.status === 'done') {
      setCheck(undefined)
      setUndoLine(undefined)
    } else if (result.laterSeqs !== undefined && result.laterSeqs.length > 0) {
      setCheck({ wish: result.wish, items: result.later ?? [], laterSeqs: result.laterSeqs })
      setUndoLine(undefined)
    } else {
      setCheck(undefined)
      setUndoLine(`Not undone. ${result.problem ?? 'The undo is refused.'}`)
    }
  }

  // The check closes when a wish starts or when its wish is not the target, but not while an undo of this page runs.
  const ownUndoInFlight = undoSending || ownUndo !== undefined
  if (check !== undefined && (working || (!ownUndoInFlight && target?.wish !== check.wish))) {
    setCheck(undefined)
  }

  const send = async (text: string) => {
    if (busy.current.send) {
      return
    }
    busy.current.send = true
    const wish = `wish-${crypto.randomUUID()}`
    setSending(wish)
    setSendLine(undefined)
    const outcome = await sendInput(
      input,
      agentInputs.wish({
        wish,
        text,
        place: { kind: 'wish-box' },
        selection: [...selection],
        turns: lastTurns(part),
      }),
    )
    busy.current.send = false
    if (!outcome.ok) {
      setSending(undefined)
      setSendLine(`Not sent. ${outcomeText(outcome, 'the wishes')}`)
      setBox((current) => ({ key: current.key + 1, draft: text }))
    }
  }

  const stop = () => {
    const wish = inFlight ?? running?.wish
    if (wish !== undefined) {
      void sendInput(input, agentInputs.stop(wish))
    }
  }

  const undo = async (wish: string, includeLater?: readonly number[]) => {
    if (busy.current.undo) {
      return
    }
    busy.current.undo = true
    setUndoSending(true)
    setUndoLine(undefined)
    const outcome = await sendInput(input, agentInputs.undo({ wish, ...(includeLater && { includeLater }) }))
    busy.current.undo = false
    setUndoSending(false)
    if (outcome.ok) {
      setOwnUndo(outcome.seq)
    } else {
      setUndoLine(`Not undone. ${outcomeText(outcome, 'the wishes')}`)
    }
  }

  const approve = async (wish: string, seq: number, answer: Exclude<ApproveAnswer, 'expired'>) => {
    if (busy.current.approve) {
      return
    }
    busy.current.approve = true
    // The focus moves to the prompt box only when it was on a button of a request that no longer waits.
    const dock =
      document.activeElement?.closest('[data-package-request]') ? document.activeElement.closest('aside') : null
    setAnswering({ seq, answer })
    setApproveLine(undefined)
    const outcome = await sendInput(input, agentInputs.approve({ wish, seq, answer }))
    busy.current.approve = false
    setAnswering(undefined)
    if (!outcome.ok) {
      setApproveLine({ seq, text: `Not answered. ${outcomeText(outcome, 'the wishes')}` })
      const now = port.read().agent as AgentPart | undefined
      const request = now?.wishes.find((entry) => entry.wish === wish)?.requests?.find((item) => item.seq === seq)
      if (request?.status === 'waiting') {
        return
      }
    }
    dock?.querySelector('textarea')?.focus()
  }

  const approvalOf = (entry: WishEntry) => {
    const waiting = entry.requests?.find((request) => request.status === 'waiting')
    if (waiting === undefined) {
      return {}
    }
    return {
      approval: {
        ...(answering?.seq === waiting.seq && { answering: answering.answer }),
        ...(input === undefined && { disabledReason: 'Not connected' }),
        ...(approveLine?.seq === waiting.seq && { problem: approveLine.text }),
        onAllow: () => {
          void approve(entry.wish, waiting.seq, 'allow')
        },
        onDeny: () => {
          void approve(entry.wish, waiting.seq, 'deny')
        },
      },
    }
  }

  const disabledReason =
    input === undefined ? 'Not connected'
    : undoSending || undoPending ? 'An undo runs.'
    : undefined

  return (
    <WishDock
      turns={part.wishes.map((entry) => ({
        key: entry.wish,
        wish: entry.text,
        status: entry.status,
        tools: entry.tools,
        changes: entry.changes,
        ...(entry.reply === undefined ? {} : { reply: entry.reply }),
        ...(entry.answer === undefined ? {} : { answer: entry.answer }),
        ...(entry.problem === undefined ? {} : { problem: entry.problem.message }),
        undone: entry.undone !== undefined,
        ...(entry.requests === undefined ? {} : { requests: entry.requests }),
        ...approvalOf(entry),
      }))}
      working={working}
      waiting={questionWaits(part)}
      {...(disabledReason !== undefined && { disabledReason })}
      {...(sendLine !== undefined && { sendLine })}
      canUndo={canUndo}
      undoBusy={(undoSending || (undoPending && part.undo?.seq === ownUndo)) && check === undefined}
      {...(undoLine !== undefined && { undoLine })}
      {...(check !== undefined && {
        check: {
          items: check.items,
          busy: undoSending || undoPending,
          onUndoAll: () => {
            void undo(check.wish, check.laterSeqs)
          },
          onCancel: () => {
            setCheck(undefined)
          },
        },
      })}
      boxKey={box.key}
      draft={box.draft}
      {...(narrow && { minLines: 1 })}
      onSend={(text) => {
        void send(text)
      }}
      onStop={stop}
      onUndo={() => {
        if (target !== undefined) {
          void undo(target.wish)
        }
      }}
    />
  )
}
