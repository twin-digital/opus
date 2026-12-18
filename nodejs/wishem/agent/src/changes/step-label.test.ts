import type { RecordedInput } from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import type { FoundStep } from './last-step.js'
import { createNames } from './step-label.js'

const PAGE = 'page-0123456789abcdef-input'
const WISH = 'wish-01234567-89ab-cdef-0123-456789abcdef'

let seq = 0
const recorded = (type: string, payload: unknown, source = PAGE): RecordedInput => {
  seq += 1
  return { seq, source, type, payload }
}
const stepOf = (type: string, payload: unknown, source = PAGE): FoundStep => {
  const entry = recorded(type, payload, source)
  return { kind: 'change', seq: entry.seq, first: entry.seq, source, inputs: [entry] }
}

const field = (id: string, label: string, type = 'number') => ({ id, label, type })
const definitions = [
  { id: 'type-pos', label: 'Position', fields: [field('f-x', 'x'), field('f-y', 'y')] },
  { id: 'type-name', label: 'Label', fields: [field('f-name', 'Name', 'string')] },
]
const component = (id: string, type: string, fields: Record<string, unknown> = {}) => ({
  id,
  type,
  enabled: true,
  fields,
})
const hero = {
  id: 'e-hero',
  enabled: true,
  components: [component('c-name', 'type-name', { 'f-name': 'Hero' }), component('c-pos', 'type-pos', { 'f-x': 10 })],
}
const rock = {
  id: 'a-rock',
  enabled: true,
  components: [component('c-aname', 'type-name', { 'f-name': 'Rock' })],
}
const model = { definitions, entities: [hero], assets: [rock] }

