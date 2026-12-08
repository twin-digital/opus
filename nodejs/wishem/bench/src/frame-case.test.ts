// @vitest-environment node
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { runFrameCase } from './frame-case.ts'

const vite = vi.hoisted(() => ({
  started: Promise.withResolvers<string>(),
  end: Promise.withResolvers<undefined>(),
  closed: Promise.withResolvers<undefined>(),
}))

vi.mock(import('./construct.ts'), () => ({
  startBenchConstruct: () => Promise.resolve({ close: () => Promise.resolve() } as never),
}))

vi.mock('vite', () => ({
  defaultClientConditions: [],
  createServer: vi.fn(),
  // A build that writes its output when the test ends it.
  build: async ({ build }: { build: { outDir: string } }) => {
    vite.started.resolve(build.outDir)
    await vite.end.promise
    await mkdir(build.outDir, { recursive: true })
    await writeFile(path.join(build.outDir, 'index.html'), '')
  },
  preview: () =>
    Promise.resolve({
      httpServer: { address: () => ({ port: 1 }) },
      close: () => {
        vite.closed.resolve(undefined)
        return Promise.resolve()
      },
    }),
}))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
})

afterEach(() => {
  vi.useRealTimers()
})

describe('the temporary folder of a frame case', () => {
  it('is removed when the build ends after the limit of the start', async () => {
    const run = expect(runFrameCase({ stepMs: 50, mode: 'production', endpoint: 'ws://unused' })).rejects.toThrow(
      'the start of the page server did not end',
    )
    const outDir = await vite.started.promise
    await vi.advanceTimersByTimeAsync(60_000)
    await run
    expect(existsSync(outDir)).toBe(false)

    vite.end.resolve(undefined)
    // The late server closes after the build wrote its output.
    await vite.closed.promise

    await vi.waitFor(() => {
      expect(existsSync(outDir)).toBe(false)
    })
  })
})
