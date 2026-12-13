import { stage } from '@thrashplay/wishem-scripts'
import { fit, magenta, sizeOf } from './result-picture.ts'

interface Settings {
  target?: string
  pick?: string
  pushed?: string
  sized?: string
}

interface Refs {
  target: { bytes?: string; width?: number; height?: number }
}

const NO_SIZE = { width: 32, height: 32 }

/**
 * The stage type Result: it gives one picture of the size of the asset, and writes it into the asset.
 */
export default stage<Settings, Refs>(async ({ input, settings: { pick } }, context) => {
  const { bytes, png } = context
  const target = context.ref('target')
  const size = target === undefined ? undefined : sizeOf(target)
  const chosen = input.find(({ image }) => image === pick) ?? input.at(0)

  const read = async (hash: string): Promise<Uint8Array> => {
    const data = await bytes.get(hash)
    if (data === undefined) {
      throw new Error(`The picture ${hash} is not in the byte storage.`)
    }
    return size === undefined ? data : png.encode(fit(png.decode(data), size))
  }
  const data = chosen === undefined ? png.encode(magenta(size ?? NO_SIZE)) : await read(chosen.image)
  // Each byte storage must hold the picture before the write into the asset.
  const hash = await bytes.put(data, 'image/png')

  return {
    pictures: [{ image: data }],
    write: { pushed: hash, sized: size === undefined ? '' : `${size.width}x${size.height}` },
    ...(target === undefined ?
      { problem: 'The asset of this pipeline is gone.' }
    : { through: { target: { bytes: hash } } }),
  }
})
