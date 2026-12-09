/**
 * Calls `listener` with the paths of the modules that a hot update of Vite changed, after the update.
 * Does nothing outside the dev server.
 */
export const onAfterUpdate = (listener: (paths: readonly string[]) => void): void => {
  import.meta.hot?.on('vite:afterUpdate', (payload) => {
    listener(payload.updates.flatMap(({ path, acceptedPath }) => [path, acceptedPath]))
  })
}

/**
 * The part of the `/@react-refresh` module of the dev server that `startFastRefresh` uses.
 */
export interface RefreshRuntime {
  register: (type: unknown, id: string) => void
  validateRefreshBoundaryAndEnqueueUpdate: (id: string, previous: object, next: object) => unknown
}

declare global {
  interface Window {
    // `/@react-refresh` sets it.
    __registerBeforePerformReactRefresh?: (callback: () => void) => void
  }
}

const devRuntime =
  import.meta.hot ?
    // @ts-expect-error -- a module of the dev server, with no types
    () => import('/@react-refresh') as Promise<RefreshRuntime>
  : undefined

const ID = 'wishem:start'

/**
 * Performs one empty refresh of React Fast Refresh, and resolves after it. Call it before the page draws a view:
 * React then retries each failed error boundary at each later hot update. Does nothing outside the dev server.
 */
export const startFastRefresh = async (load: (() => Promise<RefreshRuntime>) | undefined = devRuntime) => {
  if (!load) {
    return
  }
  try {
    const { register, validateRefreshBoundaryAndEnqueueUpdate } = await load()
    const before = window.__registerBeforePerformReactRefresh
    if (!before) {
      throw new Error('The runtime has no hook for a refresh.')
    }
    const Start = () => null
    // A second type for one ID is a pending update, and a refresh needs one.
    register(() => null, ID)
    register(Start, ID)
    await new Promise<void>((done, refuse) => {
      // The refresh is synchronous after its hooks, so the timer fires after it.
      before(() => setTimeout(done))
      const refusal = validateRefreshBoundaryAndEnqueueUpdate(ID, { Start }, { Start })
      if (typeof refusal === 'string') {
        refuse(new Error(refusal))
      }
    })
  } catch (error) {
    console.error(`wishem: Fast Refresh did not start. ${String(error)}`)
  }
}
