// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { readGuideTopic } from '@thrashplay/wishem-agent'
import { describe, expect, it } from 'vitest'
import type { WishBoxScripts } from '../tests/wish-box-agent.js'

const wishes = join(import.meta.dirname, '..', 'tests', 'fixtures', 'task-wish', 'wishes.json')

describe('the fixture task-wish', () => {
  it('writes the example of the topic tasks as its script', async () => {
    const examples = [...(await readGuideTopic('tasks')).matchAll(/^```ts\n([\s\S]*?)^```$/gm)].map((match) => match[1])
    const scripts = JSON.parse(readFileSync(wishes, 'utf8')) as WishBoxScripts
    const written = scripts['make a picture maker'].calls.filter((call) => call.tool === 'writeScript')

    expect(examples).toHaveLength(1)
    expect(written.map((call) => call.arguments.code)).toEqual(examples)
  })
})
