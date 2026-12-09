// Adds one entity with an empty Sprite component to a model folder.
// Usage: node add-sprite.mjs <model folder>
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const file = join(process.argv[2], 'state.json')
const state = JSON.parse(readFileSync(file, 'utf8'))
state.entities.push({
  id: 'e_0a55e750-0000-4000-8000-000000000001',
  enabled: true,
  components: [
    {
      id: 'c_0a55e750-0000-4000-8000-000000000002',
      type: 'ct_c3a7dd89-41cb-4497-bd4f-d1ccb03bdc93',
      enabled: true,
      fields: {},
    },
  ],
})
writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`)
console.log('added an entity with a Sprite component')
