import { createStore, storeInputs } from '@thrashplay/wishem-core'
import type { Model } from '@thrashplay/wishem-core'
import { createHub, type Hub, type Port } from '@thrashplay/wishem-hub'
import type { Action, SessionLog } from '@thrashplay/wishem-host-nodejs/session-log'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { attachSessionLog } from './attach.ts'
import type { SourceRoles } from './classify.ts'

const CT = 'ct_00000000-0000-4000-8000-000000000001'
const FIELD = 'fld_00000000-0000-4000-8000-000000000001'
const PAGE = 'page-0123456789abcdef-input'
const BAD = 'page-fedcba9876543210-input'
const asset = (n: number) => ({
  id: `a_00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  components: [
    {
      id: `c_00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
      type: CT,
      fields: { [FIELD]: `text ${String(n)}` },
    },
  ],
})
const first: Model = {
  definitions: [{ id: CT, label: 'Plain', fields: [{ id: FIELD, label: 'Note', type: 'string' }] }],
  entities: [],
  assets: [],
}

const roles: SourceRoles = {
  isPage: (source) => {
    if (source === BAD) {
      throw new Error('strange source')
    }
    return source === PAGE
  },
  isProductStorage: () => false,
  isAgent: () => false,
}

const collector = (): SessionLog & { lines: Action[] } => {
  const lines: Action[] = []
  return {
    id: 'session',
    file: 'session.jsonl',
    lines,
    append: (action) => {
      lines.push(action)
    },
    actions: () => lines,
  }
}

describe('attachSessionLog', () => {
  let hub: Hub
  let observer: Port
  let page: Port
  let bad: Port
  let log: ReturnType<typeof collector>
  let printed: string[]
  const product = storeInputs('product')

  beforeEach(() => {
    hub = createHub({
      subsystems: [createStore({ id: 'store', model: first }), createStore({ id: 'product', model: first })],
    })
    hub.start()
    observer = hub.attach({ id: 'session-log', kind: 'output' })
    page = hub.attach({ id: PAGE, kind: 'input' })
    bad = hub.attach({ id: BAD, kind: 'input' })
    log = collector()
    printed = []
  })

  afterEach(() => {
    hub.stop()
  })

  const attach = () =>
    attachSessionLog(observer, log, roles, (line) => {
      printed.push(line)
    })

  it('gives the lines of each applied input', async () => {
    attach()
    const sent = await page.submit(product.addAsset(asset(1)))
    expect(sent).toMatchObject({ ok: true })
    expect(log.lines).toEqual([{ kind: 'import', seq: 1, asset: asset(1).id }])
  })

  it('takes the state before from the state after the last event', async () => {
    attach()
    await page.submit(product.addAsset(asset(1)))
    await page.submit(product.addAsset(asset(2)))
    expect(log.lines).toEqual([
      { kind: 'import', seq: 1, asset: asset(1).id },
      { kind: 'import', seq: 2, asset: asset(2).id },
    ])
  })

  it('prints a line for a classifier throw and goes on with the next input', async () => {
    attach()
    await bad.submit(product.addAsset(asset(1)))
    await page.submit(product.addAsset(asset(2)))
    expect(printed).toEqual(['wishem: the session log skipped the input 1 (strange source)'])
    expect(log.lines).toEqual([{ kind: 'import', seq: 2, asset: asset(2).id }])
  })

  it('writes no line after the unsubscribe', async () => {
    const stop = attach()
    await page.submit(product.addAsset(asset(1)))
    stop()
    await page.submit(product.addAsset(asset(2)))
    expect(log.lines).toEqual([{ kind: 'import', seq: 1, asset: asset(1).id }])
  })
})
