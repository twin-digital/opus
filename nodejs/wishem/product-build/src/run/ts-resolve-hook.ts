// Node.js resolve hook for tests: maps a relative `.js` import to the `.ts` file that holds its source.
type Next = (specifier: string, context: unknown) => Promise<unknown>

export const resolve = async (specifier: string, context: unknown, next: Next) => {
  try {
    return await next(specifier, context)
  } catch (error) {
    if ((error as { code?: string }).code === 'ERR_MODULE_NOT_FOUND' && /^\.{1,2}\/.+\.js$/.test(specifier)) {
      return next(specifier.replace(/\.js$/, '.ts'), context)
    }
    throw error
  }
}
