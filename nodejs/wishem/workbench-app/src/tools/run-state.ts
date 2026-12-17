import type { TimePart } from '@thrashplay/wishem-clock'
import type { ConstructEntry } from '@thrashplay/wishem-construct-manager'
import type { RunControl, RunState } from '../components/run-bar-types.js'

export interface RunStateArgs {
  entry?: ConstructEntry
  /**
   * The part `time` of the stage link.
   */
  time?: TimePart
  /**
   * True when the page has an input port.
   */
  canSend: boolean
  /**
   * True while the part `update` of the stage link holds a fault.
   */
  fault?: boolean
  /**
   * True while the product model is not correct: no `run` in `enabled`, and `reason` is set.
   */
  held?: boolean
}

export const HELD_RUN_REASON = 'Run is not available: the model of the product on the disk is not correct.'

const statusOf = (entry: ConstructEntry | undefined): RunState['status'] => {
  if (!entry) {
    return 'Stopped'
  }
  if (entry.status === 'failed') {
    return 'Failed'
  }
  if (entry.want === 'stopped' || entry.status === 'stopped') {
    return 'Stopped'
  }
  if (entry.status === 'pending') {
    return 'Starting'
  }
  return entry.time === 'paused' ? 'Paused' : 'Running'
}

/**
 * The status, the enabled controls, and the readout of the run controls.
 */
export const runState = ({ entry, time, canSend, fault = false, held = false }: RunStateArgs): RunState => {
  const status = statusOf(entry)
  const enabled = new Set<RunControl>()
  if (canSend) {
    if (status === 'Stopped' || status === 'Failed') {
      if (!held) {
        enabled.add('run')
      }
    } else {
      enabled.add('stop')
    }
    if (status === 'Running') {
      enabled.add('pause')
    }
    if (status === 'Paused') {
      enabled.add('resume')
      if (time) {
        if (!fault) {
          enabled.add('step')
        }
        if (time.ticks > 0) {
          enabled.add('back')
        }
      }
    }
  }
  const state: RunState = { status, enabled }
  if (status === 'Failed' && entry?.message !== undefined) {
    state.message = entry.message
  }
  if (held) {
    state.reason = HELD_RUN_REASON
  }
  if (time) {
    state.readout = { ticks: time.ticks, seconds: (time.now / 1000).toFixed(2) }
  }
  return state
}
