// The waits: none. A fake `fetch` answers at once.
import { act, createElement } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { hashOf } from '../test/pipeline.js'
import { keptHashes, readStates, usePipelineStates, type ListedState, type StatesRead } from './use-pipeline-states.js'

const state = (key: string, active: number, current = false): ListedState => ({
  key,
  at: '2026-12-13T13:47:00.000Z',
  active: hashOf(active),
  size: {},
  entity: 'e_hero',
  pipeline: { component: 'c_result', fields: { fld_target: 'c_image' } },
  stages: [{ component: 'c_file', type: 'ct_file', enabled: true, fields: { fld_file: hashOf(active + 1) } }],
  current,
  changes: [],
})

const answer = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }))

describe('readStates', () => {
  it('reads the route of the asset and gives the states', async () => {
    const send = vi.fn((_url: string) => answer({ states: [state('k1', 1, true)] }))
    expect(await readStates('a_hero', send as unknown as typeof fetch)).toEqual([state('k1', 1, true)])
    expect(send).toHaveBeenCalledExactlyOnceWith('/@wishem/pipeline-states?asset=a_hero')
  })

  it('throws for an answer that is not 200, and for a body that has no states', async () => {
    await expect(readStates('a_hero', () => answer({ error: 'No.' }, 500))).rejects.toThrow()
    await expect(readStates('a_hero', () => answer({}))).rejects.toThrow()
    await expect(readStates('a_hero', () => Promise.reject(new Error('down')))).rejects.toThrow('down')
  })
})

describe('keptHashes', () => {
  it('holds the active picture and each hash of the fields of each state', () => {
    expect([...keptHashes([state('k1', 1), state('k2', 4)])].toSorted()).toEqual(
      [hashOf(1), hashOf(2), hashOf(4), hashOf(5)].toSorted(),
    )
  })
})

describe('usePipelineStates', () => {
  const screen = useRender()
  let seen: { read: StatesRead; reload: () => void } | undefined

  const Probe = ({ asset, keyOf, send }: { asset: string; keyOf: string | undefined; send: typeof fetch }) => {
    seen = usePipelineStates(asset, keyOf, send)
    return null
  }
  const draw = (asset: string, keyOf: string | undefined, send: typeof fetch) => {
    screen.draw(createElement(Probe, { asset, keyOf, send }))
  }
  const settle = () =>
    act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })

  it('is loading, then ready with the states', async () => {
    const send = vi.fn(() => answer({ states: [state('k1', 1, true)] })) as unknown as typeof fetch
    draw('a_hero', 'k1', send)
    expect(seen?.read).toEqual({ status: 'loading' })
    await settle()
    expect(seen?.read).toEqual({ status: 'ready', states: [state('k1', 1, true)] })
  })

  it('reads again when the asset or the current key changes, and not for the same pair', async () => {
    const send = vi.fn(() => answer({ states: [] })) as unknown as typeof fetch
    draw('a_hero', 'k1', send)
    await settle()
    draw('a_hero', 'k1', send)
    await settle()
    expect(send).toHaveBeenCalledTimes(1)
    draw('a_hero', 'k2', send)
    await settle()
    expect(send).toHaveBeenCalledTimes(2)
    draw('a_ship', 'k2', send)
    await settle()
    expect(send).toHaveBeenCalledTimes(3)
    expect(send).toHaveBeenLastCalledWith('/@wishem/pipeline-states?asset=a_ship')
  })

  it('gives the status error for a failed read, and reload reads again', async () => {
    let fail = true
    const send = vi.fn(() =>
      fail ? answer({}, 500) : answer({ states: [state('k1', 1, true)] }),
    ) as unknown as typeof fetch
    draw('a_hero', 'k1', send)
    await settle()
    expect(seen?.read).toEqual({ status: 'error' })
    fail = false
    act(() => {
      seen?.reload()
    })
    expect(seen?.read).toEqual({ status: 'loading' })
    await settle()
    expect(seen?.read.status).toBe('ready')
  })

  it('ignores the answer of an asset that the page left', async () => {
    const ends: ((value: Response) => void)[] = []
    const send = vi.fn(() => new Promise<Response>((resolve) => ends.push(resolve))) as unknown as typeof fetch
    draw('a_hero', 'k1', send)
    draw('a_ship', 'k1', send)
    await act(async () => {
      ends[1]?.(new Response(JSON.stringify({ states: [state('ship', 2, true)] })))
      await Promise.resolve()
      await Promise.resolve()
    })
    await act(async () => {
      ends[0]?.(new Response(JSON.stringify({ states: [state('hero', 1, true)] })))
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(seen?.read).toEqual({ status: 'ready', states: [state('ship', 2, true)] })
  })

  it('keeps the old states while a new key is read', async () => {
    const ends: ((value: Response) => void)[] = []
    const send = vi.fn(() => new Promise<Response>((resolve) => ends.push(resolve))) as unknown as typeof fetch
    draw('a_hero', 'k1', send)
    await act(async () => {
      ends[0]?.(new Response(JSON.stringify({ states: [state('k1', 1, true)] })))
      await Promise.resolve()
      await Promise.resolve()
    })
    draw('a_hero', 'k2', send)
    expect(seen?.read).toEqual({ status: 'ready', states: [state('k1', 1, true)] })
  })
})
