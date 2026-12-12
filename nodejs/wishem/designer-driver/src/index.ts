export type Command = 'open' | 'wish' | 'wait-reply' | 'click' | 'key' | 'shot' | 'state' | 'close'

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
  container: string
  reason?: string
  startedAt: string
}

export interface CallResult {
  exitCode: 0 | 1 | 2
  out: string
  err?: string
}

export interface WishLogLine {
  at: string
  text: string
  seconds: number
  timedOut: boolean
  reply: string
}
