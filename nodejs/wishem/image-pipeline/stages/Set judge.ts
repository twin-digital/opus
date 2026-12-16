import { stage, type StagePicture } from '@thrashplay/wishem-scripts'
import {
  contactSheet,
  judgeSet,
  notesOfResult,
  samplesOf,
  type JudgeSettings,
  type ModelCall,
  type NamedPicture,
} from './judge-core.ts'

const TIME_LIMIT = 3600
// The limit of the runner starts before this handler starts.
const TIME_LIMIT_MARGIN = 10

class Stopped extends Error {}

interface Settings extends JudgeSettings {
  readonly set?: readonly StagePicture[]
}

const nameOf = ({ notes }: StagePicture, at: number): string =>
  typeof notes.name === 'string' ? notes.name : `Picture ${String(at + 1)}`

/**
 * The stage type Set judge: it scores the pictures of `set` (else the input pictures, named `1` to `n`) as one set with
 * the model service of the task. Its output is the contact sheet of the set, with the notes.
 */
export default stage<Settings>(
  async ({ settings, input }, context) => {
    const { bytes, png, model, signal } = context
    if (model === undefined) {
      throw new Error('The task has no model service.')
    }
    const started = Date.now()
    // A call, so that the type check does not keep the value of an earlier read.
    const aborted = () => signal.aborted
    const items =
      (settings.set ?? []).length > 0 ? (settings.set ?? []) : input.map(({ image }) => ({ image, notes: {} }))
    const named = (settings.set ?? []).length > 0
    const set: NamedPicture[] = []
    for (const [at, item] of items.entries()) {
      const name = named ? nameOf(item, at) : String(at + 1)
      const data = await bytes.get(item.image)
      try {
        if (data === undefined) {
          throw new Error('No bytes.')
        }
        set.push({ name, picture: png.decode(data) })
      } catch {
        throw new Error(`The picture ${name} is not a PNG file.`)
      }
    }
    if (set.length === 0) {
      throw new Error('The set has no pictures.')
    }
    const samples = samplesOf(settings)
    let asked = 0
    const call: ModelCall = (request) => {
      if (aborted()) {
        throw new Stopped()
      }
      if (request.images.length > 0) {
        asked += 1
        context.progress(`Sample ${Math.min(asked, samples)} of ${samples}, set of ${set.length} pictures`)
      }
      return model.ask(request)
    }
    let result
    try {
      result = await judgeSet(set, {
        call,
        criteriaMark: model.criteriaMark,
        settings,
        encode: (p) => png.encode(p),
      })
    } catch (error) {
      if (!aborted()) {
        throw error
      }
      const seconds = Math.floor((Date.now() - started) / 1000)
      throw new Error(
        seconds < TIME_LIMIT - TIME_LIMIT_MARGIN ?
          'The task was stopped.'
        : `The task did not end in ${TIME_LIMIT} seconds.`,
        { cause: error },
      )
    }
    return {
      pictures: [{ image: png.encode(contactSheet(set)), notes: notesOfResult(result) }],
      renote: true,
      ...(result.problem === undefined ? {} : { failed: input.map(({ image }) => image) }),
    }
  },
  { timeLimit: TIME_LIMIT },
)
