import { stage, type StagePicture } from '@thrashplay/wishem-scripts'

/**
 * The stage type Asset: its output is the picture of the one item of `asset`, which follows a different component.
 */
export default stage<{ asset?: readonly StagePicture[] }>(async ({ settings: { asset = [] } }, { bytes }) => {
  const item = asset.at(0)
  if (item === undefined) {
    return { pictures: [] }
  }
  // A picture that is not of the input or of the runs goes to the stage as bytes.
  const data = await bytes.get(item.image)
  if (data === undefined) {
    throw new Error(`The picture ${item.image} is not in the byte storage.`)
  }
  return { pictures: [{ image: data }] }
})
