import { describe, expect, it } from 'vitest'
import { copyNotes } from './undo-notes.js'

const COPY = 'A copy of each code file stays in .wishem/replaced/.'
const PKG_COPY = 'A copy of each package file stays in .wishem/replaced/.'
const NO_COPY = 'The model changes get no copy.'

describe('copyNotes', () => {
  it('gives the copy note for a path item of the product', () => {
    expect(copyNotes(['product: scripts/Count.ts'])).toEqual([COPY])
  })

  it('gives the copy note for a path item of the workbench', () => {
    expect(copyNotes(['workbench: scripts/AppBar.ts'])).toEqual([COPY])
  })

  it('gives the model note for an item that is not a path', () => {
    expect(copyNotes(['the model of the product'])).toEqual([NO_COPY])
    expect(copyNotes(['the code of the workbench'])).toEqual([NO_COPY])
  })

  it('gives both notes, the copy note first', () => {
    expect(copyNotes(['the model of the workbench', 'product: scripts/Count.ts'])).toEqual([COPY, NO_COPY])
  })

  it('gives no note for the product constructs alone', () => {
    expect(copyNotes(['the product constructs'])).toEqual([])
  })

  it('gives the model note when the product constructs come with another item', () => {
    expect(copyNotes(['the product constructs', 'the asset bytes'])).toEqual([NO_COPY])
  })

  it('gives no note for no item', () => {
    expect(copyNotes([])).toEqual([])
  })

  it('gives the package note for a package file item', () => {
    expect(copyNotes(['product/package.json'])).toEqual([PKG_COPY])
    expect(copyNotes(['pnpm-lock.yaml'])).toEqual([PKG_COPY])
  })

  it('gives the package note after the code note, and no model note for a package file', () => {
    expect(copyNotes(['workbench/package.json', 'product: scripts/Count.ts'])).toEqual([COPY, PKG_COPY])
  })

  it('gives the model note last when a model item comes with a package file', () => {
    expect(copyNotes(['product/package.json', 'the model of the product'])).toEqual([PKG_COPY, NO_COPY])
  })

  it('gives no note for the packages of a side', () => {
    expect(copyNotes(['the packages of the product'])).toEqual([])
    expect(copyNotes(['the packages of the workbench', 'the product constructs'])).toEqual([])
  })
})
