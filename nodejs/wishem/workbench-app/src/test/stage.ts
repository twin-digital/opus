import type { HubEvent } from '@thrashplay/wishem-hub'
import type { PortReader } from '@thrashplay/wishem-renderer-react'
import type { ScriptFault, UpdatePart } from '@thrashplay/wishem-update'
import type { StageState } from '../tools/use-stage-link.js'

export interface FakeStage extends PortReader {
  /**
   * Replaces the parts and tells each listener.
   */
  set: (parts: Record<string, unknown>) => void
}

/**
 * A stage port that a test fills with parts.
 */
export const fakeStagePort = (parts: Record<string, unknown> = {}): FakeStage => {
  let state = parts
  const listeners = new Set<(event: HubEvent) => void>()
  return {
    read: () => state,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    set: (next) => {
      state = next
      const event: HubEvent = { type: 'started' }
      listeners.forEach((listener) => {
        listener(event)
      })
    },
  }
}

export const STAGE_OFF: StageState = { state: 'off' }

export const connected = (port: PortReader): StageState => ({ state: 'connected', port })

/**
 * The part `update` of a started script engine.
 */
export const updatePart = (fault: ScriptFault | null, patch: Partial<UpdatePart> = {}): UpdatePart => ({
  begun: true,
  started: [],
  fault,
  missed: fault ? { live: [], changed: {}, reloaded: [], corrected: [] } : null,
  writes: [],
  version: 1,
  digest: '',
  reloadError: null,
  marks: [],
  taskResult: null,
  waiting: [],
  ...patch,
})

export const colorFault = (patch: Partial<ScriptFault> = {}): ScriptFault => ({
  script: 'Color',
  event: 'time/advance',
  entity: 'e_99969ed3-f499-4dbb-bf6d-958db4542884',
  component: 'c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94',
  message: 'boom',
  seq: 7,
  ...patch,
})
