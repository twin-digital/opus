// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { projectFilters, serverNames } from '../scripts/e2e-server-selection.ts'

const projects = [
  { name: 'style-guide', servers: [] },
  { name: 'run', servers: ['run', 'workbench'] },
  { name: 'refs-write', servers: ['refs-write'] },
  { name: 'refs-play', servers: ['refs-write'] },
  { name: 'product', servers: ['product'] },
]

describe('projectFilters', () => {
  it('reads each form of the option', () => {
    expect(
      projectFilters(['test', '--project=run', '-g', 'x', '--project', 'refs*', 'product', '--workers=1']),
    ).toEqual(['run', 'refs*', 'product'])
  })

  it('gives no value for a command with no option', () => {
    expect(projectFilters(['test', '--grep-invert=style-guide', 'tests/run.guide.spec.ts'])).toEqual([])
  })
})

describe('serverNames', () => {
  it('gives each server for a command with no --project', () => {
    expect(serverNames(['test', '--shard=1/2'], {}, projects)).toBeUndefined()
  })

  it('gives no server for the project of the style guide', () => {
    expect(serverNames(['test', '--project=style-guide'], {}, projects)).toEqual([])
  })

  it('gives each server of a selected project', () => {
    expect(serverNames(['test', '--project=run'], {}, projects)).toEqual(['run', 'workbench'])
  })

  it('gives each server once for a wildcard, with no regard to the case', () => {
    expect(serverNames(['test', '--project', 'REFS-*', 'product'], {}, projects)).toEqual(['refs-write', 'product'])
  })

  it('does not read a dot of the option as a wildcard', () => {
    expect(serverNames(['test', '--project=r.n'], {}, projects)).toEqual([])
  })

  it('gives the list of WISHEM_E2E_SERVERS before the list of the projects', () => {
    expect(serverNames(['test', '--project=run'], { WISHEM_E2E_SERVERS: 'list, product' }, projects)).toEqual([
      'list',
      'product',
    ])
    expect(serverNames(['test'], { WISHEM_E2E_SERVERS: 'none' }, projects)).toEqual(['none'])
  })

  it('reads an empty WISHEM_E2E_SERVERS as no list', () => {
    expect(serverNames(['test', '--project=product'], { WISHEM_E2E_SERVERS: '' }, projects)).toEqual(['product'])
  })
})
