/**
 * Calls `listener` with the paths of the modules that a hot update of Vite changed, after the update.
 * Does nothing outside the dev server.
 */
export const onAfterUpdate = (listener: (paths: readonly string[]) => void): void => {
  import.meta.hot?.on('vite:afterUpdate', (payload) => {
    listener(payload.updates.flatMap(({ path, acceptedPath }) => [path, acceptedPath]))
  })
}