for (const part of ['store', 'product']) {
  const state = { [part]: model }
  const label = (type: string, payload: unknown, seen = true): string => {
    const names = createNames()
    if (seen) {
      names.see(state)
    }
    return names.labelOf(stepOf(`${part}/${type}`, payload), state)
  }
  const empty = { [part]: { definitions: [], entities: [], assets: [] } }
  const bare = (type: string, payload: unknown): string => {
    const names = createNames()
    return names.labelOf(stepOf(`${part}/${type}`, payload), empty)
  }

  describe(`labelOf of the part ${part}`, () => {
    it('labels a set and a clear of a field', () => {
      expect(label('set-field', { component: 'c-pos', field: 'f-x', value: 20 })).toBe('set x')
      expect(label('clear-field', { component: 'c-pos', field: 'f-y' })).toBe('clear y')
      expect(bare('set-field', { component: 'c-pos', field: 'f-x', value: 20 })).toBe('set a field')
      expect(bare('clear-field', { component: 'c-pos', field: 'f-x' })).toBe('clear a field')
    })

    it('labels a write of fields', () => {
      const one = { writes: [{ type: 'set-field', payload: { component: 'c-pos', field: 'f-x', value: 1 } }] }
      const two = {
        writes: [
          { type: 'set-field', payload: { component: 'c-pos', field: 'f-x', value: 1 } },
          { type: 'clear-field', payload: { component: 'c-pos', field: 'f-y' } },
        ],
      }
      expect(label('write-fields', one)).toBe('set x')
      expect(label('write-fields', two)).toBe('set 2 fields')
    })

    it('labels an added entity', () => {
      expect(label('add-entity', { entity: hero })).toBe('add Hero')
      expect(bare('add-entity', { entity: { id: 'e-1', components: [] } })).toBe('add an entity')
    })

    it('labels a removed entity with the name from before it', () => {
      const names = createNames()
      names.see({ [part]: model })
      expect(names.labelOf(stepOf(`${part}/remove-entity`, { entity: 'e-hero' }), empty)).toBe('remove Hero')
    })

    it('labels a removal with no earlier state with the noun', () => {
      expect(bare('remove-entity', { entity: 'e-hero' })).toBe('remove an entity')
      expect(bare('remove-asset', { asset: 'a-rock' })).toBe('remove an asset')
    })

    it('labels a rename', () => {
      expect(label('set-entity-name', { entity: 'e-hero', name: 'Knight' })).toBe('rename Knight')
      expect(label('set-asset-name', { asset: 'a-rock', name: 'Stone' })).toBe('rename Stone')
    })

    it('labels a switch of an entity, a component, and an asset', () => {
      expect(label('set-entity-enabled', { entity: 'e-hero', enabled: false })).toBe('turn off Hero')
      expect(label('set-entity-enabled', { entity: 'e-hero', enabled: true })).toBe('turn on Hero')
      expect(label('set-component-enabled', { component: 'c-pos', enabled: false })).toBe('turn off Hero')
      expect(label('set-asset-enabled', { asset: 'a-rock', enabled: true })).toBe('turn on Rock')
      expect(bare('set-entity-enabled', { entity: 'e-hero', enabled: true })).toBe('turn on an entity')
      expect(bare('set-component-enabled', { component: 'c-pos', enabled: false })).toBe('turn off a component')
      expect(bare('set-asset-enabled', { asset: 'a-rock', enabled: false })).toBe('turn off an asset')
    })

    it('labels a change of a reference', () => {
      const payload = { component: 'c-pos', field: 'f-x', reference: 'e-hero' }
      expect(label('add-reference', payload)).toBe('change x')
      expect(label('remove-reference', payload)).toBe('change x')
      expect(bare('add-reference', payload)).toBe('change a field')
    })

    it('labels an added asset and a removed asset', () => {
      expect(label('add-asset', { asset: rock })).toBe('add Rock')
      expect(bare('add-asset', { asset: { id: 'a-1', components: [] } })).toBe('add an asset')
      expect(label('remove-asset', { asset: 'a-rock' })).toBe('remove Rock')
    })

    it('labels a component that is added or removed', () => {
      expect(label('add-component', { entity: 'e-hero', component: component('c-new', 'type-pos') })).toBe(
        'add Position',
      )
      expect(label('remove-component', { component: 'c-pos' })).toBe('remove Position')
      expect(bare('add-component', { entity: 'e-hero', component: component('c-new', 'type-pos') })).toBe(
        'add a component',
      )
      expect(bare('remove-component', { component: 'c-pos' })).toBe('remove a component')
    })

    it('labels a change of a type', () => {
      expect(label('add-component-type', { componentType: { id: 't', label: 'Health', fields: [] } })).toBe(
        'add type Health',
      )
      expect(label('remove-component-type', { componentType: 'type-pos' })).toBe('remove type Position')
      expect(label('set-component-type-label', { componentType: 'type-pos', label: 'Place' })).toBe('rename type Place')
      expect(bare('remove-component-type', { componentType: 'type-pos' })).toBe('remove a type')
    })

    it('labels a change of a field definition', () => {
      expect(label('add-field', { componentType: 'type-pos', field: field('f-z', 'z') })).toBe('add field z')
      expect(label('remove-field', { componentType: 'type-pos', field: 'f-y' })).toBe('remove field y')
      expect(label('set-field-label', { componentType: 'type-pos', field: 'f-y', label: 'depth' })).toBe(
        'rename field depth',
      )
      expect(bare('remove-field', { componentType: 'type-pos', field: 'f-y' })).toBe('remove a field')
    })

    it('labels a replace of the model and of the types', () => {
      expect(label('replace-model', { model })).toBe('edit the model')
      expect(label('replace-definitions', { definitions })).toBe('edit the types')
    })
  })
}

