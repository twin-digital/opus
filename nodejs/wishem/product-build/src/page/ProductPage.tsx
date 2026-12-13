import { connectLink } from '@thrashplay/wishem-hub'
import type { Port, WebSocketLike } from '@thrashplay/wishem-hub'
import { guardViews, Renderer, usePlayerInput } from '@thrashplay/wishem-renderer-react'
import type { InputMap, ViewTable } from '@thrashplay/wishem-renderer-react'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { KeyboardEvent } from 'react'
import { PAGE_INPUT_SUFFIX, PAGE_PREFIX, PAGE_VIEW_SUFFIX } from '../link-ids.js'

export interface ProductPageProps {
  /**
   * For example `ws://127.0.0.1:4770/link`.
   */
  url: string
  createSocket: (url: string) => WebSocketLike
  views: ViewTable
  /**
   * Default: no map. Keep the same list while the maps do not change.
   */
  inputMaps?: readonly InputMap[]
  /**
   * Default 500.
   */
  firstDelayMs?: number
  /**
   * Default 5000.
   */
  maxDelayMs?: number
}

interface PageState {
  status: 'connecting' | 'linked' | 'down'
  /**
   * The ports of the latest link. They stay while the link is down.
   */
  ports: { output: Port; input: Port } | undefined
}

const STATUS_TEXT = {
  connecting: 'Connecting',
  linked: '',
  down: 'No link. The page tries again.',
} as const

const NO_MAPS: readonly InputMap[] = []

/**
 * The text of a fault. The query parameter `log` of the page address names the log of the game window.
 */
const faultText = () => {
  const log = new URLSearchParams(location.search).get('log')
  return `The game stopped because a script failed. See ${log ? `the log: ${log}` : 'the terminal of run.mjs.'}`
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

/**
 * Reads one value of the joined state of a port, and draws again when the value changes.
 */
const useJoined = <T,>(port: Port | undefined, select: (joined: Record<string, unknown>) => T): T =>
  useSyncExternalStore(
    (listener) => port?.subscribe(listener) ?? (() => undefined),
    () => select(port ? (port.read() as Record<string, unknown>) : {}),
  )

/**
 * `running` of the part `time`, or `undefined` when the state has no part `time`.
 */
const runningOf = (joined: Record<string, unknown>) =>
  isRecord(joined.time) && typeof joined.time.running === 'boolean' ? joined.time.running : undefined

/**
 * `ticks` of the part `time`, or 0.
 */
const ticksOf = (joined: Record<string, unknown>) =>
  isRecord(joined.time) && typeof joined.time.ticks === 'number' ? joined.time.ticks : 0

/**
 * True when the part `update` holds a fault.
 */
const hasFault = (joined: Record<string, unknown>) =>
  isRecord(joined.update) && joined.update.fault !== null && joined.update.fault !== undefined

const refusalText = (reason: string) => `The game did not start: ${reason}`

/**
 * Draws the part `store` of the hub with the views of the product, shows the state of the link, and shows the start control while the time is paused. The element of the views takes the keys of the input maps.
 */
export const ProductPage = ({
  url,
  createSocket,
  views,
  inputMaps = NO_MAPS,
  firstDelayMs,
  maxDelayMs,
}: ProductPageProps) => {
  const [state, setState] = useState<PageState>({ status: 'connecting', ports: undefined })
  const [pending, setPending] = useState(false)
  const [refusal, setRefusal] = useState('')
  const sending = useRef(false)
  const startButton = useRef<HTMLButtonElement>(null)
  const [rootViews, setRootViews] = useState<HTMLDivElement | null>(null)
  const covered = useRef(false)
  const [faultMessage] = useState(faultText)

  useEffect(() => {
    const client = connectLink({
      url,
      createSocket,
      firstDelayMs,
      maxDelayMs,
      subsystems: [
        { prefix: PAGE_PREFIX, suffix: PAGE_VIEW_SUFFIX, kind: 'output' },
        { prefix: PAGE_PREFIX, suffix: PAGE_INPUT_SUFFIX, kind: 'input' },
      ],
      onLink: ([output, input]) => {
        setState({ status: 'linked', ports: { output, input } })
      },
      onDown: () => {
        setState((current) => ({ ...current, status: 'down' }))
      },
      onRefused: (error) => {
        console.error(`wishem: the hub refused the link (${error.reason}). ${error.message}`)
      },
      onError: (error) => {
        console.error('wishem: a listener of the link failed.', error)
      },
    })
    return () => {
      client.close()
    }
  }, [url, createSocket, firstDelayMs, maxDelayMs])

  const guarded = useMemo(() => guardViews(views), [views])
  const running = useJoined(state.ports?.output, runningOf)
  const ticks = useJoined(state.ports?.output, ticksOf)
  const fault = useJoined(state.ports?.output, hasFault)
  const showCover = state.status === 'linked' && running === false && !fault

  // The button takes the focus with the cover. The views take it when the cover goes and the focus is lost.
  useEffect(() => {
    if (showCover) {
      startButton.current?.focus()
    } else if (covered.current && (document.activeElement === document.body || document.activeElement === null)) {
      rootViews?.focus()
    }
    covered.current = showCover
  }, [showCover, rootViews])

  usePlayerInput(rootViews, inputMaps, state.ports?.output, state.ports?.input)

  useEffect(() => {
    if (running !== false) {
      setRefusal('')
    }
  }, [running])

  const start = () => {
    if (sending.current || !state.ports) {
      return
    }
    sending.current = true
    setPending(true)
    setRefusal('')
    state.ports.input
      .submit({ type: 'time/set-running', payload: { running: true } })
      .then((result) => {
        if (!result.ok) {
          setRefusal(refusalText(result.problems[0]?.message ?? result.reason))
        }
      })
      .catch((error: unknown) => {
        setRefusal(refusalText(error instanceof Error ? error.message : String(error)))
      })
      .finally(() => {
        sending.current = false
        setPending(false)
      })
  }

  const stopKey = (event: KeyboardEvent) => {
    event.stopPropagation()
  }

  let statusText: string = STATUS_TEXT[state.status]
  if (state.status === 'linked') {
    statusText = fault ? faultMessage : refusal
  }

  return (
    <>
      <div id='game'>
        {showCover && (
          <div
            className='start-cover'
            onMouseDown={(event) => {
              event.preventDefault()
            }}
          >
            <button
              type='button'
              id='start'
              ref={startButton}
              disabled={pending}
              onClick={start}
              onKeyDown={stopKey}
              onKeyUp={stopKey}
            >
              {ticks > 0 ? 'Resume' : 'Start'}
            </button>
          </div>
        )}
        <div id='root-views' ref={setRootViews} tabIndex={-1} inert={showCover}>
          {state.ports && <Renderer port={state.ports.output} views={guarded} input={state.ports.input} />}
        </div>
      </div>
      <p id='status' role='status'>
        {statusText}
      </p>
    </>
  )
}
