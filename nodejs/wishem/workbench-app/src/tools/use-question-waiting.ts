import type { AgentPart } from '@thrashplay/wishem-agent/wishes'
import type { PortReader } from '@thrashplay/wishem-renderer-react'
import { usePart } from './use-part.js'

/**
 * True when a running wish has a question that waits for an answer.
 */
export const questionWaits = (part: AgentPart | undefined): boolean =>
  part?.wishes.some(
    (entry) =>
      (entry.status === 'running' || entry.status === 'stopping') &&
      entry.requests?.some((request) => request.status === 'waiting') === true,
  ) === true

/**
 * `questionWaits` for the part `agent` of the port. Draws again when the part changes.
 */
export const useQuestionWaiting = (port: PortReader): boolean =>
  questionWaits(usePart(port, 'agent') as AgentPart | undefined)
