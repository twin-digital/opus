import type { Brief, Slot } from './inputs.js'
import { gridMeasure, paletteMeasure, sizeMeasure } from './measures/floors.js'
import { contrastMeasure, meanLightness } from './measures/contrast.js'
import { lightMeasure } from './measures/light.js'
import { outlineMeasure, sameColour } from './measures/outline.js'
import { sameScale, scaleOf } from './measures/scale.js'
import { silhouetteMeasure } from './measures/silhouette.js'
import { spreadOf } from './measures/spread.js'
import type { JudgePack } from './pack.js'
import type { Image } from './png.js'
import { round4 } from './round.js'

export interface SlotResult {
  name: string
  missing: boolean
  floors: { palette: boolean; grid: boolean; size: boolean }
  palette: { share: number; offPalette: number } | null
  grid: { halfAlpha: number; blend: number } | null
  size: { width: number; height: number; expected: { width: number; height: number } }
  scale: number | null
  outline: { coverage: number; mode: string; match: boolean } | null
  contrast: { contrast: number; pass: boolean } | null
  silhouette: { fill: number; holes: number; isolated: number; largestShare: number; oneShape: boolean } | null
  light: { angle: number; match: boolean } | 'flat' | null
}

export interface HResult {
  slots: SlotResult[]
  set: {
    sameScale: number
    sameColour: number
    spread: Record<'colours' | 'meanL' | 'coverage' | 'fill' | 'contrast' | 'mean', number>
  }
  floors: { pass: boolean; failed: Record<string, string[]> }
  h: number
}

export interface MeasureInput {
  images: Map<string, Image>
  missing: string[]
  slots: readonly Slot[]
  brief: Brief
  pack: JudgePack
}

interface Raw {
  result: SlotResult
  sub: Record<keyof JudgePack['weights'], number>
  colours: number | null
  meanL: number | null
}

const countColours = ({ data }: Image): number => {
  const seen = new Set<number>()
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 255) {
      seen.add(((data[i] ?? 0) << 16) | ((data[i + 1] ?? 0) << 8) | (data[i + 2] ?? 0))
    }
  }
  return seen.size
}

const flag = (pass: boolean | undefined) => (pass === true ? 1 : 0)

/**
 * Part H: the floors and the measures of each slot, the set measures, and `h`.
 * The result has rounded numbers and keys in a fixed order.
 */
export const measure = ({ images, missing, slots, brief, pack }: MeasureInput): HResult => {
  const background = images.get(brief.background) ?? null
  const gone = new Set(missing)
  const raws = slots.map((slot): Raw => {
    const image = gone.has(slot.name) ? null : (images.get(slot.name) ?? null)
    const palette = paletteMeasure(image, slot, brief, pack.floors.paletteShare)
    const grid = gridMeasure(image, slot, brief)
    const size = sizeMeasure(image, slot, brief)
    const sprite = image !== null && slot.name !== brief.background
    const outline = sprite ? outlineMeasure(image, brief.outline, pack.thresholds) : null
    const contrast = sprite ? contrastMeasure(image, background, pack.thresholds.contrast) : null
    const silhouette = sprite ? silhouetteMeasure(image, pack.thresholds.largestShare) : null
    const light = sprite ? lightMeasure(image, brief.light) : null
    const scale = image === null ? null : scaleOf(image, brief.pixelScale)
    const result: SlotResult = {
      name: slot.name,
      missing: image === null,
      floors: { palette: palette.pass, grid: grid.pass, size: size.pass },
      palette:
        palette.share === null || palette.offPalette === null ?
          null
        : { share: round4(palette.share), offPalette: palette.offPalette },
      grid: grid.halfAlpha === null || grid.blend === null ? null : { halfAlpha: grid.halfAlpha, blend: grid.blend },
      size: { width: size.width ?? 0, height: size.height ?? 0, expected: size.expected },
      scale,
      outline: outline === null ? null : { ...outline, coverage: round4(outline.coverage) },
      contrast: contrast === null ? null : { ...contrast, contrast: round4(contrast.contrast) },
      silhouette:
        silhouette === null ? null : (
          { ...silhouette, fill: round4(silhouette.fill), largestShare: round4(silhouette.largestShare) }
        ),
      light,
    }
    return {
      result,
      sub:
        image === null ?
          { palette: 0, grid: 0, size: 0, scale: 0, outline: 0, contrast: 0, silhouette: 0, light: 0 }
        : {
            palette: flag(palette.pass),
            grid: flag(grid.pass),
            size: flag(size.pass),
            scale: flag(scale === brief.pixelScale),
            outline: flag(outline?.match),
            contrast: flag(contrast?.pass),
            silhouette: flag(silhouette?.oneShape),
            light: light === 'flat' ? 1 : flag(light?.match),
          },
      colours: sprite ? countColours(image) : null,
      meanL: sprite ? meanLightness(image) : null,
    }
  })

  const failed: Record<string, string[]> = {}
  for (const { result } of raws) {
    for (const floor of ['palette', 'grid', 'size'] as const) {
      if (!result.floors[floor]) {
        ;(failed[floor] ??= []).push(result.name)
      }
    }
  }

  const sprites = raws.filter((raw) => raw.result.name !== brief.background)
  const present = sprites.filter((raw) => !raw.result.missing)
  const series = (pick: (raw: Raw) => number | null | undefined) =>
    spreadOf(present.map(pick).filter((v): v is number => v !== null && v !== undefined))
  const spread = {
    colours: series((raw) => raw.colours),
    meanL: series((raw) => raw.meanL),
    coverage: series((raw) => raw.result.outline?.coverage),
    fill: series((raw) => raw.result.silhouette?.fill),
    contrast: series((raw) => raw.result.contrast?.contrast),
  }
  const spreadMean = (spread.colours + spread.meanL + spread.coverage + spread.fill + spread.contrast) / 5

  const weights = Object.entries(pack.weights) as [keyof JudgePack['weights'], number][]
  const total = weights.reduce((sum, [, w]) => sum + w, 0)
  const perSprite = sprites.map((raw) =>
    total === 0 ? 0 : weights.reduce((sum, [key, w]) => sum + w * raw.sub[key], 0) / total,
  )
  const mean = perSprite.length === 0 ? 0 : perSprite.reduce((a, b) => a + b, 0) / perSprite.length
  const h = Math.round(100 * mean * (1 - Math.min(1, spreadMean)) * 100) / 100

  return {
    slots: raws.map((raw) => raw.result),
    set: {
      sameScale: round4(
        sameScale(
          raws.map((raw) => raw.result.scale),
          brief.pixelScale,
        ),
      ),
      sameColour: round4(sameColour(present.map((raw) => raw.result.outline?.mode ?? ''))),
      spread: {
        colours: round4(spread.colours),
        meanL: round4(spread.meanL),
        coverage: round4(spread.coverage),
        fill: round4(spread.fill),
        contrast: round4(spread.contrast),
        mean: round4(spreadMean),
      },
    },
    floors: { pass: Object.keys(failed).length === 0, failed },
    h,
  }
}
