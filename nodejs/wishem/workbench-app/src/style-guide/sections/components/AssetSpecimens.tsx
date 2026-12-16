import { PixelView } from '../../../components/PixelView.js'
import { DropOverlay } from '../../../components/DropOverlay.js'
import { ImportControls, type ImportControlsProps, type ImportResult } from '../../../components/ImportControls.js'
import { AssetHeader } from '../../../components/AssetHeader.js'
import { AssetList } from '../../../components/AssetList.js'
import { AssetNameForm } from '../../../components/AssetNameForm.js'
import { EntityInspector, type InspectedComponent } from '../../../components/EntityInspector.js'
import type { ChangeOutcome } from '../../../components/FieldRow.js'
import type { AssetItem } from '../../../components/assets.js'
import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { Thumbnail } from '@thrashplay/wishem-ui'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { Specimen } from '../../Specimen.js'
import { specimenTypes } from './specimen-types.js'

export const RING_HASH = `sha256-${'1'.repeat(64)}`
export const WIDE_HASH = `sha256-${'2'.repeat(64)}`
export const SPRITE_HASH = `sha256-${'3'.repeat(64)}`
const SPRITE_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAABM0lEQVR42u2a0Q0CIQyGmcFBHME4homLOI3TOIOProKJT4R48Bf6l0Ig6evd99FQjnIh7LHQuF9OEYkpod3JHAHFz6MYw0WkwFIhM/he8JKI+1nP4/08/4KSDSZ4Cp+GmsQIeFWJFvha2UTgcwkTeGn9RwSaJXrrumTvQAVEEi3wPetLNQsW8FQJRECzVqMS0Pus4dUlJAKs3Z4qIIF/XW8xDQ2J4vuR0okI5OASEVTgLwMKXxKowdckkLXQLdAz+5pZUBdA4dEsbIEtMJvANIvYfRmddiOb/lOiJqByTh31MUdpeVidCah9G234XIDdt6GfiykdAzZ868NdtVUkWSiJDGtstUogIi3PChaLTDsoHerp4I8WnwU4/abG/axbZcPNbWXPvuHyvnjpW/v9U8ZK4wvn1jNEDU7nmAAAAABJRU5ErkJggg=='
const RING_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR4nGP4tNL6v6zfjf8MIALEAQBYxwov8sTjXwAAAABJRU5ErkJggg=='
const WIDE_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAMAAAABCAYAAAAb4BS0AAAAFklEQVR4nGP4tNL6v6zfjf9ii73+AwAu1gcapbvY2AAAAABJRU5ErkJggg=='

/**
 * The addresses of the specimens are `data:` URLs, so the style guide requests nothing from a different host.
 */
export const specimenBytesUrl = (hash: string): string => {
  const data =
    hash === WIDE_HASH ? WIDE_PNG
    : hash === SPRITE_HASH ? SPRITE_PNG
    : RING_PNG
  return `data:image/png;base64,${data}`
}

const IMAGE_TYPE = 'ct_7a1e5c30-2b4d-4e6f-8a9b-0c1d2e3f4a5b'
const PICTURE_FIELD = 'fld_4d2c6b10-9e8f-4a7b-b5c3-1a0d9e8f7c6b'
const CREDIT_FIELD = 'fld_0b9a8c7d-6e5f-4d3c-a2b1-9f8e7d6c5b4a'
const IMAGE_COMPONENT = 'c_6e4d2b80-1f3a-4c5e-9d7b-8a6c4e2f0b13'
const imageType: ComponentTypeDefinition = {
  id: IMAGE_TYPE,
  label: 'Image',
  fields: [
    { id: PICTURE_FIELD, label: 'picture', type: 'bytes', accept: ['image/png'] },
    { id: CREDIT_FIELD, label: 'credit', type: 'string' },
  ],
}
const imageComponent = (hash?: string): InspectedComponent[] => [
  {
    id: IMAGE_COMPONENT,
    definition: imageType,
    enabled: true,
    values: { ...(hash === undefined ? {} : { [PICTURE_FIELD]: hash }), [CREDIT_FIELD]: 'Made in the studio' },
  },
]
const keep = (): Promise<ChangeOutcome> => Promise.resolve({ saved: true })

