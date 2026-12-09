import { wishCodeMark } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { scriptStatus } from './script-status.js'

const TYPE = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const OTHER = 'ct_c3a7dd89-41cb-4497-bd4f-d1ccb03bdc93'
const CODE = 'export default {}\n'
const WISH = 'Flicker between warm colors.'

const sidecar = (extra: Record<string, unknown> = {}, type = TYPE) => JSON.stringify({ componentType: type, ...extra })

const fault = (script: string) => ({
  script,
  event: 'time/advance',
  entity: 'e',
  component: 'c',
  message: 'boom',
  seq: 1,
})

describe('scriptStatus', () => {
  it('gives none and the views for a type with no script', () => {
    const info = scriptStatus({
      part: { 'views/Sprite.view.json': JSON.stringify({ kind: 'react', componentType: OTHER }) },
      componentType: OTHER,
      fault: undefined,
    })
    expect(info).toEqual({ status: 'none', views: [{ name: 'Sprite', kind: 'react' }], secrets: [] })
  })

  it('gives the same info with an entry of tests/ that looks like a sidecar', () => {
    const part = {
      'scripts/Color.script.json': sidecar(),
      'scripts/Color.ts': CODE,
      'views/Sprite.view.json': JSON.stringify({ kind: 'react', componentType: TYPE }),
    }
    const expected = scriptStatus({ part, componentType: TYPE, fault: undefined })
    const withTest = { ...part, 'tests/count-adds-one.playtest.json': sidecar({}, TYPE) }
    expect(expected.views).toEqual([{ name: 'Sprite', kind: 'react' }])
    expect(scriptStatus({ part: withTest, componentType: TYPE, fault: undefined })).toEqual(expected)
  })

  it('gives from-wish when the code mark of the stored wish and the code matches', () => {
    const info = scriptStatus({
      part: {
        'scripts/Color.script.json': sidecar({
          wish: { text: WISH, by: 'designer' },
          wishCode: wishCodeMark(WISH, CODE),
        }),
        'scripts/Color.ts': CODE,
      },
      componentType: TYPE,
      fault: undefined,
    })
    expect(info.status).toBe('from-wish')
    expect(info.codePath).toBe('scripts/Color.ts')
    expect(info.code).toBe(CODE)
    expect(info.stored).toEqual({ text: WISH, by: 'designer' })
  })

  it('gives from-wish for a mark of no wish and the code', () => {
    const info = scriptStatus({
      part: {
        'scripts/Color.script.json': sidecar({ wishCode: wishCodeMark(undefined, CODE) }),
        'scripts/Color.ts': CODE,
      },
      componentType: TYPE,
      fault: undefined,
    })
    expect(info.status).toBe('from-wish')
    expect(info.stored).toBeUndefined()
  })

  it('gives hand-written when the code changed', () => {
    const info = scriptStatus({
      part: {
        'scripts/Color.script.json': sidecar({
          wish: { text: WISH, by: 'designer' },
          wishCode: wishCodeMark(WISH, CODE),
        }),
        'scripts/Color.ts': `${CODE}// edit\n`,
      },
      componentType: TYPE,
      fault: undefined,
    })
    expect(info.status).toBe('hand-written')
  })

  it('gives hand-written for a stored wish with the earlier wishCode', () => {
    const info = scriptStatus({
      part: {
        'scripts/Color.script.json': sidecar({
          wish: { text: 'A changed wish.', by: 'designer' },
          wishCode: wishCodeMark(WISH, CODE),
        }),
        'scripts/Color.ts': CODE,
      },
      componentType: TYPE,
      fault: undefined,
    })
    expect(info.status).toBe('hand-written')
  })

  it('gives hand-written when the sidecar has no wishCode', () => {
    const info = scriptStatus({
      part: { 'scripts/Color.script.json': sidecar(), 'scripts/Color.ts': CODE },
      componentType: TYPE,
      fault: undefined,
    })
    expect(info.status).toBe('hand-written')
  })

  it('treats a missing code file as empty code', () => {
    const info = scriptStatus({
      part: { 'scripts/Color.script.json': sidecar({ wishCode: wishCodeMark(undefined, '') }) },
      componentType: TYPE,
      fault: undefined,
    })
    expect(info.status).toBe('from-wish')
    expect(info.code).toBeUndefined()
  })

  it('gives error before the mark when the fault names the script', () => {
    const part = {
      'scripts/Color.script.json': sidecar({ wishCode: wishCodeMark(undefined, CODE) }),
      'scripts/Color.ts': CODE,
    }
    expect(scriptStatus({ part, componentType: TYPE, fault: fault('Color') }).status).toBe('error')
    expect(scriptStatus({ part, componentType: TYPE, fault: fault('Count') }).status).toBe('from-wish')
  })

  it('gives none, not error, for a fault of a type with no script', () => {
    expect(scriptStatus({ part: {}, componentType: TYPE, fault: fault('Color') }).status).toBe('none')
  })

  it('skips a sidecar that does not parse or has another type', () => {
    const info = scriptStatus({
      part: {
        'scripts/A.script.json': '{not json',
        'scripts/B.script.json': 'null',
        'scripts/C.script.json': sidecar({}, OTHER),
        'scripts/D.script.json': sidecar(),
        'scripts/D.ts': CODE,
      },
      componentType: TYPE,
      fault: undefined,
    })
    expect(info.codePath).toBe('scripts/D.ts')
  })

  it('takes the first sorted of two sidecars of one type', () => {
    const info = scriptStatus({
      part: {
        'scripts/B.script.json': sidecar(),
        'scripts/A.script.json': sidecar(),
        'scripts/A.ts': 'a',
        'scripts/B.ts': 'b',
      },
      componentType: TYPE,
      fault: undefined,
    })
    expect(info.codePath).toBe('scripts/A.ts')
    expect(info.code).toBe('a')
  })

  it('lists the views of the type, sorted, with the kind or react', () => {
    const info = scriptStatus({
      part: {
        'views/Z.view.json': JSON.stringify({ kind: 'text', componentType: TYPE }),
        'views/A.view.json': JSON.stringify({ componentType: TYPE }),
        'views/M.view.json': JSON.stringify({ kind: 7, componentType: TYPE }),
        'views/Other.view.json': JSON.stringify({ kind: 'react', componentType: OTHER }),
        'views/Bad.view.json': '[',
        'views/x/Deep.view.json': JSON.stringify({ componentType: TYPE }),
      },
      componentType: TYPE,
      fault: undefined,
    })
    expect(info.views).toEqual([
      { name: 'A', kind: 'react' },
      { name: 'M', kind: 'react' },
      { name: 'Z', kind: 'text' },
    ])
  })

  it('gives the problem text of a stored wish that is not correct', () => {
    const info = scriptStatus({
      part: { 'scripts/Color.script.json': sidecar({ wish: { text: '', by: 'designer' } }), 'scripts/Color.ts': CODE },
      componentType: TYPE,
      fault: undefined,
    })
    expect(info.stored).toBeUndefined()
    expect(info.storedProblem).toBe('The stored wish of scripts/Color.script.json is not correct.')
    expect(info.status).toBe('hand-written')
  })

  describe('secrets', () => {
    const info = (extra: Record<string, unknown>) =>
      scriptStatus({
        part: { 'scripts/Gen.script.json': sidecar(extra), 'scripts/Gen.ts': CODE },
        componentType: TYPE,
        fault: undefined,
      })

    it('gives the declared names in the order of the sidecar', () => {
      const result = info({ secrets: ['retro-diffusion', 'fake-image'] })
      expect(result.secrets).toEqual(['retro-diffusion', 'fake-image'])
      expect(result.secretsProblem).toBeUndefined()
    })

    it('gives no name for a sidecar with no key', () => {
      const result = info({})
      expect(result.secrets).toEqual([])
      expect(result.secretsProblem).toBeUndefined()
    })

    it('gives the problem text of a key that is not correct and no name', () => {
      const result = info({ secrets: ['Fake Image'] })
      expect(result.secrets).toEqual([])
      expect(result.secretsProblem).toMatch(/^scripts\/Gen\.script\.json: /)
    })

    it('gives no name for a type with no script', () => {
      expect(scriptStatus({ part: {}, componentType: OTHER, fault: undefined }).secrets).toEqual([])
    })
  })
})
