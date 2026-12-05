import { TAG_OF, type PackageRequest, type WishAnswer, type WishStatus } from '@thrashplay/wishem-agent/wishes'
import { Badge } from './Badge.js'
import { Callout } from './Callout.js'
import { MakerLine } from './MakerLine.js'
import { PackageApproval, type PackageApprovalProps } from './PackageApproval.js'
import { SpiritLine } from './SpiritLine.js'

export interface WishTurnProps {
  wish: string
  status: WishStatus
  /**
   * The tool names of the wish, in the order of the calls.
   */
  tools: readonly string[]
  changes: number
  reply?: string
  answer?: WishAnswer
  problem?: string
  undone: boolean
  /**
   * The package requests of the wish. The request that waits shows with `approval`, and each other request shows as a line.
   */
  requests?: readonly PackageRequest[]
  /**
   * The state and the handlers of the request that waits.
   */
  approval?: Omit<PackageApprovalProps, 'request'>
}

const plain = 'whitespace-pre-wrap break-words'

const changesLine = (changes: number) => {
  if (changes === 0) {
    return 'No change was made.'
  }
  return changes === 1 ? '1 change stays. Undo removes it.' : `${String(changes)} changes stay. Undo removes them.`
}

const ToolList = ({ tools }: { tools: readonly string[] }) => (
  <ol aria-label='Tool calls' className='flex flex-wrap font-mono text-small text-fg-muted'>
    {tools.map((tool, index) => (
      <li
        key={index}
        className={`not-last:after:mx-1.5 not-last:after:content-['·'] ${index === tools.length - 1 ? 'text-spirit-text' : 'text-fg-muted'}`}
      >
        {tool}
      </li>
    ))}
  </ol>
)

const REQUEST_LINE: Record<Exclude<PackageRequest['status'], 'waiting'>, string> = {
  allowed: 'Allowed',
  denied: 'Denied',
  expired: 'No answer in 10 minutes',
  stopped: 'Not answered',
}

const RequestLines = ({ requests }: { requests: readonly PackageRequest[] }) =>
  requests.map((request) =>
    request.status === 'waiting' ?
      null
    : <p key={request.seq} className={`text-small text-fg-muted ${plain}`}>
        {`${REQUEST_LINE[request.status]}: ${request.name} ${request.version} (${request.side}).`}
      </p>,
  )

const Answer = ({ answer }: { answer: WishAnswer }) => (
  <>
    <div className={plain}>
      <SpiritLine>{answer.text}</SpiritLine>
    </div>
    {answer.changes.length > 0 && (
      <ul className='grid gap-1'>
        {answer.changes.map((change, index) => (
          <li key={index} className='flex items-baseline gap-2'>
            <Badge>{TAG_OF[change.target]}</Badge>
            <span className={`min-w-0 text-ui text-fg ${plain}`}>{change.text}</span>
          </li>
        ))}
      </ul>
    )}
    {answer.assumptions.length > 0 && (
      <div className='grid gap-1'>
        <p className='font-mono text-label text-fg-muted uppercase'>Assumptions</p>
        <ul className='grid gap-1'>
          {answer.assumptions.map((assumption, index) => (
            <li key={index} className={plain}>
              <SpiritLine>{assumption}</SpiritLine>
            </li>
          ))}
        </ul>
      </div>
    )}
  </>
)

const Ended = ({ status, changes, reply, answer, problem, undone }: WishTurnProps) => {
  const stays = changes > 0 && !undone
  if (status === 'failed') {
    return (
      <>
        <Callout variant='danger' title='The wish failed'>
          <span className={plain}>{problem}</span>
        </Callout>
        {stays && <p className='text-small text-fg-muted'>{changesLine(changes)}</p>}
      </>
    )
  }
  return (
    <>
      {answer ?
        <Answer answer={answer} />
      : reply !== undefined && (
          <>
            <div className={plain}>
              <SpiritLine>{reply}</SpiritLine>
            </div>
            {changes > 0 && <p className='text-small text-fg-muted'>The agent did not tag its changes.</p>}
          </>
        )
      }
      {status === 'stopped' && !undone && <p className='text-small text-fg-muted'>{changesLine(changes)}</p>}
      {problem !== undefined && <p className={`text-small text-fg-muted ${plain}`}>{problem}</p>}
    </>
  )
}

/**
 * One wish and its state: the text of the wish, the tool calls while it works, and the reply, the changes with
 * their tags, the assumptions, or the problem after it ends. Each text shows as a string child, so the turn makes
 * no element, link, or style from a text.
 */
export const WishTurn = (props: WishTurnProps) => {
  const { wish, status, tools, undone, requests = [], approval } = props
  const working = status === 'running' || status === 'stopping'
  const waiting = requests.find((request) => request.status === 'waiting')
  return (
    <div className='grid gap-1.5'>
      <div className='flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1'>
        <div className={`min-w-0 ${plain}`}>
          <MakerLine>{wish}</MakerLine>
        </div>
        <span className='flex gap-1.5'>
          {waiting !== undefined && <Badge variant='warning'>Waiting for you</Badge>}
          {status === 'stopped' && <Badge variant='warning'>Stopped</Badge>}
          {undone && <Badge>Undone</Badge>}
        </span>
      </div>
      {working ?
        tools.length === 0 ?
          <p className='text-small text-spirit-text'>Starting the agent.</p>
        : <ToolList tools={tools} />
      : <Ended {...props} />}
      {waiting !== undefined && approval !== undefined && <PackageApproval request={waiting} {...approval} />}
      <RequestLines requests={requests} />
    </div>
  )
}
