import { describe, expect, it } from 'vitest'
import { validateModel } from '@thrashplay/wishem-core'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { modelFolder } from './index.js'

describe('the base workbench model', () => {
  it('is a correct model with one AppBar entity and the types of Wishem', async () => {
    const folder = await readModelFolder(modelFolder)
    expect(folder.problems).toEqual([])

    const result = validateModel(folder.data)
    if (!result.ok) {
      expect.fail(JSON.stringify(result.problems))
    }

    expect(result.warnings).toEqual([])
    expect(result.model.definitions.map((definition) => definition.label)).toEqual([
      'AppBar',
      'Services',
      'Pipeline',
      'Generate',
      'Asset',
      'File',
    ])
    const type = result.model.definitions.find((definition) => definition.label === 'AppBar')!
    expect(type.fields).toHaveLength(2)
    expect(type.fields[0]).toMatchObject({ label: 'title', type: 'string' })
    expect(type.fields[1]).toEqual({ id: 'fld_9c4e7a21-5b36-4f08-a1d2-3e8b6c0f7d45', label: 'renames', type: 'number' })

    expect(result.model.entities).toHaveLength(1)
    expect(result.model.entities[0].enabled).toBe(true)
    expect(result.model.entities[0].components.map((component) => component.type)).toEqual([type.id])
    expect(result.model.entities[0].components[0].id).toBe('c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05')
    expect(result.model.entities[0].components[0].enabled).toBe(true)
  })

  it('gives the app bar the title Wishem', async () => {
    const folder = await readModelFolder(modelFolder)
    const result = validateModel(folder.data)
    if (!result.ok) {
      expect.fail(JSON.stringify(result.problems))
    }

    const type = result.model.definitions.find((definition) => definition.label === 'AppBar')!
    const title = type.fields[0]
    expect(result.model.entities[0].components[0].fields).toEqual({ [title.id]: 'Wishem' })
  })

  it('gives the field renames no value', async () => {
    const folder = await readModelFolder(modelFolder)
    const result = validateModel(folder.data)
    if (!result.ok) {
      expect.fail(JSON.stringify(result.problems))
    }

    const fields = result.model.entities[0].components[0].fields
    expect(Object.keys(fields)).toEqual(['fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'])
  })
})
