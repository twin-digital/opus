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

interface Row {
  readonly side: number
  readonly upTo?: boolean
  readonly usd: number
}

/**
 * The estimate in US dollars of a run of `Generate`, or no value for a size with no row in the price table.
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
  return row === undefined ? undefined : row.usd * count
}
