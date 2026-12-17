import { stage, type PictureNotes, type StageContext, type StagePicture } from '@thrashplay/wishem-scripts'
import { pictureOf, requestOf, send, sizeOf, type Service } from './generate-requests.ts'

interface Settings {
  prompt?: string
  width?: number
  height?: number
  count?: number
  references?: readonly StagePicture[]
  transparent?: boolean
  service?: string
}

const SERVICE = 'https://api.pixellab.ai/v2'
// The IDs of the types Pipeline and Services of Wishem.
const PIPELINE_TYPE = 'ct_6f6f96f8-e2a6-4397-812a-cabab2c244ae'
const SERVICES_TYPE = 'ct_43f2b68c-45f5-4951-9028-de96c885e98e'
const TIME_LIMIT = 900
// The limit of the runner starts before this handler starts.
const TIME_LIMIT_MARGIN = 10

/**
 * `<code>: <message>` when the error has a string `code`; else the message, or `String(error)`. It never throws.
 */
const errorText = (error: unknown): string => {
  try {
    if (error instanceof Error) {
      const { code, message } = error as { code?: unknown; message?: unknown }
      return typeof code === 'string' ? `${code}: ${String(message)}` : String(message)
    }
    return String(error)
  } catch {
    return 'The error has no text.'
  }
}

const textOf = (value: unknown): string => (typeof value === 'string' ? value : '')

/**
 * The pictures of `runs` that the labels of a refine name. A line break separates the labels.
 */
const selected = (runs: readonly StagePicture[], labels: string): StagePicture[] =>
  labels.split('\n').map((text) => {
    const label = text.trim()
    const found = runs.find((picture) => picture.label === label)
    if (found === undefined) {
      throw new Error(`The picture ${label} is not a result of this stage.`)
    }
    return found
  })

/**
 * Checks each value of the run, and gives what each request asks for.
 */
const wantedOf = async (
  settings: Readonly<Settings>,
  values: Readonly<Record<string, unknown>>,
  runs: readonly StagePicture[],
  context: Service,
) => {
  const count = settings.count ?? 1
  if (!Number.isInteger(count) || count < 1 || count > 8) {
    throw new Error('The number of pictures is not an integer from 1 to 8.')
  }
  const size = sizeOf(settings)
  const references = settings.references ?? []
  if (references.length > 4) {
    throw new Error('A run takes at most 4 references.')
  }
  const refined = typeof values.refine === 'string' ? selected(runs, values.refine) : undefined
  const description = textOf(refined === undefined ? settings.prompt : values.instructions)
  if (description.trim() === '') {
    throw new Error(refined === undefined ? 'The prompt is empty.' : 'The instructions are empty.')
  }
  const names = references.map(({ notes }) => textOf(notes.name))
  const request = requestOf({
    description,
    size,
    transparent: settings.transparent ?? true,
    references: await Promise.all(
      references.map(async ({ image }, at) => ({
        ...(await pictureOf(context, image)),
        usage_description: names[at],
      })),
    ),
    ...(refined === undefined ?
      {}
    : { edits: await Promise.all(refined.map(({ image }) => pictureOf(context, image))) }),
  })
  const notes: PictureNotes = {
    prompt: description,
    ...(names.length === 0 || refined !== undefined ? {} : { references: names.join(', ') }),
    ...(refined === undefined ? {} : { from: refined.map(({ label }) => label).join(', ') }),
  }
  return { count, request, notes }
}

/**
 * `image` of the first enabled component of the type Services, or no value.
 */
const imageServiceOf = ({ entitiesWith }: Pick<StageContext, 'entitiesWith'>): string | undefined => {
  for (const entity of entitiesWith(SERVICES_TYPE)) {
    const found =
      entity.enabled ? entity.components.find((c) => c.enabled && c.componentType === SERVICES_TYPE) : undefined
    if (found !== undefined) {
      const { image } = found.props ?? {}
      return typeof image === 'string' ? image : undefined
    }
  }
  return undefined
}

/**
 * The `target` of the first pipeline whose `stages` hold this stage, or no value.
 */
const targetOf = ({ entitiesWith, self }: Pick<StageContext, 'entitiesWith' | 'self'>): string | undefined => {
  for (const entity of entitiesWith(PIPELINE_TYPE)) {
    for (const { componentType, props } of entity.components) {
      const { stages, target } = props ?? {}
      if (componentType === PIPELINE_TYPE && Array.isArray(stages) && stages.includes(self.component)) {
        return typeof target === 'string' ? target : undefined
      }
    }
  }
  return undefined
}

/**
 * The stage type Generate: it asks the image service for pictures until it has `count` of them. A run that cannot get
 * all of them keeps the pictures that it has, and gives the problem.
 */
export default stage<Settings, Record<string, never>, 'pixellab'>(
  async ({ settings, values, runs }, context) => {
    const started = Date.now()
    const { signal } = context
    // A call, so that the type check does not keep the value of an earlier read.
    const aborted = () => signal.aborted
    const { count, request, notes } = await wantedOf(settings, values, runs, context)
    const service = {
      base: settings.service ?? imageServiceOf(context) ?? SERVICE,
      key: context.secrets.pixellab,
      target: targetOf(context),
    }
    const seconds = () => Math.floor((Date.now() - started) / 1000)
    const stopText = () =>
      seconds() < TIME_LIMIT - TIME_LIMIT_MARGIN ?
        'The task was stopped.'
      : `The task did not end in ${TIME_LIMIT} seconds.`

    const pictures: { image: Uint8Array; notes: PictureNotes }[] = []
    let spent: number | undefined
    let failure: string | undefined
    while (failure === undefined && pictures.length < count) {
      if (aborted()) {
        failure = stopText()
        break
      }
      try {
        const answer = await send(context, service, request, () => {
          context.progress(`Picture ${pictures.length + 1} of ${count}, ${seconds()} s`)
        })
        const { usd } = answer
        const kept = answer.pictures.slice(0, count - pictures.length)
        const price: PictureNotes = usd === undefined ? {} : { price: usd / kept.length }
        pictures.push(...kept.map((image) => ({ image, notes: { ...notes, ...price } })))
        if (usd !== undefined) {
          spent = (spent ?? 0) + usd
        }
      } catch (error) {
        failure = aborted() ? stopText() : errorText(error)
      }
    }
    if (failure !== undefined && pictures.length === 0) {
      throw new Error(failure)
    }
    return {
      pictures,
      ...(failure === undefined ? {} : { problem: `${pictures.length} of ${count} pictures were made: ${failure}` }),
      ...(spent === undefined ? {} : { spent }),
    }
  },
  { timeLimit: TIME_LIMIT },
)
