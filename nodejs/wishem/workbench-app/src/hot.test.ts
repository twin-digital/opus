import { afterEach, describe, expect, it, vi } from 'vitest'
import { startFastRefresh } from './hot.js'

interface DevRuntime {
  injectIntoGlobalHook: (target: Window) => void
}

interface Hook {
  inject: (renderer: object) => void
}

describe('startFastRefresh', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  // Uses the runtime of the installed plugin, so a change of its interface fails here.
  it('gives a renderer its refresh handler before it resolves', async () => {
    const error = vi.spyOn(console, 'error')
    // @ts-expect-error -- a module of the dev server, with no types
    const runtime = (await import('/@react-refresh')) as DevRuntime
    runtime.injectIntoGlobalHook(window)
    const setRefreshHandler = vi.fn()
    const hook = Reflect.get(window, '__REACT_DEVTOOLS_GLOBAL_HOOK__') as Hook
    hook.inject({ scheduleRefresh: vi.fn(), setRefreshHandler })

    await startFastRefresh()

    expect(setRefreshHandler).toHaveBeenCalledOnce()
    expect(error).not.toHaveBeenCalled()
  })

  it('writes the error and resolves when the runtime does not load', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await startFastRefresh(() => Promise.reject(new Error('offline')))
    expect(error).toHaveBeenCalledExactlyOnceWith('wishem: Fast Refresh did not start. Error: offline')
  })

  it('writes the error and resolves when the runtime refuses the boundary', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.stubGlobal('__registerBeforePerformReactRefresh', vi.fn())
    await startFastRefresh(() =>
      Promise.resolve({ register: vi.fn(), validateRefreshBoundaryAndEnqueueUpdate: () => 'refused' }),
    )
    expect(error).toHaveBeenCalledExactlyOnceWith('wishem: Fast Refresh did not start. Error: refused')
  })
})
