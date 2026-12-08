/// <reference types="node" />
import { registerHooks } from 'node:module'

const SPECIFIER = '@thrashplay/wishem-scripts'

let registered = false

/**
 * The root entry that sits next to this file: `index.ts` in the sources and `index.js` in the build.
 */
const rootEntryUrl = (): string =>
  new URL(`./index${import.meta.url.endsWith('.ts') ? '.ts' : '.js'}`, import.meta.url).href

/**
 * Registers, once for the process, a resolve hook that gives the exact specifier `@thrashplay/wishem-scripts`, from a
 * file that a load of a scripts folder imports (a code file or a helper file), the root entry of this copy of the
 * package. The side of the project then needs no such package.
 */
export const registerScriptsImportHook = (): void => {
  if (registered) {
    return
  }
  registered = true
  const target = rootEntryUrl()
  registerHooks({
    resolve: (specifier, context, next) => {
      if (specifier === SPECIFIER && context.parentURL?.includes('?load=') === true) {
        return { url: target, shortCircuit: true }
      }
      return next(specifier, context)
    },
  })
}
