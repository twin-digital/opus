export type BuildErrorReason =
  | 'exists'
  | 'not-build'
  | 'model'
  | 'product-scripts'
  | 'packages'
  | 'views'
  | 'workbench-module'
  | 'notice'
  | 'godot'
  | 'replace'
  | 'output'

/**
 * A build that cannot go on. `lines` holds the lines for the terminal, each with its own `wishem:` prefix.
 */
export class BuildError extends Error {
  readonly reason: BuildErrorReason
  readonly lines: readonly string[]

  constructor(reason: BuildErrorReason, ...lines: string[]) {
    super(lines.join('\n'))
    this.name = 'BuildError'
    this.reason = reason
    this.lines = lines
  }
}
