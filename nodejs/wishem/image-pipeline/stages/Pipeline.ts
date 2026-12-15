import { stage } from '@thrashplay/wishem-scripts'
import { blankPicture, fit, sizeOf } from './result-picture.ts'

interface Settings {
  width?: number
  height?: number
  blank?: string
  target?: string
  pick?: string
  pushed?: string
}

interface Refs {
  target: { bytes?: string; width?: number; height?: number }
}

const NO_SIZE = { width: 32, height: 32 }

/**
 * The type Pipeline: it gives one picture of the size of the pipeline, and writes the picture and the size into the
 * asset.
 */
export default stage<Settings, Refs>(async ({ input, settings }, context) => {
  const { bytes, png } = context
  const { pick, blank } = settings
  const size = sizeOf(settings)
  const chosen = input.find(({ image }) => image === pick) ?? input.at(0)
  // Also with an input, so that a color that is not valid never stays unseen.
  const empty = blankPicture(size ?? NO_SIZE, blank)

  const read = async (hash: string): Promise<Uint8Array> => {
    const data = await bytes.get(hash)
    if (data === undefined) {
      throw new Error(`The picture ${hash} is not in the byte storage.`)
    }
    return size === undefined ? data : png.encode(fit(png.decode(data), size))
  }
  const data = chosen === undefined ? png.encode(empty) : await read(chosen.image)
  // Each byte storage must hold the picture before the write into the asset.
  const hash = await bytes.put(data, 'image/png')

  return {
    pictures: [{ image: data }],
    write: { pushed: hash },
    ...(context.ref('target') === undefined ?
      { problem: 'The asset of this pipeline is gone.' }
    : { through: { target: { bytes: hash, width: size?.width ?? null, height: size?.height ?? null } } }),
  }
})
