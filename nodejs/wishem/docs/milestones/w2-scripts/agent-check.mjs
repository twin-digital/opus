// Shows the code checker of the agent: the check behind the agent tools checkScript and checkView.
// Usage, from the root of the repository, after the build: node nodejs/wishem/docs/milestones/w2-scripts/agent-check.mjs
import { readdirSync, readFileSync } from 'node:fs'
import { createCodeChecker } from '../../../agent/dist/index.js'

const product = new URL('../../../sample-product/', import.meta.url)
const definitions = readdirSync(new URL('model/definitions/', product)).map((file) =>
  JSON.parse(readFileSync(new URL(`model/definitions/${file}`, product), 'utf8')),
)
const COUNTER = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
const COUNT = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
const scriptSidecar = JSON.stringify({ componentType: COUNTER, props: { count: COUNT } })
const viewSidecar = (prop) => JSON.stringify({ kind: 'react', componentType: COUNTER, props: { [prop]: COUNT } })
const GEN = "import type { Handlers } from './Count.script.gen.js'\n"

const checker = createCodeChecker()
const show = async (label, kind, code, sidecar, folder) => {
  const result = await checker.checkCode(kind, 'Count', code, sidecar, definitions, { folder })
  console.log(`${label}: passes ${String(result.problems.length === 0)}`)
  for (const problem of result.problems) console.log(`  problem: ${problem.message}`)
}

try {
  const scripts = new URL('scripts/', product).pathname
  const views = new URL('views/react/', product).pathname
  const sample = readFileSync(new URL('scripts/Count.ts', product), 'utf8')
  await show('1. the script Count of the sample product', 'script', sample, scriptSidecar, scripts)
  await show(
    '2. a handler that returns a prop that the map does not hold',
    'script',
    "export default { 'time/advance': () => ({ total: 1 }) }\n",
    scriptSidecar,
    scripts,
  )
  await show(
    '3. a handler that returns the prop count',
    'script',
    `${GEN}export default { 'time/advance': () => ({ count: 1 }) } satisfies Handlers\n`,
    scriptSidecar,
    scripts,
  )
  await show(
    '4. the view Count of the sample product, with the prop name total in its sidecar',
    'view',
    readFileSync(new URL('views/react/Count.tsx', product), 'utf8').replaceAll('count', 'total'),
    viewSidecar('total'),
    views,
  )
} finally {
  await checker.close()
}
