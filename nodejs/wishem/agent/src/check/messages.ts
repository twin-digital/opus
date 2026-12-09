import type { CodeCheck, CodeRequest, FileAnswer, ResolveRequest } from './problems.js'

/**
 * What the parent sends to the code check process, and what the main thread sends to its worker.
 */
export type ToProcess =
  | { kind: 'check'; id: number; request: CodeRequest }
  | { kind: 'resolve'; id: number; request: ResolveRequest }
  | { kind: 'files'; id: number; files: Record<string, FileAnswer> }

/**
 * What the worker sends to the main thread.
 */
export type FromWorker =
  | { kind: 'started'; id: number }
  | { kind: 'need'; id: number; paths: string[] }
  | { kind: 'result'; id: number; check: CodeCheck }
  | { kind: 'resolved'; id: number; paths: (string | null)[] }
  | { kind: 'failed'; id: number; message: string }

/**
 * What the code check process sends to the parent.
 */
export type FromProcess = FromWorker | { kind: 'limit'; id: number; reason: 'time' | 'memory' }
