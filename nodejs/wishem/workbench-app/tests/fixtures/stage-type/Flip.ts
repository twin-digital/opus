import { stage } from '@thrashplay/wishem-scripts'
import type { Settings } from './Flip.script.gen.js'

export default stage<Settings>(async ({ input }, { bytes, png }) => {
  const pictures = []
  for (const picture of input) {
    const data = await bytes.get(picture.image)
    if (data === undefined) {
      throw new Error(`The bytes of the picture ${picture.label ?? picture.image} are not in the store.`)
    }
    const image = png.decode(data)
    const flipped = new Uint8Array(image.data.length)
    for (let y = 0; y < image.height; y += 1) {
      for (let x = 0; x < image.width; x += 1) {
        const from = (y * image.width + x) * 4
        const to = (y * image.width + (image.width - 1 - x)) * 4
        flipped.set(image.data.subarray(from, from + 4), to)
      }
    }
    pictures.push({ image: png.encode({ ...image, data: flipped }) })
  }
  return { pictures }
})
