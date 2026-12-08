import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { examples, malformedPatches, patchExamples } from '@thrashplay/wishem-hub/link/examples'

const fixtures = join(dirname(fileURLToPath(import.meta.url)), '..', 'godot', 'tests', 'fixtures')
const read = (name: string): unknown => JSON.parse(readFileSync(join(fixtures, name), 'utf8'))

describe('the fixture of the link examples', () => {
  it('is equal to the examples of the hub', () => {
    expect(read('link-examples.json')).toEqual(examples)
  })

  it('holds the patch examples of the hub in the order of their keys', () => {
    // The JSON text also compares the order of the keys.
    expect(JSON.stringify(read('patch-examples.json'))).toBe(JSON.stringify({ patchExamples, malformedPatches }))
  })
})