export const specimenItems: AssetItem[] = [
  { id: 'a_5f0e1d2c-0001', label: 'Image', shortId: 'a_5f0e1d2c', enabled: true, uses: 1, hash: RING_HASH },
  { id: 'a_77aa12bc-0002', label: 'Image, Sound', shortId: 'a_77aa12bc', enabled: false, uses: 0 },
  { id: 'a_3c9d8e7f-0003', label: 'Wide banner', shortId: 'a_3c9d8e7f', enabled: true, uses: 2, hash: WIDE_HASH },
]

export const runOnlyItem: AssetItem = {
  id: 'a_9c8b7a6d-0005',
  label: 'Glow',
  shortId: 'a_9c8b7a6d',
  enabled: true,
  uses: 1,
  runOnly: true,
}

const filterItems: AssetItem[] = specimenItems.map((item, index) => ({
  ...item,
  terms: [
    item.label,
    item.id,
    ...(index === 0 ? ['ring.png']
    : index === 2 ? ['wide-banner.png']
    : []),
  ],
}))

const noop = () => undefined

const pngEntry = (width: number, height: number) => ({ mediaType: 'image/png', size: 70, width, height })

/**
 * The import controls of the specimens of the product panel: idle, with the button enabled.
 */
export const idleImports: ImportControlsProps = {
  results: [],
  skipped: 0,
  onFiles: noop,
  onClear: noop,
  onGenerate: noop,
  renderNewImage: () => null,
}

const results: ImportResult[] = [
  { id: 1, name: 'ring.png', state: 'imported' },
  {
    id: 2,
    name: 'notes.txt',
    state: 'failed',
    text: 'The product imports only image/png, image/jpeg, and image/webp files.',
  },
  { id: 3, name: 'gold-ring.png', state: 'importing' },
  { id: 4, name: 'next.png', state: 'waiting' },
]
export const longResults: ImportResult[] = [
  { id: 1, name: `${'a'.repeat(255)}.png`, state: 'failed', text: 'The file name cannot be used.' },
  ...results.slice(0, 1),
]

export const longItems: AssetItem[] = [
  {
    id: 'a_9b8a7c6d-0004',
    label: 'An image with a very long name that does not fit the width of the column',
    shortId: 'a_9b8a7c6d',
    enabled: false,
    uses: 12,
    hash: WIDE_HASH,
  },
]

/**
 * Forces the focus look on one option of the list inside: the option gets the wrapper attribute of `Forced`.
 */
const ForcedOption = ({ id, children }: { id: string | undefined; children: ReactNode }) => {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const options = Array.from(box.current?.querySelectorAll<HTMLElement>('[data-asset-option]') ?? [])
    options.find((option) => option.dataset.assetOption === id)?.setAttribute('data-force', 'focus')
  }, [id])
  return <div ref={box}>{children}</div>
}

/**
 * The thumbnail in each state and in the size `large`, the pixel view in each state, the asset list with assets and with none, and the import controls. The images are `data:` URLs.
 * The loading state is the thumbnail that holds its first state (`held`): an empty square with an image that is not visible.
 */
const headerProps = {
  hash: RING_HASH,
  bytesUrl: specimenBytesUrl,
  entry: { mediaType: 'image/png', size: 70, width: 2, height: 2 },
  uses: 1,
}

