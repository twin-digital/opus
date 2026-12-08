import { task } from '@thrashplay/wishem-scripts'

interface Props {
  readonly service: string | undefined
  readonly image: string | undefined
  readonly round: number | undefined
  readonly seen: number | undefined
  readonly next: string | undefined
}

const BODY = { description: 'a slime', image_size: { width: 32, height: 32 } }

export default {
  generate: task<Props>(
    async ({ service, round, next }, { fetch, signal, bytes }) => {
      const response = await fetch(service ?? '', {
        method: 'POST',
        signal,
        headers: { authorization: 'Bearer test-key', 'content-type': 'application/json' },
        body: JSON.stringify(BODY),
      })
      if (response.status !== 200) {
        throw new Error(`The service answered ${String(response.status)}.`)
      }
      const { image } = (await response.json()) as { image: { base64: string } }
      const data = new Uint8Array(Buffer.from(image.base64.split(',')[1] ?? '', 'base64'))
      const hash = await bytes.put(data, 'image/png')
      const nextRound = (round ?? 0) + 1
      return {
        image: hash,
        round: nextRound,
        ...(next === undefined ? {} : { through: { next: { image: hash, round: nextRound } } }),
      }
    },
    { timeLimit: 20 },
  ),
  // Runs when a write through a reference changed `round`. A change of a different prop writes nothing.
  changed: task<Props>(
    ({ round, next }, { event }) => {
      const props = (event as { props?: readonly string[] }).props ?? []
      if (!props.includes('round')) {
        return Promise.resolve(undefined)
      }
      return Promise.resolve({
        seen: round,
        ...(next === undefined ? {} : { through: { next: { round: (round ?? 0) + 1 } } }),
      })
    },
    { timeLimit: 20 },
  ),
}
