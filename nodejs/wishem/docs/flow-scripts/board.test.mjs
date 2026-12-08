// Usage: node --test board.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readItems } from './board.mjs'

const node = (number, login, status) => ({
  id: `PVTI_${login}_${number}`,
  project: { number, owner: { login } },
  fieldValueByName: status === undefined ? null : { name: status },
})
const answer = (nodes) => JSON.stringify({ data: { repository: { issue: { projectItems: { nodes } } } } })

test('reads the project items of one issue with one GraphQL call', () => {
  const calls = []
  const items = readItems(11, (args) => {
    calls.push(args)
    return answer([node(6, 'twin-digital', 'Todo'), node(5, 'twin-digital')])
  })
  assert.deepEqual(items, [
    { id: 'PVTI_twin-digital_6', project: 6, status: 'Todo' },
    { id: 'PVTI_twin-digital_5', project: 5, status: undefined },
  ])
  assert.equal(calls.length, 1)
  assert.deepEqual(calls[0].slice(0, 2), ['api', 'graphql'])
  assert.ok(calls[0].includes('number=11'))
  assert.ok(calls[0].some((arg) => arg.includes('projectItems')))
})

test('drops the item of a project of another owner', () => {
  assert.deepEqual(
    readItems(11, () => answer([node(6, 'other', 'Todo')])),
    [],
  )
})

test('an issue that does not exist has no item', () => {
  const gh = () => {
    throw Object.assign(new Error('x'), { stderr: 'gh: Could not resolve to an Issue with the number of 11.' })
  }
  assert.deepEqual(readItems(11, gh), [])
})

test('another failure is an error', () => {
  const gh = () => {
    throw Object.assign(new Error('boom'), { stderr: 'HTTP 502' })
  }
  assert.throws(() => readItems(11, gh), /boom/)
})
