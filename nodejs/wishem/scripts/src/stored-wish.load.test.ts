// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { loadScriptSet } from './node.js'
import { wishCodeMark } from './stored-wish.js'

const COLOR = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const CODE = 'export default { start: () => ({ color: 1 }) }\n'

describe('the load of a sidecar with a stored wish', () => {
  let folder = ''

  const load = async (extra: Record<string, unknown>) => {
    writeFileSync(
      join(folder, 'Color.script.json'),
      JSON.stringify({ componentType: COLOR, props: { color: 'fld_c' }, ...extra }),
    )
    const set = await loadScriptSet(folder)
    return set.scripts.map(({ name, componentType, props, handlers }) => ({
      name,
      componentType,
      props,
      handlers: Object.keys(handlers),
    }))
  }

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-scripts-wish-'))
    writeFileSync(join(folder, 'Color.ts'), CODE)
  })

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
  })

  it('gives the same script with the keys wish and wishCode as with none', async () => {
    const plain = await load({})
    const wish = { text: 'Flicker.', by: 'designer' }
    const stored = await load({ wish, wishCode: wishCodeMark(wish.text, CODE) })
    expect(stored).toEqual(plain)
    expect(plain).toHaveLength(1)
  })

  it('does not fail for a stored wish that is not correct', async () => {
    const plain = await load({})
    expect(await load({ wish: { text: '', by: 'someone' }, wishCode: 7 })).toEqual(plain)
  })
})
