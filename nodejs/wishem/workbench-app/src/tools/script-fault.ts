import type { PortReader } from '@thrashplay/wishem-renderer-react'
import type { ScriptFault, UpdatePart, WaitingScript } from '@thrashplay/wishem-update'
import { usePart } from './use-part.js'
import type { StageState } from './use-stage-link.js'

/**
 * A port that reads no part.
 */
export const NO_PORT: PortReader = { read: () => ({}), subscribe: () => () => undefined }

/**
 * The port of a stage link that is up, or that is down and has a last part.
 */
export const stagePortOf = (stage: StageState): PortReader | undefined =>
  stage.state === 'connected' || stage.state === 'down' ? stage.port : undefined

/**
 * The part `update` of the stage link. No value with no link or no part.
 */
export const useUpdatePart = (stage: StageState): UpdatePart | undefined =>
  usePart(stagePortOf(stage) ?? NO_PORT, 'update') as UpdatePart | undefined

/**
 * The fault that the part `update` of the stage link holds. No value with no link or no fault.
 */
export const useScriptFault = (stage: StageState): ScriptFault | undefined => useUpdatePart(stage)?.fault ?? undefined

/**
 * The text of a fault, as the callout of the inspector shows it.
 */
export const faultText = ({ script, event, message }: ScriptFault): string =>
  `The script ${script} failed at the event ${event}: ${message}`

const NO_WAITS: readonly WaitingScript[] = []

/**
 * The scripts that wait, from the part `update` of the stage link. No item with no link or no part.
 */
export const useWaiting = (stage: StageState): readonly WaitingScript[] => useUpdatePart(stage)?.waiting ?? NO_WAITS

/**
 * The text of a wait, as the callout of the inspector shows it. `label` is the label of the component type.
 */
export const waitText = ({ script, missing }: WaitingScript, label: string): string =>
  `The script ${script} waits for ${missing.map(({ prop, field }) => `the field ${field} of the prop "${prop}"`).join(', ')}. The component type ${label} does not have ${missing.length === 1 ? 'it' : 'them'}. The script runs again when the field comes back or when the script changes.`

const sentence = (text: string): string => text.replace(/\.$/, '')

/**
 * The line of the fault of a script. It tells the designer to press `Resume`, and when a reload changed the script while the fault is held. A fault with `reference` asks for a different component or a repaired target.
 */
export const faultLine = (fault: ScriptFault, update: UpdatePart): string =>
  `${sentence(faultText(fault))}. ${
    update.missed?.corrected.includes(fault.script) === true ?
      'The construct has the new code. Press Resume to continue.'
    : fault.reference !== undefined ? 'Select a different component, or repair the target, then press Resume.'
    : 'Correct the script, then press Resume.'
  }`

/**
 * The line of a failed reload. No value when the last load succeeded.
 */
export const reloadErrorLine = (update: UpdatePart | undefined): string | undefined =>
  update?.reloadError ?
    `The scripts cannot be loaded again: ${sentence(update.reloadError.message)}. The construct runs the earlier code.`
  : undefined
