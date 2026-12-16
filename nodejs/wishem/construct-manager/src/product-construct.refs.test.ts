import type { ClockTimer, TimePart } from '@thrashplay/wishem-clock'
import { storeInputs } from '@thrashplay/wishem-core'
import type { Model } from '@thrashplay/wishem-core'
import { hubInputs } from '@thrashplay/wishem-hub'
import type { Hub } from '@thrashplay/wishem-hub'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import type { UpdatePart } from '@thrashplay/wishem-update'
import { afterEach, describe, expect, it } from 'vitest'
import { inProcessLauncher } from './launchers.js'
import type { InProcessConstruct } from './launchers.js'

const H1 = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
const H2 = 'sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
const ENTRY = { mediaType: 'image/png', size: 1 }
const SPRITE = 'ct_7c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f'
const PAINTER = 'ct_5c6d7e8f-9a0b-4c1d-8e2f-3a4b5c6d7e8f'
const IMAGE = 'fld_8d2f3e4a-5b6c-4d7e-9f8a-0b1c2d3e4f5a'
const TARGET = 'fld_7d8e9f0a-1b2c-4d3e-9f4a-5b6c7d8e9f0a'
const ASSET = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const C_SPRITE = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
const C_PAINTER = 'c_6e7f8a9b-0c1d-4e2f-8a3b-4c5d6e7f8a9b'
const WAIT_MS = 5000

const model: Model = {
  assets: [
    {
      id: ASSET,
      enabled: true,
      components: [{ id: C_SPRITE, type: SPRITE, enabled: true, fields: {} }],
    },
  ],
  definitions: [
    { id: SPRITE, label: 'Sprite', fields: [{ id: IMAGE, label: 'image', type: 'bytes', accept: ['image/*'] }] },
    {
      id: PAINTER,
      label: 'Painter',
      fields: [
        {
          id: TARGET,
          label: 'target',
          type: 'component',
          requires: [{ name: 'image', type: 'bytes', accept: 'image/*' }],
        },
      ],
    },
  ],
  entities: [
    {
      id: 'e_7f8a9b0c-1d2e-4f3a-9b4c-5d6e7f8a9b0c',
      enabled: true,
      components: [{ id: C_PAINTER, type: PAINTER, enabled: true, fields: { [TARGET]: C_SPRITE } }],
    },
  ],
}

const painter: LoadedScript = {
  name: 'Painter',
  code: '',
  componentType: PAINTER,
  props: { target: TARGET },
  handlers: {
    'time/advance': (_props, { event }) => ({
      through: { target: { image: event.type === 'time/advance' && event.ticks % 2 === 0 ? H1 : H2 } },
    }),
  },
}

const makeClock = () => {
  let callback: (() => void) | undefined
  let time = 0
  const timer: ClockTimer = {
    start: (next) => {
      callback = next
      return () => undefined
    },
  }
  return {
    timer,
    now: () => time,
    fire: (ms: number) => {
      time += ms
      callback?.()
    },
  }
}

/**
 * Resolves after the first event of the hub (now or later) with a state that matches. Rejects after 5 seconds.
 */
const until = (hub: Hub, predicate: () => boolean): Promise<void> => {
  if (predicate()) {
    return Promise.resolve()
  }
  const port = hub.attach({ id: `until-${String(Math.random()).slice(2)}`, kind: 'output' })
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      port.close()
      reject(new Error('The state did not come in 5 seconds.'))
    }, WAIT_MS)
    port.subscribe((event) => {
      if (event.type === 'applied' && predicate()) {
        clearTimeout(timer)
        port.close()
        resolve()
      }
    })
  })
}

const imageOf = (hub: Hub): unknown =>
  (hub.read().store as Model).assets.flatMap((asset) => asset.components).find((component) => component.id === C_SPRITE)
    ?.fields[IMAGE]

describe('a product script that writes through a reference', () => {
  let launched: InProcessConstruct | undefined

  afterEach(async () => {
    await launched?.close()
    launched = undefined
  }, 10_000)

  it('writes at each tick, faults and pauses when the target is gone, and has the target after a rewind', async () => {
    const clock = makeClock()
    const lines: string[] = []
    launched = (await inProcessLauncher({ scripts: [painter], timer: clock.timer, now: clock.now })(
      { id: 'play', model, running: true, bytes: { [H1]: ENTRY, [H2]: ENTRY } },
      { onLine: (line) => lines.push(line) },
    )) as InProcessConstruct
    const { hub } = launched
    const update = () => hub.read().update as UpdatePart
    const running = () => (hub.read().time as TimePart).running

    await until(hub, () => update().begun)
    clock.fire(50)
    await until(hub, () => imageOf(hub) === H2)
    clock.fire(50)
    await until(hub, () => imageOf(hub) === H1)

    const before = hub.seq
    const removed = await launched.input.submit(storeInputs().removeAsset(ASSET))
    expect(removed.ok).toBe(true)
    clock.fire(50)
    await until(hub, () => update().fault !== null)
    expect(update().fault).toMatchObject({
      script: 'Painter',
      event: 'time/advance',
      reference: 'target',
      message: `The reference "target" is not valid: no component has the ID ${C_SPRITE}.`,
    })
    await until(hub, () => !running())
    expect(lines).toEqual([
      `the script Painter failed at the event time/advance: The reference "target" is not valid: no component has the ID ${C_SPRITE}.`,
    ])

    expect((await launched.input.submit(hubInputs.rewind(before))).ok).toBe(true)
    expect((hub.read().store as Model).assets).toHaveLength(1)
    expect(imageOf(hub)).toBe(H1)
    expect(update().fault).toBeNull()
  }, 40_000)
})
