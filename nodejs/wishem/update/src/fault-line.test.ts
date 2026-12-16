import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createStore, type Model } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import { loadScriptSet } from '@thrashplay/wishem-scripts/node'
import { describe, expect, it } from 'vitest'
import type { UpdatePart } from './part.js'
import { UPDATE_ID, UPDATE_RESUME, UPDATE_SEND, UPDATE_START, createUpdate } from './update.js'

const BOMB = 'ct_11111111-1111-4111-8111-111111111111'
const E1 = 'e_11111111-1111-4111-8111-111111111111'
const C1 = 'c_11111111-1111-4111-8111-111111111111'

const model: Model = {
  assets: [],
  definitions: [{ id: BOMB, label: 'Bomb', fields: [] }],
  entities: [{ id: E1, enabled: true, components: [{ id: C1, type: BOMB, enabled: true, fields: {} }] }],
}

/**
 * Line 4 holds the throw of `boom`, line 7 holds the call of `help`.
 */
const BOMB_TS = [
  'import { fail } from "./helper.js"',
  'export default {',
  '  boom: () => {',
  '    throw new Error("boom")',
  '  },',
  '  help: () => {',
  '    fail()',
  '  },',
  '  text: () => {',
  '    throw "boom"',
  '  },',
  '  hidden: () => {',
  '    const error = new Error("main")',
  '    Object.defineProperty(error, "stack", {',
  '      get: () => {',
  '        throw new Error("stack")',
  '      },',
  '    })',
  '    throw error',
  '  },',
  '}',
  '',
].join('\n')

const HELPER_TS = [
  '// helper',
  '',
  '',
  '',
  '',
  'export const fail = () => {',
  '  throw new Error("helped")',
  '}',
  '',
].join('\n')

const withFolder = async (body: (folder: string) => Promise<void>) => {
  const folder = await mkdtemp(join(tmpdir(), 'wishem-fault-line-'))
  try {
    await writeFile(join(folder, 'Bomb.script.json'), JSON.stringify({ componentType: BOMB, props: {} }))
    await writeFile(join(folder, 'Bomb.ts'), BOMB_TS)
    await writeFile(join(folder, 'helper.ts'), HELPER_TS)
    await body(folder)
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
}

const open = async (folder: string) => {
  const set = await loadScriptSet(folder)
  const hub = createHub({ subsystems: [...createUpdate({ store: createStore({ model }), scripts: set.scripts })] })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  await input.submit({ type: UPDATE_START })
  return {
    fault: () => (hub.read()[UPDATE_ID] as UpdatePart).fault,
    send: (name: string) => input.submit({ type: UPDATE_SEND, payload: { component: C1, name } }),
    resume: () => input.submit({ type: UPDATE_RESUME }),
  }
}

describe('the line of a fault', () => {
  it('has the line of the throw, and of the call of a helper file', async () => {
    await withFolder(async (folder) => {
      const run = await open(folder)

      await run.send('boom')
      expect(run.fault()).toMatchObject({ script: 'Bomb', event: 'boom', message: 'boom', line: 4 })

      await run.resume()
      await run.send('help')
      expect(run.fault()).toMatchObject({ event: 'help', message: 'helped', line: 7 })
    })
  })

  it('has no line for a thrown text', async () => {
    await withFolder(async (folder) => {
      const run = await open(folder)

      await run.send('text')

      const fault = run.fault()
      expect(fault).toMatchObject({ message: 'boom' })
      expect(fault).not.toHaveProperty('line')
    })
  })

  it('has no line for an error whose stack getter throws', async () => {
    await withFolder(async (folder) => {
      const run = await open(folder)

      await run.send('hidden')

      const fault = run.fault()
      expect(fault).toMatchObject({ message: 'main' })
      expect(fault).not.toHaveProperty('line')
    })
  })
})
