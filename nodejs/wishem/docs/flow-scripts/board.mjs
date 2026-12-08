// Usage: node board.mjs <item id>=<todo|progress|blocked|done> ...
import { pathToFileURL } from 'node:url'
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

/** Sets the status of one item of the project. */
export const setStatus = (id, status) => {
  execGh(
    [
      'project',
      'item-edit',
      '--project-id',
      'PVT_kwDOBTuvM84Bte_U',
      '--id',
      id,
      '--field-id',
      'PVTSSF_lADOBTuvM84Bte_UzhroRF0',
      '--single-select-option-id',
      options[status],
    ],
    { env: { ...process.env, GH_ORG: 'twin-digital' }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  )
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const pair of process.argv.slice(2)) {
    const [id, status] = pair.split('=')
    setStatus(id, status)
    console.log(`${id} ${status}`)
  }
}