describe('labelOf: the names that it keeps', () => {
  it('keeps the name of a removed entity over a later state', () => {
    const names = createNames()
    names.see({ store: model })
    names.see({ store: { ...model, entities: [] } })
    expect(
      names.labelOf(stepOf('store/remove-entity', { entity: 'e-hero' }), { store: { ...model, entities: [] } }),
    ).toBe('remove Hero')
  })

  it('reads the names from the state of the label', () => {
    const names = createNames()
    expect(
      names.labelOf(stepOf('store/set-entity-enabled', { entity: 'e-hero', enabled: true }), { store: model }),
    ).toBe('turn on Hero')
  })

  it('cuts a name of 30 characters at 24 characters', () => {
    const long = 'abcdefghijklmnopqrstuvwxyz0123'
    const names = createNames()
    const label = names.labelOf(stepOf('store/set-entity-name', { entity: 'e-hero', name: long }), { store: model })
    expect(label).toBe('rename abcdefghijklmnopqrstuvw…')
    expect(label.slice('rename '.length)).toHaveLength(24)
  })

  it('keeps a name of 24 characters whole', () => {
    const name = 'abcdefghijklmnopqrstuvwx'
    const names = createNames()
    expect(names.labelOf(stepOf('store/set-entity-name', { entity: 'e-hero', name }), { store: model })).toBe(
      `rename ${name}`,
    )
  })

  it('keeps the names of the two parts apart', () => {
    const names = createNames()
    names.see({ store: model })
    expect(names.labelOf(stepOf('product/remove-entity', { entity: 'e-hero' }), {})).toBe('remove an entity')
  })

  it('does not fail on a state with no model', () => {
    const names = createNames()
    names.see({ store: 'x', product: null })
    expect(names.labelOf(stepOf('store/set-field', { component: 'c', field: 'f', value: 1 }), {})).toBe('set a field')
  })
})

describe('labelOf: code', () => {
  const names = createNames()
  const code = (type: string, files: Record<string, string | null>, source = PAGE): string =>
    names.labelOf(stepOf(type, { files }, source), {})

  it('labels a save of one file', () => {
    expect(code('code/set-files', { 'a.ts': 'x' })).toBe('save a.ts')
    expect(code('product-code/set-files', { 'scripts/B.ts': 'x' })).toBe('save scripts/B.ts')
  })

  it('labels a removal of one file', () => {
    expect(code('product-code/set-files', { 'a.ts': null })).toBe('remove a.ts')
  })

  it('labels a save of more files', () => {
    expect(code('code/set-files', { 'a.ts': 'x', 'b.ts': 'y', 'c.ts': null })).toBe('save 3 files')
  })

  it('labels a new script with the first path of a script', () => {
    const files = { 'scripts/Player.script.json': '{}', 'scripts/Player.ts': 'x' }
    expect(code('product-code/set-files', files, 'code-new')).toBe('new scripts/Player.ts')
    expect(code('product-code/set-files', { 'v/View.tsx': 'x', 'v/View.view.json': '{}' }, 'code-new')).toBe(
      'new v/View.tsx',
    )
  })
})

describe('labelOf: a group and a wish', () => {
  const names = createNames()

  it('labels a group with its label', () => {
    const first = recorded('store/set-field', { component: 'c-pos', field: 'f-x', value: 1 })
    const second = recorded('store/add-entity', { entity: hero })
    const step: FoundStep = {
      kind: 'change',
      seq: second.seq,
      first: first.seq,
      source: PAGE,
      inputs: [first, second],
      group: 'Add the hero',
    }
    expect(names.labelOf(step, { store: model })).toBe('Add the hero')
  })

  it('labels a group with no label with its first change input', () => {
    const stop = recorded('constructs/stop', null)
    const first = recorded('store/add-entity', { entity: hero })
    const second = recorded('store/set-field', { component: 'c-pos', field: 'f-x', value: 1 })
    const step: FoundStep = {
      kind: 'change',
      seq: second.seq,
      first: stop.seq,
      source: PAGE,
      inputs: [stop, first, second],
    }
    expect(names.labelOf(step, { store: model })).toBe('add Hero')
  })

  it('labels a wish with its text', () => {
    const step: FoundStep = { kind: 'wish', seq: 9, first: 5, source: WISH, wish: WISH }
    const state = { agent: { wishes: [{ wish: WISH, text: 'make the hero jump' }] } }
    expect(names.labelOf(step, state)).toBe('wish "make the hero jump"')
  })

  it('cuts the text of a wish at 24 characters', () => {
    const step: FoundStep = { kind: 'wish', seq: 9, first: 5, source: WISH, wish: WISH }
    const state = { agent: { wishes: [{ wish: WISH, text: 'make the hero jump over the big rock' }] } }
    expect(names.labelOf(step, state)).toBe('wish "make the hero jump over…"')
  })

  it('gives the noun for a wish that the part does not hold', () => {
    const step: FoundStep = { kind: 'wish', seq: 9, first: 5, source: WISH, wish: WISH }
    expect(names.labelOf(step, {})).toBe('wish')
  })
})
