import { vi } from 'vitest'
import { execFileSync } from 'node:child_process'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Model } from '@thrashplay/wishem-core'
import type { RecordedInput } from '@thrashplay/wishem-hub'
import type { UpdatePart } from '@thrashplay/wishem-update'

export const WIDGET = 'ct_11111111-1111-4111-8111-111111111111'
export const TITLE = 'fld_11111111-1111-4111-8111-111111111111'
export const COUNT = 'fld_22222222-2222-4222-8222-222222222222'
export const E1 = 'e_11111111-1111-4111-8111-111111111111'
export const C1 = 'c_11111111-1111-4111-8111-111111111111'

export const MODEL: Model = {
  assets: [],
  definitions: [
    {
      id: WIDGET,
      label: 'Widget',
      fields: [
        { id: TITLE, label: 'title', type: 'string' },
        { id: COUNT, label: 'count', type: 'number' },
      ],
    },
  ],
  entities: [
    {
      id: E1,
      enabled: true,
      components: [{ id: C1, type: WIDGET, enabled: true, fields: { [TITLE]: 'A', [COUNT]: 0 } }],
    },
  ],
}

export const SIDECAR = JSON.stringify({ componentType: WIDGET, props: { title: TITLE, count: COUNT } })

/**
 * The handlers of the test script.
 */
export const HANDLERS = `
console.log('pid ' + process.pid)
console.log('hello')
export default {
  start: () => {
    console.log('pid ' + process.pid)
    console.log('hello')
  },
  changed: () => ({ count: 7 }),
  reset: () => ({ title: 'reset' }),
  move: (_props, { event }) => ({
    count: event.values.x,
    title: String(Object.getPrototypeOf(event.values) === null),
  }),
  boom: () => {
    throw new Error('boom')
  },
  hang: () => {
    for (;;) {
      // Blocks the process.
    }
  },
  hold: () => {
    process.stdout.write('HANDLING\\n')
    for (;;) {
      // Blocks the process.
    }
  },
  quit: () => {
    process.exit(3)
  },
}
`

/**
 * Writes a scripts folder with the script `Widget` in a new temporary folder.
 */
export const makeScripts = async (code = HANDLERS, sidecar = SIDECAR): Promise<string> => {
  const folder = await mkdtemp(join(tmpdir(), 'wishem-script-host-'))
  await writeFile(join(folder, 'Widget.script.json'), sidecar)
  await writeFile(join(folder, 'Widget.ts'), code)
  return folder
}

let seq = 0
export const input = (type: string, payload: unknown = null): RecordedInput => ({
  seq: ++seq,
  source: 'test',
  type,
  payload,
})

export const send = (name: string, values?: Record<string, string | number | boolean>): RecordedInput =>
  input('update/send', { component: C1, name, ...(values === undefined ? {} : { values }) })

export const context = (store: Model = MODEL) => ({ read: () => ({ store }) })

/**
 * The process IDs of the processes whose command line holds `text`.
 */
export const processesOf = (text: string): number[] => {
  try {
    return execFileSync('pgrep', ['-f', text], { encoding: 'utf8' }).split('\n').filter(Boolean).map(Number)
  } catch {
    return []
  }
}

/**
 * Waits at most `limitMs` until no process holds `text` in its command line.
 */
export const untilNone = async (text: string, limitMs: number): Promise<number[]> => {
  let found = processesOf(text)
  // The assertion of the result reports a passed time limit.
  await vi
    .waitFor(
      () => {
        found = processesOf(text)
        if (found.length > 0) {
          throw new Error('not yet')
        }
      },
      { timeout: limitMs, interval: 100 },
    )
    .catch(() => undefined)
  return found
}

export const partOf = (value: UpdatePart): UpdatePart => value
