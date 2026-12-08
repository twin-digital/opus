// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
// The README example imports from '@thrashplay/wishem-scripts' and '@thrashplay/wishem-scripts/node'.
import {
  changedScripts,
  checkScripts,
  createLookups,
  createRandom,
  isCustomEventName,
  SEND_INPUT,
  type Script,
  type SendPayload,
} from './index.js'
import { loadScriptSet } from './node.js'

it('runs the example of the digests and loads of the README', async () => {
  // Vitest loads a folder with this name prefix with Node.js (`10-external-scripts.ts`).
  const folder = mkdtempSync(join(tmpdir(), 'wishem-scripts-load-'))
  try {
    writeFileSync(join(folder, 'Count.script.json'), JSON.stringify({ componentType: 'ct_1', props: { count: 'f' } }))
    writeFileSync(join(folder, 'Count.ts'), 'export default {}\n')
    const first = await loadScriptSet(folder)
    writeFileSync(join(folder, 'Count.ts'), 'export default { reload: () => undefined }\n')
    const second = await loadScriptSet(folder)
    expect(changedScripts(first, second)).toEqual(['Count'])
    expect(Object.keys(second.scripts[0].handlers)).toEqual(['reload'])
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})

const COUNTER = 'ct_11111111-1111-4111-8111-111111111111'
const COUNT = 'fld_11111111-1111-4111-8111-111111111111'

it('runs the example of the README', () => {
  const script: Script<{ count: number }> = {
    'time/advance': ({ count }, { random }) => ({ count: count + Math.floor(random() * 3) + 1 }),
  }

  const [loaded] = checkScripts([
    { name: 'Count', sidecar: { componentType: COUNTER, props: { count: COUNT } }, code: { default: script } },
  ])

  const model = {
    assets: [],
    definitions: [{ id: COUNTER, label: 'Counter', fields: [{ id: COUNT, label: 'count', type: 'number' as const }] }],
    entities: [
      {
        id: 'e_11111111-1111-4111-8111-111111111111',
        enabled: true,
        components: [
          { id: 'c_11111111-1111-4111-8111-111111111111', type: COUNTER, enabled: true, fields: { [COUNT]: 4 } },
        ],
      },
    ],
  }

  const lookups = createLookups(model, (type) => (type === loaded.componentType ? loaded.props : undefined))
  const component = lookups.component('c_11111111-1111-4111-8111-111111111111')
  const run = () =>
    loaded.handlers['time/advance'](component?.props ?? {}, {
      ...lookups,
      event: { type: 'time/advance', ms: 50, ticks: 1, now: 50 },
      self: { component: component?.id ?? '', entity: component?.entity ?? '', componentType: COUNTER },
      random: createRandom(1, 'c_11111111-1111-4111-8111-111111111111'),
      ref: () => undefined,
    })

  const result = run() as { count: number }
  expect(result.count).toBeGreaterThanOrEqual(5)
  expect(result.count).toBeLessThanOrEqual(7)
  expect(run()).toEqual(result)
})

it('runs the example of the custom names of the README', () => {
  const script: Script<{ title: string | undefined }, 'reset-title'> = {
    'reset-title': () => ({ title: 'Wishem' }),
  }

  expect(isCustomEventName('reset-title')).toBe(true)
  expect(SEND_INPUT).toBe('update/send')
  const payload: SendPayload = { component: 'c_1', name: 'reset-title' }

  const [loaded] = checkScripts([
    { name: 'AppBar', sidecar: { componentType: COUNTER, props: { title: COUNT } }, code: { default: script } },
  ])
  expect(Object.keys(loaded.handlers)).toEqual(['reset-title'])
  const lookups = createLookups({ assets: [], definitions: [], entities: [] }, () => undefined)
  const result = script[payload.name as 'reset-title']?.(
    { title: 'Other' },
    {
      ...lookups,
      event: { type: 'reset-title', values: {} },
      self: { component: 'c_1', entity: 'e_1', componentType: COUNTER },
      random: createRandom(1, 'c_1'),
      ref: () => undefined,
    },
  )
  expect(result).toEqual({ title: 'Wishem' })
})
