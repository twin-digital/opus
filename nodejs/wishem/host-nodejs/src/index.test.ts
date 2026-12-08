import { describe, expect, it } from 'vitest'
import * as index from './index.js'

describe('the entry of the package', () => {
  it('exports exactly these runtime names', () => {
    const expected = [
      'ASSET_FILES_ID',
      'BYTES_ID',
      'CODE_ID',
      'DEFAULT_PORT',
      'LINK_PATH',
      'PRODUCT_ASSET_FILES_ID',
      'PRODUCT_BYTES_ID',
      'PRODUCT_CODE_ID',
      'PRODUCT_FILES_ID',
      'PRODUCT_FILES_WRITER_ID',
      'PRODUCT_ID',
      'attachPackageStorage',
      'createBytesHandler',
      'readModelFolder',
      'readPackageFiles',
      'repairCodeFolders',
      'serveHub',
      'startConstruct',
      'withBytes',
      'withSource',
    ]
    expect(Object.keys(index).sort()).toEqual(expected.sort())
  })

  it('exports a function for each function name', () => {
    for (const name of [
      'attachPackageStorage',
      'createBytesHandler',
      'readModelFolder',
      'readPackageFiles',
      'repairCodeFolders',
      'serveHub',
      'startConstruct',
      'withBytes',
      'withSource',
    ]) {
      expect(typeof (index as Record<string, unknown>)[name]).toBe('function')
    }
  })
})
