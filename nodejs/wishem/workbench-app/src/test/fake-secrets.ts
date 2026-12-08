import { vi } from 'vitest'

export const FAKE_FILE = '/tmp/fake-store/secrets.json'
export const SHORT_VALUE_PROBLEM = 'A secret value has 8 to 4096 characters and no line break or control character.'

export interface FakeRequest {
  method: string
  url: string
  body?: string
}

export interface FakeSecrets {
  requests: FakeRequest[]
  /**
   * The values by name. Tests read them. The page never does.
   */
  values: Map<string, string>
  /**
   * A GET answers 500 with this error.
   */
  storeError: string | undefined
  /**
   * Holds the answer of each request until `release` runs.
   */
  hold: boolean
  release: () => void
  /**
   * The names that a GET gives.
   */
  names: () => string[]
}

/**
 * Stubs `fetch` with a store of the routes `/@wishem/secrets`. Values are in memory and only the test reads them.
 */
export const stubSecrets = (initial: Record<string, string> = {}): FakeSecrets => {
  const waiting: (() => void)[] = []
  const fake: FakeSecrets = {
    requests: [],
    values: new Map(Object.entries(initial)),
    storeError: undefined,
    hold: false,
    release: () => {
      for (const done of waiting.splice(0)) {
        done()
      }
    },
    names: () => [...fake.values.keys()].sort(),
  }
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const body = typeof init?.body === 'string' ? init.body : undefined
    fake.requests.push({ method, url, ...(body === undefined ? {} : { body }) })
    if (fake.hold) {
      await new Promise<void>((done) => waiting.push(done))
    }
    if (method === 'GET') {
      return fake.storeError === undefined ?
          json(200, { file: FAKE_FILE, names: fake.names() })
        : json(500, { error: fake.storeError })
    }
    const name = decodeURIComponent(url.slice('/@wishem/secrets/'.length))
    if (method === 'PUT') {
      const value = (JSON.parse(body ?? '{}') as { value: string }).value
      if (value.length < 8) {
        return json(400, { error: SHORT_VALUE_PROBLEM })
      }
      fake.values.set(name, value)
      return json(200, { names: fake.names() })
    }
    if (!fake.values.delete(name)) {
      return json(404, { error: `The secret store has no secret "${name}".` })
    }
    return json(200, { names: fake.names() })
  })
  return fake
}
