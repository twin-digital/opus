import { stage, type StagePicture } from '@thrashplay/wishem-scripts'
import type { NamedPicture, Rgba, Verdict } from './image-checks.ts'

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

interface SetSettings {
  readonly set?: readonly StagePicture[]
}

const nameOf = ({ notes }: StagePicture, at: number): string =>
  typeof notes.name === 'string' ? notes.name : `Picture ${String(at + 1)}`

/**
 * The stage script of a set check: it reads the pictures of `set` in order, with the name of each item, runs `check`,
 * and gives its input as its output. `size` is the number of pictures that the check needs, or no value for any number.
 */
export const setCheckStage = <S extends SetSettings & { result?: string; problem?: string }>(
  label: string,
  size: number | undefined,
  check: (set: readonly NamedPicture[], settings: Readonly<S>) => Verdict,
) =>
  stage<S>(async ({ settings, input }, { bytes, png }) => {
    const items = settings.set ?? []
    if (size !== undefined && items.length !== size) {
      throw new Error(`The ${label} needs ${String(size)} pictures in set.`)
    }
    const set: NamedPicture[] = []
    for (const [at, item] of items.entries()) {
      const name = nameOf(item, at)
      const picture = decoded((data) => png.decode(data), await bytes.get(item.image))
      if (picture === undefined) {
        throw new Error(`The picture ${name} is not a PNG file.`)
      }
      set.push({ name, picture })
    }
    const verdict = check(set, settings)
    return {
      pictures: input.map(({ image }) => ({ image, notes: {} })),
      ...(verdict.pass ? {} : { problem: verdict.reason }),
      write: { result: verdict.pass ? 'pass' : `fail: ${verdict.reason}` } as { [K in keyof S]?: S[K] | null },
    }
  })
