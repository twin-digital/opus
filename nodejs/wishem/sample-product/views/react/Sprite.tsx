import { useState } from 'react'
import type { ViewTools } from '@thrashplay/wishem-renderer-react'

interface Props {
  image: string | undefined
  wishem: ViewTools
}

const Sprite = ({ image, wishem }: Props) => {
  const component = wishem.assetComponent(image, 'ct_2835dcbe-2648-4881-90d5-75a8893d41c2')
  const url = wishem.bytesUrl(component?.fields['fld_88820135-b958-4773-8066-73a2691fafa5'])
  // The function identifies the link: it is the same while the link is the same.
  // eslint-disable-next-line @typescript-eslint/unbound-method
  const by = wishem.bytesUrl
  const [failed, setFailed] = useState<{ url: string | null; by: unknown }>()
  if (url === undefined || (failed?.url === url && failed.by === by)) {
    return null
  }
  return (
    <img
      src={url}
      alt=''
      style={{ display: 'block', position: 'relative', maxWidth: '100%' }}
      onError={(event) => {
        setFailed({ url: event.currentTarget.getAttribute('src'), by })
      }}
    />
  )
}

export default Sprite
