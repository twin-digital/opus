import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FAKE_FILE, SHORT_VALUE_PROBLEM, stubSecrets } from '../test/fake-secrets.js'
import { useRender } from '../test/render.js'
import { useSecrets, type SecretsApi } from './use-secrets.js'

const flush = () =>
  act(async () => {
    await new Promise((done) => setTimeout(done, 0))
  })

describe('useSecrets', () => {
  const view = useRender()
  let api: SecretsApi | undefined
  const Probe = () => {
    api = useSecrets()
    return <p>{`${api.status}|${api.names.join(',')}|${api.error ?? ''}`}</p>
  }
  const text = () => view.container.textContent
  afterEach(() => {
    api = undefined
    vi.unstubAllGlobals()
  })

  it('starts loading and then reads the names and the file', async () => {
    const fake = stubSecrets({ 'fake-image': 'fake-key-5f2c', alpha: 'fake-key-7a91' })
    view.draw(<Probe />)
    expect(text()).toBe('loading||')
    await flush()
    expect(text()).toBe('ready|alpha,fake-image|')
    expect(api?.file).toBe(FAKE_FILE)
    expect(fake.requests).toEqual([{ method: 'GET', url: '/@wishem/secrets' }])
  })

  it('shares one read between two users of the hook', async () => {
    const fake = stubSecrets()
    view.draw(
      <>
        <Probe />
        <Probe />
      </>,
    )
    await flush()
    expect(fake.requests.filter((request) => request.method === 'GET')).toHaveLength(1)
  })

  it('shows the error of the store', async () => {
    const fake = stubSecrets()
    fake.storeError = 'The secret store /x is not correct: the text is not valid JSON.'
    view.draw(<Probe />)
    await flush()
    expect(text()).toBe('error||The secret store /x is not correct: the text is not valid JSON.')
  })

  it('shows an error when the request fails', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new Error('down')))
    view.draw(<Probe />)
    await flush()
    expect(api?.status).toBe('error')
    expect(api?.error).toBe('The secret store cannot be reached.')
  })

  it('reads again on the focus event of the window', async () => {
    const fake = stubSecrets()
    view.draw(<Probe />)
    await flush()
    fake.values.set('fake-image', 'fake-key-5f2c')
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
    await flush()
    expect(text()).toBe('ready|fake-image|')
  })

  it('stops reading on the focus event after the last user leaves', async () => {
    const fake = stubSecrets()
    view.draw(<Probe />)
    await flush()
    view.draw(null)
    window.dispatchEvent(new Event('focus'))
    await flush()
    expect(fake.requests).toHaveLength(1)
  })

  it('saves with a PUT, sends the text as typed, and reads again', async () => {
    const fake = stubSecrets()
    view.draw(<Probe />)
    await flush()
    let result: unknown
    await act(async () => {
      result = await api?.save('fake-image', ' fake-key-5f2c ')
    })
    expect(result).toEqual({ ok: true })
    expect(fake.requests[1]).toEqual({
      method: 'PUT',
      url: '/@wishem/secrets/fake-image',
      body: JSON.stringify({ value: ' fake-key-5f2c ' }),
    })
    expect(fake.requests[2]).toEqual({ method: 'GET', url: '/@wishem/secrets' })
    expect(text()).toBe('ready|fake-image|')
  })

  it('gives the refusal of a save and keeps the names', async () => {
    stubSecrets()
    view.draw(<Probe />)
    await flush()
    let result: unknown
    await act(async () => {
      result = await api?.save('fake-image', 'abc')
    })
    expect(result).toEqual({ ok: false, error: SHORT_VALUE_PROBLEM })
    expect(text()).toBe('ready||')
  })

  it('removes with a DELETE and gives a 404 as a refusal', async () => {
    const fake = stubSecrets({ 'fake-image': 'fake-key-5f2c' })
    view.draw(<Probe />)
    await flush()
    let result: unknown
    await act(async () => {
      result = await api?.remove('fake-image')
    })
    expect(result).toEqual({ ok: true })
    expect(fake.requests[1]).toEqual({ method: 'DELETE', url: '/@wishem/secrets/fake-image' })
    expect(text()).toBe('ready||')
    await act(async () => {
      result = await api?.remove('fake-image')
    })
    expect(result).toEqual({ ok: false, error: 'The secret store has no secret "fake-image".' })
  })

  it('drops the late answer of an older read after a save', async () => {
    const json = (body: unknown) =>
      new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
    let reads = 0
    let releaseOld: () => void = () => undefined
    vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        return json({ names: ['fake-image'] })
      }
      reads++
      if (reads === 2) {
        await new Promise<void>((done) => (releaseOld = done))
        return json({ file: FAKE_FILE, names: [] })
      }
      return json({ file: FAKE_FILE, names: reads === 1 ? [] : ['fake-image'] })
    })
    view.draw(<Probe />)
    await flush()
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
    await act(async () => {
      await api?.save('fake-image', 'fake-key-5f2c')
    })
    expect(text()).toBe('ready|fake-image|')
    releaseOld()
    await flush()
    expect(text()).toBe('ready|fake-image|')
  })

  it('holds no value in its state after a save', async () => {
    stubSecrets()
    view.draw(<Probe />)
    await flush()
    await act(async () => {
      await api?.save('fake-image', 'fake-key-5f2c')
    })
    const state = JSON.stringify(api, (_key, value: unknown) => (typeof value === 'function' ? undefined : value))
    expect(state).not.toContain('fake-key')
  })
})
