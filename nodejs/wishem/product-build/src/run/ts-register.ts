// Use with `node --import`. Maps a relative `.js` import to the `.ts` file that holds its source.
import { registerHooks } from 'node:module'

registerHooks({
  resolve: (specifier, context, nextResolve) => {
    try {
      return nextResolve(specifier, context)
    } catch (error) {
      if ((error as { code?: string }).code === 'ERR_MODULE_NOT_FOUND' && /^\.{1,2}\/.+\.js$/.test(specifier)) {
        return nextResolve(specifier.replace(/\.js$/, '.ts'), context)
      }
      throw error
    }
  },
})
