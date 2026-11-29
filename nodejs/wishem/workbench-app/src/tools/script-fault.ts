import type { PortReader } from '@thrashplay/wishem-renderer-react'
import type { ScriptFault, UpdatePart } from '@thrashplay/wishem-update'
import { usePart } from './use-part.js'
import type { StageState } from './use-stage-link.js'

/** A port that reads no part. */
export const NO_PORT: PortReader = { read: () => ({}), subscribe: () => () => undefined }

/** The port of a stage link that is up, or that is down and has a last part. */
export const stagePortOf = (stage: StageState): PortReader | undefined =>
  stage.state === 'connected' || stage.state === 'down' ? stage.port : undefined

/** The fault that the part `update` of the stage link holds. No value with no link or no fault. */
export const useScriptFault = (stage: StageState): ScriptFault | undefined =>
  (usePart(stagePortOf(stage) ?? NO_PORT, 'update') as UpdatePart | undefined)?.fault ?? undefined

/** The text of a fault, as the callout of the inspector shows it. */
export const faultText = ({ script, event, message }: ScriptFault): string =>
  `The script ${script} failed at the event ${event}: ${message}`
