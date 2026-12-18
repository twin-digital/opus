export type Command =
  'open' | 'wish' | 'wait-reply' | 'click' | 'fill' | 'controls' | 'key' | 'shot' | 'state' | 'close'

export interface SessionFile {
  version: 1
  state: 'starting' | 'open' | 'failed'
  project: string
  url?: string
  endpoint?: string
  token: string
  sessionPid: number
  pageHostPid?: number
  workbenchPid?: number
  /**
   * The absolute path of the work folder that `open --work` recorded.
   */
  work?: string
  container: string
  reason?: string
  startedAt: string
}

export interface CallResult {
  exitCode: 0 | 1 | 2 | 3
  out: string
  err?: string
}

export interface WishLogLine {
  at: string
  text: string
  /**
   * The time (ISO) at which the session sent the wish. Each reply of one wish has the same value. Absent when no wish was sent.
   */
  wishAt?: string
  /**
   * Seconds of work. The time that a question waited for the person is not in it.
   */
  seconds: number
  /**
   * Seconds that a question waited for the person.
   */
  waitedSeconds: number
  timedOut: boolean
  reply: string
}
