export interface ConstructProcessOptions {
  /**
   * `--permission`, `--allow-fs-read` for the build folder, and `--allow-net` on Node.js 25 or later.
   */
  execArgv: string[]
  /**
   * Empty, or only `SystemRoot` on Windows.
   */
  env: Record<string, string>
}

export interface ConstructProcessContext {
  /**
   * Default: `process.versions.node`.
   */
  nodeVersion?: string
  /**
   * Default: `process.platform`.
   */
  platform?: NodeJS.Platform
  /**
   * The environment of `run.mjs`. Default: `process.env`.
   */
  env?: NodeJS.ProcessEnv
  /**
   * The absolute path of a test preload. It gets `--import` and one more read path.
   */
  preload?: string
}

/**
 * The flags and the environment of the construct process `construct.mjs` of a build in `buildFolder` (D18).
 */
export const constructProcessOptions = (
  buildFolder: string,
  context: ConstructProcessContext = {},
): ConstructProcessOptions => {
  const major = Number((context.nodeVersion ?? process.versions.node).split('.')[0])
  const execArgv = ['--permission', `--allow-fs-read=${buildFolder}`]
  if (context.preload !== undefined) {
    execArgv.push(`--import=${context.preload}`, `--allow-fs-read=${context.preload}`)
  }
  if (major >= 25) {
    execArgv.push('--allow-net')
  }
  const systemRoot = (context.env ?? process.env).SystemRoot
  const onWindows = (context.platform ?? process.platform) === 'win32'
  return { execArgv, env: onWindows && systemRoot !== undefined ? { SystemRoot: systemRoot } : {} }
}
