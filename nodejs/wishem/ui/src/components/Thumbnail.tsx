import { useMemo, useState } from 'react'

export interface ThumbnailProps {
  /**
   * The hash of the image. With no hash, the thumbnail shows `no image`.
   */
  hash?: string
  bytesUrl: (hash: string) => string
  /**
   * The first state. `not-shown` and `held` are for a specimen: `held` ignores the events of the image. Default: `loading`.
   */
  initial?: 'loading' | 'not-shown' | 'held'
  /**
   * The size of the square. `small` is 48 pixels and `large` is 128 pixels. Default: `small`.
   */
  size?: 'small' | 'large'
}

interface State {
  hash: string | undefined
  bytesUrl: ThumbnailProps['bytesUrl']
  /**
   * Counts the pairs, so that each pair has its own `img`.
   */
  generation: number
  status: 'loading' | 'shown' | 'failed'
}

const text = 'px-0.5 text-center font-mono text-[9px] leading-tight break-words text-fg-muted'

const addressOf = (hash: string, bytesUrl: ThumbnailProps['bytesUrl']): string | undefined => {
  try {
    return bytesUrl(hash)
  } catch {
    return undefined
  }
}

/**
 * The image of an asset in a square of 48 pixels (`small`) or 128 pixels (`large`).
 *
 * The states loading and not shown belong to the pair (`hash`, `bytesUrl`). A new pair starts again with a new `img`.
 * The image is decorative.
 */
export const Thumbnail = ({ hash, bytesUrl, initial = 'loading', size = 'small' }: ThumbnailProps) => {
  const [state, setState] = useState<State>({
    hash,
    bytesUrl,
    generation: 0,
    status: initial === 'not-shown' ? 'failed' : 'loading',
  })
  let current = state
  if (state.hash !== hash || state.bytesUrl !== bytesUrl) {
    current = { hash, bytesUrl, generation: state.generation + 1, status: 'loading' }
    setState(current)
  }
  const address = useMemo(() => (hash === undefined ? undefined : addressOf(hash, bytesUrl)), [hash, bytesUrl])
  const shownText =
    hash === undefined ? 'no image'
    : address === undefined || current.status === 'failed' ? 'not shown'
    : undefined

  return (
    <div
      className={`grid ${size === 'large' ? 'size-32' : 'size-12'} shrink-0 place-items-center overflow-hidden border border-line bg-ground`}
    >
      {shownText === undefined ?
        <img
          key={current.generation}
          src={address}
          alt=''
          loading='lazy'
          draggable={false}
          onLoad={() => {
            if (initial === 'held') {
              return
            }
            setState((previous) =>
              previous.generation === current.generation ? { ...previous, status: 'shown' } : previous,
            )
          }}
          onError={() => {
            if (initial === 'held') {
              return
            }
            setState((previous) =>
              previous.generation === current.generation ? { ...previous, status: 'failed' } : previous,
            )
          }}
          className={`size-full object-contain [image-rendering:pixelated] ${current.status === 'loading' ? 'invisible' : ''}`}
        />
      : <span className={text}>{shownText}</span>}
    </div>
  )
}
