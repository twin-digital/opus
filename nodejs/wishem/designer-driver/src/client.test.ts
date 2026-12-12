import { request } from 'node:http'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CALL_LIMIT_MS, CLOSE_LIMIT_MS, callSession, limitOf } from './client.js'
import type { CallResult, SessionFile } from './index.js'
import { createEndpoint, type Endpoint, type PageActions } from './page-host.js'

const TOKEN = 'a'.repeat(64)

const sessionOf = (endpoint: string, token = TOKEN): SessionFile => ({
  version: 1,
  state: 'open',
  project: '/p',
  endpoint,
  token,
  sessionPid: process.pid,
  container: 'c',
  startedAt: '2026-12-11T00:00:00.000Z',
})

const ok = (out: string): CallResult => ({ exitCode: 0, out })

const stubPage = { name: 'stub page' } as never

describe('the control endpoint and callSession', () => {
  let endpoint: Endpoint | undefined

  afterEach(async () => {
    await endpoint?.stop()
    endpoint = undefined
  })

  const start = async (options: {
    actions?: PageActions
    failure?: () => string | undefined
    close?: () => Promise<void>
  }) => {
    endpoint = await createEndpoint({
      token: TOKEN,
      page: stubPage,
      actions: options.actions ?? {},
      failure: options.failure ?? (() => undefined),
      close: options.close ?? (() => Promise.resolve()),
    })
    return endpoint
  }

  it('answers a wrong token with status 403 and runs no action', async () => {
    let ran = false
    const started = await start({
      actions: {
        state: () => {
          ran = true
          return Promise.resolve(ok('x'))
        },
      },
    })
    const status = await new Promise<number>((resolve, reject) => {
      const req = request(
        `${started.url}/state`,
        { method: 'POST', headers: { authorization: 'Bearer wrong' } },
        (res) => {
          res.resume()
          resolve(res.statusCode ?? 0)
        },
      )
      req.on('error', reject)
      req.end('{}')
    })
    expect(status).toBe(403)
    expect(ran).toBe(false)
  })

  it('gives the client a refusal line for a wrong token', async () => {
    const started = await start({})
    const result = await callSession(sessionOf(started.url, 'b'.repeat(64)), 'state', {})
    expect(result.exitCode).toBe(1)
    expect(result.err).toBe('state: the session refused the call (status 403)')
  })

  it('passes the page and the body to the action and returns its result', async () => {
    const seen: unknown[] = []
    const started = await start({
      actions: {
        wish: (page, body) => {
          seen.push(page, body)
          return Promise.resolve(ok('wish: sent\n'))
        },
      },
    })
    const result = await callSession(sessionOf(started.url), 'wish', { text: 'hello' })
    expect(result).toEqual(ok('wish: sent\n'))
    expect(seen).toEqual([stubPage, { text: 'hello' }])
  })

  it('runs two calls at the same time one after the other', async () => {
    const events: string[] = []
    let open: () => void = () => undefined
    const gate = new Promise<void>((resolve) => {
      open = resolve
    })
    const started = await start({
      actions: {
        wish: async (_page, body) => {
          const name = (body as { n: string }).n
          events.push(`start ${name}`)
          await gate
          events.push(`end ${name}`)
          return ok(`${name}\n`)
        },
      },
    })
    const first = callSession(sessionOf(started.url), 'wish', { n: 'one' })
    await vi.waitFor(() => {
      expect(events).toEqual(['start one'])
    })
    const second = callSession(sessionOf(started.url), 'wish', { n: 'two' })
    await vi.waitFor(() => {
      expect(started.calls()).toBe(2)
    })
    open()
    const results = await Promise.all([first, second])
    expect(results.map((result) => result.out)).toEqual(['one\n', 'two\n'])
    expect(events).toEqual(['start one', 'end one', 'start two', 'end two'])
  })

  it('answers each call except close with the reason of a failed session', async () => {
    let ran = false
    const started = await start({
      failure: () => 'the workbench ended with exit code 3',
      actions: {
        click: () => {
          ran = true
          return Promise.resolve(ok('x'))
        },
      },
    })
    const result = await callSession(sessionOf(started.url), 'click', { label: 'Run' })
    expect(result).toEqual({
      exitCode: 1,
      out: '',
      err: 'click: the session failed: the workbench ended with exit code 3',
    })
    expect(ran).toBe(false)
  })

  it('answers an action that is not there with an error line', async () => {
    const started = await start({})
    const result = await callSession(sessionOf(started.url), 'key', { key: 'Space' })
    expect(result).toEqual({ exitCode: 1, out: '', err: 'key: not implemented' })
  })

  it('turns an error of an action into an error line', async () => {
    const started = await start({
      actions: {
        shot: () => Promise.reject(new Error('disk full')),
      },
    })
    const result = await callSession(sessionOf(started.url), 'shot', { file: '/x.png' })
    expect(result).toEqual({ exitCode: 1, out: '', err: 'shot: disk full' })
  })

  it('runs close at once, also when an action runs, and also on a failed session', async () => {
    let closed = 0
    const release: { run?: () => void } = {}
    const started = await start({
      failure: () => 'the browser disconnected',
      actions: {
        'wait-reply': () =>
          new Promise<CallResult>((resolve) => {
            release.run = () => {
              resolve(ok('late\n'))
            }
          }),
      },
      close: () => {
        closed++
        return Promise.resolve()
      },
    })
    const result = await callSession(sessionOf(started.url), 'close', {})
    expect(result.exitCode).toBe(0)
    expect(closed).toBe(1)
  })

  it('gives up a close call at its limit', async () => {
    const started = await start({ close: () => new Promise<void>(() => undefined) })
    await expect(callSession(sessionOf(started.url), 'close', {}, { limitMs: 200 })).rejects.toThrow(/limit/)
  })

  it('waits more than 5 s for a slow action', { timeout: 30_000 }, async () => {
    const started = await start({
      actions: {
        'wait-reply': async () => {
          // eslint-disable-next-line wishem/no-fixed-wait -- the fake agent works longer than the 5 s socket timeout of Node.js
          await new Promise((resolve) => setTimeout(resolve, 6000))
          return ok('late\n')
        },
      },
    })
    const result = await callSession(sessionOf(started.url), 'wait-reply', { timeout: 900 }, { limitMs: 20_000 })
    expect(result).toEqual(ok('late\n'))
  })

  it('names the limit of a call once, without the command', async () => {
    const started = await start({ actions: { state: () => new Promise<CallResult>(() => undefined) } })
    await expect(callSession(sessionOf(started.url), 'state', {}, { limitMs: 300 })).rejects.toThrow(
      /^the session did not answer in the limit of 0\.3 s$/,
    )
  })

  it('sets the limit of wait-reply from its own timeout and of the others to a stated value', () => {
    expect(limitOf('wait-reply', { timeout: 60 })).toBe(90_000)
    expect(limitOf('wait-reply', {})).toBe(930_000)
    expect(limitOf('close', {})).toBe(CLOSE_LIMIT_MS)
    expect(limitOf('state', {})).toBe(CALL_LIMIT_MS)
  })

  it('rejects a call to an endpoint that does not answer', async () => {
    const started = await start({})
    const url = started.url
    await started.stop()
    endpoint = undefined
    await expect(callSession(sessionOf(url), 'state', {})).rejects.toThrow(/cannot reach the session/)
  })
})
