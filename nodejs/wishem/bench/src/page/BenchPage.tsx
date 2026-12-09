import type { Id } from '@thrashplay/wishem-core'
import { connectLink, type Port, type WebSocketLike } from '@thrashplay/wishem-hub'
import { Renderer, type FrameSource, type ViewTable } from '@thrashplay/wishem-renderer-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { checkCommit, type PageData } from './check-commit.ts'
import type { FrameStarts } from './stamp-frames.ts'

interface CommitProbeProps {
  port: Port
  /**
   * The ID of the component of the first mover.
   */
  mover: Id
  data: PageData
  starts: FrameStarts
  children: ReactNode
}

/**
 * Stores the end of the first commit for each sequence number and the result of its check, and the end of the commit
 * of each frame callback.
 */
const CommitProbe = ({ port, mover, data, starts, children }: CommitProbeProps) => {
  const last = useRef(0)
  const subscribe = useCallback(
    (listener: () => void) =>
      port.subscribe((event) => {
        if (event.type === 'applied') {
          last.current = event.input.seq
          listener()
        }
      }),
    [port],
  )
  const seq = useSyncExternalStore(subscribe, () => last.current)
  // The commit of a frame start is in the same flush as the views.
  useSyncExternalStore(starts.subscribe, starts.count)
  const watch = useRef<{ element: Element; observer: MutationObserver } | undefined>(undefined)

  // No list of dependencies: it runs in each commit of the probe, after the layout effects of the views.
  useLayoutEffect(() => {
    const at = performance.now()
    const pending = watch.current?.observer.takeRecords() ?? []
    if (watch.current === undefined) {
      const element = document.querySelector(`[data-wishem-component="${mover}"] [data-mover]`)
      if (element !== null) {
        // The callback gets only the records of a commit that did not run this effect.
        const observer = new MutationObserver((records) => {
          data.drawnBeforeProbe += records.length
        })
        observer.observe(element, { attributes: true, attributeFilter: ['data-frame'] })
        watch.current = { element, observer }
      }
    }
    const start = starts.take()
    if (start !== undefined) {
      data.frameCommits.push({ at: start, ms: at - start })
    }
    if (!Object.hasOwn(data.commits, seq)) {
      const domFrame = watch.current?.element.getAttribute('data-frame')
      const tickFrame = data.arrivals.findLast((arrival) => arrival.seq === seq)?.frame
      data.commits[seq] = {
        at,
        valid: checkCommit({
          pending,
          domFrame: typeof domFrame === 'string' ? Number(domFrame) : undefined,
          tickFrame,
        }),
      }
    }
  })

  useEffect(
    () => () => {
      watch.current?.observer.disconnect()
      watch.current = undefined
    },
    [],
  )

  return children
}

export interface BenchPageProps {
  /**
   * For example `ws://127.0.0.1:41377/link`.
   */
  url: string
  createSocket: (url: string) => WebSocketLike
  views: ViewTable
  mover: Id
  data: PageData
  frames: FrameSource
  starts: FrameStarts
}

/**
 * Draws the construct of the bench from one output port of the link. The page sends no input.
 */
export const BenchPage = ({ url, createSocket, views, mover, data, frames, starts }: BenchPageProps) => {
  const [port, setPort] = useState<Port>()

  useEffect(() => {
    const client = connectLink({
      url,
      createSocket,
      subsystems: [{ prefix: 'bench-page', kind: 'output' }],
      onLink: ([linked]) => {
        setPort(linked)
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
  }, [url, createSocket])

  return (
    <div id='stage'>
      {port && (
        <CommitProbe port={port} mover={mover} data={data} starts={starts}>
          <Renderer port={port} views={views} frames={frames} />
        </CommitProbe>
      )}
    </div>
  )
}
