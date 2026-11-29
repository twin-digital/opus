import type { Hub } from '@thrashplay/wishem-hub'
import { UPDATE_ID, UPDATE_START } from './update.js'

export const SCRIPTS_ID = 'scripts'

export interface ScriptsPort {
  close(): void
}

/**
 * Attaches the input subsystem `scripts` to a running hub and sends `update/start`.
 * Throws when the hub is not running or has no update subsystem.
 */
export const attachScripts = (hub: Hub): ScriptsPort => {
  if (hub.status !== 'running') {
    throw new Error('The hub is not running.')
  }
  if (!(UPDATE_ID in hub.read())) {
    throw new Error(`The hub has no subsystem "${UPDATE_ID}".`)
  }
  const port = hub.attach({ id: SCRIPTS_ID, kind: 'input' })
  void port.submit({ type: UPDATE_START })
  return {
    close: () => {
      port.close()
    },
  }
}
