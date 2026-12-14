// Usage: node board.mjs <item id>=<todo|progress|blocked|done> ...
// The item id is the number ID or the node ID (`PVTI_...`). The status update is a REST call.
import { isMain } from './main-guard.mjs'
import { execGh } from './rate-limit.mjs'

const options = { todo: 'd9fe5c0f', progress: 'f04b0216', blocked: '6e1cb228', done: 'f27ade21' }

const ITEMS_QUERY = `query=query($number: Int!) { repository(owner: "twin-digital", name: "opus") { issue(number: $number) {
  projectItems(first: 20) { nodes { id
    project { number owner { ... on Organization { login } } }
    fieldValueByName(name: "Status") { ... on ProjectV2ItemFieldSingleSelectValue { name } }
  } }
} } }`

/**
 * Returns the items `{ id, project, status }` of one issue in the projects of `twin-digital`.
 * `gh(args)` returns the output of one call. An issue that does not exist has no item.
 */
export const readItems = (number, gh) => {
  let answer
  try {
    answer = JSON.parse(gh(['api', 'graphql', '-f', ITEMS_QUERY, '-F', `number=${number}`]))
  } catch (error) {
    if (/Could not resolve to an Issue/.test(String(error.stderr ?? error.message))) return []
    throw error
  }
  return answer.data.repository.issue.projectItems.nodes
    .filter((node) => node.project.owner.login === 'twin-digital')
    .map((node) => ({ id: node.id, project: node.project.number, status: node.fieldValueByName?.name }))
}

const ITEMS = 'orgs/twin-digital/projectsV2/6/items'
const STATUS_FIELD = 451429469

const gh = (args, input) =>
  execGh(args, {
    env: { ...process.env, GH_ORG: 'twin-digital' },
    encoding: 'utf8',
    input,
    stdio: ['pipe', 'pipe', 'pipe'],
  })

// The REST update takes the number ID only.
const itemNumber = (id) => {
  if (/^\d+$/.test(id)) return Number(id)
  if (!/^PVTI_[\w-]+$/.test(id)) throw new Error(`not an item ID: ${id}`)
  const found = gh([
    'api',
    '--paginate',
    '-X',
    'GET',
    `${ITEMS}?per_page=100`,
    '--jq',
    `.[] | select(.node_id == "${id}") | .id`,
  ]).trim()
  if (!found) throw new Error(`the project has no item ${id}`)
  return Number(found)
}

/** Sets the status of one item of the project with REST. `id` is the number ID or the node ID (`PVTI_...`). */
export const setStatus = (id, status) => {
  if (!Object.hasOwn(options, status)) throw new Error(`unknown status: ${status}`)
  gh(
    ['api', '--method', 'PATCH', `${ITEMS}/${itemNumber(id)}`, '--input', '-'],
    JSON.stringify({ fields: [{ id: STATUS_FIELD, value: options[status] }] }),
  )
}

if (isMain(import.meta.url)) {
  for (const pair of process.argv.slice(2)) {
    const [id, status] = pair.split('=')
    setStatus(id, status)
    console.log(`${id} ${status}`)
  }
}
