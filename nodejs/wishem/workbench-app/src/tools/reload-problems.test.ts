import type { ProductProblem } from '@thrashplay/wishem-core'
import { act, createElement } from 'react'
import { describe, expect, it } from 'vitest'
import { fakeStagePort, connected, STAGE_OFF, updatePart } from '../test/stage.js'
import { useRender } from '../test/render.js'
import type { PagePort } from './page-port.js'
import type { StageState } from './use-stage-link.js'
import { reloadFile, reloadProblems, useReloadProblems } from './reload-problems.js'

const cannot = (rest: string, file = 'Count.ts') => `${file}: the code file cannot be loaded: ${rest}`
const failed = (message: string) => updatePart(null, { reloadError: { message, seq: 3 } })
const LINE = (message: string) => `The scripts cannot be loaded again: ${message}. The construct runs the earlier code.`

describe('reloadFile', () => {
  it('gives the helper file and the line of a message that names them', () => {
    expect(reloadFile(cannot('rules.ts:4: ERR_INVALID_TYPESCRIPT_SYNTAX: Expression expected.'))).toEqual({
      file: 'rules.ts',
      line: 4,
    })
    expect(reloadFile(cannot('lib/rules.ts:12: boom'))).toEqual({ file: 'lib/rules.ts', line: 12 })
  })

  it('gives the code file with no line when the message names no helper file', () => {
    expect(reloadFile(cannot('ERR_INVALID_TYPESCRIPT_SYNTAX: Expression expected.'))).toEqual({ file: 'Count.ts' })
    expect(reloadFile(cannot('Cannot find module ./rules.ts'))).toEqual({ file: 'Count.ts' })
  })

  it('gives no value for a message of an other form', () => {
    expect(reloadFile('boom')).toBeUndefined()
    expect(reloadFile(': the code file cannot be loaded: x')).toBeUndefined()
  })
})

describe('reloadProblems', () => {
  const product = failed(cannot('rules.ts:4: bad'))
  const workbench = failed(cannot('boom', 'Trim.ts'))

  it('gives one row for the product', () => {
    expect(reloadProblems(product, undefined)).toEqual([
      { severity: 'error', source: 'script', message: LINE(cannot('rules.ts:4: bad')), file: 'rules.ts', line: 4 },
    ])
  })

  it('gives one row for the workbench', () => {
    expect(reloadProblems(undefined, workbench)).toEqual([
      { severity: 'error', source: 'script', message: LINE(cannot('boom', 'Trim.ts')), file: 'Trim.ts' },
    ])
  })

  it('gives the row of the product, then the row of the workbench', () => {
    expect(reloadProblems(product, workbench).map((row) => row.file)).toEqual(['rules.ts', 'Trim.ts'])
  })

  it('gives no row with no message', () => {
    expect(reloadProblems(updatePart(null), undefined)).toEqual([])
    expect(reloadProblems(undefined, undefined)).toEqual([])
  })

  it('gives a row with no file for a message of an other form', () => {
    expect(reloadProblems(failed('boom'), undefined)).toEqual([
      { severity: 'error', source: 'script', message: LINE('boom') },
    ])
  })
})

describe('useReloadProblems', () => {
  const view = useRender()

  const probe = (stage: StageState, port: PagePort) => {
    const seen: (readonly ProductProblem[])[] = []
    const Probe = () => {
      seen.push(useReloadProblems(stage, port))
      return null
    }
    view.draw(createElement(Probe))
    return seen
  }
  const pagePort = (parts: Record<string, unknown>) => {
    const fake = fakeStagePort(parts)
    return Object.assign(fake, { bytesUrl: (hash: string) => hash })
  }

  it('follows the part update of the stage link and of the page port', () => {
    const stage = fakeStagePort({ update: failed(cannot('rules.ts:4: bad')) })
    const port = pagePort({ update: failed(cannot('boom', 'Trim.ts')) })
    const seen = probe(connected(stage), port)
    expect(seen.at(-1)?.map((row) => row.file)).toEqual(['rules.ts', 'Trim.ts'])
    act(() => {
      stage.set({ update: updatePart(null) })
    })
    expect(seen.at(-1)?.map((row) => row.file)).toEqual(['Trim.ts'])
    act(() => {
      port.set({})
    })
    expect(seen.at(-1)).toEqual([])
  })

  it('gives no row with no stage link', () => {
    expect(probe(STAGE_OFF, pagePort({})).at(-1)).toEqual([])
  })
})
