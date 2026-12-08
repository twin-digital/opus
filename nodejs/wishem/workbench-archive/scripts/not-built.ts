import { pathToFileURL } from 'node:url'

const MISSING = /node_modules\/(@thrashplay\/wishem-[^/']+)\/dist\//

/**
 * The line for an import that failed because the `dist/` of a Wishem package is missing, or undefined for another error.
 */
export const notBuiltLine = (error: unknown): string | undefined => {
  if (!(error instanceof Error) || (error as { code?: unknown }).code !== 'ERR_MODULE_NOT_FOUND') {
    return undefined
  }
  const name = MISSING.exec(error.message)?.[1]
  return name === undefined ? undefined : `wishem: ${name} is not built. Run pnpm build first.`
}

/**
 * Loads the archive module. A package that is not built gives one line and exit code 1.
 */
export const loadArchive = async (entry: string): Promise<typeof import('../dist/index.js')> => {
  try {
    return (await import(pathToFileURL(entry).href)) as typeof import('../dist/index.js')
  } catch (error) {
    const line = notBuiltLine(error)
    if (line === undefined) {
      throw error
    }
    console.error(line)
    process.exit(1)
  }
}
