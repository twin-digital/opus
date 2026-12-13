import { afterEach, describe, expect, it, vi } from 'vitest'
import { CodeCheckError } from './checker.js'
import type { CodeCheck, CodeChecker } from './checker.js'
import { timedChecker } from './timed.js'

const OK = { passes: true } as unknown as CodeCheck

let clock = 0

afterEach(() => {
  vi.restoreAllMocks()
})

const useClock = () => {
  clock = 0
  vi.spyOn(performance, 'now').mockImplementation(() => clock)
}

interface Pending {
  checker: CodeChecker
  finish: (ms: number) => void
  fail: (ms: number) => void
}

// A fake checker whose checks end when the test says so, on the fake clock.
const fake = (): Pending => {
  const ends: { resolve: () => void; reject: (error: Error) => void }[] = []
  const checker: CodeChecker = {
    checkCode: () =>
      new Promise<CodeCheck>((resolve, reject) => {
        ends.push({
          resolve: () => {
            resolve(OK)
          },
          reject,
        })
      }),
    resolvePackage: () => Promise.resolve(['/a.d.ts', null]),
    close: () => Promise.resolve(),
  }
  return {
    checker,
    finish: (ms) => {
      clock += ms
      ends.shift()?.resolve()
    },
    fail: (ms) => {
      clock += ms
      ends.shift()?.reject(new CodeCheckError('time', 'slow'))
    },
  }
}

const check = (checker: CodeChecker) => checker.checkCode('script', 'A', '', '{}', [], { folder: '/x' })

describe('timedChecker', () => {
  it('adds the time from the call to the result', async () => {
    useClock()
    const added: number[] = []
    const pending = fake()
    const done = check(
      timedChecker(pending.checker, (ms) => {
        added.push(ms)
      }),
    )
    pending.finish(60)
    expect(await done).toBe(OK)
    expect(added).toEqual([60])
  })

  it('adds the time of a check that rejects, and rejects with the same error', async () => {
    useClock()
    const added: number[] = []
    const pending = fake()
    const done = check(
      timedChecker(pending.checker, (ms) => {
        added.push(ms)
      }),
    )
    pending.fail(100)
    await expect(done).rejects.toMatchObject({ name: 'CodeCheckError', reason: 'time' })
    expect(added).toEqual([100])
  })

  it('adds the time of each check when two checks run at one time', async () => {
    useClock()
    let total = 0
    const pending = fake()
    const checker = timedChecker(pending.checker, (ms) => {
      total += ms
    })
    const first = check(checker)
    const second = check(checker)
    pending.finish(60)
    await first
    pending.finish(40)
    await second
    expect(total).toBe(60 + 100)
  })

  it('passes resolvePackage and close through, with no time', async () => {
    let calls = 0
    const checker = timedChecker(fake().checker, () => {
      calls += 1
    })
    expect(await checker.resolvePackage({ folder: '/x' }, ['a', 'b'])).toEqual(['/a.d.ts', null])
    await checker.close()
    expect(calls).toBe(0)
  })
})