export const AssetSpecimens = () => (
  <>
    <Specimen label='Thumbnail'>
      <div className='flex flex-wrap items-start gap-4 p-4' data-testid='thumbnails'>
        <div data-testid='thumbnail-loading'>
          <Thumbnail hash={RING_HASH} bytesUrl={specimenBytesUrl} initial='held' />
        </div>
        <div data-testid='thumbnail-square'>
          <Thumbnail hash={RING_HASH} bytesUrl={specimenBytesUrl} />
        </div>
        <div data-testid='thumbnail-wide'>
          <Thumbnail hash={WIDE_HASH} bytesUrl={specimenBytesUrl} />
        </div>
        <div data-testid='thumbnail-none'>
          <Thumbnail bytesUrl={specimenBytesUrl} />
        </div>
        <div data-testid='thumbnail-not-shown'>
          <Thumbnail hash={RING_HASH} bytesUrl={specimenBytesUrl} initial='not-shown' />
        </div>
      </div>
    </Specimen>
    <Specimen label='Thumbnail, large'>
      <div className='flex flex-wrap items-start gap-4 p-4' data-testid='thumbnails-large'>
        <div data-testid='thumbnail-large-loading'>
          <Thumbnail hash={RING_HASH} bytesUrl={specimenBytesUrl} initial='held' size='large' />
        </div>
        <div data-testid='thumbnail-large-shown'>
          <Thumbnail hash={RING_HASH} bytesUrl={specimenBytesUrl} size='large' />
        </div>
        <div data-testid='thumbnail-large-none'>
          <Thumbnail bytesUrl={specimenBytesUrl} size='large' />
        </div>
        <div data-testid='thumbnail-large-not-shown'>
          <Thumbnail hash={RING_HASH} bytesUrl={specimenBytesUrl} initial='not-shown' size='large' />
        </div>
      </div>
    </Specimen>
    <Specimen label='Asset list'>
      <div className='w-72' data-testid='asset-list'>
        <AssetList items={specimenItems} bytesUrl={specimenBytesUrl} />
      </div>
    </Specimen>
    <Specimen label='Asset list, selected'>
      <div className='w-72' data-testid='asset-list-selected'>
        <AssetList items={specimenItems} bytesUrl={specimenBytesUrl} selected={specimenItems[1]?.id} />
      </div>
    </Specimen>
    <Specimen label='Asset list, selected, focus'>
      <div className='w-72' data-testid='asset-list-selected-focus'>
        <ForcedOption id={specimenItems[2]?.id}>
          <AssetList items={specimenItems} bytesUrl={specimenBytesUrl} selected={specimenItems[1]?.id} />
        </ForcedOption>
      </div>
    </Specimen>
    <Specimen label='Asset list, run-only item'>
      <div className='w-72' data-testid='asset-list-run-only'>
        <AssetList items={[...specimenItems, runOnlyItem]} bytesUrl={specimenBytesUrl} />
      </div>
    </Specimen>
    <Specimen label='Asset list, run-only item, disabled'>
      <div className='w-72' data-testid='asset-list-run-only-disabled'>
        <AssetList items={[...specimenItems, { ...runOnlyItem, enabled: false }]} bytesUrl={specimenBytesUrl} />
      </div>
    </Specimen>
    <Specimen label='Asset list, filter'>
      <div className='w-72' data-testid='asset-list-filter'>
        <AssetList items={filterItems} bytesUrl={specimenBytesUrl} initialFilter='ring.png' />
      </div>
    </Specimen>
    <Specimen label='Asset list, filter, no match'>
      <div className='w-72' data-testid='asset-list-filter-none'>
        <AssetList items={filterItems} bytesUrl={specimenBytesUrl} initialFilter='zzz' />
      </div>
    </Specimen>
    <Specimen label='Asset list, name form'>
      <div className='w-72' data-testid='asset-list-name-form'>
        <AssetList
          items={specimenItems}
          bytesUrl={specimenBytesUrl}
          selected={specimenItems[0]?.id}
          onRename={keep}
          renaming={specimenItems[0]?.id}
        />
      </div>
    </Specimen>
    <Specimen label='Asset list, row menu'>
      <div className='h-40 w-72' data-testid='asset-list-menu'>
        <AssetList
          items={specimenItems}
          bytesUrl={specimenBytesUrl}
          selected={specimenItems[0]?.id}
          onRename={keep}
          onRemove={noop}
          onReplace={noop}
          canReplace={() => true}
          menuOpen={specimenItems[0]?.id}
        />
      </div>
    </Specimen>
    <Specimen label='Asset list, row menu, Replace image disabled'>
      <div className='h-40 w-72' data-testid='asset-list-menu-disabled'>
        <AssetList
          items={specimenItems}
          bytesUrl={specimenBytesUrl}
          selected={specimenItems[0]?.id}
          onRename={keep}
          onRemove={noop}
          onReplace={noop}
          canReplace={() => false}
          menuOpen={specimenItems[0]?.id}
        />
      </div>
    </Specimen>
    <Specimen label='Asset name form, sending'>
      <div className='w-72' data-testid='asset-name-form-sending'>
        <AssetNameForm text='Image' onSave={keep} onClose={noop} initial={{ text: 'Hero', phase: 'sending' }} />
      </div>
    </Specimen>
    <Specimen label='Asset name form, refused'>
      <div className='w-72' data-testid='asset-name-form-refused'>
        <AssetNameForm
          text='Image'
          onSave={keep}
          onClose={noop}
          initial={{ text: 'Hero', phase: 'refused', reason: 'The workbench refused the name.' }}
        />
      </div>
    </Specimen>
    <Specimen label='Inspector, an asset'>
      <div data-testid='inspector-asset'>
        <EntityInspector
          entity={{ id: 'a_5f0e1d2c-0001', name: 'ring', enabled: true, components: imageComponent(RING_HASH) }}
          options={[]}
          types={specimenTypes}
          asset={{
            hash: RING_HASH,
            bytesUrl: specimenBytesUrl,
            entry: { mediaType: 'image/png', size: 70, width: 2, height: 2 },
            uses: 1,
          }}
          bytesUrl={specimenBytesUrl}
          onChange={keep}
          onClear={keep}
          onSetEntityEnabled={keep}
          onSetComponentEnabled={keep}
        />
      </div>
    </Specimen>
    <Specimen label='Asset header, Replace image'>
      <AssetHeader {...headerProps} onReplace={keep} accept={['image/png']} />
    </Specimen>
    <Specimen label='Asset header, Replace image, loading'>
      <AssetHeader {...headerProps} onReplace={keep} accept={['image/png']} initial={{ phase: 'uploading' }} />
    </Specimen>
    <Specimen label='Asset header, Replace image, disabled'>
      <AssetHeader {...headerProps} />
    </Specimen>
    <Specimen label='Asset header, Replace image, refused'>
      <AssetHeader
        {...headerProps}
        onReplace={keep}
        accept={['image/png']}
        initial={{ error: 'The field accepts only image/png files.' }}
      />
    </Specimen>
    <Specimen label='Inspector, an asset, no image'>
      <EntityInspector
        entity={{ id: 'a_77aa12bc-0002', name: 'Image', enabled: true, components: imageComponent() }}
        options={[]}
        types={specimenTypes}
        asset={{ bytesUrl: specimenBytesUrl, uses: 0 }}
        bytesUrl={specimenBytesUrl}
        onChange={keep}
        onClear={keep}
        onSetEntityEnabled={keep}
        onSetComponentEnabled={keep}
      />
    </Specimen>
    <Specimen label='Pixel view'>
      <PixelView hash={SPRITE_HASH} bytesUrl={specimenBytesUrl} entry={pngEntry(48, 48)} />
    </Specimen>
    <Specimen label='Pixel view, two pixels'>
      <PixelView hash={RING_HASH} bytesUrl={specimenBytesUrl} entry={pngEntry(2, 2)} />
    </Specimen>
    <Specimen label='Pixel view, large image'>
      <PixelView hash={SPRITE_HASH} bytesUrl={specimenBytesUrl} entry={pngEntry(128, 64)} />
    </Specimen>
    <Specimen label='Pixel view, no image'>
      <PixelView bytesUrl={specimenBytesUrl} />
    </Specimen>
    <Specimen label='Pixel view, not shown'>
      <PixelView hash={SPRITE_HASH} bytesUrl={specimenBytesUrl} entry={pngEntry(48, 48)} initial='not-shown' />
    </Specimen>
    <Specimen label='Pixel view, size unknown'>
      <PixelView hash={SPRITE_HASH} bytesUrl={specimenBytesUrl} />
    </Specimen>
    <Specimen label='Pixel view, narrow'>
      <div className='w-full max-w-[358px]' data-testid='pixel-view-narrow'>
        <PixelView hash={SPRITE_HASH} bytesUrl={specimenBytesUrl} entry={pngEntry(48, 48)} />
      </div>
    </Specimen>
    <Specimen label='Asset list, empty'>
      <div className='w-72' data-testid='asset-list-empty'>
        <AssetList items={[]} bytesUrl={specimenBytesUrl} />
      </div>
    </Specimen>
    <Specimen label='Import, idle'>
      <div className='w-72' data-testid='import-idle'>
        <ImportControls {...idleImports} />
      </div>
    </Specimen>
    <Specimen label='Import, disabled'>
      <div className='w-72' data-testid='import-disabled'>
        <ImportControls {...idleImports} onFiles={undefined} />
      </div>
    </Specimen>
    <Specimen label='Import, results'>
      <div className='w-72' data-testid='import-results'>
        <ImportControls {...idleImports} results={results} skipped={1} />
      </div>
    </Specimen>
    <Specimen label='Import, overlay'>
      <div className='relative h-48 w-full overflow-hidden bg-ground' data-testid='import-overlay'>
        <DropOverlay contained />
      </div>
    </Specimen>
  </>
)
