import { describe, expect, it } from 'vitest'
import { loadStartWith } from './workbench.js'

const notFound = (message: string) => Object.assign(new Error(message), { code: 'ERR_MODULE_NOT_FOUND' })
const START = { runWorkbench: () => Promise.resolve() }

describe('loadStartWith', () => {
  it('loads start.js of an installed workbench', async () => {
    expect(await loadStartWith(() => Promise.resolve(START))).toBe(START)
  })

  it('falls back to start.ts when start.js does not exist', async () => {
    const seen: string[] = []
    const result = await loadStartWith((specifier) => {
      seen.push(specifier)
      return specifier.endsWith('.js') ?
          Promise.reject(
            notFound("Cannot find module '/w/app/scripts/start.js' imported from /w/launcher/workbench.js"),
          )
        : Promise.resolve(START)
    })
    expect(result).toBe(START)
    expect(seen).toHaveLength(2)
  })

  it('gives the error of a missing package that start.js imports', async () => {
    const error = notFound("Cannot find package 'vite' imported from /w/app/scripts/start.js")
    await expect(loadStartWith(() => Promise.reject(error))).rejects.toBe(error)
  })

  it.each([[null], [undefined], ['text'], [{ code: 'ERR_MODULE_NOT_FOUND' }]])(
    'gives a rejection that is not an Error as it is: %j',
    async (value) => {
      let caught: unknown = 'none'
      await loadStartWith(
        () =>
          new Promise((_resolve, reject) => {
            // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- rejects with a value that is not an Error
            reject(value)
          }),
      ).catch((error: unknown) => {
        caught = error
      })
      expect(caught).toBe(value)
    },
  )
})
