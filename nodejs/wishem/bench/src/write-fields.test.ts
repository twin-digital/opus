// @vitest-environment node
import { storeInputs, type Model } from '@thrashplay/wishem-core'
import { connectLink, type RemotePort } from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import { startBenchConstruct } from './construct.ts'
import { fullSizeIds } from './full-size.ts'

const START_LIMIT_MS = 5_000
const LINK_LIMIT_MS = 10_000
const SUBMIT_LIMIT_MS = 5_000
const CLOSE_LIMIT_MS = 3_000
const TEST_TIMEOUT_MS = 30_000

const [hero] = fullSizeIds.movers
const { x, y } = fullSizeIds.fields.mover

const set = (field: string, value: number | string) => ({
  type: 'set-field' as const,
  payload: { component: hero, field, value },
})

const within = async <T>(promise: Promise<T>, limitMs: number, what: string): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`No ${what} in ${String(limitMs)} ms.`))
    }, limitMs)
  })
  try {
    return await Promise.race([promise, limit])
  } finally {
    clearTimeout(timer)
  }
}

describe('A batch write through the link of a construct', () => {
  it(
    'applies a list of writes as one recorded input, and refuses the whole list of a wrong write',
    async () => {
      const starting = startBenchConstruct({ stepMs: 50, running: false })
      const construct = await within(starting, START_LIMIT_MS, 'construct start').catch((error: unknown) => {
        // Closes a construct that starts after the limit.
        void starting.then(
          (late) => late.close(),
          () => undefined,
        )
        throw error
      })
      let link: ReturnType<typeof connectLink> | undefined
      try {
        const ready = Promise.withResolvers<RemotePort>()
        link = connectLink({
          url: construct.linkUrl,
          createSocket: (url) => new WebSocket(url),
          subsystems: [{ prefix: 'batch', kind: 'input' }],
          onLink: ([port]) => {
            ready.resolve(port)
          },
          onRefused: ready.reject,
        })
        const port = await within(ready.promise, LINK_LIMIT_MS, 'link')
        const values = () => {
          const model = construct.hub.read().store as Model
          const component = model.entities.flatMap((entity) => entity.components).find(({ id }) => id === hero)
          return [component?.fields[x], component?.fields[y]]
        }
        const send = (writes: ReturnType<typeof set>[]) =>
          within(port.submit(storeInputs().writeFields({ writes })), SUBMIT_LIMIT_MS, 'result')

        expect(await send([set(x, 12), set(y, 34)])).toMatchObject({ ok: true })
        expect(values()).toEqual([12, 34])

        expect(await send([set(x, 56), set(y, 'far')])).toMatchObject({
          ok: false,
          reason: 'invalid',
          problems: [{ path: ['entities', 19, 'components', 0, 'fields', y] }],
        })
        expect(values()).toEqual([12, 34])
        expect(construct.hub.record().filter(({ type }) => type === 'store/write-fields')).toHaveLength(1)
      } finally {
        link?.close()
        await within(construct.close(), CLOSE_LIMIT_MS, 'close of the construct')
      }
    },
    TEST_TIMEOUT_MS,
  )
})
