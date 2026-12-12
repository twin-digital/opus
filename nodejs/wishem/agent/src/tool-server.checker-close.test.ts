import { createServer } from 'node:net'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CodeChecker } from './check/checker.js'

vi.mock('./check/checker.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./check/checker.js')>()
  const checker: CodeChecker = {
    checkCode: () => Promise.reject(new Error('not used')),
    checkHelper: () => Promise.reject(new Error('not used')),
    resolvePackage: () => Promise.reject(new Error('not used')),
    close: () => Promise.reject(new Error('close of the checker failed')),
  }
  return { ...actual, createCodeChecker: () => checker }
})

const { portOf, startFixture } = await import('./test-support.js')
const { connect } = await import('./test-support.js')
const { newWishId } = await import('./wish-id.js')

let stop: (() => Promise<void>) | undefined

afterEach(async () => {
  await stop?.().catch(() => undefined)
  stop = undefined
})

describe('server.close() with a checker whose close rejects', () => {
  it('rejects with the error and still releases the port', async () => {
    const fixture = await startFixture()
    stop = fixture.stop
    const connection = await connect(fixture.server.openSession(newWishId()))
    await connection.close()
    const port = portOf(fixture.server.url)
    await expect(fixture.server.close()).rejects.toThrow('close of the checker failed')
    await new Promise<void>((resolve, reject) => {
      const probe = createServer()
      probe.once('error', reject)
      probe.listen(port, '127.0.0.1', () => {
        probe.close(() => {
          resolve()
        })
      })
    })
  })
})
