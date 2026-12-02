// Shows the order and the flag enabled of entities and components, with the script Rank.
// Usage, from the root of the repository, after the build: node nodejs/wishem/docs/milestones/w2-scripts/order-enabled.mjs
import { createStore, storeInputs } from '../../../core/dist/index.js'
import { createHub } from '../../../hub/dist/index.js'
import { createTime, timeInputs } from '../../../clock/dist/index.js'
import { attachScripts, createUpdate } from '../../../update/dist/index.js'
import { loadScripts } from '../../../scripts/dist/node.js'

const RANK = 'ct_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const RANK_FIELD = 'fld_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const NAME_FIELD = 'fld_cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const definitions = [
  {
    id: RANK,
    label: 'Rank',
    fields: [
      { id: RANK_FIELD, label: 'rank', type: 'number' },
      { id: NAME_FIELD, label: 'name', type: 'string' },
    ],
  },
]
const component = (letter, enabled = true) => ({
  id: `c_${letter.repeat(8)}-${letter.repeat(4)}-4${letter.repeat(3)}-8${letter.repeat(3)}-${letter.repeat(12)}`,
  type: RANK,
  enabled,
  fields: { [NAME_FIELD]: letter.toUpperCase() },
})
const entity = (letter, components, enabled = true) => ({
  id: `e_${letter.repeat(8)}-${letter.repeat(4)}-4${letter.repeat(3)}-8${letter.repeat(3)}-${letter.repeat(12)}`,
  enabled,
  components,
})
const scripts = await loadScripts(new URL('./rank-scripts', import.meta.url).pathname)
const inputs = storeInputs('store')

// Runs one tick and prints the rank of each component, in the order of the model.
const run = async (title, entities, before = []) => {
  const hub = createHub({
    subsystems: [createTime(), ...createUpdate({ store: createStore({ model: { definitions, entities } }), scripts })],
  })
  hub.start()
  attachScripts(hub)
  const port = hub.attach({ id: 'controls', kind: 'input' })
  for (const input of before) await port.submit(input)
  await port.submit(timeInputs.advance(50))
  const text = hub
    .read()
    .store.entities.flatMap((owner) => owner.components)
    .map((part) => `${part.fields[NAME_FIELD]}=${part.fields[RANK_FIELD] ?? '-'}`)
  console.log(`${title}: ${text.join(' ')}`)
}

const [a, b, c] = [component('a'), component('b'), component('c')]
const [e1, e2] = [entity('1', [a, b]), entity('2', [c])]
await run('1. order A, B, C', [e1, e2])
await run('2. entity 2 first', [e2, e1])
await run('3. component B first', [entity('1', [b, a]), e2])
await run('4. component B disabled', [e1, e2], [inputs.setComponentEnabled({ component: b.id, enabled: false })])
await run('5. entity 1 disabled', [e1, e2], [inputs.setEntityEnabled({ entity: e1.id, enabled: false })])
