import { afterEach, expect, it, vi } from 'vitest'
import type { Workbench } from '../../scripts/start.js'
import { runInProcess } from './start-in-process.js'

const pending = vi.hoisted(() => ({ resolve: undefined as ((workbench: Workbench) => void) | undefined }))
vi.mock('../../scripts/start.js', () => ({
  optionsFromArgs: () => ({}),
  startWorkbench: () =>
    new Promise((resolve) => {
      pending.resolve = resolve
    }),
}))

afterEach(() => {
  vi.useRealTimers()
})

it('closes a workbench that starts after the start limit', async () => {
  vi.useFakeTimers()
  const run = runInProcess([])
  const startFailed = expect(run.started).rejects.toThrow('no start in 20000 ms')
  await vi.advanceTimersByTimeAsync(20_000)
  await startFailed
  const close = vi.fn(() => Promise.resolve())
  const closed = run.close()
  pending.resolve?.({ close } as unknown as Workbench)
  await closed
  expect(close).toHaveBeenCalledOnce()
})
