// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { deniedFolder, deniedPackage } from './denied-package.js'

const denied = (resource: unknown, code = 'ERR_ACCESS_DENIED', permission = 'FileSystemRead') =>
  Object.assign(new Error('Access to this API has been restricted.'), { code, resource, permission })

const IN_SLOT = '/p/node_modules/.pnpm/png@1.0.0/node_modules/png/lib/a.js'

const refusedWrite = denied(IN_SLOT, 'ERR_ACCESS_DENIED', 'FileSystemWrite')

describe('deniedPackage', () => {
  it.each([
    ['a file of a package', IN_SLOT, 'png'],
    ['the folder of a package', '/p/node_modules/.pnpm/png@1.0.0/node_modules/png', 'png'],
    ['a scoped package', '/p/node_modules/.pnpm/@s+n@1.0.0/node_modules/@s/n/i.js', '@s/n'],
    ['a package inside a package', '/p/node_modules/.pnpm/a@1.0.0/node_modules/a/node_modules/b/i.js', 'b'],
    ['a Windows path', 'C:\\p\\node_modules\\.pnpm\\png@1.0.0\\node_modules\\png\\i.js', 'png'],
  ])('gives the name for %s', (_label, resource, name) => {
    expect(deniedPackage(denied(resource))).toBe(name)
  })

  it('gives the name through the cause', () => {
    expect(deniedPackage(new Error('wrapped', { cause: denied(IN_SLOT) }))).toBe('png')
  })

  it.each([
    ['another code', denied(IN_SLOT, 'ERR_MODULE_NOT_FOUND')],
    ['no resource', denied(undefined)],
    ['the lockfile of the store', denied('/p/node_modules/.pnpm/lock.yaml')],
    ['the node_modules folder of a slot', denied('/p/node_modules/.pnpm/png@1.0.0/node_modules')],
    ['a scope with no name', denied('/p/node_modules/.pnpm/@s+n@1.0.0/node_modules/@s')],
    ['a folder of the side', denied('/p/workbench/node_modules/png/package.json')],
    ['a file of the model', denied('/p/product/model/state.json')],
    ['a value that is not an object', 'ERR_ACCESS_DENIED'],
    ['no value', undefined],
  ])('gives undefined for %s', (_label, error) => {
    expect(deniedPackage(error)).toBeUndefined()
  })

  it('gives undefined for a value that throws when it is read', () => {
    const hostile = new Proxy(new Error('x'), {
      get: () => {
        throw new Error('no')
      },
    })

    expect(deniedPackage(hostile)).toBeUndefined()
  })
})

describe('deniedFolder', () => {
  it.each([
    ['a file of a package', IN_SLOT, '/p/node_modules/.pnpm/png@1.0.0/node_modules/png'],
    [
      'a scoped package',
      '/p/node_modules/.pnpm/@s+n@1.0.0/node_modules/@s/n/i.js',
      '/p/node_modules/.pnpm/@s+n@1.0.0/node_modules/@s/n',
    ],
    [
      'a Windows path',
      'C:\\p\\node_modules\\.pnpm\\png@1.0.0\\node_modules\\png\\i.js',
      'C:\\p\\node_modules\\.pnpm\\png@1.0.0\\node_modules\\png',
    ],
  ])('gives the package folder for %s', (_label, resource, folder) => {
    expect(deniedFolder(denied(resource))).toBe(folder)
  })

  it('gives the package folder through the cause', () => {
    expect(deniedFolder(new Error('wrapped', { cause: denied(IN_SLOT) }))).toBe(
      '/p/node_modules/.pnpm/png@1.0.0/node_modules/png',
    )
  })

  it.each([
    ['another code', denied(IN_SLOT, 'ERR_MODULE_NOT_FOUND')],
    ['the lockfile of the store', denied('/p/node_modules/.pnpm/lock.yaml')],
    ['a scope with no name', denied('/p/node_modules/.pnpm/@s+n@1.0.0/node_modules/@s')],
    ['no value', undefined],
    ['a refused write', refusedWrite],
    ['a refused write in the cause', new Error('wrapped', { cause: refusedWrite })],
  ])('gives undefined for %s', (_label, error) => {
    expect(deniedFolder(error)).toBeUndefined()
  })
})
