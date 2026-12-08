const REQUIRED_MAJOR = 26

/**
 * Gives the line to print when the Node.js version is not supported, or undefined when it is.
 */
export const nodeVersionProblem = (version: string): string | undefined =>
  Number(version.split('.')[0]) >= REQUIRED_MAJOR ? undefined : (
    `wishem: the workbench needs Node.js ${String(REQUIRED_MAJOR)} or later. This is Node.js ${version}.`
  )
