import { expect, it } from 'vitest'
// The README example imports from '@thrashplay/wishem-scripts'.
import { checkScripts, createLookups, createRandom, type Script } from './index.js'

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
    })

  const result = run() as { count: number }
  expect(result.count).toBeGreaterThanOrEqual(5)
  expect(result.count).toBeLessThanOrEqual(7)
  expect(run()).toEqual(result)
})
