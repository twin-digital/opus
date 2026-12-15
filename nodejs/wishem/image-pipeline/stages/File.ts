import { stage } from '@thrashplay/wishem-scripts'

/**
 * The stage type File: its output is the picture of `file`.
 */
export default stage<{ file?: string }>(async ({ settings: { file } }, { bytes }) => {
  if (file === undefined) {
    return { pictures: [] }
  }
  // A picture that is not of the input or of the runs goes to the stage as bytes.
  const data = await bytes.get(file)
  if (data === undefined) {
    throw new Error(`The picture ${file} is not in the byte storage.`)
  }
  return { pictures: [{ image: data }] }
})
