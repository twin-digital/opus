// Usage: node board-add.mjs <issue number>
// Adds an issue of twin-digital/opus to the project "Wishem" with one REST call and prints the ID of the item.
// `board.mjs` takes that ID. Exit code 1: the call failed. 2: wrong arguments.
import { isMain } from './main-guard.mjs'
import { execGh } from './rate-limit.mjs'

/** Adds the issue and returns the ID of the item. `gh(args)` returns the output of one call. */
export const addItem = (number, gh) =>
  gh([
    'api',
    '--method',
    'POST',
    'orgs/twin-digital/projectsV2/6/items',
    '-f',
    'type=Issue',
    '-f',
    'owner=twin-digital',
    '-f',
    'repo=opus',
    '-F',
    `number=${number}`,
    '--jq',
    '.node_id',
  ]).trim()

if (isMain(import.meta.url)) {
  const [number, ...rest] = process.argv.slice(2)
  if (!/^\d+$/.test(number ?? '') || rest.length > 0) {
    console.error('usage: node board-add.mjs <issue number>')
    process.exit(2)
  }
  try {
    const env = { ...process.env, GH_ORG: 'twin-digital' }
    console.log(addItem(number, (args) => execGh(args, { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })))
  } catch (error) {
    console.error(`board-add: ${String(error.stderr || error.message).trim()}`)
    process.exit(1)
  }
}
