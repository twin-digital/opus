import type { AgentProblem, WishPlace, WishTurn } from '../wishes/wish-list.js'

/**
 * The input of an adapter for one wish. `tools` is the address and the token of the wish session of the tool server.
 */
export interface WishRequest {
  wish: string
  text: string
  place: WishPlace
  selection: readonly string[]
  turns: readonly WishTurn[]
  tools: { url: string; token: string }
  systemPromptFile: string
}

/**
 * An event that the adapter reports while it runs.
 */
export type AdapterEvent =
  | { type: 'tool'; name: string }
  | { type: 'turn'; id: string; outputTokens?: number; inputTokens?: number; tools?: readonly string[] }
  | { type: 'usage'; apiMs?: number; turns?: number; outputTokens?: number }

/**
 * The end of a run that gave a reply or a problem.
 */
export type AdapterResult = { ok: true; reply: string } | { ok: false; problem: AgentProblem }

/**
 * An agent behind the agent subsystem. It calls the tools of the tool server itself and resolves when the work is
 * done. When the signal aborts, it ends its work and resolves with `{ ok: false, stopped: true }`.
 */
export interface AgentAdapter {
  readonly name: string
  run(
    request: WishRequest,
    options: { signal: AbortSignal; onEvent: (event: AdapterEvent) => void },
  ): Promise<AdapterResult | { ok: false; stopped: true }>
}
