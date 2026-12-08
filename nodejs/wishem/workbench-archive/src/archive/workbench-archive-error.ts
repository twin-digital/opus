export type WorkbenchArchiveErrorReason = 'version' | 'not-built' | 'exists' | 'version-conflict'

/**
 * The writer cannot write the archive. The message is the line for the terminal, with its `wishem:` prefix.
 */
export class WorkbenchArchiveError extends Error {
  readonly reason: WorkbenchArchiveErrorReason

  constructor(reason: WorkbenchArchiveErrorReason, message: string) {
    super(message)
    this.name = 'WorkbenchArchiveError'
    this.reason = reason
  }
}
