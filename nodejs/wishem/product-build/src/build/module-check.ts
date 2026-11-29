const WORKBENCH = /\/(?:nodejs\/wishem\/|node_modules\/@thrashplay\/wishem-)(?:workbench|workbench-app|command)\//
const CONSTRUCT_MANAGER =
  /\/(?:nodejs\/wishem\/|node_modules\/@thrashplay\/wishem-)construct-manager\/(?:src|dist)\/(.+)$/
const ALLOWED_CONSTRUCT_MANAGER = /^(?:product-construct|ids|reaper)\.(?:ts|js)$/

/** Removes the plugin mark of a module ID: a leading NUL and a query. */
export const cleanModuleId = (id: string): string => id.replace(/^\0/, '').replace(/\?.*$/, '')

/** Gives the first module ID that is a module of the workbench, or undefined. */
export const findWorkbenchModule = (ids: readonly string[]): string | undefined =>
  ids.map(cleanModuleId).find((id) => {
    if (WORKBENCH.test(id) || id.includes('/node_modules/vite/')) {
      return true
    }
    const manager = CONSTRUCT_MANAGER.exec(id)
    return manager !== null && !ALLOWED_CONSTRUCT_MANAGER.test(manager[1])
  })

export const workbenchModuleLine = (id: string): string =>
  `wishem: the build holds ${id}, which is not part of a product`
