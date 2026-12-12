import { describe, expect, it } from 'vitest'
import { formatState, type PageState } from './page-state.js'

const run = { status: 'Running', tick: '57', time: '2.9 s', enabled: ['stop', 'pause'], stage: 'Game; SCORE 0 WAVE 1' }

const panel: PageState = {
  panel: true,
  entities: [
    { name: 'Game', shortId: '1a2b', selected: true },
    { name: 'Player', shortId: '3c4d', selected: false },
  ],
  rows: [
    { group: 'Count', field: 'value', value: '10', saving: false, empty: false },
    { group: 'Count', field: 'step', value: '5', saving: true, empty: false },
    { group: 'Count', field: 'owner', value: '', saving: false, empty: true },
  ],
  alerts: [],
  inspector: undefined,
  run: undefined,
}

describe('formatState', () => {
  it('prints the entities and the rows, with the marks saving and no value', () => {
    expect(formatState(panel)).toBe(
      [
        'entities: Game 1a2b [selected]; Player 3c4d',
        'Count.value = 10',
        'Count.step = 5 [saving]',
        'Count.owner =  [no value]',
      ].join('\n'),
    )
  })

  it('prints the alerts, the inspector, and the run area after the rows', () => {
    const text = formatState({ ...panel, alerts: ['Save failed'], inspector: 'Tick 3', run })
    expect(text.split('\n').slice(4)).toEqual([
      'alert: Save failed',
      'inspector: Tick 3',
      'run: Running tick 57 2.9 s [stop pause]',
      'stage: Game; SCORE 0 WAVE 1',
    ])
  })

  it('prints panel: none, and the run area and the alerts when the page has them', () => {
    expect(formatState({ panel: false, alerts: [], run: undefined })).toBe('panel: none')
    expect(formatState({ panel: false, alerts: ['Lost'], run })).toBe(
      ['panel: none', 'run: Running tick 57 2.9 s [stop pause]', 'stage: Game; SCORE 0 WAVE 1', 'alert: Lost'].join(
        '\n',
      ),
    )
  })

  it('prints the line agent as the last line', () => {
    const lines = formatState({ ...panel, run, agent: 'busy' }).split('\n')
    expect(lines.at(-1)).toBe('agent: busy')
    expect(formatState({ panel: false, alerts: [], run: undefined, agent: 'idle' })).toBe('panel: none\nagent: idle')
  })
})
