import { describe, expect, it } from 'vitest'
import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { codeName, nameInUse, missingProps } from './new-code.js'

describe('codeName', () => {
  it.each([
    ['Health bar', 'HealthBar'],
    ['x', 'X'],
    ['hp-max 2', 'HpMax2'],
    ['  Player  ', 'Player'],
    ['a1', 'A1'],
  ])('makes %s into %s', (label, name) => {
    expect(codeName(label)).toBe(name)
  })

  it.each(['123', '!!', '', '1st place'])('gives no name for %s', (label) => {
    expect(codeName(label)).toBeUndefined()
  })
})

describe('nameInUse', () => {
  const code = {
    'scripts/HealthBar.ts': '',
    'scripts/Other.script.json': '{}',
    'scripts/sub/Deep.ts': '',
    'views/Player.tsx': '',
  }

  it('is true for a file with the name in any case', () => {
    expect(nameInUse(code, 'scripts', 'healthbar')).toBe(true)
    expect(nameInUse(code, 'scripts', 'HEALTHBAR')).toBe(true)
  })

  it('is true for any suffix', () => {
    expect(nameInUse(code, 'scripts', 'Other')).toBe(true)
  })

  it('looks only at files directly in the folder', () => {
    expect(nameInUse(code, 'scripts', 'Deep')).toBe(false)
    expect(nameInUse(code, 'scripts', 'Player')).toBe(false)
    expect(nameInUse(code, 'views', 'Player')).toBe(true)
  })

  it('is false for a name of no file and for a name that is the start of one', () => {
    expect(nameInUse(code, 'scripts', 'Health')).toBe(false)
    expect(nameInUse({}, 'views', 'Player')).toBe(false)
  })
})

describe('missingProps', () => {
  const definition: ComponentTypeDefinition = {
    id: 'type-player',
    label: 'Player',
    fields: [
      { id: 'f-x', label: 'x', type: 'number' },
      { id: 'f-score', label: 'score', type: 'number' },
      { id: 'f-lives', label: 'lives', type: 'number' },
    ],
  }
  const sidecar = (props: unknown, type = 'type-player') =>
    JSON.stringify({ componentType: type, ...(props === undefined ? {} : { props }) })
  const code = {
    'scripts/Player.ts': '',
    'scripts/Player.script.json': sidecar({ x: 'f-x' }),
    'views/Player.tsx': '',
    'views/Player.view.json': sidecar({ x: 'f-x', score: 'f-score' }),
  }
  const labels = (result: ReturnType<typeof missingProps>) => result?.fields.map((field) => field.label)

  it('names the sidecar and the fields with no prop for the code file of a view', () => {
    const result = missingProps(code, 'views/Player.tsx', definition)
    expect(result?.sidecar).toBe('views/Player.view.json')
    expect(labels(result)).toEqual(['lives'])
  })

  it('gives the same for the sidecar of a view', () => {
    expect(missingProps(code, 'views/Player.view.json', definition)?.sidecar).toBe('views/Player.view.json')
  })

  it('works for a script, in the order of the fields', () => {
    const result = missingProps(code, 'scripts/Player.ts', definition)
    expect(result?.sidecar).toBe('scripts/Player.script.json')
    expect(labels(result)).toEqual(['score', 'lives'])
    expect(missingProps(code, 'scripts/Player.script.json', definition)?.sidecar).toBe('scripts/Player.script.json')
  })

  it('counts a props that is missing as an empty map', () => {
    const none = { ...code, 'views/Player.view.json': sidecar(undefined) }
    expect(labels(missingProps(none, 'views/Player.tsx', definition))).toEqual(['x', 'score', 'lives'])
  })

  it('gives nothing when each field has a prop', () => {
    const full = { ...code, 'views/Player.view.json': sidecar({ a: 'f-x', b: 'f-score', c: 'f-lives' }) }
    expect(missingProps(full, 'views/Player.tsx', definition)).toBeUndefined()
  })

  it.each([
    ['text that is not JSON', 'nope'],
    ['an array', '[]'],
    ['props that are not texts', JSON.stringify({ componentType: 'type-player', props: { x: 1 } })],
    ['props that are an array', JSON.stringify({ componentType: 'type-player', props: [] })],
    ['no component type', JSON.stringify({ props: {} })],
    ['another component type', sidecar({}, 'type-other')],
  ])('gives nothing for a sidecar with %s', (_name, text) => {
    expect(missingProps({ ...code, 'views/Player.view.json': text }, 'views/Player.tsx', definition)).toBeUndefined()
  })

  it('gives nothing with no sidecar, no shown file, no definition, or another file', () => {
    expect(missingProps({ 'views/Player.tsx': '' }, 'views/Player.tsx', definition)).toBeUndefined()
    expect(missingProps(code, undefined, definition)).toBeUndefined()
    expect(missingProps(code, 'views/Player.tsx', undefined)).toBeUndefined()
    expect(missingProps(code, 'views/Other.tsx', definition)).toBeUndefined()
    expect(missingProps(code, 'views/Sub/Player.tsx', definition)).toBeUndefined()
    expect(missingProps(code, 'README.md', definition)).toBeUndefined()
  })
})
