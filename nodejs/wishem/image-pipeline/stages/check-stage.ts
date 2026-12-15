import { stage, type StagePicture } from '@thrashplay/wishem-scripts'
import type { Rgba, Verdict } from './image-checks.ts'

const NOT_PNG = 'The picture is not a PNG file.'
const RESULT = /^(\d+) of (\d+) pictures pass\.$/

const decoded = (decode: (data: Uint8Array) => Rgba, data: Uint8Array | undefined): Rgba | undefined => {
  try {
    return data === undefined ? undefined : decode(data)
  } catch {
    return undefined
  }
}

/**
 * The stage script of a picture check: it keeps each input picture that passes `check` with the note `check` `pass`,
 * and drops each other picture with the reason. `result` counts the pictures of the whole output.
 */
export const checkStage = <S extends { result?: string }>(check: (picture: Rgba, settings: Readonly<S>) => Verdict) =>
  stage<S>(async ({ settings, input, add }, { bytes, png }) => {
    const passed: StagePicture[] = []
    const dropped: { image: string; reason: string }[] = []
    for (const { image } of input) {
      const picture = decoded((data) => png.decode(data), await bytes.get(image))
      const verdict = picture === undefined ? { pass: false, reason: NOT_PNG } : check(picture, settings)
      if (verdict.pass) {
        passed.push({ image, notes: {} })
      } else {
        dropped.push({ image, reason: verdict.reason })
      }
    }
    const before = add ? RESULT.exec(settings.result ?? '') : null
    const kept = before === null ? 0 : Number(before[1])
    const total = (before === null ? 0 : Number(before[2])) + input.length
    return {
      pictures: passed.map(({ image }) => ({ image, notes: { check: 'pass' } })),
      dropped,
      write: { result: `${String(kept + passed.length)} of ${String(total)} pictures pass.` } as {
        [K in keyof S]?: S[K] | null
      },
    }
  })
