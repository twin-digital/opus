import { describe, expect, it } from 'vitest'
import { createBytesRequests } from './process-bytes.js'

const H1 = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'
const H2 = 'sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0'

/** A fake channel that records each message. */
const makeChannel = (answerMs = 10000, fail?: Error) => {
  const sent: { t: string; request: number; hash: string }[] = []
  const requests = createBytesRequests({
    answerMs,
    send: (message) => {
      sent.push(message as (typeof sent)[number])
      return fail === undefined ? Promise.resolve() : Promise.reject(fail)
    },
  })
  return { requests, sent }
}

describe('createBytesRequests', () => {
  it('sends a numbered bytes message', () => {
    const { requests, sent } = makeChannel()
    void requests.read(H1)
    void requests.read(H2)
    expect(sent).toEqual([
      { t: 'bytes', request: 1, hash: H1 },
      { t: 'bytes', request: 2, hash: H2 },
    ])
  })

  it('gives each request its own bytes when the answers come in the other order', async () => {
    const { requests } = makeChannel()
    const one = requests.read(H1)
    const two = requests.read(H2)
    requests.answer({ t: 'bytes-answer', request: 2, base64: Buffer.from([2]).toString('base64') })
    requests.answer({ t: 'bytes-answer', request: 1, base64: Buffer.from([1]).toString('base64') })
    expect(await two).toEqual(new Uint8Array([2]))
    expect(await one).toEqual(new Uint8Array([1]))
  })

  it('resolves undefined for an answer with no bytes', async () => {
    const { requests } = makeChannel()
    const read = requests.read(H1)
    requests.answer({ t: 'bytes-answer', request: 1 })
    expect(await read).toBeUndefined()
  })

  it('rejects for an answer with error', async () => {
    const { requests } = makeChannel()
    const read = requests.read(H1)
    requests.answer({ t: 'bytes-answer', request: 1, error: true })
    await expect(read).rejects.toThrow('The bytes cannot be read now.')
  })

  it('rejects after answerMs, and ignores a late answer', async () => {
    const { requests } = makeChannel(20)
    const read = requests.read(H1)
    await expect(read).rejects.toThrow('The parent did not answer')
    requests.answer({ t: 'bytes-answer', request: 1, base64: 'AQ==' })
    const next = requests.read(H2)
    requests.answer({ t: 'bytes-answer', request: 2, base64: 'Ag==' })
    expect(await next).toEqual(new Uint8Array([2]))
  })

  it('ignores an answer with an unknown request, and a bad message', async () => {
    const { requests } = makeChannel()
    const read = requests.read(H1)
    requests.answer({ t: 'bytes-answer', request: 99, base64: 'AQ==' })
    requests.answer({ t: 'bytes-answer', request: '1', base64: 'AQ==' })
    requests.answer(null)
    requests.answer({ t: 'bytes-answer', request: 1, base64: 'Ag==' })
    expect(await read).toEqual(new Uint8Array([2]))
  })

  it('answers each request one time', async () => {
    const { requests } = makeChannel()
    const read = requests.read(H1)
    requests.answer({ t: 'bytes-answer', request: 1, base64: 'AQ==' })
    requests.answer({ t: 'bytes-answer', request: 1, base64: 'Ag==' })
    expect(await read).toEqual(new Uint8Array([1]))
  })

  it('rejects when the send fails', async () => {
    const { requests } = makeChannel(10000, new Error('closed'))
    await expect(requests.read(H1)).rejects.toThrow('closed')
  })
})
