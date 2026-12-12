import { useState } from 'react'
import type { ViewTools } from '@thrashplay/wishem-renderer-react'

/**
 * The screen pixels of one pixel of the art.
 */
export const SCALE = 1

/**
 * The size of the stage, in pixels of the art.
 */
export const STAGE = { width: 448, height: 512 }

const IMAGE_TYPE = 'ct_2835dcbe-2648-4881-90d5-75a8893d41c2'
const IMAGE_BYTES = 'fld_88820135-b958-4773-8066-73a2691fafa5'

interface PictureProps {
  /**
   * The ID of the image asset.
   */
  image: string | undefined
  /**
   * The left top corner on the stage, in pixels of the art.
   */
  x: number | undefined
  y: number | undefined
  /**
   * The size of the art slot, in pixels of the art.
   */
  width: number
  height: number
  wishem: ViewTools
}

/**
 * Draws the image of an asset at a place of the stage. Each piece of the game draws its art with this component, so a
 * new PNG file of an asset is the only change that new art needs.
 */
export const Picture = ({ image, x = 0, y = 0, width, height, wishem }: PictureProps) => {
  const [failed, setFailed] = useState<{ url: string | null; by: unknown }>()
  const url = wishem.bytesUrl(wishem.assetComponent(image, IMAGE_TYPE)?.fields[IMAGE_BYTES])
  // The function identifies the link: it is the same while the link is the same.
  // eslint-disable-next-line @typescript-eslint/unbound-method
  const by = wishem.bytesUrl
  if (url === undefined || (failed?.url === url && failed.by === by)) {
    return null
  }
  return (
    <img
      src={url}
      alt=''
      draggable={false}
      style={{
        position: 'absolute',
        left: x * SCALE,
        top: y * SCALE,
        width: width * SCALE,
        height: height * SCALE,
        imageRendering: 'pixelated',
      }}
      onError={(event) => {
        setFailed({ url: event.currentTarget.getAttribute('src'), by })
      }}
    />
  )
}
