import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { GUIDE_FOLDER } from './guide.js'

let context = ''

beforeAll(async () => {
  const body = await readFile(join(GUIDE_FOLDER, 'script-api.md'), 'utf8')
  context = body.split(/^## /m).find((part) => part.startsWith('The context\n')) ?? ''
})

describe('the lookup assetComponent in the topic script-api', () => {
  it('names the lookup and says that fields holds the values by label', () => {
    expect(context).toContain('`assetComponent(asset, componentType)`')
    expect(context).toContain('`fields` holds the value of each field by its label.')
  })

  it('says when the lookup gives no value', () => {
    expect(context).toContain(
      'It gives `undefined` for an asset that does not exist, is disabled, has no enabled component of the type, or is in a different model.',
    )
  })

  it('counts six lookups, and limits the disabled results to the lookups of entities and components', () => {
    expect(context).toContain('and six lookups.')
    expect(context).toContain(
      '`entity`, `component`, `components`, and `entitiesWith` give disabled entities and disabled components with their flag `enabled`.',
    )
  })
})
