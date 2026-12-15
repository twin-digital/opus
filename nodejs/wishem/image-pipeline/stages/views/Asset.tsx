import type { ViewTools } from '@thrashplay/wishem-renderer-react'

interface Item {
  image: string
  notes: Record<string, string | number | boolean>
}

interface Props {
  asset: readonly Item[] | undefined
  wishem: ViewTools<{ asset: readonly Item[] }>
}

/**
 * The view of the stage type Asset: the picture of the followed asset and the name of the reference. The reference
 * control of the panel sets the asset.
 */
const AssetView = ({ asset, wishem }: Props) => {
  const item = asset?.[0]
  if (item === undefined) {
    return <p className='text-small text-fg-muted'>No asset.</p>
  }
  return (
    <div className='grid justify-items-start gap-2'>
      <img
        src={wishem.bytesUrl(item.image)}
        alt='The picture of the asset'
        className='max-h-72 max-w-full border border-line object-contain [image-rendering:pixelated]'
      />
      <p className='text-small break-words text-fg'>{item.notes.name}</p>
    </div>
  )
}

export default AssetView
