// @vitest-environment node
/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { builtInDefinitions } from './definitions.js'

const repository = join(import.meta.dirname, '..', '..', '..', '..')
const definitions = join(import.meta.dirname, '..', '..', 'workbench', 'model', 'definitions')

describe('the workbench model of the repository', () => {
  it.each(builtInDefinitions)('holds the definition file of the type $label', (definition) => {
    const file = join(definitions, `${definition.id}.json`)
    const path = relative(repository, file)
    expect(JSON.parse(readFileSync(file, 'utf8')), path).toEqual(definition)
  })
})
