/**
 * The price of one request by the endpoint. A row covers a square of its side, or with `upTo` each size up to it. The
 * topic `pixellab` of the guide gives the sources.
 */
const PRICES = {
  'create-image-pixen': [
    { side: 64, usd: 0.00718 },
    { side: 128, usd: 0.00793 },
  ],
  'generate-image-v2': [{ side: 256, upTo: true, usd: 0.08 }],
  'edit-images-v2': [{ side: 64, usd: 0.08 }],
} as const

/**
 * The pictures of one answer of `generate-image-v2` by the larger side. A size with no fact gives 1. The source is the
 * topic `pixellab`.
 */
const picturesOfAnswer = (side: number): number => {
  if (side <= 32) {
    return 64
  }
  if (side >= 51 && side <= 64) {
    return 16
  }
  if (side >= 86 && side <= 170) {
    return 4
  }
  return 1
}

interface Row {
  readonly side: number
  readonly upTo?: boolean
  readonly usd: number
}

/**
 * The estimate in US dollars of a run of `Generate`: the price of a request times the number of requests that `count`
 * needs. It gives no value for a size with no row in the price table.
 */
export const generatePrice = (
  settings: { width?: number; height?: number; count?: number; references?: readonly unknown[] },
  refine: boolean,
): number | undefined => {
  const { width = 64, height = 64, count = 1, references = [] } = settings
  const endpoint =
    refine ? 'edit-images-v2'
    : references.length > 0 ? 'generate-image-v2'
    : 'create-image-pixen'
  const rows: readonly Row[] = PRICES[endpoint]
  const row = rows.find(({ side, upTo }) =>
    upTo ? width <= side && height <= side : width === side && height === side,
  )
  if (row === undefined) {
    return undefined
  }
  const each = endpoint === 'generate-image-v2' ? picturesOfAnswer(Math.max(width, height)) : 1
  return row.usd * Math.ceil(count / each)
}
