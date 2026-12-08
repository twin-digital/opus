import type { FieldDefinition, ImageItem } from '@thrashplay/wishem-core'
import type { AssetOption } from '../../../components/asset-list-field.js'
import { AssetList } from '../../../components/AssetList.js'
import type { AssetItem } from '../../../components/assets.js'
import { FieldRow, type ChangeOutcome } from '../../../components/FieldRow.js'
import { Specimen } from '../../Specimen.js'
import { longItems, RING_HASH, specimenBytesUrl, specimenItems, WIDE_HASH } from './AssetSpecimens.js'

const keep = (): Promise<ChangeOutcome> => Promise.resolve({ saved: true })

const imageField: FieldDefinition = { id: 'f_images', label: 'images', type: 'image-list' }
const assetField: FieldDefinition = { id: 'f_outputs', label: 'outputs', type: 'asset-list' }

const shortOf = (index: number) => `a_5f0e1d${(index + 16).toString(16).padStart(2, '0')}`
const assetOf = (index: number): AssetOption => ({
  id: `${shortOf(index)}-0001`,
  text: `Image, Generation · ${shortOf(index)}`,
  hash: index % 2 === 0 ? RING_HASH : WIDE_HASH,
})
const options: AssetOption[] = Array.from({ length: 22 }, (_, index) => assetOf(index))
const idsOf = (count: number) => options.slice(0, count).map((option) => option.id)

const imagesOf = (count: number): ImageItem[] =>
  Array.from({ length: count }, (_, index): ImageItem => {
    const image = index % 2 === 0 ? RING_HASH : WIDE_HASH
    return index % 3 === 0 ?
        { image, candidate: assetOf(index).id, notes: {} }
      : { image, notes: { changed: index + 1 } }
  })

const narrowImages: ImageItem[] = imagesOf(20).map((item, index) =>
  index === 19 ?
    { ...item, notes: { prompt: 'a long value that does not fit the column, so it wraps beside the thumbnail' } }
  : item,
)

const listItems: AssetItem[] = [
  ...specimenItems,
  ...longItems,
  ...Array.from({ length: 16 }, (_, index): AssetItem => ({
    id: `${shortOf(index)}-0001`,
    label: 'Image',
    shortId: shortOf(index),
    enabled: true,
    uses: 0,
    hash: index % 2 === 0 ? RING_HASH : WIDE_HASH,
  })),
]

const imageProps = { field: imageField, assets: options, bytesUrl: specimenBytesUrl, onClear: keep }
const assetProps = { field: assetField, assets: options, bytesUrl: specimenBytesUrl, onClear: keep, onListChange: keep }

/**
 * The control of a long list in a field row of images, a field row of assets, and the asset list: at the limit, above
 * the limit, with all items shown, and in the states of the row. The images are `data:` URLs.
 */
export const LongListSpecimens = () => (
  <>
    <Specimen label='Field row, image list, eight'>
      <FieldRow {...imageProps} value={imagesOf(8)} />
    </Specimen>
    <Specimen label='Field row, image list, nine'>
      <FieldRow {...imageProps} value={imagesOf(9)} />
    </Specimen>
    <Specimen label='Field row, image list, long'>
      <FieldRow {...imageProps} value={imagesOf(20)} />
    </Specimen>
    <Specimen label='Field row, image list, long, all shown'>
      <FieldRow {...imageProps} value={imagesOf(10)} initialShowAll />
    </Specimen>
    <Specimen label='Field row, asset list, long'>
      <FieldRow {...assetProps} value={idsOf(20)} />
    </Specimen>
    <Specimen label='Field row, asset list, long, all shown'>
      <FieldRow {...assetProps} value={idsOf(10)} initialShowAll />
    </Specimen>
    <Specimen label='Field row, asset list, long, disabled'>
      <FieldRow {...assetProps} value={idsOf(20)} onClear={undefined} onListChange={undefined} />
    </Specimen>
    <Specimen label='Field row, asset list, long, saving'>
      <FieldRow {...assetProps} value={idsOf(20)} initial={{ state: 'saving' }} />
    </Specimen>
    <Specimen label='Field row, image list, long, narrow'>
      <div className='w-[320px]' data-testid='image-list-long-narrow'>
        <FieldRow {...imageProps} value={narrowImages} />
      </div>
    </Specimen>
    <Specimen label='Field row, asset list, long, narrow'>
      <div className='w-[320px]' data-testid='asset-list-long-narrow'>
        <FieldRow {...assetProps} value={idsOf(20)} />
      </div>
    </Specimen>
    <Specimen label='Asset list, long'>
      <div className='w-72'>
        <AssetList items={listItems} bytesUrl={specimenBytesUrl} />
      </div>
    </Specimen>
    <Specimen label='Asset list, long, all shown'>
      <div className='w-72'>
        <AssetList items={listItems.slice(0, 10)} bytesUrl={specimenBytesUrl} initialShowAll />
      </div>
    </Specimen>
    <Specimen label='Asset list, long, narrow'>
      <div className='w-[320px] max-w-full' data-testid='asset-section-long-narrow'>
        <AssetList items={listItems} bytesUrl={specimenBytesUrl} />
      </div>
    </Specimen>
  </>
)
