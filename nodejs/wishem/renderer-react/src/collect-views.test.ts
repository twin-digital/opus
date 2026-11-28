import { describe, expect, it } from 'vitest'
import { collectViews, ViewCollectionError } from './collect-views.js'

const APP_BAR = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'

const FIELD = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'

const sidecar = (componentType: string, kind = 'react', props: unknown = { title: FIELD }) => ({
  default: { kind, componentType, props },
})
const viewModule = () => ({ default: (): null => null })

const catchError = (run: () => unknown): ViewCollectionError => {
  try {
    run()
  } catch (error) {
    expect(error).toBeInstanceOf(ViewCollectionError)
    return error as ViewCollectionError
  }
  throw new Error('no error was thrown')
}

describe('collectViews', () => {
  it('builds an entry with the sidecar file name, the component type ID, and the function', () => {
    const module = viewModule()

    const table = collectViews({ './views/AppBar.view.json': sidecar(APP_BAR) }, { './views/AppBar.tsx': module })

    expect(table.size).toBe(1)
    expect(table.get(APP_BAR)).toEqual({
      sidecar: 'AppBar.view.json',
      componentType: APP_BAR,
      props: { title: FIELD },
      view: module.default,
    })
  })

  it('gives an error that has the name ViewCollectionError', () => {
    const error = catchError(() => collectViews({ './views/Header.view.json': sidecar(APP_BAR) }, {}))

    expect(error.name).toBe('ViewCollectionError')
  })

  it('returns an empty table for no files', () => {
    expect(collectViews({}, {}).size).toBe(0)
  })

  it('does not put a view file with no sidecar in the table, and gives no error', () => {
    const table = collectViews({}, { './views/Helper.tsx': viewModule() })

    expect(table.size).toBe(0)
  })

  it('does not put a sidecar of a different kind in the table, and gives no error', () => {
    const table = collectViews({ './views/AppBar.view.json': sidecar(APP_BAR, 'native') }, {})

    expect(table.size).toBe(0)
  })

  it('names the sidecar for a sidecar with no view file', () => {
    const error = catchError(() => collectViews({ './views/Header.view.json': sidecar(APP_BAR) }, {}))

    expect(error.files).toEqual(['Header.view.json'])
    expect(error.message).toBe('wishem: the sidecar Header.view.json has no view file Header.tsx. No view is drawn.')
  })

  it.each([
    ['no default export', {}],
    ['a default export that is not a function', { default: { render: () => null } }],
    ['a module that is not an object', null],
  ])('names the sidecar for a view file with %s', (_name, module) => {
    const error = catchError(() =>
      collectViews({ './views/Header.view.json': sidecar(APP_BAR) }, { './views/Header.tsx': module }),
    )

    expect(error.files).toEqual(['Header.view.json'])
    expect(error.message).toContain('Header.tsx')
    expect(error.message).toContain('Header.view.json')
    expect(error.message).toContain('no default export that is a function')
  })

  it.each([
    ['no componentType', { default: { kind: 'react', props: {} } }],
    ['a kind that is not text', { default: { kind: 1, componentType: APP_BAR, props: {} } }],
    ['an array', { default: [] }],
    ['no default export', {}],
    ['a module that is not an object', null],
  ])('names the sidecar when parseSidecar rejects %s', (_name, module) => {
    const error = catchError(() => collectViews({ './views/AppBar.view.json': module }, {}))

    expect(error.files).toEqual(['AppBar.view.json'])
    expect(error.message).toContain('AppBar.view.json')
    expect(error.message).toContain('is not a JSON object')
  })

  it('names the two sidecars and the ID for two sidecars with one component type ID', () => {
    const error = catchError(() =>
      collectViews(
        { './views/AppBar.view.json': sidecar(APP_BAR), './views/Header.view.json': sidecar(APP_BAR) },
        { './views/AppBar.tsx': viewModule(), './views/Header.tsx': viewModule() },
      ),
    )

    expect(error.files).toEqual(['AppBar.view.json', 'Header.view.json'])
    expect(error.message).toContain('AppBar.view.json')
    expect(error.message).toContain('Header.view.json')
    expect(error.message).toContain(APP_BAR)
    expect(error.message).toContain('the same component type')
  })

  it('names the two sidecars in the order of their paths', () => {
    const error = catchError(() =>
      collectViews(
        { './views/Header.view.json': sidecar(APP_BAR), './views/AppBar.view.json': sidecar(APP_BAR) },
        { './views/AppBar.tsx': viewModule(), './views/Header.tsx': viewModule() },
      ),
    )

    expect(error.files).toEqual(['AppBar.view.json', 'Header.view.json'])
  })

  it('does not use a view file whose path ends with .test.tsx', () => {
    const table = collectViews(
      { './views/AppBar.view.json': sidecar(APP_BAR) },
      { './views/AppBar.test.tsx': viewModule(), './views/AppBar.tsx': viewModule() },
    )
    expect([...table.keys()]).toEqual([APP_BAR])

    const error = catchError(() =>
      collectViews({ './views/AppBar.test.view.json': sidecar(APP_BAR) }, { './views/AppBar.test.tsx': viewModule() }),
    )
    expect(error.files).toEqual(['AppBar.test.view.json'])
  })

  it('gives the error for a sidecar of the kind react with no prop map', () => {
    const error = catchError(() =>
      collectViews(
        { './views/Count.view.json': { default: { kind: 'react', componentType: APP_BAR } } },
        { './views/Count.tsx': viewModule() },
      ),
    )

    expect(error.files).toEqual(['Count.view.json'])
    expect(error.message).toBe(
      'wishem: the sidecar Count.view.json has no prop map. Run the generator to write it. No view is drawn.',
    )
  })

  it.each([
    ['an array', []],
    ['null', null],
    ['a value that is not text', { title: 7 }],
    ['a name that starts with a digit', { '2ndLine': FIELD }],
    ['a name with an underscore', { max_health: FIELD }],
    ['an empty name', { '': FIELD }],
  ])('gives the error for a prop map that is %s', (_name, props) => {
    const error = catchError(() =>
      collectViews(
        { './views/Count.view.json': sidecar(APP_BAR, 'react', props) },
        { './views/Count.tsx': viewModule() },
      ),
    )

    expect(error.files).toEqual(['Count.view.json'])
    expect(error.message).toBe(
      'wishem: the sidecar Count.view.json has an entry "props" that is not a map from names to field IDs. No view is drawn.',
    )
  })

  it('puts a sidecar with the prop map {} in the table', () => {
    const table = collectViews(
      { './views/Count.view.json': sidecar(APP_BAR, 'react', {}) },
      { './views/Count.tsx': viewModule() },
    )

    expect(table.get(APP_BAR)?.props).toEqual({})
  })

  it('ignores a sidecar of the kind pixi with no prop map', () => {
    const table = collectViews({ './views/Count.view.json': { default: { kind: 'pixi', componentType: APP_BAR } } }, {})

    expect(table.size).toBe(0)
  })

  it('ignores a sidecar of the kind pixi with a prop map that is not correct', () => {
    const table = collectViews({ './views/Count.view.json': sidecar(APP_BAR, 'pixi', [1]) }, {})

    expect(table.size).toBe(0)
  })
})
