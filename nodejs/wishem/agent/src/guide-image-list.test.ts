import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { GUIDE_FOLDER } from './guide.js'

let section = ''

beforeAll(async () => {
  const body = await readFile(join(GUIDE_FOLDER, 'model-contract.md'), 'utf8')
  section = body.split(/^## /m).find((part) => part.startsWith('The image-list field\n')) ?? ''
})

const itemOf = (key: string) => section.split('\n').find((line) => line.startsWith(`- \`${key}\` (`)) ?? ''

describe('the section of model-contract on the image-list field', () => {
  it('gives image as a required hash of an image with an entry in the byte index', () => {
    expect(itemOf('image')).toContain('(required)')
    expect(itemOf('image')).toContain('content hash')
    expect(itemOf('image')).toContain('byte index')
    expect(itemOf('image')).toContain('`image/*`')
  })

  it('gives candidate as an optional asset of the same model whose use stops removeAsset', () => {
    expect(itemOf('candidate')).toContain('(optional)')
    expect(itemOf('candidate')).toContain('asset of the same model')
    expect(itemOf('candidate')).toContain('refuses `removeAsset`')
  })

  it('gives notes as a required object that can be empty, with the types of its values', () => {
    expect(itemOf('notes')).toContain('(required)')
    expect(itemOf('notes')).toContain('`{}` is correct')
    expect(itemOf('notes')).toContain('a string, a number, or a boolean')
  })

  it('says that the list can be empty, that an item can repeat, and that the field has no accept or requires', () => {
    expect(section).toContain('A value of `[]` is correct.')
    expect(section).toContain('An item can repeat.')
    expect(section).toContain('The field has no `accept` and no `requires`.')
  })
})
