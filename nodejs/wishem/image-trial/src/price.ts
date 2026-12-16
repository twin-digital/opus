import { loadGeneratePrice, type GeneratePrice } from '@thrashplay/wishem-image-pipeline/node'

const ENDPOINTS = ['create-image-pixen', 'generate-image-v2', 'edit-images-v2'] as const

type Endpoint = (typeof ENDPOINTS)[number]

const isEndpoint = (value: string): value is Endpoint => (ENDPOINTS as readonly string[]).includes(value)

const isTable = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const sideOf = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined

/**
 * The price in US dollars of one request, from its endpoint (the last part of the path) and its body.
 */
export type Pricer = (endpoint: string, body: unknown) => number

const settingsOf = (endpoint: Endpoint, body: unknown) => {
  const table = isTable(body) ? body : {}
  const size = isTable(table.image_size) ? table.image_size : {}
  const references = Array.isArray(table.reference_images) ? (table.reference_images as unknown[]) : []
  return {
    settings: {
      width: sideOf(size.width),
      height: sideOf(size.height),
      count: 1,
      // `generate-image-v2` always has a reference, `create-image-pixen` never.
      references:
        endpoint === 'generate-image-v2' ?
          references.length > 0 ?
            references
          : [{}]
        : endpoint === 'create-image-pixen' ? []
        : references,
    },
    refine: endpoint === 'edit-images-v2',
  }
}

const SIDES = Array.from({ length: 128 }, (_, index) => (index + 1) * 4)

/**
 * The highest price of the table of an endpoint, found with the sizes that the table can hold.
 */
const highestOf = (generatePrice: GeneratePrice, endpoint: Endpoint): number => {
  let highest = 0
  for (const side of SIDES) {
    const { settings, refine } = settingsOf(endpoint, { image_size: { width: side, height: side } })
    highest = Math.max(highest, generatePrice(settings, refine) ?? 0)
  }
  return highest
}

/**
 * Makes the function of the price of a request: `generatePrice` of the stage `Generate` for the size, the references,
 * and the endpoint of the body, for one request. A size with no price, and an endpoint with no table, give the highest
 * price of the table of the endpoint, or of all tables.
 */
export const createPricer = async (): Promise<Pricer> => {
  const generatePrice = await loadGeneratePrice()
  const highest = Object.fromEntries(ENDPOINTS.map((endpoint) => [endpoint, highestOf(generatePrice, endpoint)]))
  const highestOfAll = Math.max(...Object.values(highest))
  return (endpoint, body) => {
    if (!isEndpoint(endpoint)) {
      return highestOfAll
    }
    const { settings, refine } = settingsOf(endpoint, body)
    return generatePrice(settings, refine) ?? highest[endpoint]
  }
}

/**
 * A price or a limit as text: two decimals at least, and each decimal of a price in a fraction of a cent.
 */
export const usdText = (value: number): string => {
  const rounded = Number(value.toFixed(6))
  const decimals = String(rounded).split('.')[1]?.length ?? 0
  return `$${rounded.toFixed(Math.max(2, decimals))}`
}

/**
 * The lowest price of one request of the endpoints that the gateway prices, in US dollars. Gives 0 when no table has a
 * price.
 */
export const lowestPrice = async (): Promise<number> => {
  const generatePrice = await loadGeneratePrice()
  let lowest = Number.POSITIVE_INFINITY
  for (const endpoint of ENDPOINTS) {
    for (const side of SIDES) {
      const { settings, refine } = settingsOf(endpoint, { image_size: { width: side, height: side } })
      const price = generatePrice(settings, refine)
      if (price !== undefined && price > 0) {
        lowest = Math.min(lowest, price)
      }
    }
  }
  return Number.isFinite(lowest) ? lowest : 0
}
