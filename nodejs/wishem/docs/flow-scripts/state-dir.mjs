// The state folder of the flow: WISHEM_STATE_DIR, else /workspace/.agent/wishem.
import { existsSync } from 'node:fs'

export const DEFAULT_STATE_DIR = '/workspace/.agent/wishem'
export const STATE_DIR = process.env.WISHEM_STATE_DIR ?? DEFAULT_STATE_DIR

/** Exits 1 with one line when the state folder does not exist. */
export const requireStateDir = (name) => {
  if (existsSync(STATE_DIR)) return
  console.error(`${name}: the state folder ${STATE_DIR} does not exist`)
  process.exit(1)
}
