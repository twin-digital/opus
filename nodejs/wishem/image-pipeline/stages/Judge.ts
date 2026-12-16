import { stage, type PictureNotes, type PngImage } from '@thrashplay/wishem-scripts'
import { judgePictures, samplesOf, type JudgeResult, type JudgeSettings, type ModelCall } from './judge-core.ts'

const TIME_LIMIT = 3600
// The limit of the runner starts before this handler starts.
const TIME_LIMIT_MARGIN = 10
const NOT_PNG = 'The picture is not a PNG file.'
const HELD = 'The notes were held back.'

class Stopped extends Error {}

const notesOf = (result: JudgeResult): PictureNotes => ({
  ...(result.score === undefined ? {} : { score: result.score }),
  ...(result.spread === undefined ? {} : { spread: result.spread }),
  ...(result.held ? { notes: HELD }
  : result.notes.length === 0 ? {}
  : { notes: result.notes.join(' | ') }),
  tokens: result.tokens,
  refused: result.refused,
  judge: result.judge,
  ...(result.problem === undefined ? {} : { problem: result.problem }),
})

/**
 * The stage type Judge: it scores each input picture with the model service of the task. A stop or the end of the time
 * limit keeps the pictures that are judged so far.
 */
export default stage<JudgeSettings>(
  async ({ settings, input }, context) => {
    const { bytes, png, model, signal } = context
    if (model === undefined) {
      throw new Error('The task has no model service.')
    }
    const started = Date.now()
    // A call, so that the type check does not keep the value of an earlier read.
    const aborted = () => signal.aborted
    const samples = samplesOf(settings)
    let at = 0
    let asked = 0
    const call: ModelCall = (request) => {
      if (aborted()) {
        throw new Stopped()
      }
      if (request.images.length > 0) {
        asked += 1
        context.progress(`Sample ${Math.min(asked, samples)} of ${samples}, picture ${at + 1} of ${input.length}`)
      }
      return model.ask(request)
    }
    const pictures: { image: string; notes: PictureNotes }[] = []
    const dropped: { image: string; reason: string }[] = []
    const failed: string[] = []
    let stopped = false
    for (const { image } of input) {
      if (aborted()) {
        stopped = true
        break
      }
      const data = await bytes.get(image)
      let picture: PngImage | undefined
      try {
        picture = data === undefined ? undefined : png.decode(data)
      } catch {
        picture = undefined
      }
      if (picture === undefined) {
        dropped.push({ image, reason: NOT_PNG })
      } else {
        asked = 0
        try {
          const [result] = await judgePictures([picture], {
            call,
            criteriaMark: model.criteriaMark,
            settings,
            encode: (p) => png.encode(p),
          })
          pictures.push({ image, notes: notesOf(result) })
          if (result.problem !== undefined) {
            failed.push(image)
          }
        } catch (error) {
          if (!aborted()) {
            throw error
          }
          stopped = true
          break
        }
      }
      at += 1
    }
    const seconds = Math.floor((Date.now() - started) / 1000)
    const stopText =
      seconds < TIME_LIMIT - TIME_LIMIT_MARGIN ?
        'The task was stopped.'
      : `The task did not end in ${TIME_LIMIT} seconds.`
    if (stopped && pictures.length === 0) {
      throw new Error(stopText)
    }
    return {
      pictures,
      dropped,
      failed,
      renote: true,
      ...(stopped ? { problem: `${pictures.length} of ${input.length} pictures were judged: ${stopText}` } : {}),
    }
  },
  { timeLimit: TIME_LIMIT },
)
