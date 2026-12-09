import { valuesOf } from '@thrashplay/wishem-construct-manager/node'
import type { Model } from '@thrashplay/wishem-core'
import type { ReadGameArgs } from './schemas.js'
import type { ReadGameFault, ReadGameResult, ReadGameWaiting, Tool, ToolContext } from './types.js'

const CONSTRUCTS_PART = 'constructs'
const CANNOT_READ = 'This workbench cannot read the game.'
const ASK = 'Ask the designer to press Run, and then call readGame again.'

/**
 * The fields of the part `update` of `play` that the tool reads.
 */
interface UpdateState {
  fault: ReadGameFault | null
  waiting: readonly ReadGameWaiting[]
}

/**
 * The fields of the part `constructs` that the tool reads.
 */
interface ConstructsState {
  constructs: Readonly<Record<string, { status: string; message?: string }>>
}

const notLive = (context: ToolContext): string => {
  const entry = (context.port.read()[CONSTRUCTS_PART] as ConstructsState | undefined)?.constructs.play
  return entry?.status === 'failed' && entry.message ?
      `The game stopped with the error: ${entry.message.replace(/\.$/, '')}. ${ASK}`
    : `The game does not run. ${ASK}`
}

/**
 * Reads one state of the construct `play`, and sends no input.
 */
export const readGame: Tool<ReadGameArgs> = (context, { read }) => {
  if (context.game === undefined) {
    return Promise.resolve({ ok: false, text: CANNOT_READ })
  }
  const state = context.game.read()
  if (state === undefined) {
    return Promise.resolve({ ok: false, text: notLive(context) })
  }
  const model = state.store as Model
  const components = new Set(model.entities.flatMap((entity) => entity.components.map((component) => component.id)))
  const unknown = read.find((id) => !components.has(id))
  if (unknown !== undefined) {
    return Promise.resolve({ ok: false, text: `The game has no component of an entity with the ID ${unknown}.` })
  }
  const { ticks, now, running } = state.time as ReadGameResult['time']
  const { fault, waiting } = state.update as UpdateState
  const result: ReadGameResult = {
    construct: 'play',
    time: { ticks, now, running },
    values: valuesOf(model, read),
    fault:
      fault === null ? null : (
        {
          script: fault.script,
          event: fault.event,
          entity: fault.entity,
          component: fault.component,
          message: fault.message,
        }
      ),
    waiting: waiting.map(({ script, componentType, missing }) => ({
      script,
      componentType,
      missing: missing.map(({ prop, field }) => ({ prop, field })),
    })),
  }
  return Promise.resolve({ ok: true, value: { ...result } })
}
