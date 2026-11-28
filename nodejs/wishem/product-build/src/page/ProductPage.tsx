import { connectLink } from '@thrashplay/wishem-hub'
import type { Port, WebSocketLike } from '@thrashplay/wishem-hub'
import { Renderer } from '@thrashplay/wishem-renderer-react'
import type { ViewTable } from '@thrashplay/wishem-renderer-react'
import { useEffect, useState } from 'react'

export interface ProductPageProps {
  /** For example `ws://127.0.0.1:4770/link`. */
  url: string
  createSocket: (url: string) => WebSocketLike
  views: ViewTable
  /** Default 500. */
  firstDelayMs?: number
  /** Default 5000. */
  maxDelayMs?: number
}

interface PageState {
  status: 'connecting' | 'linked' | 'down'
  /** The ports of the latest link. They stay while the link is down. */
  ports: { output: Port; input: Port } | undefined
}

const STATUS_TEXT = {
  connecting: 'Connecting',
  linked: '',
  down: 'No link. The page tries again.',
} as const

/** Draws the part `store` of the hub with the views of the product, and shows the state of the link. */
export const ProductPage = ({ url, createSocket, views, firstDelayMs, maxDelayMs }: ProductPageProps) => {
  const [state, setState] = useState<PageState>({ status: 'connecting', ports: undefined })

  useEffect(() => {
    const client = connectLink({
      url,
      createSocket,
      firstDelayMs,
      maxDelayMs,
      subsystems: [
        { prefix: 'product-page', suffix: '-view', kind: 'output' },
        { prefix: 'product-page', suffix: '-input', kind: 'input' },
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

  return (
    <>
      <div id='root-views'>
        {state.ports && <Renderer port={state.ports.output} views={views} input={state.ports.input} />}
      </div>
      <p id='status' role='status'>
        {STATUS_TEXT[state.status]}
      </p>
    </>
  )
}
